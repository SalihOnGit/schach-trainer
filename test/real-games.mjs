// Analysiert echte Partien aus Chess.com-Monatsdateien und gibt die Berichte aus.
// Aufruf: node test/real-games.mjs <ordner-mit-monats-json> <anzahl> <tiefe> <ausgabe.json>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createNodeEngine } from './nodeEngine.js';
import { gameFromChessCom } from '../src/data/chesscom.js';
import { analyzeGame } from '../src/analysis/analyzeGame.js';
import { buildReport } from '../src/analysis/report.js';
import { CATEGORIES } from '../src/analysis/categories.js';

const [dir, count = '5', depth = '16', out] = process.argv.slice(2);
const cached = dir.endsWith('.json') ? JSON.parse(readFileSync(dir, 'utf8')) : null;
const games = cached ? cached.map((c) => c.game) : readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.json$/.test(f))
  .flatMap((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')).games)
  .filter((g) => g.rules === 'chess' && g.time_class === 'rapid')
  .map((g) => gameFromChessCom(g, 'albanermitbrot')).filter(Boolean)
  .sort((a, b) => b.endTime - a.endTime)
  .slice(0, +count);

const engine = cached ? null : await createNodeEngine();
const results = [];
for (const g of games) {
  const t = Date.now();
  const raw = cached ? cached.find((c) => c.game.id === g.id).raw : await analyzeGame(g, engine, { depth: +depth, movetime: 6000 });
  const rep = buildReport(g, raw);
  results.push({ game: g, raw });
  console.log(`\n=== ${new Date(g.endTime).toISOString().slice(0, 16)} ${g.myColor === 'w' ? 'Weiß' : 'Schwarz'} gegen ${g.opp.name} ${g.result} (${g.plyCount} Halbzüge, ${((Date.now() - t) / 1000).toFixed(0)} s)`);
  console.log('Urteil:', rep.verdict.text, rep.verdict.endText);
  console.log('Repertoire:', rep.repertoire.harmful ? `Schädliche Abweichung Zug ${rep.repertoire.moveNo}: ${rep.repertoire.played} statt ${rep.repertoire.expected.join(' oder ')} (${rep.repertoire.evalBefore} → ${rep.repertoire.evalAfter})` : `ok (${rep.repertoire.adjustments} harmlose Abweichungen, ${rep.repertoire.filled}/${rep.repertoire.total} Planzüge)`);
  console.log('Zeit kritisch/ruhig:', rep.summary.critTime?.toFixed(1), '/', rep.summary.calmTime?.toFixed(1), 'schnell-kritisch:', rep.summary.fastCritical);
  for (const e of rep.errors) {
    console.log(` - ${e.moveLabel} Verlust ${e.loss.toFixed(1)} [${e.tags.map((x) => CATEGORIES[x].label).join(' | ')}] ${e.seconds ?? '?'}s`);
    for (const w of e.sentences.what) console.log('     ', w);
    console.log('      ', e.sentences.better);
  }
  console.log('Puzzles:', rep.puzzles.length, '| Momente:', rep.moments.map((m) => m.ply).join(','));
}
if (engine) engine.terminate();
if (out) writeFileSync(out, JSON.stringify(results));
