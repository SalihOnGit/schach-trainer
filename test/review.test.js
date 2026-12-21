import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { reviewGame, winPct, moveAccuracy } from '../src/analysis/review.js';

function line(sans) {
  const c = new Chess();
  const fens = [c.fen()];
  const moves = sans.map((san) => { const before = c.fen(); const m = c.move(san); fens.push(c.fen()); return { ...m, fenBefore: before, uci: m.from + m.to + (m.promotion || '') }; });
  return { moves, fens };
}

test('Gewinnwahrscheinlichkeit und Genauigkeit', () => {
  assert.equal(Math.round(winPct(0)), 50);
  assert.ok(winPct(300) > 70 && winPct(-300) < 30);
  assert.equal(Math.round(moveAccuracy(60, 60)), 100);
  assert.ok(moveAccuracy(60, 20) < 30);
});

test('Patzer, bestrafter Fehler und Buchzüge', () => {
  // 1.e4 e5 2.Nf3 Qh4?? 3.Nxh4: Schwarz stellt die Dame hin, Weiß schlägt sie
  const { moves, fens } = line(['e4', 'e5', 'Nf3', 'Qh4', 'Nxh4']);
  const evals = [
    { cp: 30, best: 'e2e4' }, { cp: 30, best: 'e7e5' }, { cp: 30, best: 'g1f3' }, { cp: 30, best: 'b8c6' },
    { cp: 900, best: 'f3h4' }, { cp: 900, best: 'g8f6' },
  ];
  const r = reviewGame(moves, fens, evals);
  assert.deepEqual(r.cls.slice(0, 3), ['buch', 'buch', 'buch']);
  assert.equal(r.cls[3], 'patzer');
  assert.equal(r.cls[4], 'buch'); // Schlagzug des hängenden Stücks ist "nur" der beste Zug, in den ersten 4 Zügen Buch
  assert.ok(r.accuracy.w > r.accuracy.b);
});

test('Verpasst: klare Gewinnchance ausgelassen', () => {
  const { moves, fens } = line(['e4', 'e5', 'Nf3', 'Qh4', 'Nc3', 'Qd8']);
  const evals = [
    { cp: 30, best: 'e2e4' }, { cp: 30, best: 'e7e5' }, { cp: 30, best: 'g1f3' }, { cp: 30, best: 'b8c6' },
    { cp: 900, best: 'f3h4' }, { cp: 40, best: 'h4d8' }, { cp: 40, best: 'd2d4' },
  ];
  const r = reviewGame(moves, fens, evals);
  assert.equal(r.cls[4], 'verpasst');
});
