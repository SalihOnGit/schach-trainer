// Bedenkzeit pro Zug aus [%clk]-Kommentaren und kritische Momente (Regel 8).
import { Chess } from 'chess.js';
import { attackedPieces } from './material.js';

export function parseClock(str) {
  const p = str.split(':').map(Number);
  if (p.some((x) => Number.isNaN(x))) return null;
  return p.reduce((acc, x) => acc * 60 + x, 0);
}

/** Liest "900+10" bzw. "600+5". Fernschach ("1/259200") liefert null. */
export function parseTimeControl(tc) {
  if (!tc || tc.includes('/')) return null;
  const [base, inc] = tc.split('+').map(Number);
  if (Number.isNaN(base)) return null;
  return { base, inc: inc || 0 };
}

/** Alle Uhrzeiten in PGN-Reihenfolge (eine pro Halbzug). */
export function extractClocks(pgn) {
  const out = [];
  const re = /\[%clk\s+([\d:.]+)\]/g;
  let m;
  while ((m = re.exec(pgn))) out.push(parseClock(m[1]));
  return out;
}

/**
 * Sekunden pro Halbzug. Verbrauch = vorherige eigene Uhr minus aktuelle Uhr plus Inkrement.
 */
export function moveTimes(pgn, timeControl, plyCount) {
  const tc = parseTimeControl(timeControl);
  const clocks = extractClocks(pgn);
  if (!tc || clocks.length < plyCount) return null;
  const last = { 0: tc.base, 1: tc.base };
  const out = [];
  for (let i = 0; i < plyCount; i++) {
    const side = i % 2;
    const c = clocks[i];
    if (c == null) { out.push(null); continue; }
    const spent = Math.max(0, last[side] - c + tc.inc);
    out.push(Math.round(spent * 10) / 10);
    last[side] = c;
  }
  return out;
}

/** Kritisch = im Schach, Schlagzug möglich oder eigene Figur angegriffen. */
export function isCriticalPosition(fen) {
  const c = new Chess(fen);
  if (c.inCheck()) return { critical: true, reason: 'Schach' };
  if (c.moves({ verbose: true }).some((m) => m.captured)) return { critical: true, reason: 'Schlagzug möglich' };
  if (attackedPieces(c, c.turn()).length) return { critical: true, reason: 'Figur angegriffen' };
  return { critical: false, reason: null };
}

export const FAST_SECONDS = 20;
