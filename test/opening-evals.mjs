// Bewertet die ersten 10 Züge echter Partien (für die Repertoire-Auswertung).
import { readFileSync, writeFileSync } from 'node:fs';
import { createNodeEngine } from './nodeEngine.js';
import { gameFromChessCom } from '../src/data/chesscom.js';
import { parseGame } from '../src/data/pgn.js';
import { myPawns } from '../src/analysis/evals.js';
const [dir, out, depth = '12'] = process.argv.slice(2);
const games = ['2026-11', '2026-12'].flatMap((m) => JSON.parse(readFileSync(`${dir}/${m}.json`, 'utf8')).games)
  .filter((g) => g.rules === 'chess' && g.time_class === 'rapid').map((g) => gameFromChessCom(g, 'albanermitbrot')).filter(Boolean);
const engine = await createNodeEngine();
const res = [];
for (const g of games) {
  const pg = parseGame(g.pgn);
  const n = Math.min(pg.moves.length - 1, 20);
  const evals = [];
  for (let i = 0; i <= n; i++) {
    const fen = i < pg.moves.length ? pg.moves[i].fenBefore : pg.moves[i - 1].fenAfter;
    const r = await engine.analyze(fen, { depth: +depth, movetime: 3000 });
    evals.push({ e: myPawns(r, g.myColor), best: r.best });
  }
  res.push({ id: g.id, color: g.myColor, result: g.result, opp: g.opp.name, sans: pg.moves.slice(0, 20).map((m) => m.san), evals });
  process.stdout.write('.');
}
engine.terminate();
writeFileSync(out, JSON.stringify(res));
console.log('\nfertig', res.length);
