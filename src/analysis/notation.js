// Deutsche Zugbeschreibung: "Springer f3", "Turm schlägt e7 Schach", "kurze Rochade".
import { Chess } from 'chess.js';

export const PIECE_NAME = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
// Akkusativ mit bestimmtem Artikel: "den Läufer", "die Dame"
export const PIECE_ACC = { p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' };
// Nominativ mit bestimmtem Artikel
export const PIECE_NOM = { p: 'der Bauer', n: 'der Springer', b: 'der Läufer', r: 'der Turm', q: 'die Dame', k: 'der König' };
export const PIECE_DAT = { p: 'dem Bauern', n: 'dem Springer', b: 'dem Läufer', r: 'dem Turm', q: 'der Dame', k: 'dem König' };

/**
 * Beschreibt einen verbose-Zug von chess.js auf Deutsch.
 * @param {object} m  chess.js Move (verbose)
 * @param {Chess} [before] Stellung vor dem Zug, um Mehrdeutigkeiten aufzulösen
 */
export function germanMove(m, before) {
  if (!m) return '';
  let txt;
  if (m.flags && m.flags.includes('k')) txt = 'kurze Rochade';
  else if (m.flags && m.flags.includes('q')) txt = 'lange Rochade';
  else {
    const name = PIECE_NAME[m.piece];
    let origin = '';
    if (m.piece !== 'p' && before) {
      const same = before.moves({ verbose: true }).filter(
        (x) => x.piece === m.piece && x.to === m.to && x.from !== m.from && !(x.promotion && x.promotion !== m.promotion)
      );
      if (same.length) origin = ` von ${m.from}`;
    }
    txt = m.captured ? `${name}${origin} schlägt ${m.to}` : `${name}${origin} ${m.to}`;
    if (m.piece === 'p' && m.captured) txt = `Bauer ${m.from} schlägt ${m.to}`;
    if (m.flags && m.flags.includes('e')) txt += ' en passant';
    if (m.promotion) txt += `${m.captured ? ' und' : ''} wird ${PIECE_NAME[m.promotion]}`;
  }
  if (m.san && m.san.endsWith('#')) txt += ' Matt';
  else if (m.san && m.san.endsWith('+')) txt += ' Schach';
  return txt;
}

export function uciToObj(uci) {
  if (!uci || uci.length < 4) return null;
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined };
}

/** Spielt einen UCI-Zug auf einer Kopie und gibt den verbose-Zug zurück (oder null). */
export function tryMove(chess, uci) {
  const o = uciToObj(uci);
  if (!o) return null;
  try {
    return chess.move(o);
  } catch {
    return null;
  }
}

/** Deutsche Beschreibung eines UCI-Zugs in einer FEN-Stellung. */
export function germanUci(fen, uci) {
  const c = new Chess(fen);
  const before = new Chess(fen);
  const m = tryMove(c, uci);
  return m ? germanMove(m, before) : uci;
}

/** Variante (Liste UCI) als deutsche Zugfolge, max n Halbzüge. */
export function germanLine(fen, pv, n = 4) {
  const c = new Chess(fen);
  const out = [];
  for (const uci of (pv || []).slice(0, n)) {
    const before = new Chess(c.fen());
    const m = tryMove(c, uci);
    if (!m) break;
    out.push(germanMove(m, before));
  }
  return out;
}

/** Bewertung (Bauern, aus meiner Sicht) als Text "+1,2" */
export function fmtPawns(v, digits = 1) {
  if (v == null || Number.isNaN(v)) return '?';
  const s = Math.abs(v).toFixed(digits).replace('.', ',');
  if (Math.abs(v) < 0.05) return '0,0';
  return (v > 0 ? '+' : '−') + s;
}

export function fmtSeconds(s) {
  if (s == null) return '?';
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return `${m}:${String(r).padStart(2, '0')} min`;
}

export function moveNumberLabel(ply) {
  // ply 0 = erster Zug von Weiß
  const n = Math.floor(ply / 2) + 1;
  return ply % 2 === 0 ? `${n}.` : `${n}...`;
}
