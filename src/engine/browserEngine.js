// Stockfish 19 Lite (Single-Thread WASM) im Web Worker.
import { UciEngine } from './uci.js';

let enginePromise = null;

/** Neue, eigene Engine-Instanz (z. B. fürs Endspiel-Training, damit die Hintergrundanalyse nicht bremst). */
export async function createEngine({ hash = 32 } = {}) {
  const url = new URL('engine/stockfish-19-lite-single.js', document.baseURI).href;
  const worker = new Worker(url);
  let listener = () => {};
  worker.onmessage = (e) => listener(e.data);
  worker.onerror = (e) => console.error('Engine-Fehler', e);
  const engine = new UciEngine({
    post: (cmd) => worker.postMessage(cmd),
    setListener: (fn) => { listener = fn; },
    terminate: () => worker.terminate(),
  });
  await engine.init({ hash });
  return engine;
}

export function getEngine() {
  if (!enginePromise) {
    enginePromise = createEngine();
    enginePromise.catch(() => { enginePromise = null; });
  }
  return enginePromise;
}
