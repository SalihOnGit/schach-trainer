// Fachliche Datenzugriffe: Einstellungen, Partien, Analysen, Puzzles.
import { db } from './db.js';
import { buildReport, REPORT_VERSION } from '../analysis/report.js';
import { newCard } from '../puzzles/srs.js';

export const DEFAULT_SETTINGS = {
  username: 'albanermitbrot',
  timeClasses: ['rapid'],
  depth: 18,
  movetime: 6000, // Obergrenze pro Stellung in ms (0 = keine)
  maxGames: 0, // 0 = alle Partien analysieren
  proxy: '',
  autoAnalyze: true,
  autoRefresh: true,
  dailyLimit: 5, // höchstens so viele Partien pro Tag (0 = kein Limit)
};

export async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...(await db.getMeta('settings', {})) };
}

export async function saveSettings(patch) {
  const s = { ...(await getSettings()), ...patch };
  await db.setMeta('settings', s);
  return s;
}

/** Alle Partien, absteigend nach Datum. Optional nach Zeitklassen gefiltert. */
export async function getGames({ timeClasses } = {}) {
  const all = await db.getAll('games');
  all.sort((a, b) => b.endTime - a.endTime);
  return timeClasses ? all.filter((g) => timeClasses.includes(g.timeClass)) : all;
}

export async function getGame(id) {
  return db.get('games', id);
}

/** Speichert nur neue Partien. Gibt die Anzahl neuer Partien zurück. */
export async function addGames(games) {
  const existing = new Set(await db.getAllKeys('games'));
  const fresh = games.filter((g) => !existing.has(g.id));
  if (fresh.length) await db.putMany('games', fresh);
  return fresh.length;
}

export async function deleteGame(id) {
  await db.delete('games', id);
  await db.delete('analyses', id);
}

/** Analyse inkl. Bericht. Veraltete Berichte werden aus den Rohdaten neu berechnet. */
export async function getAnalysis(gameId) {
  const a = await db.get('analyses', gameId);
  if (!a) return null;
  if (!a.report || a.report.version !== REPORT_VERSION) {
    const game = await getGame(gameId);
    if (!game) return null;
    a.report = buildReport(game, a.raw);
    a.summary = a.report.summary;
    await db.put('analyses', a);
    await upsertPuzzles(a.report.puzzles);
  }
  return a;
}

export async function saveAnalysis(game, raw) {
  const report = buildReport(game, raw);
  const rec = { gameId: game.id, raw, report, summary: report.summary, analyzedAt: Date.now() };
  await db.put('analyses', rec);
  await upsertPuzzles(report.puzzles);
  return rec;
}

/** Zusammenfassungen aller Analysen (für Statistik), Berichte bei Bedarf aktualisieren. */
export async function getSummaries() {
  const all = await db.getAll('analyses');
  const out = {};
  for (const a of all) {
    if (!a.report || a.report.version !== REPORT_VERSION) {
      const fresh = await getAnalysis(a.gameId);
      if (fresh) out[a.gameId] = fresh.summary;
    } else out[a.gameId] = a.summary;
  }
  return out;
}

export async function analyzedIds() {
  return new Set(await db.getAllKeys('analyses'));
}

async function upsertPuzzles(puzzles) {
  for (const p of puzzles) {
    const old = await db.get('puzzles', p.id);
    await db.put('puzzles', { ...p, card: old ? old.card : newCard(p.date || Date.now()) });
  }
}

let patternsSeeded = false;
/** Legt die festen Matt-Muster als Puzzles an (Lernstand bleibt erhalten). */
export async function ensurePatternPuzzles(list) {
  if (patternsSeeded) return;
  await upsertPuzzles(list);
  patternsSeeded = true;
}

export async function getPuzzles() {
  return db.getAll('puzzles');
}

export async function savePuzzle(p) {
  return db.put('puzzles', p);
}

/** Datensicherung als JSON. */
export async function exportAll() {
  return {
    app: 'schach-trainer', version: 1, exportedAt: new Date().toISOString(),
    games: await db.getAll('games'), analyses: (await db.getAll('analyses')).map((a) => ({ gameId: a.gameId, raw: a.raw })),
    puzzles: await db.getAll('puzzles'), meta: await db.getAll('meta'),
  };
}

export async function importAll(data) {
  if (!data || data.app !== 'schach-trainer') throw new Error('Keine gültige Sicherungsdatei.');
  await db.putMany('games', data.games || []);
  await db.putMany('analyses', (data.analyses || []).map((a) => ({ gameId: a.gameId, raw: a.raw })));
  await db.putMany('puzzles', data.puzzles || []);
  await db.putMany('meta', data.meta || []);
}

export async function resetAnalyses() {
  patternsSeeded = false;
  await db.clear('analyses');
  await db.clear('puzzles');
}
