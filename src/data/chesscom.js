// Import über die öffentliche Chess.com Published-Data API (ohne Login).
import { parseGame, openingName, startTimeFromHeaders } from './pgn.js';

const API = 'https://api.chess.com/pub';
const DRAW = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient']);

/** Baut die URL, optional über einen eigenen Proxy (z. B. Cloudflare Worker). */
export function apiUrl(path, proxy) {
  const url = path.startsWith('http') ? path : `${API}${path}`;
  if (!proxy) return url;
  return `${proxy.replace(/\/$/, '')}/?url=${encodeURIComponent(url)}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, proxy, retries = 2) {
  let res;
  try {
    res = await fetch(apiUrl(url, proxy), { headers: { Accept: 'application/json' } });
  } catch {
    // Offline, oder Chess.com blockt (dann fehlen die CORS-Header und der Browser meldet nur einen Netzwerkfehler)
    if (retries > 0) {
      await sleep(retries === 2 ? 5000 : 20000);
      return getJson(url, proxy, retries - 1);
    }
    throw new Error(navigator.onLine === false ? 'Keine Internetverbindung' : 'Chess.com ist gerade nicht erreichbar oder blockt die Anfrage');
  }
  if (res.status === 404) throw new Error('Spieler nicht gefunden (404). Benutzername prüfen.');
  // Chess.com bremst zu schnelle Abrufserien (429 oder 403 "too heavy"): warten und nochmal versuchen
  if ((res.status === 429 || res.status === 403) && retries > 0) {
    await sleep(retries === 2 ? 15000 : 45000);
    return getJson(url, proxy, retries - 1);
  }
  if (res.status === 429 || res.status === 403) throw new Error('Chess.com bremst gerade. Bitte in ein paar Minuten nochmal.');
  if (!res.ok) throw new Error(`Chess.com antwortet mit Fehler ${res.status}.`);
  return res.json();
}

/** Wandelt einen Chess.com-Partie-Eintrag in meinen Datensatz um. */
export function gameFromChessCom(g, username) {
  const u = username.toLowerCase();
  const myColor = g.white.username.toLowerCase() === u ? 'w' : 'b';
  const me = myColor === 'w' ? g.white : g.black;
  const opp = myColor === 'w' ? g.black : g.white;
  let result;
  if (me.result === 'win') result = 'win';
  else if (DRAW.has(me.result)) result = 'draw';
  else result = 'loss';
  const reason = result === 'win' ? opp.result : me.result;
  const id = `cc-${(g.url.match(/(\d+)\/?$/) || [])[1] || g.uuid}`;
  let headers = {};
  let plyCount = 0;
  try {
    const pg = parseGame(g.pgn);
    headers = pg.headers;
    plyCount = pg.moves.length;
  } catch {
    return null;
  }
  return {
    id, source: 'chesscom', url: g.url, pgn: g.pgn,
    timeClass: g.time_class, timeControl: g.time_control, rated: g.rated !== false,
    startTime: startTimeFromHeaders(headers), endTime: g.end_time * 1000,
    myColor,
    me: { name: me.username, rating: me.rating },
    opp: { name: opp.username, rating: opp.rating },
    result, reason,
    opening: openingName(headers),
    plyCount,
  };
}

/**
 * Lädt neue Partien. Bereits vollständig geladene Monate (in der Vergangenheit) werden übersprungen.
 * @returns {{games: object[], months: string[]}}
 */
export async function fetchNewGames({ username, proxy, knownMonths = {}, onStatus = () => {} }) {
  onStatus('Archivliste wird geladen ...');
  const { archives = [] } = await getJson(`/player/${encodeURIComponent(username.toLowerCase())}/games/archives`, proxy);
  const now = new Date();
  const current = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const toLoad = archives.filter((url) => {
    const month = url.split('/games/')[1];
    // Aktueller und letzter Monat immer neu laden, ältere nur einmal.
    return !knownMonths[month] || knownMonths[month] === 'open' || month >= prevMonth(current);
  });
  const games = [];
  const done = {};
  for (let i = 0; i < toLoad.length; i++) {
    const month = toLoad[i].split('/games/')[1];
    onStatus(`Monat ${month} wird geladen (${i + 1}/${toLoad.length}) ...`);
    if (i > 0) await sleep(1500); // schonend abrufen, sonst sperrt Chess.com kurzzeitig
    const data = await getJson(toLoad[i], proxy);
    for (const g of data.games || []) {
      if (g.rules !== 'chess' || !g.pgn) continue;
      const rec = gameFromChessCom(g, username);
      if (rec) games.push(rec);
    }
    done[month] = month >= prevMonth(current) ? 'open' : 'closed';
  }
  return { games, months: done };
}

function prevMonth(ym) {
  let [y, m] = ym.split('/').map(Number);
  m -= 1;
  if (m === 0) { m = 12; y -= 1; }
  return `${y}/${String(m).padStart(2, '0')}`;
}

/** Prüft, ob die API direkt aus dem Browser (CORS) erreichbar ist. */
export async function testConnection(username, proxy) {
  try {
    await getJson(`/player/${encodeURIComponent(username.toLowerCase())}`, proxy);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
}
