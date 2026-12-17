// Repertoire-Check: erste Abweichung von meinen Zielbildern.
import { Chess } from 'chess.js';
import { germanMove } from './notation.js';

/** Schlüssel eines Zuges: "Nf3", "d4", "exd5", "O-O". */
export function moveKey(m) {
  if (m.flags.includes('k')) return 'O-O';
  if (m.flags.includes('q')) return 'O-O-O';
  if (m.piece === 'p') return m.captured ? `${m.from[0]}x${m.to}` : m.to;
  return m.piece.toUpperCase() + m.to;
}

export const PLANS = {
  white_e5: {
    title: 'Weiß gegen 1...e5',
    text: 'Springer f3, Läufer c4, rochieren, d3, c3, h3, Turm e1, Springer d2 über f1 nach g3, dann d4',
    ordered: ['e4'],
    set: ['Nf3', 'Bc4', 'O-O', 'd3', 'c3', 'h3', 'Re1', 'Nd2', 'Nf1', 'Ng3'],
    late: ['d4'],
  },
  white_d5: { title: 'Weiß gegen 1...d5', text: 'e schlägt d5', ordered: ['e4', 'exd5'], set: [] },
  white_other: {
    title: 'Weiß gegen alles andere',
    text: 'd4, Springer f3, Läufer d3, rochieren, Turm e1, Plan e5',
    ordered: ['e4'],
    set: ['d4', 'Nf3', 'Bd3', 'O-O', 'Re1'],
    late: ['e5'],
  },
  black_e4: {
    title: 'Schwarz gegen 1.e4',
    text: 'e5, immer Springer c6 (nie Springer f6 im 2. Zug), dann Läufer c5, Springer f6, d6, rochieren, h6. Gegen Läufer b5: Springer f6, Läufer e7, d6, rochieren. Gegen d4: e schlägt d4',
    ordered: ['e5', 'Nc6'],
    set: ['Bc5', 'Nf6', 'd6', 'O-O', 'h6'],
  },
  black_other: {
    title: 'Schwarz gegen alles andere',
    text: 'd5, Springer f6, e6, Läufer e7, rochieren, Springer d7, Plan c5',
    ordered: ['d5'],
    set: ['Nf6', 'e6', 'Be7', 'O-O', 'Nd7'],
    late: ['c5'],
  },
};

const RUY_SET = ['Nf6', 'Be7', 'd6', 'O-O'];

/**
 * @param {Array} moves verbose Züge mit fenBefore (aus parseGame)
 * @param {'w'|'b'} myColor
 * @param {number[]} losses Verlust pro Halbzug
 * @param {Array} evalTexts Bewertungstexte vor jedem Halbzug (meine Sicht)
 */
export function checkRepertoire(moves, myColor, losses = [], evalTexts = []) {
  if (!moves.length) return null;
  let planId;
  if (myColor === 'b') planId = moves[0].san === 'e4' ? 'black_e4' : 'black_other';
  else if (moves[0].san !== 'e4') planId = 'white_other';
  else if (!moves[1]) planId = 'white_other';
  else if (moves[1].san === 'e5') planId = 'white_e5';
  else if (moves[1].san === 'd5') planId = 'white_d5';
  else planId = 'white_other';
  const plan = PLANS[planId];
  const ordered = [...plan.ordered];
  let set = [...plan.set];
  let late = [...(plan.late || [])];
  const LATE_AFTER = 4; // "Plan"-Züge (d4, e5, c5) zählen, sobald höchstens 4 Aufbauzüge fehlen
  const played = [];
  let ruy = false;

  for (let i = 0; i < moves.length && i < 40; i++) {
    const m = moves[i];
    if (m.color !== myColor) continue;
    if (!ordered.length && !set.length && !late.length) break;
    const pos = new Chess(m.fenBefore);
    const legal = pos.moves({ verbose: true });
    const legalKeys = new Set(legal.map(moveKey));
    const prev = moves[i - 1];

    // Gegen Läufer b5 (Spanisch) wechselt der Plan
    if (planId === 'black_e4' && !ruy && !ordered.length && set.includes('Bc5') &&
        moves.slice(0, i).some((x) => x.color !== myColor && x.piece === 'b' && x.to === 'b5')) {
      ruy = true;
      set = RUY_SET.filter((k) => !played.includes(k));
    }

    let expected = ordered.length ? [ordered[0]] : set.length > LATE_AFTER ? set : [...set, ...late];
    if (planId === 'white_e5') expected = ordered.length ? expected : set.filter((k) => !['Nf1', 'Ng3'].includes(k) || played.includes('Nd2')).concat(set.length <= LATE_AFTER ? late : []);
    let special = false;
    if (planId === 'black_e4' && prev && prev.piece === 'p' && prev.to === 'd4' && legalKeys.has('exd4')) {
      expected = ['exd4'];
      special = true;
    }
    const key = moveKey(m);
    if (expected.includes(key)) {
      played.push(key);
      if (!special) {
        if (ordered.length) ordered.shift();
        else { set = set.filter((k) => k !== key); late = late.filter((k) => k !== key); }
      }
      continue;
    }
    if (pos.inCheck()) continue; // erzwungen
    if (prev && prev.captured && m.to === prev.to && m.captured) continue; // Zurückschlagen
    const possible = expected.filter((k) => legalKeys.has(k));
    if (!possible.length) continue; // Plan gerade nicht spielbar
    const expectedText = possible.map((k) => germanMove(legal.find((x) => moveKey(x) === k), pos));
    const loss = losses[i] || 0;
    return {
      planId, planTitle: ruy ? 'Schwarz gegen 1.e4 mit Läufer b5' : plan.title, planText: plan.text,
      deviated: true, ply: i, moveNo: Math.floor(i / 2) + 1,
      played: germanMove(m, pos), expected: expectedText,
      loss, harmful: loss >= 0.5, evalBefore: evalTexts[i], evalAfter: evalTexts[i + 1],
    };
  }
  return { planId, planTitle: ruy ? 'Schwarz gegen 1.e4 mit Läufer b5' : plan.title, planText: plan.text, deviated: false };
}
