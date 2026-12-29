import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { biggestThreat, findGoodMoves, pickHighlights } from '../src/analysis/goodMoves.js';
import { reviewGame } from '../src/analysis/review.js';

test('Drohung: Bauer greift Springer an', () => {
  // 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 ... einfacher: weißer Springer e5, schwarzer Bauer d6 greift an
  const fen = 'rnbqkb1r/ppp2ppp/3p1n2/4N3/4P3/8/PPPP1PPP/RNBQKB1R w KQkq - 0 4';
  const t = biggestThreat(fen);
  assert.ok(t, 'Drohung erkannt');
  assert.equal(t.move.to, 'e5');
  assert.ok(t.gain >= 2);
});

test('Gute Züge: Fehler bestraft und Matt', () => {
  // 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6?? 4.Qxf7#
  const c = new Chess();
  const fens = [c.fen()];
  const moves = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'].map((san) => { const m = c.move(san); fens.push(c.fen()); return m; });
  const evals = [
    { cp: 30, best: 'e2e4' }, { cp: 30, best: 'e7e5' }, { cp: 0, best: 'd1h5' }, { cp: 0, best: 'b8c6' }, { cp: 20, best: 'f1c4' },
    { cp: 0, best: 'g7g6' }, { mate: 1, best: 'h5f7' }, { mate: 0, matedSide: 'b' },
  ];
  const rv = reviewGame(moves, fens, evals);
  const plies = moves.map((m) => ({ text: m.san, critical: false, seconds: null }));
  const evalTexts = evals.map(() => '0,0');
  const g = findGoodMoves({ moves, fens, evals, my: 'w', cls: rv.cls, ep: rv.ep, plies, evalTexts });
  assert.equal(g.counts.matt, 1);
  assert.equal(pickHighlights(g.list)[0].kind, 'matt');
});
