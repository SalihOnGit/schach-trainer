// Partieliste: Datum, Gegner, Farbe, Ergebnis, Rating, grobe Fehler, "Sieg durch Gegnerfehler".
import { h, fmtDate, RESULT_TEXT, colorDot, emptyState, setChildren } from '../ui/dom.js';
import { getSettings, getGames, getSummaries } from '../data/repo.js';
import { annotateTilt } from '../analysis/stats.js';
import { on, emit } from '../app.js';

const FILTERS = [
  { id: 'all', label: 'Alle' },
  { id: 'win', label: 'Siege' },
  { id: 'loss', label: 'Niederlagen' },
  { id: 'draw', label: 'Remis' },
  { id: 'lucky', label: 'Glückssiege' },
  { id: 'blunder', label: 'Mit groben Fehlern' },
];
let currentFilter = 'all';
const TC = { rapid: 'Schnellschach', blitz: 'Blitz', bullet: 'Bullet', daily: 'Fernschach' };

export async function render(root) {
  const draw = async () => {
    const s = await getSettings();
    const games = await getGames({ timeClasses: s.timeClasses });
    const sums = await getSummaries();
    const tilt = new Map(annotateTilt([...games].reverse()).map((a) => [a.game.id, a]));
    const list = h('div.game-list');
    const fill = () => {
      const shown = games.filter((g) => {
        const sm = sums[g.id];
        if (currentFilter === 'all') return true;
        if (currentFilter === 'lucky') return sm && sm.luckyWin;
        if (currentFilter === 'blunder') return sm && sm.blunders > 0;
        return g.result === currentFilter;
      });
      setChildren(list, ...(shown.length ? shown.map((g) => row(g, sums[g.id], tilt.get(g.id))) : [h('p.muted.pad', 'Keine Partien für diesen Filter.')]));
    };
    const chips = h('div.chips.scroll', FILTERS.map((f) => h(`button.chip${f.id === currentFilter ? '.active' : ''}`, {
      onclick: (e) => { currentFilter = f.id; chips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === e.currentTarget)); fill(); },
    }, f.label)));
    fill();
    setChildren(root, 
      h('div.page-head', h('h2', 'Partien'), h('span.muted', `${games.length} Partien (${s.timeClasses.map((t) => TC[t] || t).join(', ')})`)),
      games.length ? chips : null,
      games.length ? list : emptyState('Keine Partien', 'Lade deine Partien über Aktualisieren oder füge eine PGN ein.',
        h('button.btn', { onclick: () => emit('request-refresh') }, 'Aktualisieren'), h('a.btn.ghost', { href: '#/einstellungen' }, 'PGN einfügen')),
    );
  };
  await draw();
  const offs = [on('games-changed', draw), on('analysis-changed', draw)];
  return () => offs.forEach((f) => f());
}

function row(g, sm, tilt) {
  const delta = tilt && tilt.delta != null ? tilt.delta : null;
  return h('a.game-row', { href: `#/partie/${encodeURIComponent(g.id)}` },
    h(`div.result-bar.${g.result}`),
    h('div.game-main',
      h('div.game-top',
        colorDot(g.myColor),
        h('span.opp', g.opp.name),
        h('span.muted.small', g.opp.rating ? ` (${g.opp.rating})` : ''),
      ),
      h('div.game-sub.muted.small',
        fmtDate(g.endTime, true), ' · ', g.timeControl ? g.timeControl.replace('+', ' + ') : g.timeClass,
        tilt && tilt.tilt ? h('span.tag.warn', 'Tilt') : null),
      h('div.game-tags',
        sm ? (sm.blunders ? h('span.tag.bad', `${sm.blunders} grobe${sm.blunders === 1 ? 'r' : ''} Fehler`) : h('span.tag.good', 'keine groben Fehler')) : h('span.tag', 'nicht analysiert'),
        sm && sm.luckyWin ? h('span.tag.lucky', 'Sieg durch Gegnerfehler') : null,
        sm && sm.accuracy != null ? h('span.tag', `Genauigkeit ${Math.round(sm.accuracy)} %`) : null,
        sm && sm.goodTotal ? h('span.tag.good', `★ ${sm.goodTotal} stark`) : null,
      )),
    h('div.game-right',
      h(`div.result.${g.result}`, RESULT_TEXT[g.result]),
      h('div.small', g.me.rating ? String(g.me.rating) : ''),
      delta != null ? h(`div.small.${delta >= 0 ? 'pos' : 'neg'}`, `${delta >= 0 ? '+' : '−'}${Math.abs(delta)}`) : null),
  );
}
