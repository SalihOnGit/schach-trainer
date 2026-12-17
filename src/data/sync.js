// "Aktualisieren": neue Partien von Chess.com laden und speichern.
import { db } from './db.js';
import { fetchNewGames } from './chesscom.js';
import { addGames, getSettings } from './repo.js';

let running = null;

export function refreshGames(onStatus = () => {}) {
  if (running) return running;
  running = (async () => {
    const s = await getSettings();
    const knownMonths = await db.getMeta('months', {});
    const { games, months } = await fetchNewGames({ username: s.username, proxy: s.proxy, knownMonths, onStatus });
    const added = await addGames(games);
    await db.setMeta('months', { ...knownMonths, ...months });
    await db.setMeta('lastRefresh', Date.now());
    return { added, total: games.length };
  })().finally(() => { running = null; });
  return running;
}
