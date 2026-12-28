// Puzzles aus meinen Fehlern: Zug auf dem Brett spielen, Lösung auf Klick, Spaced Repetition, Filter, Trefferquote.
import { Chess } from 'chess.js';
import { h, fmtDate, emptyState, setChildren } from '../ui/dom.js';
import { createBoard } from '../ui/board.js';
import { meter } from '../ui/charts.js';
import { getPuzzles, savePuzzle, ensurePatternPuzzles } from '../data/repo.js';
import { patternPuzzles } from '../puzzles/patterns.js';
import { review, isDue, nextLabel } from '../puzzles/srs.js';
import { CATEGORIES, GROUPS } from '../analysis/categories.js';
import { germanMove } from '../analysis/notation.js';
import { myPawns } from '../analysis/evals.js';
import { getEngine } from '../engine/browserEngine.js';

let filter = 'all';

export async function render(root) {
  let board = null;
  const draw = async () => {
    if (board) { board.destroy(); board = null; }
    await ensurePatternPuzzles(patternPuzzles());
    const all = await getPuzzles();
    if (!all.length) {
      setChildren(root, h('div.page-head', h('h2', 'Puzzles')),
        emptyState('Noch keine Puzzles', 'Jede Stellung vor einem groben Fehler oder einer verpassten Chance wird automatisch ein Puzzle. Dazu müssen erst Partien analysiert werden.'));
      return;
    }
    const tagsPresent = [...new Set(all.filter((p) => !p.pattern).flatMap((p) => p.tags))].filter((t) => CATEGORIES[t]);
    const matches = (p) => filter === 'all' || (filter === 'early' ? isEarlyMate(p) : filter === 'threat' ? p.kind === 'threat' : p.tags.includes(filter));
    const pool = all.filter(matches);
    const due = pool.filter((p) => isDue(p.card)).sort((a, b) => a.card.due - b.card.due);
    const chips = h('div.chips.scroll',
      h(`button.chip${filter === 'all' ? '.active' : ''}`, { onclick: () => { filter = 'all'; draw(); } }, `Alle (${all.length})`),
      tagsPresent.map((t) => h(`button.chip${filter === t ? '.active' : ''}`, { onclick: () => { filter = t; draw(); } },
        `${CATEGORIES[t].label} (${all.filter((p) => !p.pattern && p.tags.includes(t)).length})`)));
    chips.insertBefore(h(`button.chip${filter === 'early' ? '.active' : ''}`, { onclick: () => { filter = 'early'; draw(); } },
      `Frühe Matts (${all.filter(isEarlyMate).length})`), chips.children[1]);
    const nThreat = all.filter((p) => p.kind === 'threat').length;
    if (nThreat) chips.insertBefore(h(`button.chip${filter === 'threat' ? '.active' : ''}`, { onclick: () => { filter = 'threat'; draw(); } },
      `Drohung erkennen (${nThreat})`), chips.children[1]);
    const playArea = h('div');
    setChildren(root, 
      h('div.page-head', h('h2', 'Puzzles'), h('span.muted', `${due.length} fällig`)),
      h('a.card.link-card', { href: '#/endspiel' }, h('strong', 'Endspiel-Matt üben'), h('span.muted.small', ' Dame, Turm, Treppenmatt, ohne Patt')),
      chips, playArea, statsCard(all));
    if (!due.length) {
      const next = pool.sort((a, b) => a.card.due - b.card.due)[0];
      playArea.appendChild(h('div.card', h('h3', 'Alles erledigt'), h('p', next ? `Das nächste Puzzle ist ${nextLabel(next.card)} fällig.` : 'Keine Puzzles in diesem Filter.'),
        next ? h('button.btn.ghost', { onclick: () => { board = play(playArea, next, draw); } }, 'Trotzdem eins üben') : null));
      return;
    }
    board = play(playArea, due[0], draw);
  };
  await draw();
  return () => { if (board) board.destroy(); };
}

function play(container, pz, onDone) {
  if (pz.kind === 'threat' && pz.threatFen) return playThreat(container, pz, onDone);
  const myColor = new Chess(pz.fen).turn();
  let attempts = 0;
  let recorded = false;
  let solved = false;
  const task = pz.kind === 'find' ? ' Finde das Matt.' : pz.kind === 'defend' ? ' Der Gegner droht Matt. Verhindere es.' : ' Finde den besten Zug.';
  const status = h('div.puzzle-status', h('strong', `Du bist am Zug (${myColor === 'w' ? 'Weiß' : 'Schwarz'}).`), task);
  const hintText = () => (pz.hint ? h('p.small', pz.hint) : null);
  const feedback = h('div.puzzle-feedback');
  const nextBtn = h('button.btn', { hidden: true, onclick: () => onDone() }, 'Nächstes Puzzle');
  const solBtn = h('button.btn.ghost', { onclick: () => showSolution() }, 'Lösung zeigen');

  const record = async (ok, hinted = false) => {
    if (recorded) return;
    recorded = true;
    pz.card = review(pz.card, ok, Date.now(), hinted);
    await savePuzzle(pz);
  };

  const board = createBoard({ fen: pz.fen, orientation: myColor, onMove: (from, to) => onMove(from, to) });

  async function onMove(from, to) {
    if (solved) return;
    const c = new Chess(pz.fen);
    const before = new Chess(pz.fen);
    const promo = pz.solution.slice(0, 4) === from + to && pz.solution[4] ? pz.solution[4] : 'q';
    let m;
    try { m = c.move({ from, to, promotion: promo }); } catch { m = null; }
    if (!m) return;
    attempts++;
    const uci = m.from + m.to + (m.promotion || '');
    setChildren(feedback, h('span.muted', 'Prüfe ...'));
    let ok = uci === pz.solution || (pz.mateIn === 1 && c.isCheckmate()) || (pz.accept || []).includes(uci);
    if (!ok && !pz.pattern) ok = await engineAccepts(pz, c.fen());
    if (ok) {
      solved = true;
      await record(attempts === 1);
      board.update({ fen: c.fen(), lastMove: [m.from, m.to], onMove: null, arrows: [{ uci: pz.solution, kind: 'best' }] });
      setChildren(feedback, h('div.ok', `✓ Richtig: ${germanMove(m, before)}.`), hintText(),
        pz.line.length > 1 ? h('p.muted.small', `Variante: ${pz.line.slice(0, 5).join(', ')}.`) : null,
        h('p.muted.small', `Nächste Wiederholung ${nextLabel(pz.card)}.`));
      nextBtn.hidden = false;
      solBtn.hidden = true;
    } else {
      await record(false);
      setChildren(feedback, h('div.bad', `✗ ${germanMove(m, before)} ist nicht die Lösung.`), h('p.muted.small', 'Versuch es nochmal oder lass dir die Lösung zeigen. Das Puzzle kommt bald wieder.'));
      setTimeout(() => board.update({ fen: pz.fen, arrows: [] }), 600);
    }
  }

  async function showSolution() {
    await record(false, true);
    solved = true;
    board.update({ fen: pz.fen, onMove: null, arrows: [{ uci: pz.solution, kind: 'best' }] });
    setChildren(feedback, 
      h('div.sol', `Lösung: ${pz.solutionText} (${pz.bestEval}).`), hintText(),
      pz.line.length > 1 ? h('p.muted.small', `Variante: ${pz.line.slice(0, 5).join(', ')}.`) : null,
      h('p.muted.small', pz.pattern ? `Das Puzzle kommt ${nextLabel(pz.card)} wieder.` : `In der Partie gespielt: ${pz.playedText}. Das Puzzle kommt ${nextLabel(pz.card)} wieder.`));
    nextBtn.hidden = false;
    solBtn.hidden = true;
  }

  setChildren(container, h('section.card.puzzle',
    h('div.row.wrap', pz.pattern ? h('span.cat', { style: { borderColor: GROUPS.chance.color } }, `Matt-Muster: ${pz.patternName}`)
      : pz.tags.map((t) => h('span.cat', { style: { borderColor: GROUPS[CATEGORIES[t].group].color } }, CATEGORIES[t].label))),
    h('div.muted.small', pz.pattern ? `Typisches Eröffnungsmatt · Wiederholung ${pz.card.reps + 1}` : `Aus der Partie gegen ${pz.opp} vom ${fmtDate(pz.date)} · Wiederholung ${pz.card.reps + 1}`),
    board.el, status, feedback,
    h('div.row', solBtn, nextBtn)));
  return board;
}

/**
 * Drohung erkennen in 2 Schritten: Erst ziehst du für den Gegner, was er droht.
 * Dann wehrst du die Drohung mit deinem Zug ab.
 */
function playThreat(container, pz, onDone) {
  const myColor = new Chess(pz.fen).turn();
  let stage = 1;
  let firstTry = true;
  let recorded = false;
  const status = h('div.puzzle-status');
  const feedback = h('div.puzzle-feedback');
  const nextBtn = h('button.btn', { hidden: true, onclick: () => onDone() }, 'Nächstes Puzzle');
  const solBtn = h('button.btn.ghost', { onclick: () => showSolution() }, 'Lösung zeigen');
  const record = async (ok, hinted = false) => {
    if (recorded) return;
    recorded = true;
    pz.card = review(pz.card, ok, Date.now(), hinted);
    await savePuzzle(pz);
  };
  const threatArrow = { uci: pz.threatUci, kind: 'threat' };
  const board = createBoard({ fen: pz.threatFen, orientation: myColor, lastMove: pz.prevOppMove || undefined, onMove: (f, t) => onMove(f, t) });

  const setStage1 = () => setChildren(status,
    h('strong', 'Schritt 1: Was droht der Gegner?'),
    pz.prevOppText ? ` Er hat gerade ${pz.prevOppText} gespielt.` : '',
    ' Zieh jetzt für ihn den Zug, den er vorhat.');
  const setStage2 = () => setChildren(status,
    h('strong', `Schritt 2: Du bist am Zug (${myColor === 'w' ? 'Weiß' : 'Schwarz'}).`), ' Verhindere die Drohung mit dem besten Zug.');
  setStage1();

  async function onMove(from, to) {
    if (stage === 1) {
      const c = new Chess(pz.threatFen);
      let m;
      try { m = c.move({ from, to, promotion: 'q' }); } catch { m = null; }
      if (!m) return;
      const t = pz.threatUci;
      const ok = m.from + m.to === t.slice(0, 4) || (m.captured && m.to === t.slice(2, 4)) || c.isCheckmate();
      if (!ok) {
        firstTry = false;
        setChildren(feedback, h('div.bad', `✗ Nicht ganz. Frag dich: Was hat der letzte Zug angegriffen? Welche Figur von dir steht ungedeckt oder auf einem Feld, das er schlagen kann?`));
        setTimeout(() => board.update({ fen: pz.threatFen, arrows: [] }), 600);
        return;
      }
      stage = 2;
      setChildren(feedback, h('div.ok', `✓ Genau: Der Gegner droht ${pz.threatText}${pz.threatMate != null ? ` mit Matt in ${pz.threatMate}` : ''}.`));
      setTimeout(() => { board.update({ fen: pz.fen, lastMove: pz.prevOppMove || undefined, arrows: [threatArrow] }); setStage2(); }, 700);
      return;
    }
    const c = new Chess(pz.fen);
    const before = new Chess(pz.fen);
    let m;
    try { m = c.move({ from, to, promotion: 'q' }); } catch { m = null; }
    if (!m) return;
    const uci = m.from + m.to + (m.promotion || '');
    setChildren(feedback, h('span.muted', 'Prüfe ...'));
    const ok = uci === pz.solution || await engineAccepts(pz, c.fen(), { defend: true });
    if (ok) {
      await record(firstTry);
      board.update({ fen: c.fen(), lastMove: [m.from, m.to], onMove: null, arrows: [{ uci: pz.solution, kind: 'best' }] });
      setChildren(feedback, h('div.ok', `✓ Richtig: ${germanMove(m, before)}. Drohung abgewehrt.`),
        h('p.muted.small', `In der Partie hast du ${pz.playedText} gespielt. Nächste Wiederholung ${nextLabel(pz.card)}.`));
      nextBtn.hidden = false;
      solBtn.hidden = true;
    } else {
      firstTry = false;
      setChildren(feedback, h('div.bad', `✗ ${germanMove(m, before)} hält die Drohung nicht auf.`), h('p.muted.small', 'Versuch es nochmal. Der gelbe Pfeil zeigt die Drohung.'));
      setTimeout(() => board.update({ fen: pz.fen, arrows: [threatArrow] }), 600);
    }
  }

  async function showSolution() {
    await record(false, true);
    stage = 3;
    board.update({ fen: pz.fen, onMove: null, arrows: [threatArrow, { uci: pz.solution, kind: 'best' }] });
    setChildren(feedback,
      h('div.sol', `Drohung: ${pz.threatText}${pz.threatMate != null ? ` (Matt in ${pz.threatMate})` : ''}. Abwehr: ${pz.solutionText}.`),
      h('p.muted.small', `In der Partie gespielt: ${pz.playedText}. Gelb: Drohung, grün: Abwehr. Das Puzzle kommt ${nextLabel(pz.card)} wieder.`));
    nextBtn.hidden = false;
    solBtn.hidden = true;
  }

  setChildren(container, h('section.card.puzzle',
    h('div.row.wrap', h('span.cat', { style: { borderColor: GROUPS.drohung.color } }, 'Drohung erkennen')),
    h('div.muted.small', `Aus der Partie gegen ${pz.opp} vom ${fmtDate(pz.date)} · Wiederholung ${pz.card.reps + 1}`),
    board.el, status, feedback,
    h('div.row', solBtn, nextBtn)));
  return board;
}

/** Alternative Züge gelten als richtig, wenn sie fast so gut sind wie die Lösung. */
async function engineAccepts(pz, fenAfter, { defend = false } = {}) {
  try {
    const engine = await Promise.race([getEngine(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
    const me = new Chess(pz.fen).turn();
    const after = await Promise.race([engine.analyze(fenAfter, { depth: 14, movetime: 1500 }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 9000))]);
    const best = await engine.analyze(pz.fen, { depth: 14, movetime: 1500 });
    if (defend) return myPawns(after, me) >= myPawns(best, me) - 0.5;
    return myPawns(after, me) >= myPawns(best, me) - 0.3 && myPawns(after, me) > 0.5;
  } catch {
    return false;
  }
}

/** Matt in den ersten 15 Zügen (verpasst oder zugelassen) oder ein festes Matt-Muster. */
function isEarlyMate(p) {
  return p.pattern || (p.ply != null && p.ply < 30 && p.tags.some((t) => t === 'matt_verpasst' || t === 'matt_zugelassen'));
}

function statsCard(all) {
  const byTag = {};
  const pat = all.filter((p) => p.pattern);
  if (pat.length) byTag.__muster = { ok: pat.reduce((s, p) => s + p.card.correct, 0), n: pat.reduce((s, p) => s + p.card.correct + p.card.wrong, 0), puzzles: pat.length };
  for (const p of all.filter((x) => !x.pattern)) for (const t of p.tags) {
    const s = (byTag[t] = byTag[t] || { ok: 0, n: 0, puzzles: 0 });
    s.puzzles++;
    s.ok += p.card.correct;
    s.n += p.card.correct + p.card.wrong;
  }
  const label = (t) => (t === '__muster' ? 'Matt-Muster' : CATEGORIES[t].label);
  const color = (t) => (t === '__muster' ? GROUPS.chance.color : GROUPS[CATEGORIES[t].group].color);
  const rows = Object.entries(byTag).filter(([t]) => t === '__muster' || CATEGORIES[t]).sort((a, b) => b[1].puzzles - a[1].puzzles);
  return h('section.card',
    h('h3', 'Trefferquote pro Kategorie'),
    rows.map(([t, s]) => h('div.rate-row',
      h('div.row.space', h('span', h('span.dot', { style: { background: color(t) } }), label(t)),
        h('strong', s.n ? `${Math.round((s.ok / s.n) * 100)} %` : 'noch offen')),
      meter(s.n ? s.ok / s.n : 0, 1, color(t)),
      h('div.muted.small', `${s.puzzles} ${s.puzzles === 1 ? 'Puzzle' : 'Puzzles'}, ${s.n} ${s.n === 1 ? 'Versuch' : 'Versuche'}`))));
}
