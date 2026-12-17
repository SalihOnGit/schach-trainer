// Ordnet einen meiner Fehlerzüge meinen Kategorien zu (Frage 1, 2, 3, Regel 8, Schach, Rückwärtszug).
import { Chess } from 'chess.js';
import { VALUE, other, materialBalance, settleLine, isBackward, attackerTypes } from './material.js';
import { tryMove, germanMove, germanLine } from './notation.js';
import { shortMateFor, mateFor, ERROR_THRESHOLD, BLUNDER_THRESHOLD } from './evals.js';
import { CATEGORIES } from './categories.js';
import { FAST_SECONDS } from './timing.js';

/** Schlagzüge des Gegners in den ersten Halbzügen einer Variante (Gegner zieht zuerst bei offset 0). */
function oppCaptures(moves, oppColor, maxOppMoves = 3) {
  const out = [];
  let count = 0;
  for (const m of moves) {
    if (m.color !== oppColor) continue;
    if (count++ >= maxOppMoves) break;
    if (m.captured) out.push(m);
  }
  return out;
}

/** Greift ein Springer nach seinem Zug mindestens zwei wertvolle Figuren an (Gabel)? */
function knightForkTargets(fenAfterKnightMove, knightSquare, victimColor) {
  const c = new Chess(fenAfterKnightMove);
  const f = knightSquare.charCodeAt(0) - 97;
  const r = +knightSquare[1];
  const targets = [];
  for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {
    const ff = f + df;
    const rr = r + dr;
    if (ff < 0 || ff > 7 || rr < 1 || rr > 8) continue;
    const sq = String.fromCharCode(97 + ff) + rr;
    const p = c.get(sq);
    if (p && p.color === victimColor && (p.type === 'k' || VALUE[p.type] >= 3)) targets.push({ square: sq, type: p.type });
  }
  return targets;
}

/** Spielt eine UCI-Variante und gibt verbose-Züge plus FEN nach jedem Halbzug zurück. */
function playLine(fen, pv, max = 8) {
  const c = new Chess(fen);
  const out = [];
  for (const uci of (pv || []).slice(0, max)) {
    const m = tryMove(c, uci);
    if (!m) break;
    out.push({ ...m, fenAfter: c.fen() });
  }
  return out;
}

/**
 * @param {object} ctx
 *  fenBefore, uci (mein Zug), myColor, evalBefore {cp|mate,best,pv}, evalAfter {cp|mate,best,pv},
 *  threat {cp|mate,best,pv}|null, seconds, critical, loss
 */
export function classifyMove(ctx) {
  const { fenBefore, uci, myColor, evalBefore, evalAfter, threat, seconds, critical, loss } = ctx;
  const opp = other(myColor);
  const before = new Chess(fenBefore);
  const after = new Chess(fenBefore);
  const my = tryMove(after, uci);
  if (!my) return null;
  const fenAfter = after.fen();
  const inCheck = before.inCheck();
  const mat0 = materialBalance(before, myColor);

  const tags = [];
  const d = { myMove: my, myText: germanMove(my, before) };

  // Bester Zug
  const bestUci = evalBefore && evalBefore.best;
  const bestBoard = new Chess(fenBefore);
  const best = bestUci && bestUci !== uci ? tryMove(bestBoard, bestUci) : null;
  if (best) {
    d.best = best;
    d.bestText = germanMove(best, before);
    d.bestLine = germanLine(fenBefore, evalBefore.pv, 5);
    const bl = settleLine(fenBefore, evalBefore.pv, myColor);
    d.bestGain = bl.delta;
    d.bestWon = bl.won;
    d.bestLost = bl.lost;
  }
  d.bestMateIn = shortMateFor(evalBefore, myColor);

  // Antwort des Gegners nach meinem Zug (Engine-Hauptvariante der Folgestellung)
  const replyPv = (evalAfter && evalAfter.pv) || [];
  const rl = settleLine(fenAfter, replyPv, myColor);
  const materialLoss = mat0 - rl.balance; // relativ zur Stellung vor meinem Zug
  const replyMoves = playLine(fenAfter, replyPv, 8);
  d.reply = replyMoves[0] || null;
  d.replyText = d.reply ? germanMove(d.reply, new Chess(fenAfter)) : null;
  d.replyLine = germanLine(fenAfter, replyPv, 5);
  d.materialLoss = materialLoss;
  d.lostPieces = rl.lost;
  d.wonPieces = rl.won.concat(my.captured ? [my.captured] : []);
  d.oppMateIn = mateFor(evalAfter, opp);
  d.oppPromotes = playLine(fenAfter, replyPv, 12).some((m) => m.color === opp && m.promotion);

  // Drohung vor meinem Zug (Nullzug-Analyse)
  let threatLoss = 0;
  let threatMoves = [];
  if (threat && !inCheck && threat.pv && threat.pv.length) {
    const nfen = threat.fen;
    const tl = settleLine(nfen, threat.pv, myColor);
    threatLoss = mat0 - tl.balance;
    threatMoves = playLine(nfen, threat.pv, 6);
    const threatMate = shortMateFor(threat, opp);
    if (threatLoss >= 1 || threatMate != null) {
      d.threat = threatMoves[0];
      d.threatText = germanMove(threatMoves[0], new Chess(nfen));
      d.threatLine = germanLine(nfen, threat.pv, 4);
      d.threatLoss = threatLoss;
      d.threatMate = threatMate;
      d.threatLost = tl.lost;
    }
  }

  const isError = loss >= ERROR_THRESHOLD;
  let main = null; // drohung | hingestellt

  if (isError) {
    // ---------- Frage 1: Drohung übersehen ----------
    if (d.threat) {
      const tCaps = oppCaptures(threatMoves, opp).map((m) => m.to);
      const rCaps = oppCaptures(replyMoves, opp).map((m) => m.to);
      const sameMove = replyMoves[0] && threatMoves[0] && replyMoves[0].from === threatMoves[0].from && replyMoves[0].to === threatMoves[0].to;
      const sameTarget = rCaps.some((s) => tCaps.includes(s));
      const executes = (materialLoss >= 1 && (sameMove || sameTarget)) || (d.threatMate != null && d.oppMateIn != null);
      if (executes) {
        tags.push('drohung_angriff');
        main = 'drohung';
      }
    }
    if (!main && materialLoss >= 1) {
      const firstCap = oppCaptures(replyMoves, opp, 2)[0];
      if (firstCap && firstCap.to !== my.to && !my.captured) {
        const defendersBefore = before.attackers(firstCap.to, myColor);
        const defendersAfter = after.attackers(firstCap.to, myColor);
        const victim = before.get(firstCap.to);
        if (victim && victim.color === myColor && defendersBefore.includes(my.from) && !defendersAfter.includes(my.to)) {
          tags.push('deckung_weg');
          main = 'drohung';
          d.uncovered = { square: firstCap.to, type: victim.type, defender: my.piece, from: my.from };
        }
      }
    }

    // ---------- Frage 3: Figur hingestellt ----------
    if (!main) {
      if (d.oppMateIn != null && mateFor(evalBefore, opp) == null) {
        tags.push('matt_zugelassen');
        main = 'hingestellt';
      } else if (materialLoss >= 1) {
        main = 'hingestellt';
        const caps = oppCaptures(replyMoves, opp, 3);
        const firstCap = caps[0];
        const firstOpp = replyMoves[0];
        const defendedBefore = before.attackers(my.to, opp).length > 0;
        if (my.captured && VALUE[my.piece] > VALUE[my.captured] && defendedBefore && firstCap && firstCap.to === my.to) {
          tags.push('gedeckt_geschlagen');
          d.recapture = firstCap;
        } else if (firstOpp && firstOpp.piece === 'n' && firstOpp.color === opp) {
          tags.push('springerfeld');
          d.knightMove = firstOpp;
          d.forkTargets = knightForkTargets(firstOpp.fenAfter, firstOpp.to, myColor);
        } else if (firstCap && firstCap.piece === 'n') {
          tags.push('springerfeld');
          d.knightMove = firstCap;
          d.forkTargets = [];
        } else if (firstCap && firstCap.to === my.to) {
          tags.push('gedecktes_feld');
          d.coveredBy = attackerTypes(after, my.to, opp);
        } else {
          tags.push('hingestellt_sonst');
        }
      }
    }

    // ---------- Frage 2: Eigene Chance verpasst ----------
    if (best) {
      const myCheck = /[+#]$/.test(my.san);
      if (d.bestMateIn != null && shortMateFor(evalAfter, myColor) == null) {
        tags.push('matt_verpasst');
      } else {
        if (/[+#]$/.test(best.san) && !myCheck) tags.push('schach_verpasst');
        if (best.captured && d.bestGain >= 1 && !(my.captured && my.to === best.to)) tags.push('material_verpasst');
      }
      // Rückwärtszug: nur Figuren (kein König, kein Bauer) und nur wenn der Zug "besonders" war
      const special = d.bestMateIn != null || /[+#]$/.test(best.san) || best.captured || loss >= BLUNDER_THRESHOLD;
      if (best.piece !== 'k' && isBackward(best) && special) tags.push('rueckwaerts');
    }

    // ---------- Auf Schach falsch reagiert ----------
    if (inCheck && my.piece === 'k' && !my.captured) {
      const kingSq = findKing(before, myColor);
      const checkers = before.attackers(kingSq, opp);
      const captures = before.moves({ verbose: true }).filter((m) => checkers.includes(m.to) && m.captured);
      if (captures.length) {
        tags.push('schach_falsch');
        d.checkerCapture = captures.sort((a, b) => VALUE[a.piece] - VALUE[b.piece])[0];
        d.checkerCaptureText = germanMove(d.checkerCapture, before);
      }
    }

    // ---------- Regel 8 ----------
    if (critical && seconds != null && seconds < FAST_SECONDS) tags.push('zu_schnell');
  }

  // Primärgruppe
  let primary = null;
  if (isError) {
    if (tags.includes('matt_verpasst')) primary = 'chance';
    else if (main) primary = main;
    else if (tags.includes('schach_falsch')) primary = 'schach';
    else if (tags.some((t) => CATEGORIES[t].group === 'chance')) primary = 'chance';
    else if (tags.includes('rueckwaerts')) primary = 'rueckwaerts';
    else { tags.push('stellung'); primary = 'stellung'; }
  }
  const primaryTag = primary ? tags.find((t) => CATEGORIES[t].group === primary) : null;
  return { tags, primary, primaryTag, details: d, fenAfter, materialLoss };
}

export function findKing(chess, color) {
  for (const row of chess.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}

/** Schach-Reaktion unabhängig vom Bewertungsverlust (für Gewohnheits-Statistik). */
export function kingMovedInsteadOfCapture(fenBefore, uci) {
  const before = new Chess(fenBefore);
  if (!before.inCheck()) return false;
  const c = new Chess(fenBefore);
  const m = tryMove(c, uci);
  if (!m || m.piece !== 'k' || m.captured) return false;
  const me = before.turn();
  const checkers = before.attackers(findKing(before, me), other(me));
  return before.moves({ verbose: true }).some((x) => checkers.includes(x.to) && x.captured);
}
