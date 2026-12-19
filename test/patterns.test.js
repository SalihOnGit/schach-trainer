import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { PATTERNS, patternPuzzles } from '../src/puzzles/patterns.js';

test('Jedes Matt-Muster ist legal und die Lösung stimmt', () => {
  const puzzles = patternPuzzles();
  assert.equal(puzzles.length, PATTERNS.length);
  for (const pz of puzzles) {
    const c = new Chess(pz.fen);
    const m = c.move({ from: pz.solution.slice(0, 2), to: pz.solution.slice(2, 4), promotion: pz.solution[4] });
    assert.ok(m, pz.id);
    if (pz.kind === 'find') assert.ok(c.isCheckmate(), `${pz.id}: Lösung ist kein Matt`);
    else {
      // Nach jedem akzeptierten Zug gibt es kein Matt in 1 mehr
      for (const uci of pz.accept) {
        const d = new Chess(pz.fen);
        d.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
        const mateNow = d.moves().some((x) => { const e = new Chess(d.fen()); e.move(x); return e.isCheckmate(); });
        assert.ok(!mateNow, `${pz.id}: nach ${uci} ist trotzdem Matt möglich`);
      }
      assert.equal(pz.accept.length, PATTERNS.find((p) => `muster-${p.key}` === pz.id).accept.length, `${pz.id}: ungültiger Zug in accept`);
      assert.ok(pz.accept.includes(pz.solution));
    }
  }
});
