import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { checkRepertoire } from '../src/analysis/repertoire.js';

function line(sans) {
  const c = new Chess();
  return sans.map((san) => { const before = c.fen(); const m = c.move(san); return { ...m, fenBefore: before, uci: m.from + m.to + (m.promotion || '') }; });
}

test('Harmlose Abweichung zählt nicht als Fehler', () => {
  const moves = line(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Nc3', 'Bc5', 'a3']);
  const losses = moves.map(() => 0);
  const best = moves.map(() => 'd2d3');
  const r = checkRepertoire(moves, 'w', losses, [], best, []);
  assert.equal(r.planId, 'white_e5');
  assert.equal(r.harmful, false);
  assert.equal(r.adjustments, 1);
});

test('Schädliche Abweichung: e schlägt d5 ausgelassen', () => {
  const moves = line(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'd5', 'Qe2']);
  const losses = moves.map((m, i) => (i === 8 ? 6.9 : 0));
  const best = moves.map((m, i) => (i === 8 ? 'e4d5' : ''));
  const r = checkRepertoire(moves, 'w', losses, moves.map(() => '0,0').concat('0,0'), best, []);
  assert.equal(r.harmful, true);
  assert.equal(r.moveNo, 5);
  assert.equal(r.bestText, 'Bauer e4 schlägt d5');
});

test('Abweichung bei schon entschiedener Stellung zählt nicht', () => {
  const moves = line(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'd5', 'Qe2']);
  const losses = moves.map((m, i) => (i === 8 ? 2 : 0));
  const best = moves.map((m, i) => (i === 8 ? 'e4d5' : ''));
  const values = moves.map((m, i) => (i === 8 ? -4 : 0));
  assert.equal(checkRepertoire(moves, 'w', losses, [], best, values).harmful, false);
});

test('Schwarz gegen 1.e4 erkennt Caro-Kann-Aufbau', () => {
  const moves = line(['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'Nf3', 'Nd7']);
  const r = checkRepertoire(moves, 'b', moves.map(() => 0), [], [], []);
  assert.equal(r.planId, 'black_e4');
  assert.equal(r.adjustments, 1); // Läufer g6 ist ein Rückzug, kein Planzug, aber harmlos
  assert.equal(r.harmful, false);
});
