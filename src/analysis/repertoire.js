// Repertoire: ein Aufbau pro Farbe, der gegen fast alles funktioniert.
// Der Check meldet nur Abweichungen, die wirklich etwas gekostet haben,
// und nur dann, wenn ein Planzug der beste Zug gewesen wäre.
import { Chess } from 'chess.js';
import { germanMove } from './notation.js';

/** Schlüssel eines Zuges: "Nf3", "d4", "exd5", "O-O". */
export function moveKey(m) {
  if (m.flags.includes('k')) return 'O-O';
  if (m.flags.includes('q')) return 'O-O-O';
  if (m.piece === 'p') return m.captured ? `${m.from[0]}x${m.to}` : m.to;
  return m.piece.toUpperCase() + m.to;
}

const WHITE_SLOTS = [['Nf3'], ['Bc4', 'Be2', 'Bd3', 'Bb5'], ['Nc3'], ['d3', 'd4'], ['O-O'], ['h3']];
const BLACK_SLOTS = [['c6'], ['d5'], ['Bf5', 'Bg4'], ['e6'], ['Nf6'], ['Nd7'], ['Bd6', 'Be7'], ['O-O']];

const WHITE_TEXT = 'Immer der gleiche Aufbau: Springer f3, Läufer c4 (geht das nicht, Läufer e2 oder d3), Springer c3, d3 (ohne gegnerischen Bauern e5 auch d4), rochieren, h3. Greift ein Bauer d5 deinen Bauern e4 an: e schlägt d5. Kein Springer g5 und kein Läufer schlägt f7 in den ersten 10 Zügen.';
const BLACK_TEXT = 'Immer das gleiche Bild: Bauern c6, d5, e6. Erst den Läufer nach f5 (oder g4), dann e6. Springer f6 und d7, Läufer d6 oder e7, rochieren. Gegen 1.e4 zuerst c6, dann d5. Gegen alles andere zuerst d5, dann c6. Nie Springer c6 vor dem Bauern c6.';

export const PLANS = {
  white_e5: { title: 'Weiß gegen 1...e5', text: WHITE_TEXT, side: 'w' },
  white_d5: { title: 'Weiß gegen 1...d5', text: `e schlägt d5, danach derselbe Aufbau. ${WHITE_TEXT}`, side: 'w' },
  white_other: { title: 'Weiß gegen alles andere', text: WHITE_TEXT, side: 'w' },
  black_e4: { title: 'Schwarz gegen 1.e4', text: `c6 und d5 (Caro-Kann). ${BLACK_TEXT}`, side: 'b' },
  black_d4: { title: 'Schwarz gegen 1.d4', text: `d5 und c6. ${BLACK_TEXT}`, side: 'b' },
  black_other: { title: 'Schwarz gegen alles andere', text: `d5 und c6. ${BLACK_TEXT}`, side: 'b' },
};

/** Die Regeln-Seite zeigt nur einen Text pro Farbe. */
export const PLAN_OVERVIEW = [
  { title: 'Mit Weiß: 1.e4 und immer derselbe Aufbau', text: WHITE_TEXT },
  { title: 'Mit Schwarz: c6 und d5 gegen alles', text: BLACK_TEXT },
];

export const PLAN_ORDER = ['white_e5', 'white_d5', 'white_other', 'black_e4', 'black_d4', 'black_other'];

export const HARMFUL_LOSS = 0.5; // ab diesem Verlust hat eine Abweichung geschadet
const MAX_PLY = 24; // Eröffnung = die ersten 12 Züge
const DECIDED = 3; // ab ±3 Bauern ist die Eröffnungsphase vorbei

export function planIdFor(moves, myColor) {
  if (myColor === 'b') return moves[0].san === 'e4' ? 'black_e4' : moves[0].san === 'd4' ? 'black_d4' : 'black_other';
  if (moves[0].san !== 'e4' || !moves[1]) return 'white_other';
  if (moves[1].san === 'e5') return 'white_e5';
  if (moves[1].san === 'd5') return 'white_d5';
  return 'white_other';
}

/** Zusätzlich erlaubte Züge in dieser Stellung (Reaktionen, die zum Plan gehören). */
function extraMoves(planId, pos, prev, legalKeys, plies) {
  const out = [];
  if (planId.startsWith('white')) {
    // Bauer d5 greift e4 an: e schlägt d5
    if (prev && prev.piece === 'p' && prev.to === 'd5' && legalKeys.has('exd5')) out.push('exd5');
    if (plies === 0) out.push('e4');
  } else {
    if (plies === 0) out.push(planId === 'black_e4' ? 'c6' : 'd5');
    // Caro-Kann: nach Springer c3 / d2 darf d schlägt e4 kommen, gegen den Vorstoß e5 gehört c5 zum Plan
    if (legalKeys.has('dxe4')) out.push('dxe4');
    if (legalKeys.has('dxc4')) out.push('dxc4');
    if (legalKeys.has('cxd5')) out.push('cxd5');
    if (legalKeys.has('c5') && pos.get('e5')?.type === 'p' && pos.get('e5')?.color === 'w') out.push('c5');
  }
  return out;
}

/**
 * @param {Array} moves verbose Züge mit fenBefore (aus parseGame)
 * @param {'w'|'b'} myColor
 * @param {number[]} losses Verlust pro Halbzug (0, wenn der beste Zug gespielt wurde)
 * @param {Array} evalTexts Bewertungstexte vor jedem Halbzug (meine Sicht)
 * @param {Array<string>} bestMoves bester Zug (UCI) pro Halbzug
 * @param {number[]} values Bewertung vor jedem Halbzug in Bauern (meine Sicht)
 */
export function checkRepertoire(moves, myColor, losses = [], evalTexts = [], bestMoves = [], values = []) {
  if (!moves.length) return null;
  const planId = planIdFor(moves, myColor);
  const plan = PLANS[planId];
  let slots = (myColor === 'w' ? WHITE_SLOTS : BLACK_SLOTS).map((s) => [...s]);
  const total = slots.length;
  const adjustments = [];
  let myPlies = 0;
  const base = { planId, planTitle: plan.title, planText: plan.text, total };

  for (let i = 0; i < moves.length && i < MAX_PLY; i++) {
    const m = moves[i];
    if (m.color !== myColor) continue;
    if (!slots.length) break;
    // Steht schon jemand klar besser, entscheidet Taktik und nicht mehr die Eröffnung
    if (values[i] != null && Math.abs(values[i]) >= DECIDED) break;
    const pos = new Chess(m.fenBefore);
    const legal = pos.moves({ verbose: true });
    const legalKeys = new Set(legal.map(moveKey));
    const prev = moves[i - 1];
    const extras = extraMoves(planId, pos, prev, legalKeys, myPlies);
    myPlies++;
    const key = moveKey(m);
    const slot = slots.find((s) => s.includes(key));
    if (slot) { slots = slots.filter((s) => s !== slot); continue; }
    if (extras.includes(key)) continue;
    if (pos.inCheck()) continue; // erzwungen
    if (prev && prev.captured && m.to === prev.to && m.captured) continue; // Zurückschlagen
    const planKeys = [...slots.flat(), ...extras].filter((k) => legalKeys.has(k));
    if (!planKeys.length) continue; // Plan gerade nicht spielbar
    const loss = losses[i] || 0;
    const bestUci = bestMoves[i];
    const best = bestUci ? legal.find((x) => x.from + x.to + (x.promotion || '') === bestUci) : null;
    const bestIsPlan = best ? planKeys.includes(moveKey(best)) : false;
    const played = germanMove(m, pos);
    if (loss >= HARMFUL_LOSS && bestIsPlan) {
      const expectedKeys = [moveKey(best), ...planKeys.filter((k) => k !== moveKey(best))].slice(0, 3);
      return {
        ...base, deviated: true, harmful: true, ply: i, moveNo: Math.floor(i / 2) + 1, played,
        expected: expectedKeys.map((k) => germanMove(legal.find((x) => moveKey(x) === k), pos)),
        bestText: germanMove(best, pos),
        loss, evalBefore: evalTexts[i], evalAfter: evalTexts[i + 1], adjustments: adjustments.length, filled: total - slots.length,
      };
    }
    // Abweichung ohne Schaden oder eine nötige Reaktion: ist in Ordnung
    adjustments.push({ ply: i, moveNo: Math.floor(i / 2) + 1, played, forced: !bestIsPlan && loss < HARMFUL_LOSS });
  }
  return { ...base, deviated: false, harmful: false, adjustments: adjustments.length, adjustmentList: adjustments.slice(0, 5), filled: total - slots.length };
}
