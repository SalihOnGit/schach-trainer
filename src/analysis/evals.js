// Umrechnung der Engine-Bewertungen in Bauern aus MEINER Sicht.
// Engine-Einträge werden aus Sicht von Weiß gespeichert: { cp } oder { mate } (mate>0: Weiß setzt matt).
// mate === 0 bedeutet: Seite am Zug ist matt (Feld "matedSide").

export const CLAMP = 8; // Bewertungen werden für Verlustberechnung bei ±8 gekappt
export const SHORT_MATE = 3; // Matt in höchstens 3 Zügen gilt als "kurzes Matt"
export const MATE_SHORT_VALUE = 12;
export const MATE_LONG_VALUE = 8;
export const HOPELESS = -6; // Stellung schon verloren: weitere Verluste zählen nicht als Fehler

export const ERROR_THRESHOLD = 1.0;
export const BLUNDER_THRESHOLD = 2.0;

/** Bewertung aus Sicht von Weiß in Bauern (gekappt, Matt als ±10/±12). */
export function whitePawns(e) {
  if (!e) return 0;
  if (e.mate != null) {
    if (e.mate === 0) return e.matedSide === 'w' ? -MATE_SHORT_VALUE : MATE_SHORT_VALUE;
    const v = Math.abs(e.mate) <= SHORT_MATE ? MATE_SHORT_VALUE : MATE_LONG_VALUE;
    return e.mate > 0 ? v : -v;
  }
  return Math.max(-CLAMP, Math.min(CLAMP, (e.cp || 0) / 100));
}

export function myPawns(e, myColor) {
  const w = whitePawns(e);
  return myColor === 'w' ? w : -w;
}

/** Ungekappte Bewertung aus meiner Sicht für Anzeige. */
export function displayEval(e, myColor) {
  if (!e) return { text: '?', value: 0 };
  const sign = myColor === 'w' ? 1 : -1;
  if (e.mate != null) {
    if (e.mate === 0) {
      const iWin = e.matedSide !== myColor;
      return { text: iWin ? 'Matt' : 'Matt gegen dich', value: iWin ? 99 : -99, mate: 0 };
    }
    const m = e.mate * sign;
    return { text: m > 0 ? `Matt in ${m}` : `Matt gegen dich in ${-m}`, value: m > 0 ? 99 : -99, mate: m };
  }
  const v = (e.cp * sign) / 100;
  const s = Math.abs(v).toFixed(1).replace('.', ',');
  return { text: Math.abs(v) < 0.05 ? '0,0' : (v > 0 ? '+' : '−') + s, value: v };
}

/** Matt (beliebig lang) für color? Gibt Zuganzahl zurück oder null. */
export function mateFor(e, color) {
  if (!e || e.mate == null) return null;
  if (e.mate === 0) return e.matedSide !== color ? 0 : null;
  const n = color === 'w' ? e.mate : -e.mate;
  return n > 0 ? n : null;
}

/** Kurzes Matt für color? Gibt Zuganzahl zurück oder null. */
export function shortMateFor(e, color) {
  if (!e || e.mate == null) return null;
  if (e.mate === 0) return e.matedSide !== color ? 0 : null;
  const n = color === 'w' ? e.mate : -e.mate;
  return n > 0 && n <= SHORT_MATE ? n : null;
}

/**
 * Verluste pro Halbzug. evals[i] = Bewertung der Stellung vor Halbzug i.
 * loss[i] = Verlust (Bauern) des Spielers, der Halbzug i ausführt.
 */
export function plyLosses(evals, moves) {
  const out = [];
  for (let i = 0; i < moves.length; i++) {
    const mover = i % 2 === 0 ? 'w' : 'b';
    const a = evals[i];
    const b = evals[i + 1];
    if (!a || !b) { out.push(0); continue; }
    const before = myPawns(a, mover);
    const after = myPawns(b, mover);
    const playedBest = a.best && moves[i] && a.best === moves[i];
    const hopeless = before <= HOPELESS;
    out.push(playedBest || hopeless ? 0 : Math.max(0, Math.round((before - after) * 100) / 100));
  }
  return out;
}
