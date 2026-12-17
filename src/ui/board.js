// Brett mit Pfeilen auf Basis von chessground.
import { Chessground } from 'chessground';
import { Chess } from 'chess.js';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import { h } from './dom.js';

export const ARROW = { best: 'green', mine: 'red', threat: 'yellow', info: 'blue' };

/** Pfeil-Liste in chessground-Form. arrows: [{uci, kind}] */
export function shapes(arrows) {
  return (arrows || [])
    .filter((a) => a && a.uci && a.uci.length >= 4)
    .map((a) => ({ orig: a.uci.slice(0, 2), dest: a.uci.slice(2, 4), brush: ARROW[a.kind] || 'blue' }));
}

export function legalDests(fen) {
  const c = new Chess(fen);
  const dests = new Map();
  for (const m of c.moves({ verbose: true })) {
    if (!dests.has(m.from)) dests.set(m.from, []);
    dests.get(m.from).push(m.to);
  }
  return dests;
}

/**
 * Erzeugt ein Brett. opts: { fen, orientation 'w'|'b', lastMove [from,to], arrows, onMove(from,to) }
 */
export function createBoard(opts) {
  const el = h('div.board');
  const wrap = h('div.board-wrap', el);
  let api = null;
  const config = (o) => {
    const c = new Chess(o.fen);
    const turn = c.turn() === 'w' ? 'white' : 'black';
    return {
      fen: o.fen,
      orientation: (o.orientation || 'w') === 'w' ? 'white' : 'black',
      turnColor: turn,
      lastMove: o.lastMove || undefined,
      check: c.inCheck() ? turn : false,
      coordinates: true,
      viewOnly: !o.onMove,
      animation: { enabled: true, duration: 180 },
      movable: o.onMove
        ? { free: false, color: turn, dests: legalDests(o.fen), showDests: true, events: { after: (from, to) => o.onMove(from, to) } }
        : { color: undefined, dests: new Map() },
      premovable: { enabled: false },
      draggable: { enabled: !!o.onMove, showGhost: true },
      selectable: { enabled: !!o.onMove },
      highlight: { lastMove: true, check: true },
      drawable: { enabled: false, visible: true, autoShapes: shapes(o.arrows) },
    };
  };
  // chessground braucht ein Element im DOM mit Größe: nach dem Einhängen initialisieren
  requestAnimationFrame(() => {
    api = Chessground(el, config(opts));
  });
  return {
    el: wrap,
    update(o) {
      opts = { ...opts, ...o };
      if (api) {
        api.set(config(opts));
        api.setAutoShapes(shapes(opts.arrows));
      }
    },
    setArrows(arrows) {
      opts.arrows = arrows;
      if (api) api.setAutoShapes(shapes(arrows));
    },
    destroy() { if (api) api.destroy(); },
  };
}
