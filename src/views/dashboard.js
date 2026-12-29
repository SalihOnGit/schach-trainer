// Übersicht: Heute-Status, Kennzahlen, Rating-Verlauf, Fehler in 10er-Blöcken, Rückblick, Bedenkzeit, Tilt.
import { h, fmtDate, RESULT_TEXT, emptyState, setChildren } from '../ui/dom.js';
import { lineChart } from '../ui/charts.js';
import { getSettings, getGames, getSummaries } from '../data/repo.js';
import { todayStatus, annotateTilt, tiltStats, errorBlocks, trend, tenGameReview, timeStats, playDayStats, timeControlStats } from '../analysis/stats.js';
import { GROUPS, GROUP_ORDER, CATEGORIES } from '../analysis/categories.js';
import { on, emit } from '../app.js';
import { queue } from '../engine/queue.js';
import { PLANS, PLAN_ORDER } from '../analysis/repertoire.js';

const TC_LABEL = { rapid: 'Schnellschach', blitz: 'Blitz', bullet: 'Bullet', daily: 'Fernschach' };
const num = (v, d = 1) => (v == null ? '–' : v.toFixed(d).replace('.', ','));

export async function render(root) {
  const draw = async () => {
    const s = await getSettings();
    const all = await getGames();
    const filtered = all.filter((g) => s.timeClasses.includes(g.timeClass));
    const summaries = await getSummaries();
    const asc = [...filtered].reverse();
    const items = asc.filter((g) => summaries[g.id]).map((g) => ({ game: g, summary: summaries[g.id] }));
    setChildren(root, ...build({ s, all, filtered, asc, items }));
  };
  await draw();
  const offs = [on('games-changed', draw), on('analysis-changed', draw)];
  return () => offs.forEach((f) => f());
}

function build({ s, all, filtered, asc, items }) {
  const out = [];
  out.push(todayCard(all, s.dailyLimit));
  if (!all.length) {
    out.push(emptyState('Noch keine Partien', `Tippe auf Aktualisieren, um die Partien von ${s.username} zu laden. Alternativ kannst du unter Mehr eine PGN einfügen.`,
      h('button.btn', { onclick: () => emit('request-refresh') }, 'Partien laden'),
      h('a.btn.ghost', { href: '#/einstellungen' }, 'PGN einfügen')));
    return out;
  }
  out.push(analysisCard(filtered.length, items.length));
  if (items.length) out.push(kpiCard(items));
  if (items.length) out.push(strengthsCard(items));
  out.push(ratingCard(asc, s));
  if (items.length) {
    const blocks = errorBlocks(items);
    out.push(reviewCard(blocks, items.length));
    out.push(blocksCard(blocks));
    out.push(timeCard(items));
    out.push(repertoireCard(items));
  }
  out.push(playDaysCard(asc, s.dailyLimit));
  out.push(tiltCard(asc));
  return out;
}

function todayCard(all, limit) {
  const st = todayStatus(all, limit);
  const now = new Date();
  const over = limit > 0 && st.count >= limit;
  return h('section.card.today',
    h('div.today-head',
      h('div',
        h('div.kicker', now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })),
        h('h2', 'Heute')),
      h(`div.today-count${over ? '.over' : ''}`, h('span.big', String(st.count)), h('span', limit ? ` / ${limit} Partien` : ` ${st.count === 1 ? 'Partie' : 'Partien'}`))),
    st.banners.map((b) => h(`div.banner.${b.level}`, h('span.banner-icon', b.level === 'critical' ? '⛔' : '⚠'), h('div', h('strong', b.title), h('div', b.text)))),
    !st.banners.length ? h('p.muted', st.count ? `Bisher ${st.count === 1 ? 'eine Partie' : `${st.count} Partien`} heute. Alles im grünen Bereich.` : 'Noch keine Partie heute. Vor dem Spielen kurz die Regeln lesen.') : null,
    h('a.btn.block', { href: '#/regeln' }, 'Regeln vor dem Spielen'),
  );
}

function analysisCard(total, analyzed) {
  const st = queue.state;
  const missing = total - analyzed;
  return h('section.card.compact',
    h('div.row.space',
      h('div', h('strong', `${analyzed} von ${total} Partien analysiert`),
        h('div.muted.small', missing ? (st.running ? 'Analyse läuft im Hintergrund.' : 'Analyse pausiert.') : 'Alles analysiert.')),
      missing ? (st.running
        ? h('button.btn.small.ghost', { onclick: () => queue.stop() }, 'Pause')
        : h('button.btn.small', { onclick: () => queue.start() }, 'Analysieren')) : null),
  );
}

function kpiCard(items) {
  const last = items.slice(-10);
  const avg = (arr, f) => arr.reduce((a, x) => a + f(x.summary), 0) / arr.length;
  const hungLast = avg(last, (x) => x.hung);
  const hungAll = avg(items, (x) => x.hung);
  const good = hungLast < 1;
  return h('section.card',
    h('h3', 'Hauptziel: unter 1 hingestellte Figur pro Partie'),
    h('div.kpis',
      h(`div.kpi.hero${good ? '.good' : '.bad'}`,
        h('div.kpi-value', num(hungLast)),
        h('div.kpi-label', `hingestellt pro Partie (letzte ${last.length})`),
        h('div.kpi-status', good ? '✓ Ziel erreicht' : '✗ Ziel noch nicht erreicht')),
      h('div.kpi', h('div.kpi-value', num(hungAll)), h('div.kpi-label', 'hingestellt pro Partie (alle)')),
      h('div.kpi', h('div.kpi-value', num(avg(last, (x) => x.errors))), h('div.kpi-label', 'Fehler pro Partie (letzte 10)')),
      h('div.kpi', h('div.kpi-value', num(avg(last, (x) => x.blunders))), h('div.kpi-label', 'grobe Fehler pro Partie (letzte 10)')),
      accuracyKpi(last)),
    h('p.muted.small', 'Hingestellt zählt Fehler aus Frage 1 und Frage 3, bei denen du Material verlierst.'),
  );
}

/** Was du schon gut machst: letzte 10 Partien im Vergleich zu den 10 davor. */
function strengthsCard(items) {
  const withGood = items.filter((i) => i.summary.goodCounts);
  if (!withGood.length) return null;
  const last = withGood.slice(-10);
  const before = withGood.slice(-20, -10);
  const metric = (arr) => {
    if (!arr.length) return null;
    const sum = (f) => arr.reduce((a, x) => a + (f(x.summary) || 0), 0);
    const seen = sum((s) => s.threatsSeen), missed = sum((s) => s.threatsMissed);
    const critN = sum((s) => s.critN), critSlow = sum((s) => s.critSlow);
    const shares = arr.map((x) => x.summary.bestShare).filter((v) => v != null);
    return {
      threatRate: seen + missed ? seen / (seen + missed) : null, seen, missed,
      punish: (sum((s) => s.goodCounts.bestraft) + sum((s) => s.goodCounts.taktik) + sum((s) => s.goodCounts.grossartig)) / arr.length,
      rule8: critN ? critSlow / critN : null,
      best: shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : null,
    };
  };
  const a = metric(last), b = metric(before);
  const pct = (v) => (v == null ? '–' : `${Math.round(v * 100)} %`);
  const trend = (k) => {
    if (!b || a[k] == null || b[k] == null) return null;
    const d = a[k] - b[k];
    if (Math.abs(d) < (k === 'punish' ? 0.2 : 0.03)) return h('span.muted.small', ' gleich');
    return h(`span.small.${d > 0 ? 'good-text' : 'bad-text'}`, d > 0 ? ' ↑ besser' : ' ↓ schlechter');
  };
  return h('section.card',
    h('h3', 'Deine Stärken'),
    h('p.muted.small', `Letzte ${last.length} Partien${b ? ', verglichen mit den 10 davor' : ''}.`),
    h('div.kpis',
      h('div.kpi', h('div.kpi-value', pct(a.threatRate)), h('div.kpi-label', 'Drohungen erkannt (', String(a.seen), ' gesehen, ', String(a.missed), ' übersehen)', trend('threatRate'))),
      h('div.kpi', h('div.kpi-value', a.punish.toFixed(1).replace('.', ',')), h('div.kpi-label', 'Taktiken und bestrafte Fehler pro Partie', trend('punish'))),
      h('div.kpi', h('div.kpi-value', pct(a.rule8)), h('div.kpi-label', 'kritische Züge mit mindestens 20 Sekunden (Regel 8)', trend('rule8'))),
      h('div.kpi', h('div.kpi-value', pct(a.best)), h('div.kpi-label', 'deiner Züge Bester Zug oder Ausgezeichnet', trend('best')))),
    h('p.muted.small', 'In jeder Partie zeigt dir „Stark gespielt“ die Züge, die du richtig gut gemacht hast.'));
}

function accuracyKpi(last) {
  const xs = last.map((i) => i.summary.accuracy).filter((v) => v != null);
  if (!xs.length) return null;
  return h('div.kpi', h('div.kpi-value', `${Math.round(xs.reduce((a, b) => a + b, 0) / xs.length)} %`), h('div.kpi-label', `Genauigkeit (letzte ${xs.length})`));
}

function ratingCard(asc, s) {
  const card = h('section.card', h('h3', 'Rating-Verlauf'));
  const classes = s.timeClasses.filter((tc) => asc.some((g) => g.timeClass === tc));
  let current = classes[0];
  const chartHolder = h('div');
  const drawChart = () => {
    const pts = asc.filter((g) => g.timeClass === current && g.me.rating).map((g) => ({
      y: g.me.rating, label: fmtDate(g.endTime), sub: `${RESULT_TEXT[g.result]} gegen ${g.opp.name}`,
    }));
    const lastR = pts.length ? pts[pts.length - 1].y : null;
    setChildren(chartHolder, 
      pts.length ? h('div.row.space', h('span.muted', TC_LABEL[current] || current), h('strong.big-num', String(lastR))) : null,
      pts.length > 1 ? lineChart({ points: pts, area: true }) : h('p.muted', 'Zu wenige Partien für eine Kurve.'),
    );
  };
  if (classes.length > 1) {
    card.appendChild(h('div.chips', classes.map((tc) => h(`button.chip${tc === current ? '.active' : ''}`, {
      onclick: (e) => { current = tc; card.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === e.currentTarget)); drawChart(); },
    }, TC_LABEL[tc] || tc))));
  }
  card.appendChild(chartHolder);
  if (classes.length) drawChart(); else chartHolder.appendChild(h('p.muted', 'Keine Partien im gewählten Filter.'));
  return card;
}

function reviewCard(blocks, n) {
  const r = tenGameReview(blocks);
  const card = h('section.card.review', h('h3', 'Rückblick alle 10 Partien'));
  if (!r) {
    card.appendChild(h('p.muted', `Der erste Rückblick kommt nach 10 analysierten Partien (bisher ${n}).`));
    return card;
  }
  card.append(
    h('p.muted.small', `Block ${r.block.index + 1}: Partien ${r.block.from} bis ${r.block.to} (${fmtDate(r.block.start)} bis ${fmtDate(r.block.end)})`),
    h('ol.top3', r.top.map((t) => h('li', h('span.dot', { style: { background: GROUPS[t.group].color } }), h('span', t.label), h('strong', `${t.n}×`)))),
    r.focus ? h('div.focus', h('div.kicker', 'Fokus für die nächsten 10 Partien'), h('strong', r.focus.title), h('p', r.focus.text)) : null,
  );
  return card;
}

function blocksCard(blocks) {
  const shown = blocks.slice(-4);
  const card = h('section.card', h('h3', 'Fehler pro Kategorie'), h('p.muted.small', 'Durchschnitt pro Partie, in Blöcken zu je 10 Partien. Trend vergleicht die letzten zwei vollen Blöcke.'));
  const maxV = Math.max(0.01, ...shown.filter((b) => b.complete || shown.length === 1).flatMap((b) => GROUP_ORDER.map((g) => (b.groups[g] || 0) / b.n)));
  const table = h('table.blocks',
    h('thead', h('tr', h('th', 'Kategorie'), shown.map((b) => h('th', { title: `Partien ${b.from} bis ${b.to}` }, `B${b.index + 1}${b.complete ? '' : '*'}`)), h('th', 'Trend'))),
    h('tbody', GROUP_ORDER.map((g) => {
      const t = trend(blocks, g);
      return h('tr',
        h('th', h('span.dot', { style: { background: GROUPS[g].color } }), GROUPS[g].short),
        shown.map((b) => {
          const v = (b.groups[g] || 0) / b.n;
          const a = b.complete ? 0.08 + 0.5 * Math.min(1, v / maxV) : 0.04;
          return h(`td${b.complete ? '' : '.partial'}`, { style: { background: `rgba(51,140,237,${a.toFixed(2)})` } }, num(v));
        }),
        h('td', trendBadge(t)));
    })),
  );
  card.append(h('div.table-scroll', table));
  const open = shown.find((b) => !b.complete);
  if (open) card.appendChild(h('p.muted.small', `* Block noch nicht voll (${open.n} von 10 Partien), Werte schwanken noch stark.`));
  // Unterkategorien gesamt
  const totals = {};
  for (const b of blocks) for (const [t, n] of Object.entries(b.tags)) totals[t] = (totals[t] || 0) + n;
  const sub = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  if (sub.length) {
    card.appendChild(h('details',
      h('summary', 'Unterkategorien (gesamt)'),
      h('ul.subcats', sub.map(([t, n]) => h('li', h('span.dot', { style: { background: GROUPS[CATEGORIES[t].group].color } }), CATEGORIES[t].label, h('strong', String(n)))))));
  }
  return card;
}

function trendBadge(t) {
  if (!t) return h('span.muted', '·');
  if (t.dir === 'besser') return h('span.trend.good', { title: 'weniger Fehler' }, '↓ besser');
  if (t.dir === 'schlechter') return h('span.trend.bad', { title: 'mehr Fehler' }, '↑ mehr');
  return h('span.trend', '→ gleich');
}

function timeCard(items) {
  const t = timeStats(items.map((i) => i.summary));
  const warn = t.crit != null && t.calm != null && t.crit < t.calm;
  return h('section.card',
    h('h3', 'Bedenkzeit'),
    h('div.kpis',
      h('div.kpi', h('div.kpi-value', t.crit == null ? '–' : `${Math.round(t.crit)} s`), h('div.kpi-label', 'kritische Züge')),
      h('div.kpi', h('div.kpi-value', t.calm == null ? '–' : `${Math.round(t.calm)} s`), h('div.kpi-label', 'ruhige Züge')),
      h('div.kpi', h('div.kpi-value', t.fastShare == null ? '–' : `${Math.round(t.fastShare * 100)} %`), h('div.kpi-label', 'kritische Züge unter 20 s'))),
    h('p.muted.small', warn
      ? 'In kritischen Momenten ziehst du schneller als in ruhigen. Genau umgekehrt wäre richtig (Regel 8).'
      : 'Kritisch = du stehst im Schach, kannst etwas schlagen oder eine Figur von dir wird angegriffen.'),
  );
}

function repertoireCard(items) {
  const harmful = items.filter((i) => i.summary.repertoireDeviation);
  const rows = PLAN_ORDER.map((id) => {
    const xs = items.filter((i) => i.summary.opening && i.summary.opening.planId === id);
    if (!xs.length) return null;
    const pts = xs.reduce((s, i) => s + (i.game.result === 'win' ? 1 : i.game.result === 'draw' ? 0.5 : 0), 0);
    const ev = xs.map((i) => i.summary.opening.evalAt10).filter((v) => v != null);
    const avg = ev.length ? ev.reduce((a, b) => a + b, 0) / ev.length : null;
    return h('tr',
      h('td', PLANS[id].title),
      h('td.num', String(xs.length)),
      h('td.num', `${Math.round((100 * pts) / xs.length)} %`),
      h(`td.num${avg != null && avg < -0.5 ? '.bad-text' : avg != null && avg > 0.5 ? '.good-text' : ''}`, avg == null ? '–' : `${avg > 0 ? '+' : avg < 0 ? '−' : ''}${num(Math.abs(avg))}`));
  }).filter(Boolean);
  return h('section.card.compact',
    h('h3', 'Eröffnungen'),
    h('p', harmful.length
      ? `In ${harmful.length} von ${items.length} Partien hat dich eine Abweichung vom Plan Bewertung gekostet (Verlust ab 0,5, obwohl ein Planzug am besten war).`
      : `In ${items.length} Partien hat dich keine Abweichung vom Plan etwas gekostet.`),
    rows.length ? h('table.openings',
      h('thead', h('tr', h('th', 'Eröffnung'), h('th.num', 'Partien'), h('th.num', 'Punkte'), h('th.num', 'Nach Zug 10'))),
      h('tbody', rows)) : null,
    h('p.muted.small', 'Nach Zug 10 = durchschnittliche Bewertung aus deiner Sicht. Plus heißt: Die Eröffnung lief gut, verloren wird später.'),
  );
}

function playDaysCard(all, limit) {
  // Nur die letzten 60 Tage: alte Phasen (z. B. ein neues Konto mit vorläufigem Rating) verzerren sonst
  const lastT = all.length ? all[all.length - 1].endTime : 0;
  const asc = all.filter((g) => g.endTime >= lastT - 60 * 86400000);
  const signed = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`;
  const tcs = new Set(asc.map((g) => g.timeClass));
  const rows = [];
  let ds = null;
  if (limit) {
    // Ratings pro Zeitklasse getrennt rechnen und dann addieren
    for (const tc of tcs) {
      const x = playDayStats(asc.filter((g) => g.timeClass === tc), limit);
      if (!ds) ds = x;
      else for (const k of ['many', 'few']) for (const f of ['days', 'games', 'delta']) ds[k][f] += x[k][f];
    }
  }
  const tcRows = timeControlStats(asc).filter((x) => x.n >= 3);
  if (ds && ds.many.days && ds.few.days) {
    rows.push(h('div.kpis',
      h(`div.kpi${ds.many.delta < 0 ? '.bad' : ''}`, h('div.kpi-value', signed(ds.many.delta)), h('div.kpi-label', `Rating an ${ds.many.days} Tagen mit mehr als ${limit} Partien (${ds.many.games} Partien)`)),
      h(`div.kpi${ds.few.delta > 0 ? '.good' : ''}`, h('div.kpi-value', signed(ds.few.delta)), h('div.kpi-label', `Rating an ${ds.few.days} Tagen mit höchstens ${limit} Partien (${ds.few.games} Partien)`))));
  }
  if (tcRows.length > 1) {
    rows.push(h('table.openings',
      h('thead', h('tr', h('th', 'Bedenkzeit'), h('th.num', 'Partien'), h('th.num', 'Punkte'), h('th.num', 'Zeit verloren'))),
      h('tbody', tcRows.map((x) => h('tr',
        h('td', x.tc.replace('+', ' + ').replace(/^(\d+)$/, '$1 + 0').replace(/^(\d+)/, (m) => `${Math.round(+m / 60)} min`)),
        h('td.num', String(x.n)),
        h('td.num', `${Math.round((100 * x.points) / x.n)} %`),
        h('td.num', String(x.timeouts)))))));
  }
  if (!rows.length) return null;
  return h('section.card.compact', h('h3', 'Spieltage und Bedenkzeit'), h('p.muted.small', 'Letzte 60 Tage'), ...rows,
    h('p.muted.small', 'Viele Partien an einem Tag und kurze Bedenkzeit kosten bei den meisten Spielern Punkte. Hier siehst du, wie es bei dir ist.'));
}

function tiltCard(asc) {
  const ann = annotateTilt(asc);
  const t = tiltStats(ann);
  const fmt = (v, d = 1) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d).replace('.', ',')}`);
  return h('section.card',
    h('h3', 'Tilt-Phasen'),
    h('div.kpis',
      h(`div.kpi${t.tilt.avg != null && t.tilt.avg < 0 ? '.bad' : ''}`, h('div.kpi-value', fmt(t.tilt.avg)), h('div.kpi-label', `Rating pro Partie im Tilt (${t.tilt.n} Partien, gesamt ${fmt(t.tilt.sum, 0)})`)),
      h('div.kpi', h('div.kpi-value', fmt(t.normal.avg)), h('div.kpi-label', `Rating pro Partie normal (${t.normal.n} Partien, gesamt ${fmt(t.normal.sum, 0)})`))),
    h('p.muted.small', 'Tilt = gespielt nach 2 Niederlagen in Folge am selben Tag oder nach 23 Uhr.'),
  );
}
