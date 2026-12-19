// Feste Matt-Muster aus der Eröffnung: Matt finden und Matt verhindern.
// Jede Stellung entsteht aus einer echten Zugfolge, damit sie garantiert legal ist.
import { Chess } from 'chess.js';
import { germanMove } from '../analysis/notation.js';

export const PATTERNS = [
  // Matt finden
  { key: 'schaefer', name: 'Schäfermatt', kind: 'find', moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6'], solution: 'Qxf7#',
    hint: 'Dame und Läufer zielen gemeinsam auf f7. Dort deckt nur der König.' },
  { key: 'schaefer-f3', name: 'Schäfermatt mit Dame f3', kind: 'find', moves: ['e4', 'e5', 'Qf3', 'Nc6', 'Bc4', 'd6'], solution: 'Qxf7#',
    hint: 'Die Dame kommt auch von f3 nach f7, wenn der Läufer c4 mithilft.' },
  { key: 'schaefer-schwarz', name: 'Matt auf f2', kind: 'find', moves: ['e4', 'e5', 'Nf3', 'Bc5', 'Nxe5', 'Qh4', 'Nxf7'], solution: 'Qxf2#',
    hint: 'Für Schwarz ist f2 der schwache Punkt. Der Läufer c5 deckt die Dame.' },
  { key: 'narren', name: 'Narrenmatt', kind: 'find', moves: ['f3', 'e5', 'g4'], solution: 'Qh4#',
    hint: 'Die Diagonale von h4 bis e1 ist offen.' },
  { key: 'legal', name: 'Seekadettenmatt', kind: 'find', moves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7'], solution: 'Nd5#',
    hint: 'Läufer und Springer decken alle Fluchtfelder. Der letzte Springer gibt Matt.' },
  { key: 'blackburne', name: 'Springermatt auf f3', kind: 'find', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2'], solution: 'Nf3#',
    hint: 'Der eigene Läufer e2 versperrt dem König das Fluchtfeld.' },
  { key: 'englund', name: 'Damenmatt auf c1', kind: 'find', moves: ['d4', 'e5', 'dxe5', 'Qe7', 'Nf3', 'Qb4+', 'Bd2', 'Qxb2', 'Bc3', 'Bb4', 'Qd2', 'Bxc3', 'Qxc3'], solution: 'Qc1#',
    hint: 'Die Grundreihe ist leer. Die Dame deckt von c1 aus auch d2.' },
  { key: 'erstickt', name: 'Ersticktes Matt mit Springer d6', kind: 'find', moves: ['e4', 'c6', 'Nc3', 'd5', 'Nf3', 'dxe4', 'Nxe4', 'Nd7', 'Qe2', 'Ngf6'], solution: 'Nd6#',
    hint: 'Der Bauer e7 ist an den König gefesselt und darf nicht schlagen.' },
  // Matt verhindern
  { key: 'gegen-schaefer', name: 'Schäfermatt verhindern', kind: 'defend', moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5'], solution: 'g6',
    accept: ['g6', 'Qe7', 'Nh6', 'Qf6'], hint: 'Dame schlägt f7 droht Matt. Bauer g6 deckt nicht nur, er greift auch die Dame an.' },
  { key: 'gegen-schaefer-f3', name: 'Matt auf f7 verhindern', kind: 'defend', moves: ['e4', 'e5', 'Qf3', 'Nc6', 'Bc4'], solution: 'Nf6',
    accept: ['Nf6', 'Qf6', 'f5', 'Qe7'], hint: 'Springer f6 stellt sich zwischen Dame und f7 und entwickelt gleichzeitig.' },
  { key: 'gegen-erstickt', name: 'Ersticktes Matt vermeiden', kind: 'defend', moves: ['e4', 'c6', 'Nc3', 'd5', 'Nf3', 'dxe4', 'Nxe4', 'Nd7', 'Qe2'], solution: 'Ndf6',
    accept: ['Ndf6', 'Qc7', 'Nb6', 'e6'], hint: 'Springer von g8 nach f6 verliert sofort: Springer d6 ist Matt, weil der Bauer e7 gefesselt ist. Nimm lieber den Springer von d7.' },
  { key: 'gegen-f2', name: 'Matt auf f2 verhindern', kind: 'defend', moves: ['e4', 'e5', 'Nf3', 'Bc5', 'Nxe5', 'Qh4'], solution: 'd4',
    accept: ['d4', 'Qe2'], hint: 'Dame schlägt f2 droht Matt. Bauer d4 greift den Läufer an und sperrt gleichzeitig seine Linie nach f2.' },
];

/** Baut aus den Mustern Puzzle-Objekte (gleiches Format wie Puzzles aus Partien). */
export function patternPuzzles() {
  return PATTERNS.map((p) => {
    const c = new Chess();
    for (const san of p.moves) c.move(san);
    const fen = c.fen();
    const sol = new Chess(fen).move(p.solution);
    const accept = (p.accept || []).map((san) => {
      try { const m = new Chess(fen).move(san); return m.from + m.to + (m.promotion || ''); } catch { return null; }
    }).filter(Boolean);
    return {
      id: `muster-${p.key}`, pattern: true, patternName: p.name, kind: p.kind, hint: p.hint,
      fen, orientation: c.turn(), solution: sol.from + sol.to + (sol.promotion || ''),
      solutionText: germanMove(sol, new Chess(fen)), accept,
      line: [], tags: [p.kind === 'find' ? 'matt_verpasst' : 'matt_zugelassen'], primary: p.kind === 'find' ? 'chance' : 'hingestellt',
      bestEval: p.kind === 'find' ? 'Matt' : 'ausgeglichen', playedText: '', mateIn: p.kind === 'find' ? 1 : null,
      date: 0, opp: '',
    };
  });
}
