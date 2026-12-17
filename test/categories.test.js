import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createNodeEngine } from './nodeEngine.js';
import { classifyWithEngine } from './helpers.js';
import { germanUci } from '../src/analysis/notation.js';

let engine;
before(async () => { engine = await createNodeEngine(); });
after(() => engine.terminate());

function show(name, r) {
  console.log(`\n[${name}] Verlust ${r.loss.toFixed(2)} | Tags: ${r.tags.join(', ')} | Primär: ${r.primary}`);
  console.log('  Mein Zug:', r.details.myText, '| Bester:', r.details.bestText, '| Antwort Gegner:', r.details.replyText);
}

test('Gedeckten Bauern mit dem Läufer schlagen → Gedeckte Figur mit wertvollerer geschlagen', async () => {
  const fen = 'rnbqkbnr/pppp1ppp/4p3/8/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 0 3';
  const r = await classifyWithEngine(engine, fen, 'c4e6');
  show('Läufer schlägt e6', r);
  assert.ok(r.loss >= 1);
  assert.equal(r.primary, 'hingestellt');
  assert.ok(r.tags.includes('gedeckt_geschlagen'));
});

test('König auf Springergabel-Feld (Gabel mit Turm) → Auf Springerfeld gestellt', async () => {
  const fen = '6k1/6pp/8/4p3/3n4/8/5KPP/R7 w - - 0 30';
  const r = await classifyWithEngine(engine, fen, 'f2e3');
  show('König e3', r);
  assert.ok(r.loss >= 1);
  assert.ok(r.tags.includes('springerfeld'));
  assert.ok(r.details.forkTargets.some((t) => t.type === 'k') && r.details.forkTargets.some((t) => t.type === 'r'));
});

test('Matt in 1 mit Springer rückwärts nicht gespielt → Matt verpasst + Rückwärtszug übersehen', async () => {
  const fen = '3N1nrk/6pp/8/8/8/8/1q3PPP/6K1 w - - 0 1';
  assert.equal(germanUci(fen, 'd8f7'), 'Springer f7 Matt');
  const r = await classifyWithEngine(engine, fen, 'h2h3');
  show('h3 statt Springer f7 Matt', r);
  assert.ok(r.tags.includes('matt_verpasst'));
  assert.ok(r.tags.includes('rueckwaerts'));
  assert.equal(r.primary, 'chance');
});

test('Drohung übersehen: Dame wird angegriffen, ich ziehe etwas anderes', async () => {
  // Weiß: Dame d4 wird von Springer c6 angegriffen (Schwarz zog gerade Springer c6)
  const fen = 'r1bqkbnr/pppp1ppp/2n5/8/3Q4/8/PPP2PPP/RNB1KBNR w KQkq - 1 4';
  const r = await classifyWithEngine(engine, fen, 'g1f3');
  show('Springer f3 statt Dame wegziehen', r);
  assert.equal(r.primary, 'drohung');
});

test('Schach verpasst', async () => {
  // Dame d5 Schach greift König g8 und Turm a8 gleichzeitig an
  const fen = 'r5k1/6pp/8/8/8/8/5PPP/3Q2K1 w - - 0 1';
  const r = await classifyWithEngine(engine, fen, 'h2h3');
  show('h3 statt Dame d5 Schach', r);
  assert.ok(r.loss >= 1);
  assert.ok(r.tags.includes('schach_verpasst'));
});

test('Auf Schach falsch reagiert: König zieht statt Schachgeber zu schlagen', async () => {
  // Läufer b4 gibt Schach, Bauer a3 kann ihn schlagen. Gespielt: König e2
  const fen = 'rnbqk1nr/pppp1ppp/8/4p3/1b1P4/P3P3/1PP2PPP/RNBQKBNR w KQkq - 1 4';
  const r = await classifyWithEngine(engine, fen, 'e1e2');
  show('König e2 statt Bauer schlägt b4', r);
  assert.ok(r.loss >= 1);
  assert.ok(r.tags.includes('schach_falsch'));
  assert.equal(r.primary, 'schach');
});
