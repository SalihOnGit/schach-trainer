// Hintergrund-Analyse: arbeitet unanalysierte Partien ab (neueste zuerst) und meldet Fortschritt.
import { getEngine } from './browserEngine.js';
import { analyzeGame, AnalysisAborted } from '../analysis/analyzeGame.js';
import { getGames, getSettings, analyzedIds, saveAnalysis } from '../data/repo.js';

class AnalysisQueue extends EventTarget {
  constructor() {
    super();
    this.running = false;
    this.stopRequested = false;
    this.state = { running: false, done: 0, total: 0, ply: 0, plies: 0, label: '', error: null };
    this.priority = [];
    this.wakeLock = null;
  }

  _emit(patch) {
    this.state = { ...this.state, ...patch };
    this.dispatchEvent(new CustomEvent('progress', { detail: this.state }));
  }

  /** Partie bevorzugt analysieren (z. B. wenn sie gerade geöffnet wird). */
  prioritize(gameId) {
    this.priority = [gameId, ...this.priority.filter((x) => x !== gameId)];
    this.start();
  }

  async pending() {
    const s = await getSettings();
    const games = await getGames({ timeClasses: s.timeClasses });
    const done = await analyzedIds();
    // "Neueste N": nur die N neuesten Partien kommen überhaupt in Frage
    const candidates = s.maxGames > 0 ? games.slice(0, s.maxGames) : games;
    const list = candidates.filter((g) => !done.has(g.id) && g.plyCount > 1);
    return { list, settings: s };
  }

  async start() {
    if (this.running) return;
    this.running = true;
    this.stopRequested = false;
    this._emit({ running: true, error: null, done: 0 });
    await this._lock();
    try {
      const engine = await getEngine();
      let processed = 0;
      for (;;) {
        if (this.stopRequested) break;
        const { list, settings } = await this.pending();
        if (this.priority.length) {
          const pid = this.priority.shift();
          const idx = list.findIndex((g) => g.id === pid);
          if (idx > 0) list.unshift(list.splice(idx, 1)[0]);
        }
        if (!list.length) break;
        const game = list[0];
        this._emit({ total: processed + list.length, done: processed, label: `${game.opp.name} (${new Date(game.endTime).toLocaleDateString('de-DE')})`, gameId: game.id, ply: 0, plies: game.plyCount + 1 });
        const raw = await analyzeGame(game, engine, {
          depth: settings.depth, movetime: settings.movetime,
          onProgress: (ply, plies) => this._emit({ ply, plies }),
          shouldStop: () => this.stopRequested,
        });
        await saveAnalysis(game, raw);
        processed++;
        this.dispatchEvent(new CustomEvent('analyzed', { detail: { gameId: game.id } }));
      }
    } catch (e) {
      if (!(e instanceof AnalysisAborted)) {
        console.error(e);
        this._emit({ error: e.message || String(e) });
      }
    } finally {
      this.running = false;
      this._release();
      this._emit({ running: false, label: '' });
    }
  }

  stop() {
    this.stopRequested = true;
    getEngine().then((e) => e.stop()).catch(() => {});
  }

  async _lock() {
    try {
      if ('wakeLock' in navigator) this.wakeLock = await navigator.wakeLock.request('screen');
    } catch { this.wakeLock = null; }
  }

  _release() {
    try { this.wakeLock && this.wakeLock.release(); } catch { /* egal */ }
    this.wakeLock = null;
  }
}

export const queue = new AnalysisQueue();
