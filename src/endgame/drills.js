// Endspiel-Matt-Übungen: zufällige, legale Startstellungen und die Technik dazu.
import { Chess } from 'chess.js';

const PATT_TIP = 'Vor jedem Zug: Hat sein König danach noch ein Feld? Wenn nicht und es ist kein Schach, ist es Patt und nur Remis. Mit Schach kann es nie Patt sein.';

export const DRILLS = [
  {
    id: 'kq', title: 'Dame und König', short: 'Dame', pieces: ['Q'], target: 10, centerKing: true,
    steps: [
      'Stell die Dame einen Springerzug vom gegnerischen König entfernt. Dann steckt er in einer Box.',
      'Zieht der König, ziehst du die Dame mit und machst die Box kleiner, bis er am Rand steht.',
      'Steht er am Rand: keinen Damenzug mehr, der ihn ganz einsperrt. Hol erst deinen König heran.',
      'Dann Matt mit der Dame direkt vor seinem König, gedeckt von deinem König.',
    ],
  },
  {
    id: 'kr', title: 'Turm und König', short: 'Turm', pieces: ['R'], target: 20, centerKing: true,
    steps: [
      'Der Turm schneidet den König ab: Er sperrt eine Linie oder Reihe, über die der König nicht darf.',
      'Bring deinen König heran, bis sich die Könige gegenüberstehen. Dann Turmschach, die Box wird kleiner.',
      'Steht er am Rand und dein König genau gegenüber: Turmschach auf der Randreihe ist Matt.',
      'Greift sein König deinen Turm an: Turm weit weg auf die andere Seite derselben Reihe ziehen.',
    ],
  },
  {
    id: 'krr', title: 'Zwei Türme (Treppenmatt)', short: '2 Türme', pieces: ['R', 'R'], target: 8, centerKing: true, noQuickMate: true,
    steps: [
      'Ein Turm sperrt eine Reihe ab, der andere gibt auf der nächsten Reihe Schach.',
      'Abwechselnd weiter, Reihe für Reihe, bis der König am Rand steht. Dein König bleibt einfach stehen.',
      'Kommt der König an einen Turm heran: Diesen Turm weit weg auf die andere Seite derselben Reihe stellen.',
    ],
  },
  {
    id: 'kqr', title: 'Dame und Turm', short: 'Dame + Turm', pieces: ['Q', 'R'], target: 6, centerKing: true, noQuickMate: true,
    steps: [
      'Wie das Treppenmatt: Dame und Turm geben abwechselnd Schach, Reihe für Reihe.',
      'Halte beide weit weg vom König, damit er sie nicht angreifen kann.',
    ],
  },
  {
    id: 'big', title: 'Übermacht: Dame und zwei Türme', short: 'Übermacht', pieces: ['Q', 'R', 'R'], target: 6, centerKing: true,
    steps: [
      'Mit so viel Material ist nicht das Matt schwer, sondern das Patt zu vermeiden.',
      'Gib möglichst mit jedem Zug Schach. Dann kann es kein Patt sein.',
      'Zwei schwere Figuren reichen für das Treppenmatt. Die dritte bleibt weit weg und stört nicht.',
    ],
  },
].map((d) => ({ ...d, patt: PATT_TIP }));

const FILES = 'abcdefgh';
const sqName = (f, r) => FILES[f] + (r + 1);
const rnd = (n) => Math.floor(Math.random() * n);

/** Zufällige Startstellung: Weiß am Zug, kein Schach, nichts hängt am schwarzen König, kein Matt in 1. */
export function randomStart(drill, random = rnd) {
  for (let tries = 0; tries < 500; tries++) {
    const board = {};
    const bk = drill.centerKing ? [2 + random(4), 2 + random(4)] : [random(8), random(8)];
    board[sqName(...bk)] = 'k';
    const near = (a, b) => Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1;
    const wk = [random(8), random(8)];
    if (near(wk, bk) || board[sqName(...wk)]) continue;
    board[sqName(...wk)] = 'K';
    let ok = true;
    for (const p of drill.pieces) {
      const sq = [random(8), random(8)];
      if (board[sqName(...sq)] || near(sq, bk)) { ok = false; break; }
      board[sqName(...sq)] = p;
    }
    if (!ok) continue;
    const rows = [];
    for (let r = 7; r >= 0; r--) {
      let row = '', empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = board[sqName(f, r)];
        if (p) { if (empty) row += empty; empty = 0; row += p; } else empty++;
      }
      if (empty) row += empty;
      rows.push(row);
    }
    const fen = `${rows.join('/')} w - - 0 1`;
    let c;
    try { c = new Chess(fen); } catch { continue; }
    if (c.isAttacked(sqName(...bk), 'w')) continue; // Schwarz stünde im Schach, obwohl Weiß am Zug ist
    if (c.isGameOver()) continue;
    if (c.moves({ verbose: true }).some((m) => { const x = new Chess(fen); x.move(m); return x.isCheckmate() || x.isStalemate(); })) continue;
    if (drill.noQuickMate && mateInTwo(fen)) continue;
    return fen;
  }
  return null;
}

/** Gibt es ein erzwungenes Matt in 2 für Weiß? (Damit die Übung nicht zu leicht startet.) */
function mateInTwo(fen) {
  const c = new Chess(fen);
  return c.moves().some((mv) => {
    const x = new Chess(fen);
    x.move(mv);
    if (x.isGameOver()) return false;
    return x.moves().every((rp) => {
      const y = new Chess(x.fen());
      y.move(rp);
      return y.moves().some((z) => { const w = new Chess(y.fen()); w.move(z); return w.isCheckmate(); });
    });
  });
}
