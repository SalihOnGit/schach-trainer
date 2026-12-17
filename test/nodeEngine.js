// Stockfish in Node für Tests (gleicher UCI-Wrapper wie im Browser).
import { createRequire } from 'node:module';
import { UciEngine } from '../src/engine/uci.js';

const require = createRequire(import.meta.url);

export async function createNodeEngine() {
  let listener = () => {};
  const sf = require('stockfish')('lite-single', (line) => listener(line));
  // Hält die Node-Ereignisschleife am Leben, solange die Engine läuft
  const keepAlive = setInterval(() => {}, 1000);
  const engine = new UciEngine({
    post: (cmd) => sf.processCommand(cmd),
    setListener: (fn) => { listener = fn; },
    terminate: () => { clearInterval(keepAlive); sf.terminate(); },
  });
  await engine.init({ hash: 32 });
  return engine;
}
