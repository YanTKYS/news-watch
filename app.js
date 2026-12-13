"use strict";
// 閲覧UI。日刊は data/months.json と logs/YYYY/YYYY-MM.md、週刊は data/weeks.json と reviews/weekly/YYYY-Www.md、
// 月刊は data/review-months.json と reviews/monthly/YYYY-MM.md を相対パスで読み取るだけ。
// 日刊の横断検索は data/search-index.json を初回検索時に1回だけ読み、ブラウザ内で絞り込む。
// 外部由来の文字列は textContent と検証済みURLのhref設定のみで描画する（innerHTML は使わない）。

const MONTH_RE = /^\d{4}-\d{2}$/;
const WEEK_RE = /^\d{4}-W\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const select = document.getElementById("month-select");
const orderSelect = document.getElementById("order-select");
const dailyControls = document.getElementById("daily-controls");
const modeButtons = {
  daily: document.getElementById("mode-daily"),
  weekly: document.getElementById("mode-weekly"),
  monthly: document.getElementById("mode-monthly"),
};
const searchInput = document.getElementById("search-input");
const searchClear = document.getElementById("search-clear");
const statusEl = document.getElementById("status");
const retryButton = document.getElementById("retry");
const content = document.getElementById("content");
let loadToken = 0; // 連続切替時に古い応答で上書きしない（日刊・週刊・月刊で共通）
let sortOrder = "desc"; // "desc"=新しい順 / "asc"=古い順（月を切り替えても維持。永続化はしない）
let current = null; // 表示中の月 { ym, days }。並び順変更時の再描画に使う
let mode = "daily"; // "daily" | "weekly" | "monthly"
const SEARCH_PAGE_SIZE = 50; // 検索結果は50件ずつ表示する（「さらに表示」で追加）
const SEARCH_DELAY_MS = 250; // 入力が止まってから検索する（入力途中の再描画を抑える）
let searchQuery = ""; // 検索中のキーワード（空なら通常の日刊表示）
let searchEntries = null; // buildSearchEntries の結果（初回検索時に読み込み、以後は再利用）
let searchLoading = null; // 読み込み中の Promise（同時に複数回取得しない）
let searchTimer = 0;
let dailyMonth = ""; // URLや月選択で指定された日刊の月（空なら最新月）
const reviewIds = { weekly: "", monthly: "" }; // 表示中（または指定された）レビューのID
let editingQuery = false; // 入力途中の検索語は、連続入力の間は1つの履歴にまとめる
let retryAction = null;
let retryFocus = false; // 再試行後、成功したら見出し・失敗したら再試行ボタンへフォーカスを戻す
// 同じページ内で同じ月・検索語へ戻ったとき、開いていた日付と追加表示件数を再現する一時メモ（永続化しない）。
const readingMemory = new Map();
let restoreScroll = false; // 戻る・日刊への切替で戻ったときだけ、記録した閲覧位置へ戻す
let restoringScroll = false;

function remember(key, patch) {
  readingMemory.set(key, { ...readingMemory.get(key), ...patch });
}

function dailyKey() {
  return searchQuery ? `search:${searchQuery}` : `month:${select.value}`;
}

// 週刊・月刊の設定。一覧（index）は初めてそのタブを開いたときに読む。
const REVIEWS = {
  weekly: {
    index: "data/weeks.json",
    key: "week",
    keyRe: WEEK_RE,
    path: (id) => `reviews/weekly/${id}.md`,
    title: (id) => weekLabel(id),
    option: (e) => `${weekLabel(e.week)}（${rangeLabel(e.start, e.end)}）`,
    name: "週刊レビュー",
    listName: "週の一覧",
    empty: "週刊レビューはまだありません。毎週月曜日に、前週分のレビューを掲載します。",
    select: document.getElementById("week-select"),
    controls: document.getElementById("weekly-controls"),
    entries: null,
  },
  monthly: {
    index: "data/review-months.json",
    key: "month",
    keyRe: MONTH_RE,
    path: (id) => `reviews/monthly/${id}.md`,
    title: (id) => monthLabel(id),
    option: (e) => monthLabel(e.month),
    name: "月刊レビュー",
    listName: "月の一覧",
    empty: "月刊レビューはまだありません。毎月1日に、前月分のレビューを掲載します。",
    select: document.getElementById("review-month-select"),
    controls: document.getElementById("monthly-controls"),
    entries: null,
  },
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== "") node.textContent = text;
  return node;
}

// retry を渡すと、状態欄の隣に「再試行」を出す。quiet は画面に出さず読み上げだけ行う通知。
function setStatus(message, isError = false, retry = null, quiet = false) {
  statusEl.textContent = message;
  statusEl.className = isError ? "error" : quiet ? "visually-hidden" : "";
  statusEl.hidden = !message;
  retryAction = retry;
  retryButton.hidden = !retry;
  if (retry && retryFocus) { retryFocus = false; retryButton.focus(); }
}

// 描画の完了時に呼ぶ。再試行から成功した場合だけ、表示した内容の見出しへフォーカスを移す。
function finishRender() {
  const scroll = restoreScroll && mode === "daily" ? readingMemory.get(dailyKey())?.scroll : undefined;
  restoreScroll = false;
  if (scroll !== undefined) {
    window.scrollTo(0, scroll);
    // 戻る操作ではブラウザ標準の位置復元が後から働くため、次の描画前に合わせ直す。
    restoringScroll = true;
    requestAnimationFrame(() => { window.scrollTo(0, scroll); restoringScroll = false; });
  }
  if (!retryFocus) return;
  retryFocus = false;
  if (document.activeElement !== statusEl && document.activeElement !== document.body) return; // 利用者が別の操作へ移った
  const heading = content.querySelector("h2");
  if (heading) { heading.tabIndex = -1; heading.focus(); }
}

async function fetchText(path) {
  const res = await fetch(path, { cache: "no-cache" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

// 説明文が3行に収まらないカードだけ「もっと見る」を表示する（閉じた日付を開いたときにも判定される）。
const descObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver((entries) => {
  for (const { target } of entries) {
    if (!target.classList.contains("expanded")) target.nextElementSibling.hidden = target.scrollHeight <= target.clientHeight + 1;
  }
});

function renderCard(item) {
  const card = el("article", "card");
  const url = safeUrl(item.url);

  const title = el("h5", "card-title");
  if (url) {
    const a = el("a", "", item.title || url);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    title.appendChild(a);
  } else {
    title.textContent = item.title || "（タイトルなし）";
  }
  card.appendChild(title);

  // 「example.jp ・ 公開日 2026-10-01」。どちらかが欠けても、あるものだけを表示する。
  const metaText = [item.source, item.published && `公開日 ${item.published}`].filter(Boolean).join(" ・ ");
  if (metaText) card.appendChild(el("p", "meta", metaText));

  if (item.description) {
    // 初期表示は3行まで。省略されたカードだけ「もっと見る」を出し、保存済みの説明全文を読めるようにする。
    const desc = el("p", "desc", item.description);
    const toggle = el("button", "desc-toggle", "説明をもっと見る");
    toggle.type = "button";
    toggle.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    toggle.addEventListener("click", () => {
      const expanded = desc.classList.toggle("expanded");
      toggle.textContent = expanded ? "説明を閉じる" : "説明をもっと見る";
      toggle.setAttribute("aria-expanded", String(expanded));
    });
    card.appendChild(desc);
    card.appendChild(toggle);
    if (descObserver) descObserver.observe(desc);
  }

  // リンクと補助情報はカード下部にまとめ、行内のカードで位置を揃える。
  const bottom = el("div", "card-bottom");
  if (url) {
    const link = el("a", "open", "記事を開く →");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    bottom.appendChild(link);
  }
  if (item.queries || item.retrieved || item.theme) {
    const parts = [];
    if (item.retrieved) parts.push(`取得日: ${item.retrieved}`);
    if (item.theme) parts.push(`テーマ: ${item.theme}`); // 検索結果のみ（日刊表示ではテーマは見出し）
    if (item.queries) parts.push(`検索語: ${item.queries}`);
    bottom.appendChild(el("p", "foot", parts.join(" / "))); // 狭幅でも省略せず折り返す
  }
  if (bottom.childNodes.length) card.appendChild(bottom);
  return card;
}

// 日付順に並べ替えた新しい配列を返す（元の配列は変更しない）。
function sortDays(days, order) {
  const sorted = [...days].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return order === "asc" ? sorted : sorted.reverse();
}

function countItems(themes) {
  return themes.reduce((n, t) => n + t.items.length, 0);
}

function renderMonth(ym, days, order) {
  const total = days.reduce((n, d) => n + countItems(d.themes), 0);
  // 初期展開するのは、並び順に関係なくその月の最新日のみ（同じページ内で開閉済みならその状態を再現）
  const latest = days.reduce((max, d) => (d.date > max ? d.date : max), "");
  const memoryKey = `month:${ym}`;
  const opened = readingMemory.get(memoryKey)?.opened;
  const sections = [];
  if (descObserver) descObserver.disconnect();
  const frag = document.createDocumentFragment();

  const head = el("div", "month-head");
  head.appendChild(el("h2", "", monthLabel(ym)));
  head.appendChild(el("span", "count", `${total}件`));
  frag.appendChild(head);

  for (const day of sortDays(days, order)) {
    const section = el("details", "day");
    section.open = opened ? opened.includes(day.date) : day.date === latest;
    sections.push({ section, date: day.date });
    section.addEventListener("toggle", () => {
      if (content.contains(section)) remember(memoryKey, { opened: sections.filter((s) => s.section.open).map((s) => s.date) });
    });
    const summary = el("summary", "day-summary");
    const title = el("span", "day-title");
    title.appendChild(el("span", "day-label", "取得日"));
    title.appendChild(el("span", "day-date", dateLabel(day.date)));
    summary.appendChild(title);
    summary.appendChild(el("span", "count", `${countItems(day.themes)}件`));
    if (latest && day.date === latest) summary.appendChild(el("span", "latest", "この月の最新")); // 日付値で判定（並び順に依存しない）
    section.appendChild(summary);
    for (const theme of day.themes) {
      const block = el("div", "theme");
      const h = el("h4", "theme-title", theme.name);
      h.appendChild(el("span", "count", `${theme.items.length}件`));
      block.appendChild(h);
      const cards = el("div", "theme-cards"); // テーマごとに独立したGrid
      for (const item of theme.items) cards.appendChild(renderCard(item));
      block.appendChild(cards);
      section.appendChild(block);
    }
    frag.appendChild(section);
  }
  content.replaceChildren(frag);
  finishRender();
}

async function showMonth(ym) {
  if (mode !== "daily" || searchQuery) return;
  const token = ++loadToken;
  current = null; // 読み込み中・失敗時に旧月を並び順変更で再描画しない
  content.replaceChildren();
  setStatus("読み込み中...");
  let text;
  try {
    text = await fetchText(`logs/${ym.slice(0, 4)}/${ym}.md`);
  } catch (e) {
    if (token === loadToken) setStatus(`${monthLabel(ym)}のログを取得できませんでした。`, true, () => showMonth(ym));
    return;
  }
  if (token !== loadToken) return;
  let days;
  try {
    days = parseLog(text);
  } catch (e) {
    setStatus(`${monthLabel(ym)}のログを解析できませんでした。`, true, () => showMonth(ym));
    return;
  }
  if (days.length === 0) {
    setStatus(`${monthLabel(ym)}に表示できる記事がありません。`);
    return;
  }
  setStatus("");
  current = { ym, days };
  renderMonth(ym, days, sortOrder);
}

// 日刊を開く。月の一覧が未取得なら取得し（失敗時は次に開いたとき再試行）、選択中の月を表示する。
async function startDaily() {
  const token = ++loadToken;
  content.replaceChildren();
  setStatus("読み込み中...");
  if (!select.options.length) await loadMonths(token);
  if (token !== loadToken || !select.value) return;
  selectDailyMonth();
  commitURL("replace");
  if (searchQuery) showSearch();
  else showMonth(select.value); // months.json は新しい順。先頭=最新月
}

// 指定された月を選ぶ。一覧にない月・未指定なら最新月。
function selectDailyMonth() {
  const exists = [...select.options].some((o) => o.value === dailyMonth);
  select.value = exists ? dailyMonth : select.options[0].value;
  dailyMonth = select.value;
}

async function loadMonths(token) {
  let months;
  try {
    const data = JSON.parse(await fetchText("data/months.json"));
    if (!Array.isArray(data)) throw new Error("not an array");
    months = data.filter((m) => typeof m === "string" && MONTH_RE.test(m));
  } catch (e) {
    if (token === loadToken) setStatus("月の一覧（data/months.json）を取得できませんでした。", true, startDaily);
    return;
  }
  if (months.length === 0) {
    if (token === loadToken) setStatus("表示できるログがまだありません。");
    return;
  }
  if (select.options.length) return; // 並行して開いた別の呼び出しが先に一覧を作成済み
  for (const ym of months) {
    const opt = el("option", "", monthLabel(ym));
    opt.value = ym;
    select.appendChild(opt);
  }
  syncDailyControls();
}

// 検索中は月の選択・並び順を無効にする（検索は全期間・新しい順）。
function syncDailyControls() {
  const off = Boolean(searchQuery) || !select.options.length;
  select.disabled = off;
  orderSelect.disabled = off;
  searchClear.disabled = !searchInput.value;
}

// 日刊タブの表示: 検索中なら検索結果、そうでなければ選択中の月（取得済みなら再取得せず再描画）。
function showDaily() {
  if (searchQuery) {
    showSearch();
  } else if (select.options.length) {
    selectDailyMonth();
    if (current && current.ym === select.value) {
      ++loadToken; // 週刊・月刊・検索の読み込み中の応答で上書きしない
      setStatus("");
      renderMonth(current.ym, current.days, sortOrder);
    } else {
      showMonth(select.value);
    }
  } else {
    startDaily();
  }
}

// ---- 日刊の横断検索 -----------------------------------------------------------
function loadSearchEntries() {
  if (!searchLoading) {
    searchLoading = fetchText("data/search-index.json")
      .then((text) => { searchEntries = buildSearchEntries(JSON.parse(text)); })
      .catch((e) => { searchLoading = null; throw e; }); // 失敗時は次の検索で再試行する
  }
  return searchLoading;
}

async function showSearch() {
  const token = ++loadToken;
  const query = searchQuery;
  if (searchEntries === null) {
    content.replaceChildren();
    setStatus("検索データを読み込み中...");
    try {
      await loadSearchEntries();
    } catch (e) {
      if (token === loadToken) setStatus("検索データ（data/search-index.json）を取得できませんでした。", true, showSearch);
      return;
    }
    if (token !== loadToken) return;
  }
  renderSearch(query, searchArticles(searchEntries, query));
}

function renderSearch(query, results) {
  setStatus("");
  if (descObserver) descObserver.disconnect();
  const frag = document.createDocumentFragment();
  const head = el("div", "month-head");
  head.appendChild(el("h2", "", "検索結果"));
  head.appendChild(el("span", "count", `${results.length}件`));
  frag.appendChild(head);
  frag.appendChild(el("p", "search-summary", `「${query}」を全期間の日刊ログから検索（取得日の新しい順）`));
  if (results.length === 0) {
    frag.appendChild(el("p", "search-empty",
      "該当する記事はありません。キーワードを減らすか、別の表記（略称・正式名称など）でお試しください。"));
    content.replaceChildren(frag);
    finishRender();
    return;
  }
  const cards = el("div", "theme-cards search-results");
  frag.appendChild(cards);
  const more = el("button", "more");
  more.type = "button";
  let shown = 0;
  const memoryKey = `search:${query}`;
  const showMore = (activated = false) => {
    const next = results.slice(shown, shown + SEARCH_PAGE_SIZE);
    let firstAdded = null;
    for (const item of next) {
      const card = renderCard(item);
      firstAdded ??= card;
      cards.appendChild(card);
    }
    shown += next.length;
    if (!activated) return;
    remember(memoryKey, { shown });
    // 最後の追加で消えるボタンから、今回追加した先頭記事へ移る（ページ先頭へ戻らない）。
    if (shown >= results.length && document.activeElement === more) {
      const target = firstAdded.querySelector(".card-title a") || firstAdded.querySelector(".card-title");
      if (target.tagName !== "A") target.tabIndex = -1;
      target.focus();
    }
    syncMore();
    setStatus(`${results.length}件中${shown}件を表示しました。`, false, null, true);
  };
  const syncMore = () => {
    more.hidden = shown >= results.length;
    more.textContent = `さらに表示（残り${results.length - shown}件）`;
  };
  more.addEventListener("click", () => showMore(true));
  const remembered = readingMemory.get(memoryKey)?.shown || SEARCH_PAGE_SIZE;
  while (shown < Math.min(remembered, results.length)) showMore();
  syncMore();
  frag.appendChild(more);
  content.replaceChildren(frag);
  finishRender();
}

function normalizeQuery(value) {
  return value.trim().replace(/\s+/g, " ");
}

// how: "push"=確定操作、"replace"=入力途中の履歴を確定、"query"=入力途中（連続入力は1つの履歴にまとめる）
function applySearch(value, how = "push") {
  clearTimeout(searchTimer);
  const query = normalizeQuery(value);
  if (query === searchQuery) { if (how !== "query") editingQuery = false; return; } // 結果が変わらない入力では再描画しない
  searchQuery = query;
  restoreScroll = false;
  syncDailyControls();
  commitURL(how);
  if (mode === "daily") showDaily(); // 空欄に戻したら通常の日刊表示へ
}

function initSearch() {
  searchInput.addEventListener("input", (e) => {
    syncDailyControls();
    if (e.isComposing) return; // 日本語入力の変換中は検索しない（確定時に compositionend で検索）
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => applySearch(searchInput.value, "query"), SEARCH_DELAY_MS);
  });
  searchInput.addEventListener("compositionend", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => applySearch(searchInput.value, "query"), SEARCH_DELAY_MS);
  });
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) applySearch(searchInput.value, editingQuery ? "replace" : "push");
  });
  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    applySearch("");
    searchInput.focus();
  });
  select.addEventListener("change", () => {
    dailyMonth = select.value;
    restoreScroll = false;
    commitURL("push");
    showMonth(select.value);
  });
  orderSelect.addEventListener("change", () => {
    sortOrder = orderSelect.value === "asc" ? "asc" : "desc";
    commitURL("push");
    if (current) renderMonth(current.ym, current.days, sortOrder); // 再取得せず再描画（開いていた日付は維持）
  });
}

// ---- 週刊・月刊 -------------------------------------------------------------
function paragraphsOf(parent, texts, className) {
  for (const t of texts) parent.appendChild(el("p", className, t));
}

// 見出し・出典へ移動する。URLのハッシュは表示状態の復元に使うため変えず、移動先の見出しへフォーカスを渡す。
function jumpTo(target) {
  target.tabIndex = -1;
  target.scrollIntoView({ block: "start" });
  target.focus({ preventScroll: true });
}

function tocButton(className, text, target, label) {
  const b = el("button", className, text);
  b.type = "button";
  if (label) b.setAttribute("aria-label", label);
  b.addEventListener("click", () => jumpTo(target));
  return b;
}

// 既存の見出し（概況・各トピック・まとめ）と、各トピックの出典へ移動する一覧。新しい文言や情報は足さない。
function buildToc(items) {
  const nav = el("nav", "review-toc");
  nav.setAttribute("aria-label", "この号の見出し");
  const details = el("details");
  details.open = window.matchMedia("(min-width: 1060px)").matches; // 広い画面では開いた状態で右に置く
  details.appendChild(el("summary", "", "見出しへ移動"));
  const ul = el("ul");
  for (const item of items) {
    const li = el("li");
    const row = el("div", "toc-row");
    row.appendChild(tocButton("toc-main", item.text, item.target));
    if (item.sources) row.appendChild(tocButton("toc-sources", "出典", item.sources, `${item.text}の出典`));
    li.appendChild(row);
    ul.appendChild(li);
  }
  details.appendChild(ul);
  nav.appendChild(details);
  return nav;
}

function renderReview(cfg, entry, review) {
  const article = el("article", "weekly");
  const head = el("header", "weekly-head");
  if (review.title) head.appendChild(el("p", "weekly-kicker", review.title));
  head.appendChild(el("h2", "", cfg.title(entry[cfg.key])));
  head.appendChild(el("p", "weekly-period", `対象期間：${review.period || rangeLabel(entry.start, entry.end)}（この期間に取得した記事が対象）`));
  article.appendChild(head);
  const body = el("div", "review-main");
  const toc = []; // 見出しへの移動先 { text, target, sources? }

  if (review.overview.length) {
    const sec = el("section", "weekly-section");
    const h = el("h3", "", review.headings.overview);
    h.id = "review-overview";
    toc.push({ text: review.headings.overview, target: h });
    sec.appendChild(h);
    paragraphsOf(sec, review.overview);
    body.appendChild(sec);
  }

  if (review.topics.length) {
    const sec = el("section", "weekly-section");
    sec.appendChild(el("h3", "", review.headings.topics));
    review.topics.forEach((topic, i) => {
      const block = el("section", "topic");
      const topicHeading = el("h4", "topic-title", `${i + 1}. ${topic.title}`);
      topicHeading.id = `review-topic-${i + 1}`;
      const tocItem = { text: topicHeading.textContent, target: topicHeading };
      toc.push(tocItem);
      block.appendChild(topicHeading);
      paragraphsOf(block, topic.body);
      if (topic.implication.length) {
        const imp = el("div", "implication");
        imp.appendChild(el("p", "implication-label", "自治体実務への示唆"));
        paragraphsOf(imp, topic.implication);
        block.appendChild(imp);
      }
      const links = topic.sources.map((s) => ({ title: s.title, url: safeUrl(s.url) })).filter((s) => s.url);
      if (links.length) {
        const src = el("div", "sources");
        const label = el("p", "sources-label", "出典");
        label.id = `review-sources-${i + 1}`;
        tocItem.sources = label;
        src.appendChild(label);
        const ul = el("ul");
        for (const s of links) {
          const a = el("a", "", s.title || s.url);
          a.href = s.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          const li = el("li");
          li.appendChild(a);
          ul.appendChild(li);
        }
        src.appendChild(ul);
        block.appendChild(src);
      }
      sec.appendChild(block);
    });
    body.appendChild(sec);
  }

  if (review.closing.length) {
    const sec = el("section", "weekly-section");
    const h = el("h3", "", review.headings.closing);
    h.id = "review-closing";
    toc.push({ text: review.headings.closing, target: h });
    sec.appendChild(h);
    paragraphsOf(sec, review.closing);
    body.appendChild(sec);
  }

  if (review.notes.length) {
    const foot = el("footer", "weekly-notes");
    paragraphsOf(foot, review.notes);
    body.appendChild(foot);
  }
  if (review.topics.length) article.appendChild(buildToc(toc)); // 長い号のみ。本文の前に置く
  article.appendChild(body);
  content.replaceChildren(article);
  finishRender();
}

async function showReview(kind, id, how = "replace") {
  const cfg = REVIEWS[kind];
  const entry = cfg.entries && cfg.entries.find((e) => e[cfg.key] === id);
  if (!entry || mode !== kind) return;
  const token = ++loadToken;
  content.replaceChildren();
  setStatus("読み込み中...");
  cfg.select.value = id;
  reviewIds[kind] = id;
  commitURL(how);
  let text;
  try {
    text = await fetchText(cfg.path(id));
  } catch (e) {
    if (token === loadToken) setStatus(`${cfg.title(id)}の${cfg.name}を取得できませんでした。`, true, () => showReview(kind, id));
    return;
  }
  if (token !== loadToken) return;
  const review = parseReview(text);
  if (!review.overview.length && !review.topics.length) {
    setStatus(`${cfg.title(id)}の${cfg.name}を表示できませんでした。`, true, () => showReview(kind, id));
    return;
  }
  setStatus("");
  renderReview(cfg, entry, review);
}

async function startReview(kind, preferred) {
  const cfg = REVIEWS[kind];
  const token = ++loadToken;
  content.replaceChildren();
  if (cfg.entries === null) {
    setStatus("読み込み中...");
    let list;
    try {
      const data = JSON.parse(await fetchText(cfg.index));
      if (!Array.isArray(data)) throw new Error("not an array");
      list = data.filter((e) => e && cfg.keyRe.test(e[cfg.key]) && DATE_RE.test(e.start) && DATE_RE.test(e.end));
    } catch (e) {
      // 状態（モード・指定の号）を保ったまま、同じ取得をその場で再実行できる。
      if (token === loadToken) setStatus(`${cfg.listName}（${cfg.index}）を取得できませんでした。`, true, () => startReview(kind, preferred));
      return;
    }
    if (cfg.entries === null) {
      cfg.entries = list;
      for (const e of list) {
        const opt = el("option", "", cfg.option(e));
        opt.value = e[cfg.key];
        cfg.select.appendChild(opt);
      }
      cfg.select.disabled = list.length === 0;
    }
  }
  if (token !== loadToken) return;
  if (cfg.entries.length === 0) {
    setStatus(cfg.empty);
    return;
  }
  if (preferred && cfg.entries.some((e) => e[cfg.key] === preferred)) cfg.select.value = preferred;
  showReview(kind, cfg.select.value || cfg.entries[0][cfg.key]); // 一覧は新しい順。先頭=最新
}

// ---- 日刊／週刊／月刊の切り替えとURL ----------------------------------------------------
// 週刊・月刊は #weekly/2026-W42・#monthly/2026-10、日刊は ?month=2026-10&order=asc&q=検索語 で表す。
// 確定した操作は履歴に追加し、戻る・進む・再読み込み・別タブで同じ表示を復元する。
function buildURL() {
  if (REVIEWS[mode]) return location.pathname + `#${mode}` + (reviewIds[mode] ? `/${reviewIds[mode]}` : "");
  const params = new URLSearchParams();
  if (select.value) params.set("month", select.value);
  else if (dailyMonth) params.set("month", dailyMonth);
  if (sortOrder === "asc") params.set("order", "asc");
  if (searchQuery) params.set("q", searchQuery);
  const search = params.toString();
  return location.pathname + (search ? `?${search}` : "");
}

// how: "push"=履歴に追加、"replace"=現在の履歴を更新、"query"=検索語の入力途中（連続入力は置き換え）
function commitURL(how) {
  const url = buildURL();
  if (url !== location.pathname + location.search + location.hash) {
    const replace = how === "replace" || (how === "query" && editingQuery);
    history[replace ? "replaceState" : "pushState"](null, "", url);
  }
  editingQuery = how === "query";
}

function setMode(next, preferred, how = "push") {
  if (next === "daily" && mode !== "daily") restoreScroll = true;
  mode = next;
  for (const [name, button] of Object.entries(modeButtons)) {
    button.setAttribute("aria-pressed", String(name === next));
  }
  dailyControls.hidden = next !== "daily";
  for (const [kind, cfg] of Object.entries(REVIEWS)) cfg.controls.hidden = next !== kind;
  if (REVIEWS[next]) {
    if (preferred) reviewIds[next] = preferred;
    commitURL(how);
    startReview(next, reviewIds[next]);
  } else {
    commitURL(how);
    showDaily();
  }
}

// 現在のURLから表示を復元する（初期表示・戻る/進む・アドレス欄でのハッシュ変更）。
function applyURL() {
  const target = parseHash(location.hash);
  clearTimeout(searchTimer);
  editingQuery = false;
  retryFocus = false;
  restoreScroll = true;
  if (target.mode === "daily") {
    const params = new URLSearchParams(location.search);
    const month = params.get("month") || "";
    dailyMonth = MONTH_RE.test(month) ? month : "";
    sortOrder = params.get("order") === "asc" ? "asc" : "desc";
    orderSelect.value = sortOrder;
    searchQuery = normalizeQuery(params.get("q") || "");
    searchInput.value = searchQuery;
    syncDailyControls();
  }
  setMode(target.mode, target.id, "replace");
}

function parseHash(hash) {
  const m = /^#(weekly|monthly)(?:\/([0-9A-Za-z-]+))?$/.exec(hash);
  if (!m) return { mode: "daily", id: null };
  const id = m[2] && REVIEWS[m[1]].keyRe.test(m[2]) ? m[2] : null;
  return { mode: m[1], id };
}

function init() {
  initSearch();
  for (const [name, button] of Object.entries(modeButtons)) {
    button.addEventListener("click", () => { if (mode !== name) setMode(name); });
  }
  for (const [kind, cfg] of Object.entries(REVIEWS)) {
    cfg.select.addEventListener("change", () => showReview(kind, cfg.select.value, "push"));
  }
  retryButton.addEventListener("click", () => {
    const action = retryAction;
    if (!action) return;
    retryFocus = true;
    statusEl.focus(); // ボタンが隠れてもフォーカスを失わない（結果が出たら見出し・再試行へ移る）
    action();
  });
  window.addEventListener("popstate", applyURL);
  let scrollFrame = 0;
  window.addEventListener("scroll", () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      // 日刊の一覧を表示している間だけ記録する（切替・読み込み中の空表示では記録しない）。
      if (mode === "daily" && content.childNodes.length && !restoreScroll && !restoringScroll) remember(dailyKey(), { scroll: window.scrollY });
    });
  }, { passive: true });
  applyURL();
}

init();
