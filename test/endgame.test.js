import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { DRILLS, randomStart } from '../src/endgame/drills.js';

test('Endspiel-Startstellungen sind legal und nicht sofort entschieden', () => {
  for (const d of DRILLS) {
    for (let i = 0; i < 15; i++) {
      const fen = randomStart(d);
      assert.ok(fen, d.id);
      const c = new Chess(fen);
      assert.equal(c.turn(), 'w');
      assert.ok(!c.isGameOver(), `${d.id}: ${fen}`);
      assert.ok(!c.moves().some((m) => { const x = new Chess(fen); x.move(m); return x.isCheckmate(); }), `${d.id}: Matt in 1 in ${fen}`);
      const pieces = c.board().flat().filter(Boolean).filter((p) => p.color === 'w' && p.type !== 'k').map((p) => p.type.toUpperCase()).sort().join('');
      assert.equal(pieces, [...d.pieces].sort().join(''));
    }
  }
});
