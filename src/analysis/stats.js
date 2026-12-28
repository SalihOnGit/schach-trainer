// Statistiken für Übersicht, Tilt-Erkennung und Warnungen.
import { CATEGORIES, GROUPS, GROUP_ORDER, ADVICE } from './categories.js';

export const LATE_HOUR = 23;
export const DEFAULT_DAILY_LIMIT = 5; // Standard für "höchstens N Partien pro Tag" (in den Einstellungen änderbar, 0 = kein Limit)

export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Spätes Spiel: Start ab 23 Uhr oder vor 5 Uhr morgens (Ortszeit). */
export function isLate(ms) {
  if (ms == null) return false;
  const h = new Date(ms).getHours();
  return h >= LATE_HOUR || h < 5;
}

/** "Spieltag": Partien nach Mitternacht bis 5 Uhr zählen zum Vortag. */
export function playDay(ms) {
  return dayKey(ms - 5 * 3600 * 1000);
}

const startOf = (g) => g.startTime ?? g.endTime;

/**
 * Markiert jede Partie mit Tilt-Informationen. Erwartet aufsteigend sortierte Partien.
 * tilt = mindestens 2 Niederlagen in Folge am selben Spieltag direkt davor, oder Start nach 23 Uhr.
 */
export function annotateTilt(games) {
  const lastRating = {};
  let streakDay = null;
  let streak = 0;
  return games.map((g) => {
    const day = playDay(startOf(g));
    if (day !== streakDay) { streakDay = day; streak = 0; }
    const late = isLate(startOf(g));
    const lossStreakBefore = streak;
    const tilt = lossStreakBefore >= 2 || late;
    const prev = lastRating[g.timeClass];
    const delta = prev != null && g.me.rating != null ? g.me.rating - prev : null;
    if (g.me.rating != null) lastRating[g.timeClass] = g.me.rating;
    streak = g.result === 'loss' ? streak + 1 : 0;
    return { game: g, day, late, lossStreakBefore, tilt, delta };
  });
}

export function tiltStats(annotated) {
  const acc = { tilt: { n: 0, sum: 0, losses: 0 }, normal: { n: 0, sum: 0, losses: 0 } };
  for (const a of annotated) {
    if (a.delta == null) continue;
    const k = a.tilt ? 'tilt' : 'normal';
    acc[k].n++;
    acc[k].sum += a.delta;
    if (a.game.result === 'loss') acc[k].losses++;
  }
  for (const k of ['tilt', 'normal']) acc[k].avg = acc[k].n ? acc[k].sum / acc[k].n : null;
  return acc;
}

/** Status für heute: Anzahl Partien, Niederlagenserie, spätes Spielen. */
export function todayStatus(allGames, limit = DEFAULT_DAILY_LIMIT, now = Date.now()) {
  const today = playDay(now);
  const todays = allGames.filter((g) => playDay(startOf(g)) === today).sort((a, b) => a.endTime - b.endTime);
  let streak = 0;
  for (let i = todays.length - 1; i >= 0 && todays[i].result === 'loss'; i--) streak++;
  const lateGames = todays.filter((g) => isLate(startOf(g)));
  const hour = new Date(now).getHours();
  const banners = [];
  if (streak >= 2) banners.push({ level: 'critical', title: `${streak} Niederlagen in Folge`, text: 'Regel 4: Schluss für heute. Morgen bist du wieder frisch.' });
  if (lateGames.length) banners.push({ level: 'serious', title: 'Nach 23 Uhr gespielt', text: `Du hast ${lateGames.length === 1 ? 'eine Partie' : `${lateGames.length} Partien`} spät gespielt. Regel 5: Nach 23 Uhr keine gewerteten Partien.` });
  else if (hour >= LATE_HOUR || hour < 5) banners.push({ level: 'serious', title: 'Es ist nach 23 Uhr', text: 'Regel 5: Jetzt keine gewerteten Partien mehr.' });
  if (limit && todays.length >= limit && streak < 2) banners.push({ level: 'warning', title: `Schon ${todays.length} Partien heute`, text: `Dein Ziel sind höchstens ${limit} Partien pro Tag.` });
  return { count: todays.length, limit, streak, late: lateGames.length, games: todays, banners };
}

/**
 * Fehlerstatistik in Blöcken zu je 10 analysierten Partien (chronologisch).
 * items: [{ game, summary }]
 */
export function errorBlocks(items, size = 10) {
  const blocks = [];
  for (let i = 0; i < items.length; i += size) {
    const chunk = items.slice(i, i + size);
    const groups = {};
    const tags = {};
    let errors = 0, blunders = 0, hung = 0;
    for (const it of chunk) {
      const s = it.summary;
      errors += s.errors; blunders += s.blunders; hung += s.hung;
      for (const [g, n] of Object.entries(s.groupCounts || {})) groups[g] = (groups[g] || 0) + n;
      for (const [t, n] of Object.entries(s.tagCounts || {})) tags[t] = (tags[t] || 0) + n;
    }
    blocks.push({
      index: blocks.length, from: i + 1, to: i + chunk.length, n: chunk.length, complete: chunk.length === size,
      groups, tags, errors, blunders, hung,
      start: chunk[0].game.endTime, end: chunk[chunk.length - 1].game.endTime,
    });
  }
  return blocks;
}

/** Trend einer Gruppe: Vergleich letzter vollständiger Block mit dem davor (pro Partie). */
export function trend(blocks, key, field = 'groups') {
  const full = blocks.filter((b) => b.complete);
  if (full.length < 2) return null;
  const a = full[full.length - 2];
  const b = full[full.length - 1];
  const va = (field ? a[field][key] || 0 : a[key]) / a.n;
  const vb = (field ? b[field][key] || 0 : b[key]) / b.n;
  const diff = vb - va;
  return { before: va, after: vb, diff, dir: Math.abs(diff) < 0.05 ? 'gleich' : diff < 0 ? 'besser' : 'schlechter' };
}

/** Rückblick alle 10 Partien: die 3 häufigsten Fehler + Fokus-Vorschlag. */
export function tenGameReview(blocks) {
  const full = blocks.filter((b) => b.complete);
  if (!full.length) return null;
  const b = full[full.length - 1];
  const top = Object.entries(b.tags)
    .filter(([t]) => t !== 'stellung')
    .sort((x, y) => y[1] - x[1])
    .slice(0, 3)
    .map(([t, n]) => ({ tag: t, n, label: CATEGORIES[t].label, group: CATEGORIES[t].group }));
  const focusGroup = top.length ? top[0].group : null;
  return {
    block: b, top,
    focus: focusGroup ? { group: focusGroup, title: GROUPS[focusGroup].label, text: ADVICE[focusGroup] } : null,
  };
}

export function timeStats(summaries) {
  let cs = 0, cn = 0, qs = 0, qn = 0, fast = 0;
  for (const s of summaries) {
    cs += s.critSum || 0; cn += s.critN || 0; qs += s.calmSum || 0; qn += s.calmN || 0; fast += s.fastCritical || 0;
  }
  return { crit: cn ? cs / cn : null, calm: qn ? qs / qn : null, critN: cn, calmN: qn, fast, fastShare: cn ? fast / cn : null };
}

export { GROUP_ORDER };

/**
 * Rating-Veränderung je Spieltag, getrennt nach Tagen über und bis zum Tageslimit.
 * asc: Partien aufsteigend nach Zeit (eine Zeitklasse, sonst mischen sich Ratings).
 */
export function playDayStats(asc, limit) {
  const days = new Map();
  let prev = null;
  for (const g of asc) {
    const k = playDay(startOf(g));
    if (!days.has(k)) days.set(k, { n: 0, start: prev, end: null });
    const d = days.get(k);
    d.n++;
    if (g.me && g.me.rating) { d.end = g.me.rating; prev = g.me.rating; }
  }
  const out = { many: { days: 0, games: 0, delta: 0 }, few: { days: 0, games: 0, delta: 0 } };
  for (const d of days.values()) {
    if (d.start == null || d.end == null) continue;
    const b = limit && d.n > limit ? out.many : out.few;
    b.days++; b.games += d.n; b.delta += d.end - d.start;
  }
  return out;
}

/** Ergebnisse je Bedenkzeit (z. B. "900+10"). */
export function timeControlStats(games) {
  const m = {};
  for (const g of games) {
    const k = g.timeControl || '?';
    const x = (m[k] ||= { tc: k, n: 0, points: 0, timeouts: 0 });
    x.n++;
    x.points += g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0;
    if (g.result === 'loss' && g.reason === 'timeout') x.timeouts++;
  }
  return Object.values(m).sort((a, b) => b.n - a.n);
}
