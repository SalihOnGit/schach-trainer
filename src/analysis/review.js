// Zugbewertung wie im Chess.com-Partiebericht: Brillant, Großartig, Bester Zug, ... Patzer.
// Grundlage ist die Gewinnwahrscheinlichkeit (Formel wie bei Lichess) statt reiner Bauernwerte,
// damit ein Fehler bei +8 weniger zählt als bei 0,0.
import { Chess } from 'chess.js';
import { seeMove, VALUE } from './material.js';

export const MOVE_CLASSES = {
  brillant: { label: 'Brillant', symbol: '!!', color: '#26c2a3', text: 'Starkes Opfer, das die Engine bestätigt.' },
  grossartig: { label: 'Großartig', symbol: '!', color: '#749bbf', text: 'Fehler des Gegners sofort richtig bestraft.' },
  bester: { label: 'Bester Zug', symbol: '★', color: '#81b64c', text: 'Der Zug der Engine.' },
  ausgezeichnet: { label: 'Ausgezeichnet', symbol: '👍', color: '#81b64c', text: 'Fast so gut wie der beste Zug.' },
  gut: { label: 'Gut', symbol: '✓', color: '#95b776', text: 'Solide, kleiner Verlust.' },
  buch: { label: 'Buch', symbol: '📖', color: '#a88865', text: 'Normaler Eröffnungszug.' },
  erzwungen: { label: 'Erzwungen', symbol: '□', color: '#8a8a8a', text: 'Es gab nur diesen einen Zug.' },
  ungenau: { label: 'Ungenau', symbol: '?!', color: '#f7c631', text: 'Etwas verschenkt.' },
  fehler: { label: 'Fehler', symbol: '?', color: '#ffa459', text: 'Deutlich verschlechtert.' },
  verpasst: { label: 'Verpasst', symbol: '✕', color: '#ff7769', text: 'Gewinnchance nicht genutzt.' },
  patzer: { label: 'Patzer', symbol: '??', color: '#fa412d', text: 'Grober Fehler, der viel kostet.' },
};

export const CLASS_ORDER = ['brillant', 'grossartig', 'bester', 'ausgezeichnet', 'gut', 'buch', 'erzwungen', 'ungenau', 'fehler', 'verpasst', 'patzer'];

/** Centipawns aus Sicht von color (Matt = ±10000, kürzeres Matt etwas mehr). */
export function cpFor(e, color) {
  if (!e) return 0;
  if (e.mate != null) {
    if (e.mate === 0) return e.matedSide === color ? -10000 : 10000;
    const n = color === 'w' ? e.mate : -e.mate;
    return n > 0 ? 10000 - n * 10 : -10000 - n * 10;
  }
  return color === 'w' ? e.cp || 0 : -(e.cp || 0);
}

/** Gewinnwahrscheinlichkeit in Prozent (0 bis 100). */
export function winPct(cp) {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Genauigkeit eines Zuges (0 bis 100) aus dem Verlust an Gewinnwahrscheinlichkeit. */
export function moveAccuracy(winBefore, winAfter) {
  const d = Math.max(0, winBefore - winAfter);
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * d) - 3.1669 + 1));
}

function gameAccuracy(list) {
  if (!list.length) return null;
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  const harmonic = list.length / list.reduce((a, b) => a + 1 / Math.max(5, b), 0);
  return Math.round(((mean + harmonic) / 2) * 10) / 10;
}

/** Opfer: Nach dem Zug verliert man netto mindestens 2 Punkte Material, wenn der Gegner die Figur schlägt. */
function isSacrifice(fenBefore, fenAfter, m) {
  if (m.piece === 'p' || m.piece === 'k' || m.promotion) return false;
  const gained = m.captured ? VALUE[m.captured] : 0;
  const after = new Chess(fenAfter);
  const caps = after.moves({ verbose: true }).filter((x) => x.to === m.to && x.captured);
  const lost = caps.reduce((mx, x) => Math.max(mx, seeMove(fenAfter, x)), 0);
  return lost - gained >= 2;
}

/**
 * @param {Array} moves verbose Züge (aus parseGame)
 * @param {string[]} fens Stellungen vor jedem Halbzug (+ Endstellung)
 * @param {Array} evals Engine-Bewertungen pro Stellung (Sicht von Weiß)
 */
export function reviewGame(moves, fens, evals) {
  const cls = [];
  const acc = { w: [], b: [] };
  const counts = { w: {}, b: {} };
  const ep = []; // Verlust an erwarteten Punkten (0 bis 1) pro Halbzug
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const side = m.color;
    const a = evals[i];
    const b = evals[i + 1];
    if (!a || !b) { cls.push(null); ep.push(0); continue; }
    const playedBest = a.best && a.best === m.from + m.to + (m.promotion || '');
    const wb = winPct(cpFor(a, side));
    const wa = playedBest ? wb : Math.min(wb, winPct(cpFor(b, side)));
    const loss = Math.max(0, (wb - wa) / 100);
    ep.push(loss);
    const pos = new Chess(fens[i]);
    let k;
    if (pos.moves().length === 1) k = 'erzwungen';
    else {
      if (playedBest || loss <= 0.001) k = 'bester';
      else if (loss <= 0.02) k = 'ausgezeichnet';
      else if (loss <= 0.05) k = 'gut';
      else if (loss <= 0.10) k = 'ungenau';
      else if (loss <= 0.20) k = 'fehler';
      else k = 'patzer';
      const prevLoss = i > 0 ? ep[i - 1] : 0;
      const bestMove = a.best ? pos.moves({ verbose: true }).find((x) => x.from + x.to + (x.promotion || '') === a.best) : null;
      if ((k === 'fehler' || k === 'patzer') && wb >= 70 && wa >= 40 &&
          (prevLoss >= 0.10 || (bestMove && (bestMove.captured || bestMove.san.includes('+') || bestMove.san.includes('#'))))) {
        k = 'verpasst';
      } else if (loss <= 0.02) {
        const winBeforeOpp = i > 0 && evals[i - 1] ? winPct(cpFor(evals[i - 1], side)) : 50;
        // Brillant: Opfer, das die Engine bestätigt, und man stand vorher nicht schon klar auf Gewinn
        if (wb <= 85 && wa >= 50 && isSacrifice(fens[i], fens[i + 1], m)) k = 'brillant';
        // Großartig: Der Gegner hat aus einer offenen Stellung einen groben Fehler gemacht und du bestrafst ihn
        // mit einem ruhigen Zug (kein Schlagen, keine Umwandlung, kein Matt). In völlig gewonnener Stellung nie.
        else if (prevLoss >= 0.20 && winBeforeOpp <= 55 && wb >= 70 && wb <= 85 && !m.captured && !m.promotion && !m.san.includes('#')) k = 'grossartig';
        else if (i < 8) k = 'buch';
      }
    }
    cls.push(k);
    counts[side][k] = (counts[side][k] || 0) + 1;
    if (k !== 'erzwungen') acc[side].push(moveAccuracy(wb, wa));
  }
  return { cls, ep, counts, accuracy: { w: gameAccuracy(acc.w), b: gameAccuracy(acc.b) } };
}
