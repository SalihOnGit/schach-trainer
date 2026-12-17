// UCI-Engine-Wrapper. Funktioniert mit Web Worker (Browser) und Node (Tests).
// port: { post(cmd), setListener(fn), terminate() }

export class UciEngine {
  constructor(port) {
    this.port = port;
    this.waiters = [];
    this.current = null;
    this.chain = Promise.resolve();
    port.setListener((line) => this._onLine(String(line)));
  }

  _onLine(line) {
    for (const w of [...this.waiters]) {
      if (w.test(line)) {
        this.waiters.splice(this.waiters.indexOf(w), 1);
        w.resolve(line);
      }
    }
    const cur = this.current;
    if (!cur) return;
    if (line.startsWith('info') && line.includes(' pv ') && line.includes(' score ')) {
      if (/\bmultipv (?!1\b)\d+/.test(line)) return;
      if (/ (lowerbound|upperbound)/.test(line)) return;
      const depth = +(line.match(/\bdepth (\d+)/) || [])[1];
      const sc = line.match(/\bscore (cp|mate) (-?\d+)/);
      const pv = line.split(' pv ')[1].trim().split(/\s+/);
      cur.last = { depth, kind: sc[1], value: +sc[2], pv };
      if (cur.onInfo) cur.onInfo(cur.last);
    } else if (line.startsWith('bestmove')) {
      const best = line.split(/\s+/)[1];
      this.current = null;
      cur.resolve({ best: best === '(none)' ? null : best, ...cur.last });
    }
  }

  _wait(test) {
    return new Promise((resolve) => this.waiters.push({ test, resolve }));
  }

  async init({ hash = 32 } = {}) {
    const ok = this._wait((l) => l.startsWith('uciok'));
    this.port.post('uci');
    await ok;
    this.port.post(`setoption name Hash value ${hash}`);
    await this.ready();
  }

  async ready() {
    const ok = this._wait((l) => l.startsWith('readyok'));
    this.port.post('isready');
    await ok;
  }

  newGame() {
    return this._enqueue(async () => {
      this.port.post('ucinewgame');
      await this.ready();
    });
  }

  /**
   * Analysiert eine Stellung. Ergebnis: { best, pv, cp|mate (aus Sicht von Weiß), depth }
   */
  analyze(fen, { depth = 18, movetime = 0, onInfo } = {}) {
    return this._enqueue(async () => {
      const turn = fen.split(' ')[1];
      const res = await new Promise((resolve) => {
        this.current = { resolve, last: null, onInfo };
        this.port.post(`position fen ${fen}`);
        this.port.post(`go depth ${depth}${movetime ? ` movetime ${movetime}` : ''}`);
      });
      const sign = turn === 'w' ? 1 : -1;
      const out = { best: res.best, pv: (res.pv || []).slice(0, 12), depth: res.depth || 0 };
      if (res.kind === 'mate') out.mate = res.value * sign;
      else out.cp = (res.value || 0) * sign;
      return out;
    });
  }

  stop() {
    if (this.current) this.port.post('stop');
  }

  _enqueue(fn) {
    const p = this.chain.then(fn);
    this.chain = p.catch(() => {});
    return p;
  }

  terminate() {
    this.port.terminate();
  }
}
