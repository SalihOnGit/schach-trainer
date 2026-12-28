import './styles/app.css';
import { h, clear, toast } from './ui/dom.js';
import { emit, on, navigate } from './app.js';
import { queue } from './engine/queue.js';
import { refreshGames } from './data/sync.js';
import { getSettings, getGames } from './data/repo.js';
import { db, requestPersistence } from './data/db.js';
import { todayStatus } from './analysis/stats.js';
import * as dashboard from './views/dashboard.js';
import * as games from './views/games.js';
import * as game from './views/game.js';
import * as puzzles from './views/puzzles.js';
import * as rules from './views/rules.js';
import * as settings from './views/settings.js';
import * as plan from './views/plan.js';
import * as endgame from './views/endgame.js';

const routes = [
  { re: /^#?\/?$/, view: dashboard, tab: 'home' },
  { re: /^#\/partien$/, view: games, tab: 'games' },
  { re: /^#\/partie\/([^/]+)$/, view: game, tab: 'games' },
  { re: /^#\/puzzles$/, view: puzzles, tab: 'puzzles' },
  { re: /^#\/regeln$/, view: rules, tab: 'rules' },
  { re: /^#\/plan$/, view: plan, tab: 'rules' },
  { re: /^#\/endspiel$/, view: endgame, tab: 'puzzles' },
  { re: /^#\/einstellungen$/, view: settings, tab: 'settings' },
];

const app = document.getElementById('app');
const viewEl = h('main.view');
const progressEl = h('div.progress', { hidden: true });
const bannerEl = h('div.global-banner', { hidden: true });
const refreshBtn = h('button.icon-btn', { title: 'Aktualisieren', 'aria-label': 'Aktualisieren', onclick: () => doRefresh(true) }, '↻');

const tabs = [
  { id: 'home', label: 'Übersicht', icon: '◎', hash: '#/' },
  { id: 'games', label: 'Partien', icon: '☰', hash: '#/partien' },
  { id: 'puzzles', label: 'Puzzles', icon: '♞', hash: '#/puzzles' },
  { id: 'rules', label: 'Regeln', icon: '✓', hash: '#/regeln' },
  { id: 'settings', label: 'Mehr', icon: '⚙', hash: '#/einstellungen' },
];
const tabBar = h('nav.tabbar', tabs.map((t) => h('a.tab', { href: t.hash, 'data-tab': t.id }, h('span.tab-icon', t.icon), h('span.tab-label', t.label))));

app.append(
  h('header.topbar',
    h('a.brand', { href: '#/' }, h('span.brand-icon', '♔'), 'Schach-Trainer'),
    h('div.top-actions', refreshBtn, h('a.btn.small.ghost', { href: '#/regeln' }, 'Regeln'))),
  progressEl, bannerEl, viewEl, tabBar,
);

let cleanup = null;
async function route() {
  const hash = location.hash || '#/';
  const r = routes.find((x) => x.re.test(hash)) || routes[0];
  const params = (hash.match(r.re) || []).slice(1).map(decodeURIComponent);
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  clear(viewEl);
  viewEl.appendChild(h('div.loading', h('div.spinner'), 'Lädt ...'));
  window.scrollTo(0, 0);
  for (const a of tabBar.querySelectorAll('.tab')) a.classList.toggle('active', a.dataset.tab === r.tab);
  try {
    cleanup = await r.view.render(viewEl, ...params);
  } catch (e) {
    console.error(e);
    viewEl.appendChild(h('div.card.error', h('h3', 'Fehler'), h('p', e.message || String(e))));
  }
}
window.addEventListener('hashchange', route);

// ----- Analyse-Fortschritt -----
queue.addEventListener('progress', (e) => renderProgress(e.detail));
queue.addEventListener('analyzed', (e) => emit('analysis-changed', e.detail));
function renderProgress(st) {
  clear(progressEl);
  if ((!st.running || !st.label) && !st.error) { progressEl.hidden = true; return; }
  progressEl.hidden = false;
  if (st.error) {
    progressEl.append(h('div.progress-text', `Analysefehler: ${st.error}`), h('button.btn.small', { onclick: () => queue.start() }, 'Erneut'));
    return;
  }
  const frac = st.plies ? st.ply / st.plies : 0;
  const total = Math.max(st.total, 1);
  progressEl.append(
    h('div.progress-text', `Analyse ${Math.min(st.done + 1, total)}/${total}: ${st.label || '...'} · Zug ${Math.ceil(st.ply / 2)}/${Math.ceil(st.plies / 2)}`),
    h('button.btn.small.ghost', { onclick: () => queue.stop() }, 'Pause'),
    h('div.progress-bar', h('div.progress-fill', { style: { width: `${Math.round(((st.done + frac) / total) * 100)}%` } })),
  );
}

// ----- Globale Warnung (Tilt) -----
async function renderGlobalBanner() {
  const all = await getGames();
  const st = todayStatus(all);
  const crit = st.banners.find((b) => b.level === 'critical') || st.banners.find((b) => b.level === 'serious');
  clear(bannerEl);
  bannerEl.hidden = !crit || (location.hash || '#/') === '#/';
  if (crit) bannerEl.append(h('strong', crit.title), ' ', crit.text);
}
on('games-changed', renderGlobalBanner);
window.addEventListener('hashchange', renderGlobalBanner);

// ----- Aktualisieren -----
async function doRefresh(manual) {
  refreshBtn.classList.add('spin');
  refreshBtn.disabled = true;
  try {
    const res = await refreshGames((msg) => manual && (refreshBtn.title = msg));
    if (manual || res.added) toast(res.added ? `${res.added} neue Partie${res.added === 1 ? '' : 'n'} geladen` : 'Keine neuen Partien');
    emit('games-changed', res);
    const s = await getSettings();
    if (s.autoAnalyze) queue.start();
  } catch (e) {
    if (manual) toast(`Laden fehlgeschlagen: ${e.message}. Unter Mehr › Verbindung testen.`, 6000);
    console.warn(e);
  } finally {
    refreshBtn.classList.remove('spin');
    refreshBtn.disabled = false;
    refreshBtn.title = 'Aktualisieren';
  }
}
on('request-refresh', () => doRefresh(true));

// ----- Start -----
(async () => {
  requestPersistence();
  await route();
  renderGlobalBanner();
  const s = await getSettings();
  const last = await db.getMeta('lastRefresh', 0);
  if (s.autoRefresh && Date.now() - last > 5 * 60 * 1000) doRefresh(false);
  else if (s.autoAnalyze) queue.start();
})();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
}

export { navigate };
