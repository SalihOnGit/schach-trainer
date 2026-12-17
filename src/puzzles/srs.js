// Spaced Repetition: falsch = bald wieder, richtig = später.
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
export const INTERVALS = [10 * MIN, 1 * DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY, 75 * DAY];

export function newCard(now = Date.now()) {
  return { box: 0, due: now, reps: 0, correct: 0, wrong: 0, last: null, history: [] };
}

/** Wendet ein Ergebnis an. hinted = Lösung wurde angezeigt. */
export function review(card, ok, now = Date.now(), hinted = false) {
  const c = { ...card, history: [...(card.history || []), { t: now, ok }].slice(-20) };
  c.reps += 1;
  c.last = now;
  if (ok && !hinted) {
    c.correct += 1;
    c.box = Math.min(c.box + 1, INTERVALS.length - 1);
  } else {
    if (!ok) c.wrong += 1;
    c.box = 0;
  }
  c.due = now + INTERVALS[c.box];
  return c;
}

export function isDue(card, now = Date.now()) {
  return !card || card.due <= now;
}

export function nextLabel(card, now = Date.now()) {
  const ms = card.due - now;
  if (ms <= 0) return 'jetzt fällig';
  if (ms < 60 * MIN) return `in ${Math.max(1, Math.round(ms / MIN))} Minuten`;
  if (ms < 20 * 60 * MIN) return `in ${Math.round(ms / (60 * MIN))} Stunden`;
  const d = Math.max(1, Math.round(ms / DAY));
  return d === 1 ? 'morgen' : `in ${d} Tagen`;
}
