// Materialwerte, Materialbilanz entlang von Varianten, Abtauschberechnung.
import { Chess } from 'chess.js';
import { tryMove } from './notation.js';

export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const other = (c) => (c === 'w' ? 'b' : 'w');

/** Materialbilanz aus Sicht von color (eigene minus gegnerische Punkte). */
export function materialBalance(chess, color) {
  let s = 0;
  for (const row of chess.board()) for (const sq of row) {
    if (!sq) continue;
    s += sq.color === color ? VALUE[sq.type] : -VALUE[sq.type];
  }
  return s;
}

/**
 * Spielt eine Variante ab und liefert die Materialbilanz an einem "ruhigen" Punkt.
 * Ruhig = mindestens minPlies gespielt und der nächste Zug der Variante ist kein Schlagzug.
 * Gibt außerdem Liste der geschlagenen Figuren zurück.
 */
export function settleLine(fen, pv, color, { maxPlies = 10, minPlies = 2 } = {}) {
  const c = new Chess(fen);
  const start = materialBalance(c, color);
  const moves = [];
  let settledIdx = 0;
  let balance = start;
  const list = (pv || []).slice(0, maxPlies);
  for (let i = 0; i < list.length; i++) {
    const m = tryMove(c, list[i]);
    if (!m) break;
    moves.push(m);
  }
  // Bilanz nach jedem Halbzug
  const c2 = new Chess(fen);
  const bal = [start];
  for (const m of moves) {
    c2.move({ from: m.from, to: m.to, promotion: m.promotion });
    bal.push(materialBalance(c2, color));
  }
  settledIdx = moves.length;
  for (let k = Math.min(minPlies, moves.length); k <= moves.length; k++) {
    const next = moves[k];
    if (!next || (!next.captured && !next.promotion)) { settledIdx = k; break; }
  }
  balance = bal[settledIdx];
  const used = moves.slice(0, settledIdx);
  return {
    start,
    balance,
    delta: balance - start,
    moves: used,
    lost: used.filter((m) => m.captured && m.color !== color).map((m) => m.captured),
    won: used.filter((m) => m.captured && m.color === color).map((m) => m.captured),
    mated: c2.isCheckmate(),
  };
}

/**
 * Statische Abtauschbewertung auf einem Feld mit legalen Zügen (berücksichtigt Fesselungen).
 * Liefert den Materialgewinn für die Seite am Zug, wenn sie mit "move" beginnt.
 */
export function seeMove(fen, move) {
  const c = new Chess(fen);
  const m = tryMove(c, typeof move === 'string' ? move : move.from + move.to + (move.promotion || ''));
  if (!m) return 0;
  const gain = (m.captured ? VALUE[m.captured] : 0) + (m.promotion ? VALUE[m.promotion] - 1 : 0);
  return gain - seeSquare(c, m.to, 0);
}

function seeSquare(c, sq, depth) {
  if (depth > 12) return 0;
  const target = c.get(sq);
  if (!target) return 0;
  const caps = c.moves({ verbose: true }).filter((x) => x.to === sq && x.captured);
  if (!caps.length) return 0;
  caps.sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
  const x = caps[0];
  c.move({ from: x.from, to: x.to, promotion: x.promotion || (x.piece === 'p' && /[18]$/.test(x.to) ? 'q' : undefined) });
  const val = VALUE[target.type] - seeSquare(c, sq, depth + 1);
  c.undo();
  return Math.max(0, val);
}

/** Ist das Feld von color gedeckt/angegriffen? Liste der Angreifer-Figurentypen. */
export function attackerTypes(chess, square, byColor) {
  return chess.attackers(square, byColor).map((s) => chess.get(s).type);
}

/** Rückwärtszug: Figur bewegt sich Richtung eigene Grundreihe. */
export function isBackward(m) {
  if (!m || m.piece === 'p' || m.piece === 'k' && m.flags.includes('k')) return false;
  const fr = +m.from[1];
  const tr = +m.to[1];
  return m.color === 'w' ? tr < fr : tr > fr;
}

/** Stellung mit getauschter Zugpflicht (Nullzug), für Drohungsanalyse. */
export function nullMoveFen(fen) {
  const parts = fen.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  return parts.join(' ');
}

/** Felder der eigenen Figuren, die vom Gegner angegriffen werden. */
export function attackedPieces(chess, color) {
  const out = [];
  for (const row of chess.board()) for (const p of row) {
    if (p && p.color === color && p.type !== 'k' && chess.isAttacked(p.square, other(color))) out.push(p);
  }
  return out;
}
