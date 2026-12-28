// Endspiel-Matt üben: gegen Stockfish mattsetzen, ohne Patt, möglichst schnell.
import { Chess } from 'chess.js';
import { h, setChildren } from '../ui/dom.js';
import { createBoard } from '../ui/board.js';
import { createEngine } from '../engine/browserEngine.js';
import { db } from '../data/db.js';
import { germanMove } from '../analysis/notation.js';
import { DRILLS, randomStart } from '../endgame/drills.js';

let current = 'kq';

async function loadStats() { return db.getMeta('endgame', {}); }
async function saveStats(s) { return db.setMeta('endgame', s); }

export async function render(root) {
  let board = null;
  let engine = null;
  let alive = true;
  const enginePromise = createEngine({ hash: 16 }).then((e) => { engine = e; if (!alive) e.terminate(); return e; });

  const draw = async () => {
    if (board) { board.destroy(); board = null; }
    const stats = await loadStats();
    const drill = DRILLS.find((d) => d.id === current);
    const st = stats[drill.id] || { tries: 0, wins: 0, perfect: 0, stalemates: 0, best: null };
    const chips = h('div.chips.scroll', DRILLS.map((d) => h(`button.chip${d.id === current ? '.active' : ''}`, {
      onclick: () => { current = d.id; draw(); },
    }, `${d.short}${stats[d.id] && stats[d.id].wins ? ` ✓${stats[d.id].wins}` : ''}`)));
    const area = h('div');
    setChildren(root,
      h('div.page-head', h('h2', 'Endspiel-Matt'), h('a.btn.small.ghost', { href: '#/puzzles' }, 'Puzzles')),
      chips, area,
      techniqueCard(drill),
      h('section.card.compact', h('h3', 'Deine Bilanz'),
        h('p', `${drill.title}: ${st.wins} von ${st.tries} ohne Hilfe geschafft, ${st.perfect}× im Ziel von ${drill.target} Zügen${st.best ? `, bestes Ergebnis ${st.best} Züge` : ''}.`),
        st.helped ? h('p.muted.small', `${st.helped}× mit Tipp oder Zurück geschafft (zählt nicht).`) : null,
        st.stalemates ? h('p.bad-text.small', `${st.stalemates}× Patt. Lies unten die Patt-Regel.`) : null));
    board = startRound(area, drill, () => enginePromise, async (result) => {
      const s = await loadStats();
      const x = s[drill.id] || { tries: 0, wins: 0, perfect: 0, stalemates: 0, best: null };
      x.tries++;
      if (result.win && result.helped) x.helped = (x.helped || 0) + 1;
      else if (result.win) { x.wins++; if (result.moves <= drill.target) x.perfect++; x.best = x.best ? Math.min(x.best, result.moves) : result.moves; }
      if (result.stalemate) x.stalemates++;
      s[drill.id] = x;
      await saveStats(s);
    }, draw);
  };
  await draw();
  return () => { alive = false; if (board) board.destroy(); if (engine) engine.terminate(); };
}

function techniqueCard(drill) {
  return h('section.card',
    h('h3', `Technik: ${drill.title}`),
    h('ol.plan-list', drill.steps.map((s) => h('li', s))),
    h('p.small', h('strong', 'Patt-Regel: '), drill.patt));
}

function startRound(container, drill, getEng, onFinish, onNew) {
  const startFen = randomStart(drill);
  const game = new Chess(startFen);
  let moves = 0;
  let helped = false;
  let busy = false;
  let finished = false;
  const history = []; // FENs vor jedem eigenen Zug, für "Zurück"
  const status = h('div.puzzle-status');
  const feedback = h('div.puzzle-feedback');
  const counter = h('span.tag', '0 Züge');
  const hintBtn = h('button.btn.small.ghost', { onclick: () => hint() }, 'Tipp');
  const undoBtn = h('button.btn.small.ghost', { onclick: () => undo() }, 'Zurück');
  const newBtn = h('button.btn.small', { onclick: () => onNew() }, 'Neue Stellung');
  const board = createBoard({ fen: startFen, orientation: 'w', onMove: (f, t) => onMove(f, t) });

  const setStatus = () => setChildren(status, h('strong', 'Du bist Weiß.'), ` Setz matt, Ziel: höchstens ${drill.target} Züge.`);
  const updCounter = () => { counter.textContent = `${moves} ${moves === 1 ? 'Zug' : 'Züge'}`; };
  setStatus();

  async function finish(result, msg, cls) {
    finished = true;
    board.update({ fen: game.fen(), onMove: null });
    setChildren(feedback, h(`div.${cls}`, msg));
    hintBtn.hidden = true;
    await onFinish({ ...result, moves, helped });
  }

  async function onMove(from, to) {
    if (busy || finished) return;
    const before = game.fen();
    let m;
    try { m = game.move({ from, to, promotion: 'q' }); } catch { m = null; }
    if (!m) { board.update({ fen: game.fen() }); return; }
    history.push(before);
    moves++;
    updCounter();
    board.update({ fen: game.fen(), lastMove: [m.from, m.to], arrows: [] });
    if (game.isCheckmate()) {
      let msg = moves <= drill.target ? `✓ Matt in ${moves} Zügen. Perfekt, im Ziel!` : `✓ Matt in ${moves} Zügen. Geschafft! Ziel sind höchstens ${drill.target}, das geht noch schneller.`;
      if (helped) msg += ' Mit Hilfe, zählt nicht für die Bilanz.';
      undoBtn.hidden = true;
      return finish({ win: true }, msg, 'ok');
    }
    if (game.isStalemate()) {
      setChildren(status, h('strong', 'Patt!'), ' Sein König hatte kein Feld mehr und stand nicht im Schach.');
      await finish({ stalemate: true }, '✗ Patt, nur Remis. Tippe auf Zurück und such einen Zug, der ihm ein Feld lässt oder Schach gibt.', 'bad');
      undoBtn.hidden = false;
      return;
    }
    if (game.isDraw()) return finish({}, '✗ Remis (Wiederholung oder 50 Züge). Nochmal mit einer neuen Stellung.', 'bad');
    // Antwort von Stockfish (beste Verteidigung)
    busy = true;
    setChildren(feedback, h('span.muted', 'Schwarz überlegt ...'));
    const eng = await getEng();
    const r = await eng.analyze(game.fen(), { depth: 12, movetime: 400 });
    busy = false;
    if (finished) return;
    const pos = new Chess(game.fen());
    const reply = game.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] });
    board.update({ fen: game.fen(), lastMove: [reply.from, reply.to] });
    setChildren(feedback, h('span.muted', `Schwarz: ${germanMove(reply, pos)}.${reply.captured ? ' Er hat eine Figur geschlagen!' : ''}`));
    if (game.isInsufficientMaterial()) return finish({}, '✗ Kein Mattmaterial mehr. Achte darauf, dass seine Königszüge nichts schlagen können.', 'bad');
    if (game.isDraw()) return finish({}, '✗ Remis (Wiederholung oder 50 Züge). Nochmal mit einer neuen Stellung.', 'bad');
  }

  async function hint() {
    if (busy || finished) return;
    helped = true;
    busy = true;
    setChildren(feedback, h('span.muted', 'Suche ...'));
    const eng = await getEng();
    const r = await eng.analyze(game.fen(), { depth: 16, movetime: 800 });
    busy = false;
    board.update({ arrows: [{ uci: r.best, kind: 'best' }] });
    const mate = r.mate != null && r.mate > 0 ? ` Matt in ${r.mate} ist möglich.` : '';
    setChildren(feedback, h('span', `Tipp: ${germanMove(new Chess(game.fen()).move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] }), new Chess(game.fen()))}.${mate}`));
  }

  function undo() {
    if (busy || !history.length || (finished && game.isCheckmate())) return;
    helped = true;
    game.load(history.pop());
    moves = Math.max(0, moves - 1);
    updCounter();
    finished = false;
    hintBtn.hidden = false;
    setStatus();
    setChildren(feedback, h('span.muted', 'Zug zurückgenommen.'));
    board.update({ fen: game.fen(), lastMove: undefined, arrows: [], onMove: (f, t) => onMove(f, t) });
  }

  setChildren(container, h('section.card.puzzle',
    h('div.row.space', h('span.cat', drill.title), counter),
    board.el, status, feedback,
    h('div.row.wrap', hintBtn, undoBtn, newBtn)));
  return board;
}
