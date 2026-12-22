'use strict';

const APP_VERSION = '1.16';
const ICON_CACHE = 'ppp-icons'; // sw.js と同じ名前
const VIEW_KEY = 'ppp.view';
const SORT_KEY = 'ppp.sort';
const SORTS = ['added', 'updated', 'name'];
const PIN_KEY = 'ppp.pins'; // この端末で足した固定（add）と外した固定（remove）
const LONG_PRESS_MS = 500;

const SECTIONS = [
  { key: 'tool', label: 'ツール' },
  { key: 'game', label: 'ゲーム' },
  { key: 'companion', label: 'ゲームのおとも' }, // 攻略・チェックリスト・ビルド計算など、ゲームを遊ぶときに使うもの
  { key: 'other', label: 'その他' },
];

const ICON_PATHS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  list: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/>',
};

// 仮のアイコンの色（名前から決める）
const FALLBACK_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#8b5cf6', '#3b82f6', '#ec4899', '#0ea5e9', '#f97316', '#14b8a6', '#64748b', '#e11d48', '#6366f1', '#22c55e'];

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}

function fillIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (!el.firstChild) el.innerHTML = icon(el.dataset.icon);
  });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// 検索用: 全角半角・大文字小文字・ひらがなカタカナの違いをなくす
function normalize(s) {
  return String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s+/g, '');
}

function fallbackColor(name) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return FALLBACK_COLORS[h % FALLBACK_COLORS.length];
}

function fallbackIcon(app) {
  const letter = [...app.name.trim()][0] || '?';
  return `<span class="app-icon fallback" style="--fallback:${fallbackColor(app.repo)}" aria-hidden="true">${esc(letter.toUpperCase())}</span>`;
}

function appIcon(app) {
  if (!app.icon) return fallbackIcon(app);
  return `<img class="app-icon" src="${esc(app.icon)}" alt="" decoding="async" data-repo="${esc(app.repo)}">`;
}

const state = {
  apps: [],
  view: 'grid',
  sort: 'added',
  offline: false,
  unavailable: new Set(), // オフラインで開けないアプリ（repo 名）
  query: '',
  basePins: [], // config.json の pinned（apps.json に写したもの）
  localPins: { add: [], remove: [] },
};

const $ = (id) => document.getElementById(id);

function loadView() {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    if (v === 'grid' || v === 'list') return v;
  } catch (_) { /* 保存できない環境 */ }
  return 'grid';
}

function loadSort() {
  try {
    const v = localStorage.getItem(SORT_KEY);
    if (SORTS.includes(v)) return v;
  } catch (_) { /* 保存できない環境 */ }
  return 'added';
}

function loadPins() {
  try {
    const v = JSON.parse(localStorage.getItem(PIN_KEY) || 'null');
    if (v && Array.isArray(v.add) && Array.isArray(v.remove)) return { add: v.add, remove: v.remove };
  } catch (_) { /* 保存できない環境・壊れた値 */ }
  return { add: [], remove: [] };
}

function savePins() {
  try { localStorage.setItem(PIN_KEY, JSON.stringify(state.localPins)); } catch (_) { /* 保存できない環境 */ }
  // ブラウザが空き容量のために保存を消さないよう頼む（効かない環境もある）
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

// 固定したアプリ: config.json の分（外したものを除く）のあとに、この端末で足した分
function pinnedRepos() {
  const { add, remove } = state.localPins;
  const list = state.basePins.filter((r) => !remove.includes(r));
  for (const r of add) if (!list.includes(r)) list.push(r);
  return list.filter((r) => state.apps.some((a) => a.repo === r));
}

function togglePin(repo) {
  const p = state.localPins;
  const pinned = pinnedRepos().includes(repo);
  p.add = p.add.filter((r) => r !== repo);
  p.remove = p.remove.filter((r) => r !== repo);
  if (pinned && state.basePins.includes(repo)) p.remove.push(repo);
  if (!pinned && !state.basePins.includes(repo)) p.add.push(repo);
  savePins();
  render();
  return !pinned;
}

function setSort(sort) {
  state.sort = sort;
  try { localStorage.setItem(SORT_KEY, sort); } catch (_) { /* 保存できない環境 */ }
  document.querySelectorAll('.sort-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sort === sort)));
  render();
}

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

// 登場順: 作った日が古いものが先 / 更新順: 最後に更新したものが先 / A-Z: 表示名（英語→日本語）
function sortApps(apps) {
  const byName = (a, b) => collator.compare(a.name, b.name);
  const cmp = {
    added: (a, b) => (a.created || '').localeCompare(b.created || '') || byName(a, b),
    updated: (a, b) => (b.updated || '').localeCompare(a.updated || '') || byName(a, b),
    name: byName,
  }[state.sort] || byName;
  return apps.slice().sort(cmp);
}

function setView(view) {
  state.view = view;
  try { localStorage.setItem(VIEW_KEY, view); } catch (_) { /* 保存できない環境 */ }
  document.querySelectorAll('.view-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  render();
}

function matches(app, q) {
  if (!q) return true;
  return [app.name, app.repo, app.description].some((s) => normalize(s).includes(q));
}

function linkAttrs(app) {
  const off = state.offline && state.unavailable.has(app.repo);
  // 別のタブで開く（PPP の画面は残し、いま何のアプリを開いているかを分かりやすくする）
  return `href="${esc(app.url)}" target="_blank" rel="noopener" data-repo="${esc(app.repo)}"${off ? ' data-unavailable="true" aria-disabled="true"' : ''}`;
}

const DEV_BADGE = '<span class="dev-badge">開発中</span>';

function tileHtml(app) {
  const badge = app.dev ? DEV_BADGE : '';
  return `<a class="tile" ${linkAttrs(app)}><span class="icon-wrap">${appIcon(app)}${badge}</span><span class="name">${esc(app.name)}</span></a>`;
}

function rowHtml(app) {
  const desc = app.description
    ? `<span class="desc">${esc(app.description)}</span>`
    : '<span class="desc none">説明文なし</span>';
  return `<a class="row" ${linkAttrs(app)}>${appIcon(app)}<span class="text"><span class="name-line"><span class="name">${esc(app.name)}</span>${app.dev ? DEV_BADGE : ''}</span>${desc}</span><span class="arrow">${icon('chevron')}</span></a>`;
}

function render() {
  const q = normalize(state.query);
  const shown = sortApps(state.apps.filter((a) => matches(a, q)));
  const box = $('apps');
  const msg = $('message');
  box.className = `apps view-${state.view}`;

  let html = '';
  const pinned = q ? [] : pinnedRepos().map((r) => state.apps.find((a) => a.repo === r));
  if (pinned.length) {
    const title = `<h2 class="section-title pinned-title">${icon('star')}固定したアプリ</h2>`;
    html += state.view === 'grid'
      ? `<section class="pinned">${title}<div class="grid">${pinned.map(tileHtml).join('')}</div></section>`
      : `<section class="list pinned">${title}${pinned.map(rowHtml).join('')}</section>`;
  }
  for (const sec of SECTIONS) {
    const apps = shown.filter((a) => (SECTIONS.some((s) => s.key === a.category) ? a.category : 'other') === sec.key);
    if (!apps.length) continue;
    if (state.view === 'grid') {
      html += `<section><h2 class="section-title">${sec.label}</h2><div class="grid">${apps.map(tileHtml).join('')}</div></section>`;
    } else {
      html += `<section class="list"><h2 class="section-title">${sec.label}</h2>${apps.map(rowHtml).join('')}</section>`;
    }
  }
  box.innerHTML = html;

  if (state.apps.length && !shown.length) {
    msg.textContent = `「${state.query.trim()}」に合うアプリは見つかりませんでした。`;
    msg.hidden = false;
  } else if (state.apps.length) {
    msg.hidden = true;
  }
  $('search-clear').hidden = !state.query;
}

// アイコンの画像が開けなかったら仮のアイコンにする
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.classList.contains('app-icon')) return;
  const app = state.apps.find((a) => a.repo === img.dataset.repo);
  if (!app) return;
  app.icon = '';
  img.outerHTML = fallbackIcon(app);
}, true);

// 一覧のアイコンをまとめて保存しておく（初めて開いた直後にオフラインになっても出るように）
async function cacheIcons() {
  if (!('caches' in window) || !navigator.onLine) return;
  try {
    const cache = await caches.open(ICON_CACHE);
    const urls = state.apps.map((a) => a.icon).filter(Boolean);
    for (const req of await cache.keys()) {
      if (!urls.includes(req.url)) await cache.delete(req); // 一覧から消えたアイコン
    }
    for (const url of urls) {
      if (await cache.match(url)) continue;
      try {
        const res = await fetch(url);
        if (res.ok) await cache.put(url, res);
      } catch (_) { /* 取れなかったものは次の機会に */ }
    }
  } catch (_) { /* 保存できない環境 */ }
}

// オフラインかどうかと、オフラインで開けるアプリを調べる。
// 各アプリは同じドメインにあるので、アプリ自身が保存した画面（サービスワーカーの保存）が見える。
async function checkOffline() {
  state.offline = !navigator.onLine;
  const unavailable = new Set();
  if (state.offline) {
    for (const app of state.apps) {
      let hit = null;
      try {
        hit = await caches.match(app.url, { ignoreSearch: true })
          || await caches.match(`${app.url}index.html`, { ignoreSearch: true });
      } catch (_) { /* caches が使えない環境 */ }
      if (!hit) unavailable.add(app.repo);
    }
  }
  state.unavailable = unavailable;
  $('offline-badge').hidden = !state.offline;
  render();
}

let toastTimer = 0;
function showToast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4000);
}

async function loadApps() {
  try {
    const res = await fetch('apps.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    state.apps = data.apps || [];
    state.basePins = Array.isArray(data.pinned) ? data.pinned : [];
    $('count').textContent = `${state.apps.length} 個のアプリ`;
    await checkOffline();
    cacheIcons();
    return true;
  } catch (err) {
    if (state.apps.length) return false; // 前に読めた一覧はそのまま出しておく
    $('count').textContent = '';
    const msg = $('message');
    msg.textContent = 'アプリの一覧を読み込めませんでした。通信できる所で開き直してください。';
    msg.hidden = false;
    return false;
  }
}

// 更新ボタン: PPP の新しい版があれば開き直し、なければ一覧だけ読み直す
let refreshing = false;
async function refresh() {
  if (refreshing) return;
  if (!navigator.onLine) {
    showToast('オフラインなので更新できません。通信できる所で押してください。');
    return;
  }
  refreshing = true;
  const btn = $('refresh');
  btn.classList.add('spinning');
  btn.disabled = true;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update().catch(() => {});
    }
    const res = await fetch('version.json', { cache: 'no-cache' });
    const data = res.ok ? await res.json() : null;
    if (data && data.version && data.version !== APP_VERSION) {
      location.reload();
      return;
    }
    const before = state.apps.length;
    if (!(await loadApps())) throw new Error('apps.json');
    const diff = state.apps.length - before;
    showToast(diff > 0 ? `一覧を更新しました（${diff} 個増えました）` : '一覧を更新しました（最新です）');
  } catch (_) {
    showToast('更新できませんでした。少しあとでもう一度押してください。');
  } finally {
    refreshing = false;
    btn.classList.remove('spinning');
    btn.disabled = false;
  }
}

// 長押し（PC では右クリック）で、固定する・やめるの画面を出す
let suppressClick = false;
let menuRepo = '';

function openPinMenu(repo) {
  const app = state.apps.find((a) => a.repo === repo);
  const dlg = $('pin-menu');
  if (!app || dlg.open) return;
  menuRepo = repo;
  const pinned = pinnedRepos().includes(repo);
  $('pin-menu-app').innerHTML = `${appIcon(app)}<span class="pin-menu-name">${esc(app.name)}</span>`;
  $('pin-toggle').innerHTML = `${icon('star')}<span>${pinned ? '固定をやめる' : '上に固定'}</span>`;
  $('pin-toggle').classList.toggle('on', pinned);
  dlg.showModal();
}

function setupPinMenu() {
  const box = $('apps');
  const dlg = $('pin-menu');
  let timer = 0;
  let start = null;
  const cancel = () => { clearTimeout(timer); timer = 0; start = null; };

  box.addEventListener('pointerdown', (e) => {
    suppressClick = false;
    const a = e.target.closest('a[data-repo]');
    if (!a || e.pointerType === 'mouse') return;
    start = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      timer = 0;
      suppressClick = true; // 指を離したときに開かないように
      openPinMenu(a.dataset.repo);
    }, LONG_PRESS_MS);
  });
  box.addEventListener('pointermove', (e) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancel();
  });
  ['pointerup', 'pointercancel'].forEach((t) => box.addEventListener(t, cancel));
  window.addEventListener('scroll', cancel, { passive: true });

  box.addEventListener('contextmenu', (e) => {
    const a = e.target.closest('a[data-repo]');
    if (!a) return;
    e.preventDefault();
    cancel();
    if (e.pointerType && e.pointerType !== 'mouse') suppressClick = true;
    openPinMenu(a.dataset.repo);
  });

  $('pin-toggle').addEventListener('click', () => {
    const now = togglePin(menuRepo);
    dlg.close();
    const app = state.apps.find((a) => a.repo === menuRepo);
    const name = app ? app.name : 'アプリ';
    showToast(now ? `${name}を上に固定しました` : `${name}の固定をやめました`);
  });
  $('pin-cancel').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // 外側を押したら閉じる
}

function init() {
  state.localPins = loadPins();
  fillIcons();
  $('app-version').textContent = `v${APP_VERSION}`;
  VersionHistory.attach($('app-version'), `version.json?v=${APP_VERSION}`);
  state.view = loadView();
  document.querySelectorAll('.view-switch button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.view === state.view));
    b.addEventListener('click', () => setView(b.dataset.view));
  });

  state.sort = loadSort();
  document.querySelectorAll('.sort-switch button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.sort === state.sort));
    b.addEventListener('click', () => setSort(b.dataset.sort));
  });

  const input = $('search');
  input.addEventListener('input', () => { state.query = input.value; render(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
  $('search-clear').addEventListener('click', () => { input.value = ''; state.query = ''; render(); input.focus(); });

  $('refresh').addEventListener('click', refresh);

  // オフラインで開けないアプリは、押しても移らずに理由を出す
  $('apps').addEventListener('click', (e) => {
    if (suppressClick) { suppressClick = false; e.preventDefault(); return; }
    const a = e.target.closest('a[data-unavailable]');
    if (!a) return;
    e.preventDefault();
    const app = state.apps.find((x) => x.repo === a.dataset.repo);
    showToast(`${app ? app.name : 'このアプリ'}は、オフラインでは開けません（オフラインに対応していないか、まだこの端末で開いたことがありません）。通信できる所で開いてください。`);
  });
  setupPinMenu();
  window.addEventListener('online', () => { checkOffline(); cacheIcons(); });
  window.addEventListener('offline', checkOffline);

  loadApps();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

init();
