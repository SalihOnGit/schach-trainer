// Starke Züge: Was hast du richtig gemacht? Matt, Opfer, Fehler bestraft, Taktik, Drohung erkannt, Regel 8.
import { Chess } from 'chess.js';
import { seeMove, nullMoveFen, settleLine } from './material.js';
import { germanMove } from './notation.js';
import { materialText } from './explain.js';
import { winPct, cpFor } from './review.js';

export const GOOD_KINDS = {
  matt: { label: 'Matt gesetzt', icon: '♚', color: '#26c2a3' },
  brillant: { label: 'Brillant', icon: '!!', color: '#26c2a3' },
  grossartig: { label: 'Großartig', icon: '!', color: '#749bbf' },
  bestraft: { label: 'Fehler bestraft', icon: '⚔', color: '#81b64c' },
  taktik: { label: 'Taktik gefunden', icon: '✦', color: '#81b64c' },
  abgewehrt: { label: 'Drohung erkannt', icon: '🛡', color: '#e7a024' },
  regel8: { label: 'Regel 8 eingehalten', icon: '⏱', color: '#95b776' },
};
export const GOOD_ORDER = ['matt', 'brillant', 'grossartig', 'bestraft', 'taktik', 'abgewehrt', 'regel8'];

/** Größte Drohung des Gegners, wenn ich jetzt nichts täte (Nullzug). Schlagzug mit Gewinn oder Matt in 1. */
export function biggestThreat(fen) {
  const c = new Chess(fen);
  if (c.inCheck()) return null;
  const nf = nullMoveFen(fen);
  let n;
  try { n = new Chess(nf); } catch { return null; }
  let best = null;
  for (const m of n.moves({ verbose: true })) {
    const x = new Chess(nf);
    x.move(m);
    if (x.isCheckmate()) return { move: m, mate: true, gain: 99, text: germanMove(m, new Chess(nf)) };
    if (!m.captured) continue;
    const gain = seeMove(nf, m);
    if (gain >= 2 && (!best || gain > best.gain)) best = { move: m, mate: false, gain, text: germanMove(m, new Chess(nf)) };
  }
  return best;
}

/** Hat der Gegner in dieser Stellung (er ist am Zug) einen Schlagzug mit Gewinn oder Matt in 1? */
function opponentHasShot(fen) {
  const c = new Chess(fen);
  for (const m of c.moves({ verbose: true })) {
    const x = new Chess(fen);
    x.move(m);
    if (x.isCheckmate()) return true;
    if (m.captured && seeMove(fen, m) >= 2) return true;
  }
  return false;
}

const label = (ply) => `Zug ${Math.floor(ply / 2) + 1}`;

/**
 * @returns {{ list: Array, counts: object, threatsSeen: number }}
 */
export function findGoodMoves({ moves, fens, evals, my, cls, ep, plies, evalTexts }) {
  const list = [];
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (m.color !== my) continue;
    const k = cls[i];
    if (!k || k === 'erzwungen') continue;
    const good = ep[i] <= 0.02;
    const prev = moves[i - 1];
    const text = plies[i].text;
    const base = { ply: i, fen: fens[i], uci: m.from + m.to + (m.promotion || ''), text, evalBefore: evalTexts[i], evalAfter: evalTexts[i + 1] };
    const wa = evals[i + 1] ? winPct(cpFor(evals[i + 1], my)) : 50;

    if (m.san.includes('#')) { list.push({ ...base, kind: 'matt', sentence: `${text}. Sauber zu Ende gespielt.` }); continue; }
    if (k === 'brillant') { list.push({ ...base, kind: 'brillant', sentence: `${text} ist ein Opfer, und die Engine bestätigt es. So etwas finden auf deinem Niveau nur wenige.` }); continue; }
    const prevText = prev ? plies[i - 1].text : '';
    if (k === 'grossartig') { list.push({ ...base, kind: 'grossartig', sentence: `Der Gegner spielt ${prevText}, und du findest sofort ${text}. Die Bewertung steht jetzt bei ${evalTexts[i + 1]}.` }); continue; }
    if (!good || i < 2) continue;
    const prevEp = ep[i - 1] || 0;
    if (prevEp >= 0.15 && wa >= 65) {
      list.push({ ...base, kind: 'bestraft', sentence: `Der Gegner patzt mit ${prevText}. Du bestrafst es direkt mit ${text}: Bewertung von ${evalTexts[i - 1]} auf ${evalTexts[i + 1]}.` });
      continue;
    }
    const recapture = prev && prev.captured && m.to === prev.to;
    const wb = winPct(cpFor(evals[i], my));
    // Taktik nur, solange die Partie noch offen ist (sonst zählt jeder Bauernzug im gewonnenen Endspiel)
    if (!recapture && !m.promotion && wb <= 85 && evals[i + 1]) {
      const st = settleLine(fens[i], [base.uci, ...(evals[i + 1].pv || [])], my);
      if (st.delta >= 2) {
        list.push({ ...base, kind: 'taktik', gain: st.delta, sentence: `Mit ${text} gewinnst du ${materialText(st.delta)}. Taktik gesehen und genommen.` });
        continue;
      }
    }
    const threat = biggestThreat(fens[i]);
    if (threat && !opponentHasShot(fens[i + 1])) {
      list.push({ ...base, kind: 'abgewehrt', threat: threat.move.from + threat.move.to, gain: threat.gain,
        sentence: `Der Gegner drohte ${threat.text}${threat.mate ? ' mit Matt' : ''}. Du hast es gesehen und mit ${text} richtig reagiert. Genau das ist Frage 1.` });
      continue;
    }
    const p = plies[i];
    if (p.critical && p.seconds != null && p.seconds >= 20 && (k === 'bester' || k === 'ausgezeichnet')) {
      list.push({ ...base, kind: 'regel8', sentence: `Kritische Stellung (${p.criticalReason}). Du hast dir ${Math.round(p.seconds)} Sekunden genommen und ${text} gefunden. Genau so geht Regel 8.` });
    }
  }
  const counts = {};
  for (const g of list) counts[g.kind] = (counts[g.kind] || 0) + 1;
  return { list, counts, threatsSeen: counts.abgewehrt || 0 };
}

/** Bis zu 3 Höhepunkte für die Anzeige: nach Wichtigkeit, jede Art höchstens zweimal, Regel 8 höchstens einmal. */
export function pickHighlights(list, n = 3) {
  const sorted = [...list].sort((a, b) => GOOD_ORDER.indexOf(a.kind) - GOOD_ORDER.indexOf(b.kind) || (b.gain || 0) - (a.gain || 0));
  const out = [];
  const per = {};
  for (const g of sorted) {
    if (out.some((o) => o.kind === g.kind && Math.abs(o.ply - g.ply) <= 4)) continue; // gleiche Kombination nur einmal
    const max = g.kind === 'regel8' ? 1 : 2;
    if ((per[g.kind] || 0) >= max) continue;
    per[g.kind] = (per[g.kind] || 0) + 1;
    out.push(g);
    if (out.length >= n) break;
  }
  return out.sort((a, b) => a.ply - b.ply);
}

export { label as moveLabel };
