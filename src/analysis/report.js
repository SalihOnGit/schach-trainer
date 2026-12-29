// Baut aus Partie + rohen Engine-Daten den vollständigen Bericht (rein rechnerisch, ohne Engine).
import { Chess } from 'chess.js';
import { parseGame } from '../data/pgn.js';
import { plyLosses, myPawns, displayEval, ERROR_THRESHOLD, BLUNDER_THRESHOLD } from './evals.js';
import { moveTimes, isCriticalPosition, FAST_SECONDS } from './timing.js';
import { classifyMove, kingMovedInsteadOfCapture } from './classify.js';
import { germanMove, germanUci, fmtPawns, moveNumberLabel } from './notation.js';
import { CATEGORIES } from './categories.js';
import { tagSentence, betterSentence, questionSentence } from './explain.js';
import { checkRepertoire } from './repertoire.js';
import { reviewGame } from './review.js';
import { pickPlanMoments } from './plan.js';
import { findGoodMoves, pickHighlights } from './goodMoves.js';

export const REPORT_VERSION = 10;

const REASONS = {
  checkmated: 'Matt', resigned: 'Aufgabe', timeout: 'Zeitüberschreitung', abandoned: 'Partie verlassen',
  agreed: 'Remis vereinbart', repetition: 'Stellungswiederholung', stalemate: 'Patt', insufficient: 'ungenügendes Material',
  '50move': '50-Züge-Regel', timevsinsufficient: 'Zeit gegen ungenügendes Material',
};
export const reasonText = (r) => REASONS[r] || r || '';

export function buildReport(game, raw) {
  const pg = parseGame(game.pgn);
  const { moves, fens } = pg;
  const my = game.myColor;
  const evals = raw.evals;
  const losses = plyLosses(evals, moves.map((m) => m.uci));
  const times = moveTimes(game.pgn, game.timeControl, moves.length);
  const evalTexts = evals.map((e) => displayEval(e, my).text);
  const series = evals.map((e) => myPawns(e, my));

  const plies = [];
  const errors = [];
  let critSum = 0, critN = 0, calmSum = 0, calmN = 0, fastCritical = 0, kingHabit = 0;

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const mine = m.color === my;
    const before = new Chess(fens[i]);
    const p = {
      ply: i, san: m.san, uci: m.uci, color: m.color, mine,
      text: germanMove(m, before), loss: losses[i], seconds: times ? times[i] : null,
      evalAfter: evalTexts[i + 1], evalAfterValue: series[i + 1],
    };
    if (mine) {
      const crit = isCriticalPosition(fens[i]);
      p.critical = crit.critical;
      p.criticalReason = crit.reason;
      if (p.seconds != null && i > 1) {
        if (crit.critical) { critSum += p.seconds; critN++; if (p.seconds < FAST_SECONDS) fastCritical++; }
        else { calmSum += p.seconds; calmN++; }
      }
      if (kingMovedInsteadOfCapture(fens[i], m.uci)) kingHabit++;
      if (losses[i] >= ERROR_THRESHOLD) {
        const cls = classifyMove({
          fenBefore: fens[i], uci: m.uci, myColor: my, evalBefore: evals[i], evalAfter: evals[i + 1],
          threat: raw.threats[i] || null, seconds: p.seconds, critical: crit.critical, loss: losses[i],
        });
        if (cls) {
          const prev = moves[i - 1];
          const err = {
            ply: i, moveLabel: `${moveNumberLabel(i)} ${p.text}`, loss: losses[i], grob: losses[i] >= BLUNDER_THRESHOLD,
            tags: cls.tags, primary: cls.primary, primaryTag: cls.primaryTag, details: cls.details,
            seconds: p.seconds, critical: crit.critical, criticalReason: crit.reason, materialLoss: cls.materialLoss,
            evalBefore: evalTexts[i], evalAfter: evalTexts[i + 1], fenBefore: fens[i], fenAfter: fens[i + 1], afterValue: series[i + 1],
            prevOpp: prev ? { from: prev.from, to: prev.to, text: germanMove(prev, new Chess(fens[i - 1])) } : null,
          };
          err.sentences = buildSentences(err);
          errors.push(err);
          p.error = { tags: err.tags, primary: err.primary, grob: err.grob };
        }
      }
    }
    plies.push(p);
  }

  const review = reviewGame(moves, fens, evals);
  plies.forEach((p, i) => { p.cls = review.cls[i]; });
  const opp = my === 'w' ? 'b' : 'w';
  let planMoments = [];
  try { planMoments = pickPlanMoments({ moves, fens, evals, my, series, ep: review.ep, cls: review.cls }); } catch (e) { console.warn('Plan-Momente', e); }

  let good = { list: [], counts: {}, threatsSeen: 0 };
  try { good = findGoodMoves({ moves, fens, evals, my, cls: review.cls, ep: review.ep, plies, evalTexts }); } catch (e) { console.warn('Starke Züge', e); }
  const highlights = pickHighlights(good.list);

  const verdict = buildVerdict(game, series, evals, pg);
  const moments = pickMoments(errors, plies, fens, evalTexts, my);
  const repertoire = checkRepertoire(moves, my, losses, evalTexts, evals.map((e) => e && e.best), series);
  const isThreat = (e) => e.details.threat && raw.threats[e.ply] && raw.threats[e.ply].fen && e.tags.some((t) => t === 'drohung_angriff' || t === 'deckung_weg');
  const puzzles = errors
    .filter((e) => e.grob || isThreat(e) || e.tags.some((t) => CATEGORIES[t].group === 'chance'))
    .filter((e) => evals[e.ply] && evals[e.ply].best)
    .map((e) => ({
      id: `${game.id}-${e.ply}`, gameId: game.id, ply: e.ply, fen: e.fenBefore, orientation: my,
      solution: evals[e.ply].best, solutionText: germanUci(e.fenBefore, evals[e.ply].best),
      line: e.details.bestLine || [], tags: e.tags.filter((t) => t !== 'zu_schnell'), primary: e.primary,
      bestEval: evalTexts[e.ply], playedText: e.details.myText, loss: e.loss, mateIn: e.details.bestMateIn,
      date: game.endTime, opp: game.opp.name,
      // Drohung erkennen: erst den Zug des Gegners finden, dann abwehren
      ...(isThreat(e) ? {
        kind: 'threat', threatFen: raw.threats[e.ply].fen,
        threatUci: e.details.threat.from + e.details.threat.to + (e.details.threat.promotion || ''),
        threatText: e.details.threatText, threatMate: e.details.threatMate ?? null,
        prevOppText: e.prevOpp ? e.prevOpp.text : null, prevOppMove: e.prevOpp ? [e.prevOpp.from, e.prevOpp.to] : null,
      } : {}),
    }));

  const tagCounts = {};
  const groupCounts = {};
  for (const e of errors) {
    for (const t of e.tags) tagCounts[t] = (tagCounts[t] || 0) + 1;
    const groups = new Set(e.tags.map((t) => CATEGORIES[t].group));
    for (const g of groups) groupCounts[g] = (groupCounts[g] || 0) + 1;
  }
  const hung = errors.filter((e) => (e.primary === 'hingestellt' || e.primary === 'drohung') && e.materialLoss >= 1).length;

  const summary = {
    errors: errors.length,
    blunders: errors.filter((e) => e.grob).length,
    hung,
    tagCounts, groupCounts,
    fastCritical, kingHabit,
    critTime: critN ? critSum / critN : null, critN,
    calmTime: calmN ? calmSum / calmN : null, calmN,
    critSum, calmSum,
    luckyWin: verdict.luckyWin,
    finalEval: verdict.finalText,
    accuracy: review.accuracy[my], oppAccuracy: review.accuracy[opp],
    goodCounts: good.counts, goodTotal: good.list.length,
    threatsSeen: good.threatsSeen,
    threatsMissed: errors.filter((e) => e.tags.some((t) => t === 'drohung_angriff' || t === 'deckung_weg')).length,
    critSlow: plies.filter((p) => p.mine && p.critical && p.seconds != null && p.ply > 1 && p.seconds >= FAST_SECONDS).length,
    bestShare: (() => { const mine = plies.filter((p) => p.mine && p.cls && p.cls !== 'erzwungen' && p.cls !== 'buch'); return mine.length ? mine.filter((p) => ['brillant', 'grossartig', 'bester', 'ausgezeichnet'].includes(p.cls)).length / mine.length : null; })(),
    classCounts: review.counts[my], oppClassCounts: review.counts[opp],
    repertoireDeviation: repertoire && repertoire.harmful ? { moveNo: repertoire.moveNo, harmful: true } : null,
    opening: repertoire ? {
      planId: repertoire.planId,
      adjustments: repertoire.adjustments,
      evalAt10: series.length > 1 ? series[Math.min(20, series.length - 1)] : null,
    } : null,
  };

  return {
    version: REPORT_VERSION, gameId: game.id, depth: raw.depth,
    plies, errors, moments, verdict, repertoire, puzzles, summary, planMoments, highlights,
    series, evalTexts, fens,
    bestMoves: evals.map((e) => e.best),
  };
}

function buildSentences(err) {
  const d = err.details;
  const ctx = { prevOppText: err.prevOpp && err.prevOpp.text, seconds: err.seconds, criticalReason: err.criticalReason, afterValue: err.afterValue };
  const what = [];
  // Primärkategorie zuerst
  const ordered = [err.primaryTag, ...err.tags.filter((t) => t !== err.primaryTag)].filter(Boolean);
  for (const t of ordered) {
    if (t === 'zu_schnell') continue;
    const s = tagSentence(t, d, ctx);
    if (s) what.push(s);
  }
  const head = `Du spielst ${d.myText}. Bewertung von ${err.evalBefore} auf ${err.evalAfter} (Verlust ${err.loss > 10 ? 'über 10' : fmtPawns(err.loss).replace('+', '')} Bauern).`;
  const time = err.seconds != null
    ? (err.tags.includes('zu_schnell') ? tagSentence('zu_schnell', d, ctx) : `Bedenkzeit: ${Math.round(err.seconds)} Sekunden.`)
    : '';
  return {
    head, what, time,
    question: questionSentence(err.primary),
    better: betterSentence(err, err.evalBefore),
  };
}

function buildVerdict(game, series, evals, pg) {
  const n = series.length;
  const from = Math.min(8, n - 1); // Eröffnungsschwankungen ignorieren
  let min = Infinity, minPly = 0, max = -Infinity, maxPly = 0;
  for (let i = from; i < n - 1; i++) {
    if (series[i] < min) { min = series[i]; minPly = i; }
    if (series[i] > max) { max = series[i]; maxPly = i; }
  }
  if (min === Infinity) { min = series[n - 1] || 0; max = min; }
  const finalE = displayEval(evals[n - 1], game.myColor);
  const label = (ply) => `Zug ${Math.floor(Math.max(0, ply - 1) / 2) + 1}`;
  let text, tone, luckyWin = false;
  if (game.result === 'win') {
    if (min <= -2) {
      luckyWin = true; tone = 'gluck';
      text = `Glücklicher Sieg. Nach ${label(minPly)} standest du mit ${fmtPawns(min)} klar schlechter, dein Gegner hat die Partie aus der Hand gegeben.`;
    } else if (min <= -1) {
      tone = 'gut';
      text = `Verdienter Sieg, auch wenn du nach ${label(minPly)} mit ${fmtPawns(min)} etwas schlechter standest.`;
    } else {
      tone = 'gut';
      text = 'Verdienter Sieg. Du standest nie klar schlechter.';
    }
  } else if (game.result === 'loss') {
    if (max >= 2) {
      tone = 'schlecht';
      text = `Unnötige Niederlage. Nach ${label(maxPly)} standest du mit ${fmtPawns(max)} klar besser.`;
    } else {
      tone = 'neutral';
      text = 'Verdiente Niederlage. Du standest nie klar besser.';
    }
  } else {
    if (max >= 2) { tone = 'schlecht'; text = `Verschenkter Sieg. Nach ${label(maxPly)} standest du mit ${fmtPawns(max)} klar besser.`; }
    else if (min <= -2) { tone = 'gluck'; text = `Glückliches Remis. Nach ${label(minPly)} standest du mit ${fmtPawns(min)} klar schlechter.`; }
    else { tone = 'neutral'; text = 'Ausgeglichenes Remis.'; }
  }
  const reason = reasonText(game.reason);
  const endText = `Bewertung bei Partieende: ${finalE.text}${reason ? ` (Ende durch ${reason})` : ''}.`;
  return { text, endText, tone, luckyWin, min, max, minPly, maxPly, finalText: finalE.text };
}

function pickMoments(errors, plies, fens, evalTexts, my) {
  let chosen = [...errors].sort((a, b) => b.loss - a.loss).slice(0, 5).map((e) => ({ kind: 'mine', ply: e.ply, error: e }));
  if (chosen.length < 3) {
    const opp = plies
      .filter((p) => !p.mine && p.loss >= 1.5)
      .sort((a, b) => b.loss - a.loss)
      .slice(0, 3 - chosen.length)
      .map((p) => {
        const next = plies[p.ply + 1];
        const punished = next && next.loss < 0.5;
        return {
          kind: 'opp', ply: p.ply,
          text: `Der Gegner spielt ${p.text} und die Bewertung springt von ${evalTexts[p.ply]} auf ${evalTexts[p.ply + 1]}. ` +
            (next ? (punished ? `Du hast das mit ${next.text} gut ausgenutzt.` : `Du hast die Chance mit ${next.text} nicht genutzt.`) : ''),
          fenBefore: fens[p.ply], move: p.uci,
        };
      });
    chosen = chosen.concat(opp);
  }
  return chosen.sort((a, b) => a.ply - b.ply);
}
