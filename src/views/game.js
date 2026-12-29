// Partie-Analyse: Urteil, Bewertungskurve, Repertoire, entscheidende Momente, kritische Züge, Durchklicken.
import { Chess } from 'chess.js';
import { h, fmtDate, RESULT_TEXT, colorDot, setChildren } from '../ui/dom.js';
import { createBoard } from '../ui/board.js';
import { evalChart } from '../ui/charts.js';
import { getGame, getAnalysis, deleteGame } from '../data/repo.js';
import { parseGame } from '../data/pgn.js';
import { GROUPS, CATEGORIES } from '../analysis/categories.js';
import { germanMove, germanUci, moveNumberLabel, fmtPawns } from '../analysis/notation.js';
import { reasonText } from '../analysis/report.js';
import { FAST_SECONDS } from '../analysis/timing.js';
import { queue } from '../engine/queue.js';
import { MOVE_CLASSES, CLASS_ORDER } from '../analysis/review.js';
import { PLAN_STEPS } from './plan.js';
import { GOOD_KINDS, GOOD_ORDER } from '../analysis/goodMoves.js';
import { on, navigate } from '../app.js';

export async function render(root, id) {
  const boards = [];
  let offs = [];
  const draw = async () => {
    boards.splice(0).forEach((b) => b.destroy());
    const game = await getGame(id);
    if (!game) { setChildren(root, h('div.card', h('p', 'Partie nicht gefunden.'), h('a.btn', { href: '#/partien' }, 'Zur Liste'))); return; }
    const analysis = await getAnalysis(id);
    const rep = analysis && analysis.report;
    const replay = replaySection(game, rep, boards);
    const parts = [headerCard(game)];
    if (!rep) parts.push(pendingCard(game));
    else {
      parts.push(verdictCard(rep));
      if (rep.highlights) parts.push(goodSection(rep, game, boards, replay));
      if (rep.summary.accuracy != null) parts.push(reviewCard(rep, game, replay));
      parts.push(evalCard(rep, replay));
      if (rep.repertoire) parts.push(repertoireCard(rep.repertoire, replay));
      parts.push(momentsSection(rep, game, boards, replay));
      if (rep.planMoments && rep.planMoments.length) parts.push(planSection(rep, game, boards, replay));
      parts.push(criticalTable(rep, replay));
    }
    parts.push(replay.el);
    parts.push(h('div.row.center.pad', h('button.btn.ghost.small.danger', {
      onclick: async () => { if (confirm('Partie und Analyse löschen?')) { await deleteGame(id); navigate('#/partien'); } },
    }, 'Partie löschen')));
    setChildren(root, ...parts);
  };
  await draw();
  offs.push(on('analysis-changed', (e) => { if (e.detail && e.detail.gameId === id) draw(); }));
  return () => { offs.forEach((f) => f()); boards.forEach((b) => b.destroy()); };
}

const SHOW_BADGE = ['brillant', 'grossartig', 'ungenau', 'fehler', 'verpasst', 'patzer'];
const WORSE = ['gut', 'ungenau', 'fehler', 'verpasst', 'patzer'];

function clsTag(k) {
  const mc = MOVE_CLASSES[k];
  return h('span.cls-tag', h('span.cls-badge', { style: { background: mc.color } }, mc.symbol), mc.label);
}

/** Partiebericht wie bei Chess.com: Genauigkeit und Anzahl je Zugbewertung für beide Seiten. */
function reviewCard(rep, game, replay) {
  const s = rep.summary;
  const mine = s.classCounts || {};
  const opp = s.oppClassCounts || {};
  const pct = (v) => (v == null ? '–' : `${v.toFixed(1).replace('.', ',')} %`);
  const cursor = {};
  const jump = (k) => {
    const list = rep.plies.filter((p) => p.mine && p.cls === k).map((p) => p.ply);
    if (!list.length) return;
    cursor[k] = ((cursor[k] ?? -1) + 1) % list.length;
    replay.goto(list[cursor[k]] + 1, true);
  };
  const rows = CLASS_ORDER.filter((k) => k !== 'erzwungen' || mine[k] || opp[k]).map((k) => h(`tr${mine[k] ? '.clickable' : ''}`, { onclick: () => jump(k) },
    h('td', clsTag(k)),
    h('td.num', String(mine[k] || 0)),
    h('td.num.muted', String(opp[k] || 0))));
  return h('section.card.review',
    h('h3', 'Partiebericht'),
    h('div.acc-row',
      h('div.acc', h('div.acc-value', pct(s.accuracy)), h('div.acc-label', 'Deine Genauigkeit')),
      h('div.acc.opp', h('div.acc-value', pct(s.oppAccuracy)), h('div.acc-label', game.opp.name))),
    h('table.review-table',
      h('thead', h('tr', h('th', ''), h('th.num', 'Du'), h('th.num', 'Gegner'))),
      h('tbody', rows)),
    h('p.muted.small', 'Tippe auf eine Zeile, um zu deinen Zügen dieser Art zu springen. Die Bewertung rechnet mit Gewinnchancen: Ein Fehler bei +8 kostet weniger als bei 0,0. Ähnlich wie bei Chess.com, aber nicht identisch: Chess.com rechnet mit einer eigenen, geheimen Formel und einer Eröffnungsdatenbank.'));
}

/** Stark gespielt: Höhepunkte der Partie, damit du siehst, was du richtig machst. */
function goodSection(rep, game, boards, replay) {
  const s = rep.summary;
  const counts = s.goodCounts || {};
  const sec = h('section', h('h3.section-title', 'Stark gespielt'));
  const summaryLine = GOOD_ORDER.filter((k) => counts[k]).map((k) => `${counts[k]}× ${GOOD_KINDS[k].label}`).join(', ');
  if (!rep.highlights.length) {
    const share = s.bestShare != null ? Math.round(s.bestShare * 100) : null;
    sec.appendChild(h('div.card', h('p', 'Diesmal kein besonderer Glanzmoment.'),
      share != null ? h('p.muted.small', `Trotzdem: ${share} % deiner Züge waren Bester Zug oder Ausgezeichnet.`) : null));
    return sec;
  }
  if (summaryLine) sec.appendChild(h('p.muted.small.pad-x', `In dieser Partie: ${summaryLine}.`));
  for (const g of rep.highlights) {
    const kind = GOOD_KINDS[g.kind];
    const arrows = [{ uci: g.uci, kind: 'best' }];
    if (g.threat) arrows.push({ uci: g.threat, kind: 'threat' });
    const board = createBoard({ fen: g.fen, orientation: game.myColor, arrows });
    boards.push(board);
    sec.appendChild(h('article.card.moment.good-moment',
      h('div.moment-head', h('span.good-icon', { style: { background: kind.color } }, kind.icon), h('strong', `Zug ${Math.floor(g.ply / 2) + 1}: ${kind.label}`)),
      board.el,
      legend([['green', 'dein Zug'], ...(g.threat ? [['yellow', 'Drohung des Gegners']] : [])]),
      h('div.moment-text', h('p', g.sentence), h('p.muted.small', `Bewertung ${g.evalBefore} → ${g.evalAfter}`)),
      h('button.btn.small.ghost', { onclick: () => replay.goto(g.ply + 1, true) }, 'In der Partie zeigen')));
  }
  return sec;
}

/** Plan-Momente: erst selbst denken, dann Auflösung mit Stellungs-Check und Engine-Plan. */
function planSection(rep, game, boards, replay) {
  const sec = h('section', h('h3.section-title', 'Plan-Momente'),
    h('p.muted.small.pad-x', 'Ruhige Stellungen: Nichts hängt, nichts droht. Hier zählt der Plan. ', h('a.link', { href: '#/plan' }, 'Wie baue ich einen Plan?')));
  for (const pm of rep.planMoments) {
    const board = createBoard({ fen: pm.fen, orientation: game.myColor });
    boards.push(board);
    const solution = h('div.plan-solution', { hidden: true });
    const revealBtn = h('button.btn', { onclick: () => reveal() }, 'Auflösung zeigen');
    function reveal() {
      revealBtn.hidden = true;
      solution.hidden = false;
      const arrows = pm.plan.ucis.map((u) => ({ uci: u, kind: 'best' }));
      if (!pm.fits) arrows.push({ uci: pm.playedUci, kind: 'mine' });
      board.update({ arrows });
    }
    setChildren(solution,
      h('h4', 'Stellungs-Check'),
      pm.features.length ? h('ul.plan-list', pm.features.map((f) => h('li', f.text))) : h('p.muted', 'Keine besonderen Schwächen. Verbessere deine schwächste Figur.'),
      h('h4', 'Plan der Engine'),
      h('p', pm.plan.sentence || 'Keine Variante vorhanden.'),
      pm.plan.reply ? h('p.muted.small', `Erwartete Antwort des Gegners: ${pm.plan.reply}.`) : null,
      h('h4', 'Dein Zug'),
      h('p', `Du hast ${pm.played} gespielt. `, pm.cls ? clsTag(pm.cls) : null),
      h(`p.small.${pm.fits ? 'good-text' : 'muted'}`, pm.fits ? 'Dein Zug gehört zum Plan der Engine.' : 'Dein Zug gehört nicht zum Plan der Engine. Grüne Pfeile: Plan, roter Pfeil: dein Zug.'),
      h('button.btn.small.ghost', { onclick: () => replay.goto(pm.ply, true) }, 'In der Partie zeigen'));
    sec.appendChild(h('article.card.moment.plan-moment',
      h('div.moment-head', h('span.dot', { style: { background: '#749bbf' } }), h('strong', `Zug ${Math.floor(pm.ply / 2) + 1}: ${pm.reason === 'nach der Eröffnung' ? 'Plan nach der Eröffnung' : 'Hier fehlte ein Plan'}`)),
      board.el,
      h('div.plan-think',
        h('strong', 'Denk zuerst selbst:'),
        h('ol', PLAN_STEPS.slice(1).map((st) => h('li', st.title))),
        h('p.small.muted', 'Bilde einen Satz: Ich bringe X nach Y, um Z.')),
      revealBtn, solution));
  }
  return sec;
}

function headerCard(g) {
  return h('section.card.game-head',
    h('div.row.space',
      h('div',
        h('div.kicker', `${fmtDate(g.endTime, true)} · ${g.timeControl ? g.timeControl.replace('+', ' + ') : g.timeClass}`),
        h('h2', colorDot(g.myColor), ' gegen ', g.opp.name, g.opp.rating ? h('span.muted', ` (${g.opp.rating})`) : '')),
      h(`div.result.big.${g.result}`, RESULT_TEXT[g.result])),
    h('div.muted.small',
      `Du spielst ${g.myColor === 'w' ? 'Weiß' : 'Schwarz'}`,
      g.me.rating ? ` · Rating ${g.me.rating}` : '',
      g.reason ? ` · ${reasonText(g.reason)}` : '',
      g.opening ? ` · ${g.opening}` : ''),
    g.url ? h('a.small.link', { href: g.url, target: '_blank', rel: 'noopener' }, 'Auf Chess.com öffnen') : null,
  );
}

function pendingCard(game) {
  const status = h('p.muted');
  const btn = h('button.btn', { onclick: () => { queue.prioritize(game.id); upd(queue.state); } }, 'Jetzt analysieren');
  const upd = (st) => {
    if (st.running && st.gameId === game.id) {
      status.textContent = `Analyse läuft: Zug ${Math.ceil(st.ply / 2)} von ${Math.ceil(st.plies / 2)} ...`;
      btn.hidden = true;
    } else {
      status.textContent = st.running ? 'Eine andere Partie wird gerade analysiert. Diese kommt als Nächstes dran.' : 'Diese Partie ist noch nicht analysiert.';
      btn.hidden = false;
    }
  };
  const card = h('section.card', h('h3', 'Analyse'), status, btn);
  upd(queue.state);
  const listener = (e) => {
    if (!card.isConnected) { queue.removeEventListener('progress', listener); return; }
    upd(e.detail);
  };
  queue.addEventListener('progress', listener);
  return card;
}

function verdictCard(rep) {
  const v = rep.verdict;
  return h(`section.card.verdict.${v.tone}`,
    h('div.kicker', 'Urteil'),
    h('p.verdict-text', v.text),
    h('p.muted', v.endText),
    h('div.row.wrap',
      h('span.tag', `${rep.summary.errors} Fehler`),
      h(`span.tag${rep.summary.blunders ? '.bad' : '.good'}`, `${rep.summary.blunders} grobe`),
      rep.summary.hung ? h('span.tag.bad', `${rep.summary.hung}× hingestellt`) : null,
      rep.summary.fastCritical ? h('span.tag.warn', `${rep.summary.fastCritical}× zu schnell`) : null,
      v.luckyWin ? h('span.tag.lucky', 'Sieg durch Gegnerfehler') : null,
      rep.summary.goodTotal ? h('span.tag.good', `★ ${rep.summary.goodTotal} starke ${rep.summary.goodTotal === 1 ? 'Zug' : 'Züge'}`) : null),
  );
}

function evalCard(rep, replay) {
  const chart = evalChart({
    series: rep.series, texts: rep.evalTexts,
    markers: rep.errors.map((e) => ({ ply: e.ply, grob: e.grob })),
    onSelect: (i) => replay.goto(i, true),
  });
  replay.onChange((p) => chart.setCurrent(p));
  return h('section.card', h('h3', 'Bewertungskurve'), h('p.muted.small', 'Aus deiner Sicht. Oben = du stehst besser. Rote Punkte = grobe Fehler, gelbe = Fehler. Tippen springt zur Stellung.'), chart);
}

function repertoireCard(r, replay) {
  const card = h('section.card.compact', h('h3', 'Repertoire'), h('div.muted.small', `${r.planTitle}: ${r.planText}`));
  if (!r.harmful) {
    const n = r.adjustments || 0;
    card.appendChild(h('p.good-text', n
      ? `✓ Keine schädliche Abweichung. Du hast ${n === 1 ? 'einmal' : `${n}×`} anders gezogen als im Plan, das hat aber nichts gekostet. Der Plan ist ein Leitfaden, kein Zwang.`
      : '✓ Du bist bei deinem Plan geblieben.'));
    return card;
  }
  card.append(
    h('p', `Zug ${r.moveNo}: Du hast ${r.played} gespielt. Besser war der Planzug ${r.bestText}.`),
    h('p.bad-text', `Das hat geschadet: Bewertung von ${r.evalBefore} auf ${r.evalAfter}.`),
    h('button.btn.small.ghost', { onclick: () => replay.goto(r.ply, true) }, 'Stellung zeigen'),
  );
  return card;
}

function momentsSection(rep, game, boards, replay) {
  const sec = h('section', h('h3.section-title', 'Entscheidende Momente'));
  if (!rep.moments.length) {
    sec.appendChild(h('div.card', h('p', 'Keine entscheidenden Fehler in dieser Partie. Stark!')));
    return sec;
  }
  for (const m of rep.moments) sec.appendChild(m.kind === 'mine' ? myMoment(m.error, game, boards, replay) : oppMoment(m, game, boards, replay));
  return sec;
}

function legend(items) {
  return h('div.legend', items.map(([cls, txt]) => h('span', h(`span.arrow-dot.${cls}`), txt)));
}

function myMoment(e, game, boards, replay) {
  const d = e.details;
  const g = GROUPS[e.primary];
  const beforeArrows = [
    d.best ? { uci: d.best.from + d.best.to, kind: 'best' } : null,
    { uci: d.myMove.from + d.myMove.to, kind: 'mine' },
    d.threat ? { uci: d.threat.from + d.threat.to, kind: 'threat' } : null,
  ];
  const afterArrows = [d.reply ? { uci: d.reply.from + d.reply.to, kind: 'threat' } : null];
  const board = createBoard({ fen: e.fenBefore, orientation: game.myColor, lastMove: e.prevOpp ? [e.prevOpp.from, e.prevOpp.to] : undefined, arrows: beforeArrows });
  boards.push(board);
  const legBefore = legend([['green', 'bester Zug'], ['red', 'dein Zug'], ...(d.threat ? [['yellow', 'Drohung']] : [])]);
  const legAfter = legend([['yellow', `Antwort des Gegners${d.replyText ? `: ${d.replyText}` : ''}`]]);
  const legHolder = h('div', legBefore);
  const bBefore = h('button.seg.active', 'Vor deinem Zug');
  const bAfter = h('button.seg', 'Nach deinem Zug');
  bBefore.onclick = () => { board.update({ fen: e.fenBefore, lastMove: e.prevOpp ? [e.prevOpp.from, e.prevOpp.to] : undefined, arrows: beforeArrows }); bBefore.classList.add('active'); bAfter.classList.remove('active'); setChildren(legHolder, legBefore); };
  bAfter.onclick = () => { board.update({ fen: e.fenAfter, lastMove: [d.myMove.from, d.myMove.to], arrows: afterArrows }); bAfter.classList.add('active'); bBefore.classList.remove('active'); setChildren(legHolder, legAfter); };
  const s = e.sentences;
  return h('article.card.moment',
    h('div.moment-head',
      h('span.dot', { style: { background: g.color } }),
      h('strong', `Zug ${Math.floor(e.ply / 2) + 1}: ${g.short}`),
      e.grob ? h('span.tag.bad', 'grob') : h('span.tag.warn', 'Fehler'),
      h('span.jump', `${e.evalBefore} → ${e.evalAfter}`)),
    h('div.tags-line', e.tags.map((t) => h('span.cat', { style: { borderColor: GROUPS[CATEGORIES[t].group].color } }, CATEGORIES[t].label))),
    board.el,
    h('div.seg-group', bBefore, bAfter),
    legHolder,
    h('div.moment-text',
      h('p', h('strong', 'Was passiert ist: '), s.head),
      s.what.map((w) => h('p', w)),
      s.time ? h(`p${e.tags.includes('zu_schnell') ? '.warn-text' : '.muted'}`, '⏱ ', s.time) : null,
      h('p.question', s.question),
      h('p.better', s.better)),
    h('button.btn.small.ghost', { onclick: () => replay.goto(e.ply, true) }, 'In der Partie zeigen'),
  );
}

function oppMoment(m, game, boards, replay) {
  const board = createBoard({ fen: m.fenBefore, orientation: game.myColor, arrows: [{ uci: m.move, kind: 'threat' }] });
  boards.push(board);
  return h('article.card.moment',
    h('div.moment-head', h('span.dot', { style: { background: 'var(--series-1)' } }), h('strong', `Zug ${Math.floor(m.ply / 2) + 1}: Fehler des Gegners`)),
    board.el,
    legend([['yellow', 'Zug des Gegners']]),
    h('div.moment-text', h('p', m.text)),
    h('button.btn.small.ghost', { onclick: () => replay.goto(m.ply, true) }, 'In der Partie zeigen'),
  );
}

function criticalTable(rep, replay) {
  const rows = rep.plies.filter((p) => p.mine && (p.error || (p.critical && p.seconds != null && p.seconds < FAST_SECONDS && p.ply > 1)));
  const sec = h('section.card', h('h3', 'Kritische Züge'), h('p.muted.small', 'Deine Fehler und alle kritischen Momente, in denen du unter 20 Sekunden gezogen hast.'));
  if (!rows.length) { sec.appendChild(h('p.muted', 'Keine kritischen Züge.')); return sec; }
  sec.appendChild(h('div.table-scroll', h('table.crit',
    h('thead', h('tr', h('th', 'Zug'), h('th', 'Sek.'), h('th', 'Bewertung'), h('th', 'Verlust'), h('th', 'Kategorie'))),
    h('tbody', rows.map((p) => h('tr', { onclick: () => replay.goto(p.ply, true), class: p.error ? (p.error.grob ? 'grob' : 'err') : '' },
      h('td', `${moveNumberLabel(p.ply)} ${p.text}`),
      h(`td${p.seconds != null && p.seconds < FAST_SECONDS && p.critical ? '.fast' : ''}`, p.seconds == null ? '?' : Math.round(p.seconds)),
      h('td.nowrap', `${rep.evalTexts[p.ply]} → ${rep.evalTexts[p.ply + 1]}`),
      h('td', p.loss >= 0.05 ? fmtPawns(p.loss).replace('+', '') : '0'),
      h('td', p.error ? GROUPS[p.error.primary].short : h('span.muted', 'schnell, ok'))))))));
  return sec;
}

function replaySection(game, rep, boards) {
  const pg = parseGame(game.pgn);
  const fens = pg.fens;
  const moves = pg.moves;
  const texts = rep ? rep.plies.map((p) => p.text) : moves.map((m) => germanMove(m, new Chess(m.fenBefore)));
  let ply = moves.length;
  let showBest = false;
  const listeners = [];
  const board = createBoard({ fen: fens[ply], orientation: game.myColor });
  boards.push(board);
  const info = h('div.replay-info');
  const moveList = h('div.movelist');
  const bestToggle = h('button.btn.small.ghost', { onclick: () => { showBest = !showBest; bestToggle.classList.toggle('active', showBest); upd(); } }, 'Besten Zug zeigen');
  if (!rep) bestToggle.hidden = true;

  const items = [];
  for (let i = 0; i < moves.length; i++) {
    if (i % 2 === 0) moveList.appendChild(h('span.mvnum', `${i / 2 + 1}.`));
    else if (i === 0) moveList.appendChild(h('span.mvnum', '1...'));
    const p = rep ? rep.plies[i] : null;
    const cls = p && p.error ? (p.error.grob ? '.grob' : '.err') : '';
    const mc = p && p.cls && SHOW_BADGE.includes(p.cls) ? MOVE_CLASSES[p.cls] : null;
    const it = h(`button.mv${cls}${moves[i].color === game.myColor ? '.mine' : ''}`, { onclick: () => goto(i + 1) }, texts[i],
      mc ? h('span.cls-badge', { style: { background: mc.color }, title: mc.label }, mc.symbol) : null);
    items.push(it);
    moveList.appendChild(it);
  }
  if (moves.length && moves[0].color === 'b') moveList.prepend(h('span.mvnum', '1.'), h('span.mv.empty', '...'));

  function upd() {
    const last = ply > 0 ? moves[ply - 1] : null;
    const arrows = [];
    if (showBest && rep && rep.bestMoves[ply]) arrows.push({ uci: rep.bestMoves[ply], kind: 'best' });
    board.update({ fen: fens[ply], lastMove: last ? [last.from, last.to] : undefined, arrows });
    items.forEach((it, i) => it.classList.toggle('current', i === ply - 1));
    const p = rep && ply > 0 ? rep.plies[ply - 1] : null;
    setChildren(info, 
      h('div.replay-move', ply === 0 ? 'Startstellung' : `${moveNumberLabel(ply - 1)} ${texts[ply - 1]}`),
      h('div.replay-meta',
        rep ? h('span', `Bewertung ${rep.evalTexts[ply]}`) : null,
        p && p.seconds != null ? h('span', `${Math.round(p.seconds)} s`) : null,
        p && p.cls ? clsTag(p.cls) : null,
        p && p.error ? h(`span.tag.${p.error.grob ? 'bad' : 'warn'}`, GROUPS[p.error.primary].short) : null),
      p && p.cls && WORSE.includes(p.cls) && rep.bestMoves[ply - 1] ? h('div.small', `Besser war ${germanUci(fens[ply - 1], rep.bestMoves[ply - 1])}.`) : null,
      showBest && rep && rep.bestMoves[ply] ? h('div.small.good-text', `Bester Zug: ${germanUci(fens[ply], rep.bestMoves[ply])}`) : null,
    );
    listeners.forEach((f) => f(ply));
  }
  function goto(p, scroll = false) {
    ply = Math.max(0, Math.min(moves.length, p));
    upd();
    if (scroll) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const nav = h('div.replay-nav',
    h('button.navbtn', { onclick: () => goto(0), 'aria-label': 'Anfang' }, '⏮'),
    h('button.navbtn', { onclick: () => goto(ply - 1), 'aria-label': 'Zurück' }, '◀'),
    h('button.navbtn', { onclick: () => goto(ply + 1), 'aria-label': 'Vor' }, '▶'),
    h('button.navbtn', { onclick: () => goto(moves.length), 'aria-label': 'Ende' }, '⏭'));
  const el = h('section.card.replay', h('div.row.space', h('h3', 'Partie durchklicken'), bestToggle), board.el, info, nav, moveList);
  requestAnimationFrame(upd);
  return { el, goto, onChange: (f) => listeners.push(f) };
}
