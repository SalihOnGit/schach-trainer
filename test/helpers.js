import { Chess } from 'chess.js';
import { evalPosition } from '../src/analysis/analyzeGame.js';
import { classifyMove } from '../src/analysis/classify.js';
import { myPawns } from '../src/analysis/evals.js';
import { nullMoveFen } from '../src/analysis/material.js';
import { isCriticalPosition } from '../src/analysis/timing.js';

/** Klassifiziert einen einzelnen Zug in einer Stellung mit echter Engine. */
export async function classifyWithEngine(engine, fen, uci, { depth = 16, seconds = 30 } = {}) {
  const myColor = fen.split(' ')[1];
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const evalBefore = await evalPosition(engine, fen, { depth });
  const evalAfter = await evalPosition(engine, c.fen(), { depth });
  let threat = null;
  if (!new Chess(fen).inCheck()) {
    const nf = nullMoveFen(fen);
    threat = { ...(await engine.analyze(nf, { depth: 14 })), fen: nf };
  }
  const loss = evalBefore.best === uci ? 0 : myPawns(evalBefore, myColor) - myPawns(evalAfter, myColor);
  const crit = isCriticalPosition(fen);
  return { loss, evalBefore, evalAfter, ...classifyMove({ fenBefore: fen, uci, myColor, evalBefore, evalAfter, threat, seconds, critical: crit.critical, loss }) };
}
