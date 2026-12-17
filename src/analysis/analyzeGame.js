// Engine-Durchlauf für eine Partie. Speichert rohe Bewertungen, aus denen der Bericht berechnet wird.
import { Chess } from 'chess.js';
import { parseGame } from '../data/pgn.js';
import { plyLosses, ERROR_THRESHOLD } from './evals.js';
import { nullMoveFen } from './material.js';

export const ENGINE_DATA_VERSION = 1;

export class AnalysisAborted extends Error {}

/**
 * @param {object} game Partie-Datensatz
 * @param {import('../engine/uci.js').UciEngine} engine
 * @param {object} opts { depth, movetime, threatDepth, onProgress(done,total), shouldStop() }
 */
export async function analyzeGame(game, engine, opts = {}) {
  const { depth = 18, movetime = 0, threatDepth = 14, onProgress = () => {}, shouldStop = () => false } = opts;
  const pg = parseGame(game.pgn);
  await engine.newGame();
  const evals = [];
  const total = pg.fens.length;
  for (let i = 0; i < pg.fens.length; i++) {
    if (shouldStop()) throw new AnalysisAborted();
    evals.push(await evalPosition(engine, pg.fens[i], { depth, movetime }));
    onProgress(i + 1, total);
  }
  const losses = plyLosses(evals, pg.moves.map((m) => m.uci));
  const threats = {};
  for (let i = 0; i < pg.moves.length; i++) {
    if (pg.moves[i].color !== game.myColor || losses[i] < ERROR_THRESHOLD) continue;
    const c = new Chess(pg.fens[i]);
    if (c.inCheck()) continue;
    const nf = nullMoveFen(pg.fens[i]);
    try {
      new Chess(nf);
    } catch {
      continue;
    }
    if (shouldStop()) throw new AnalysisAborted();
    threats[i] = { ...(await engine.analyze(nf, { depth: threatDepth })), fen: nf };
  }
  return { gameId: game.id, version: ENGINE_DATA_VERSION, depth, evals, threats, analyzedAt: Date.now() };
}

export async function evalPosition(engine, fen, { depth, movetime }) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { mate: 0, matedSide: c.turn(), best: null, pv: [], depth: 0 };
  if (c.isStalemate() || c.isInsufficientMaterial()) return { cp: 0, best: null, pv: [], depth: 0 };
  return engine.analyze(fen, { depth, movetime });
}
