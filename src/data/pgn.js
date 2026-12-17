// PGN einlesen: Kopfzeilen, Züge, Stellungen, Uhrzeiten.
import { Chess } from 'chess.js';

/** Zerlegt einen Text mit mehreren PGN-Partien. */
export function splitPgns(text) {
  const norm = text.replace(/\r\n?/g, '\n').trim();
  if (!norm) return [];
  const parts = norm.split(/\n\s*\n(?=\[Event )/);
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** Liefert Kopfzeilen, Züge (verbose, mit fenBefore) und Endstellung. */
export function parseGame(pgn) {
  const c = new Chess();
  c.loadPgn(pgn);
  const headers = c.getHeaders();
  const history = c.history({ verbose: true });
  const startFen = headers.FEN || new Chess().fen();
  const moves = history.map((m) => ({
    san: m.san, uci: m.from + m.to + (m.promotion || ''), from: m.from, to: m.to,
    piece: m.piece, captured: m.captured, promotion: m.promotion, color: m.color, flags: m.flags,
    fenBefore: m.before, fenAfter: m.after,
  }));
  const fens = moves.length ? [moves[0].fenBefore, ...moves.map((m) => m.fenAfter)] : [startFen];
  return { headers, moves, fens, finalFen: c.fen(), isCheckmate: c.isCheckmate(), isDraw: c.isDraw() };
}

/** Grobe Zeitklasse wie bei Chess.com (Basis + 40 × Inkrement). */
export function timeClassFromTc(tc) {
  if (!tc || tc === '-') return 'rapid';
  if (tc.includes('/')) return 'daily';
  const [b, i] = tc.split('+').map(Number);
  const est = (b || 0) + 40 * (i || 0);
  if (est < 180) return 'bullet';
  if (est < 600) return 'blitz';
  return 'rapid';
}

/** Startzeit aus UTCDate/UTCTime (Chess.com) bzw. Date/StartTime. */
export function startTimeFromHeaders(h) {
  const d = h.UTCDate || h.Date;
  const t = h.UTCTime || h.StartTime || '12:00:00';
  if (!d || d.includes('?')) return null;
  const iso = `${d.replace(/\./g, '-')}T${t}${h.UTCDate ? 'Z' : ''}`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

export function simpleHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Baut einen manuellen Partie-Datensatz aus PGN.
 * @param {string} pgn
 * @param {string} username  eigener Name (zum Erkennen der Farbe)
 * @param {'w'|'b'|null} forcedColor
 */
export function gameFromPgn(pgn, username, forcedColor = null) {
  const g = parseGame(pgn);
  const h = g.headers;
  const u = (username || '').toLowerCase();
  let myColor = forcedColor;
  if (!myColor) {
    if ((h.Black || '').toLowerCase() === u) myColor = 'b';
    else myColor = 'w';
  }
  const me = myColor === 'w' ? 'White' : 'Black';
  const op = myColor === 'w' ? 'Black' : 'White';
  let result = 'draw';
  if (h.Result === '1-0') result = myColor === 'w' ? 'win' : 'loss';
  else if (h.Result === '0-1') result = myColor === 'b' ? 'win' : 'loss';
  else if (h.Result === '*') result = 'unknown';
  const start = startTimeFromHeaders(h);
  const link = h.Link || h.Site || '';
  const ccId = (link.match(/chess\.com\/game\/(?:live|daily)\/(\d+)/) || [])[1];
  return {
    id: ccId ? `cc-${ccId}` : `pgn-${simpleHash(pgn)}`,
    source: 'pgn',
    url: link.startsWith('http') ? link : null,
    pgn,
    timeClass: timeClassFromTc(h.TimeControl),
    timeControl: h.TimeControl || null,
    rated: true,
    startTime: start,
    endTime: start ?? Date.now(),
    myColor,
    me: { name: h[me] || 'Ich', rating: Number(h[`${me}Elo`]) || null },
    opp: { name: h[op] || 'Gegner', rating: Number(h[`${op}Elo`]) || null },
    result,
    reason: h.Termination || '',
    opening: openingName(h),
    plyCount: g.moves.length,
  };
}

export function openingName(h) {
  if (h.ECOUrl) {
    const slug = h.ECOUrl.split('/').pop();
    return decodeURIComponent(slug).replace(/-/g, ' ').replace(/\.{3}/g, '').slice(0, 60);
  }
  return h.Opening || h.ECO || '';
}
