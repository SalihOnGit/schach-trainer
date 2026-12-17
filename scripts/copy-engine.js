// Kopiert Stockfish (Lite, Single-Thread) nach public/engine.
import { mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const src = dirname(require.resolve('stockfish/bin/stockfish-19-lite-single.js'));
const out = new URL('../public/engine/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) copyFileSync(join(src, f), join(out, f));
console.log('Stockfish nach public/engine kopiert');
