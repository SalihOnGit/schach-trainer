// Plan-Momente: ruhige Stellungen, in denen ein Plan gefragt ist.
// Liest die Stellung aus (Entwicklung, König, Linien, schwächste Figur, Vorposten, Schwächen)
// und übersetzt die Engine-Variante in einen Plan in Worten.
import { Chess } from 'chess.js';
import { VALUE, other, seeMove, nullMoveFen } from './material.js';
import { germanMove, tryMove, PIECE_NAME, PIECE_ACC, PIECE_NOM } from './notation.js';

const FILES = 'abcdefgh';
const PRONOUN = { n: 'Er', b: 'Er', r: 'Er', q: 'Sie' };
const OBJ = { n: 'ihn', b: 'ihn', r: 'ihn', q: 'sie' };
const START_MINORS = { w: { b1: 'n', g1: 'n', c1: 'b', f1: 'b' }, b: { b8: 'n', g8: 'n', c8: 'b', f8: 'b' } };

function pawnsOf(c, color) {
  const out = [];
  for (const row of c.board()) for (const p of row) if (p && p.type === 'p' && p.color === color) out.push(p.square);
  return out;
}
const fileOf = (sq) => sq[0];
const rankOf = (sq) => +sq[1];
const adj = (f) => [FILES[FILES.indexOf(f) - 1], FILES[FILES.indexOf(f) + 1]].filter(Boolean);

/** Linien ohne Bauern (offen) und ohne eigene, aber mit gegnerischen Bauern (halboffen). */
export function fileStatus(c, color) {
  const mine = pawnsOf(c, color).map(fileOf);
  const theirs = pawnsOf(c, other(color)).map(fileOf);
  const res = {};
  for (const f of FILES) res[f] = !mine.includes(f) && !theirs.includes(f) ? 'offen' : !mine.includes(f) ? 'halboffen' : null;
  return res;
}

/** Vorposten: Feld in der gegnerischen Hälfte, von eigenem Bauern gedeckt, kein gegnerischer Bauer kann es je angreifen. */
export function outposts(c, color) {
  const myP = pawnsOf(c, color);
  const opP = pawnsOf(c, other(color));
  const ranks = color === 'w' ? [5, 6] : [4, 3];
  const out = [];
  for (const f of 'cdef') for (const r of ranks) {
    const sq = f + r;
    const occ = c.get(sq);
    if (occ && occ.type === 'p') continue;
    const back = color === 'w' ? r - 1 : r + 1;
    const supported = adj(f).some((af) => myP.includes(af + back));
    const attackable = opP.some((s) => adj(f).includes(fileOf(s)) && (color === 'w' ? rankOf(s) > r : rankOf(s) < r));
    if (supported && !attackable) out.push(sq);
  }
  return out;
}

function pawnWeaknesses(c, color) {
  const ps = pawnsOf(c, color);
  const files = ps.map(fileOf);
  const isolated = ps.filter((s) => !adj(fileOf(s)).some((f) => files.includes(f)));
  const doubled = [...new Set(files.filter((f, i) => files.indexOf(f) !== i))];
  return { isolated, doubled };
}

function kingInfo(c, color) {
  let sq = null;
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) sq = p.square;
  const home = color === 'w' ? 1 : 8;
  const rights = c.fen().split(' ')[2];
  const canCastle = color === 'w' ? /[KQ]/.test(rights) : /[kq]/.test(rights);
  const center = sq && 'def'.includes(sq[0]) && rankOf(sq) === home;
  return { sq, center, canCastle };
}

/** Beweglichkeit jeder eigenen Figur (Springer, Läufer, Turm, Dame). */
function mobility(fen, color) {
  const c = new Chess(fen.split(' ')[1] === color ? fen : nullMoveFen(fen));
  const counts = {};
  for (const row of c.board()) for (const p of row) if (p && p.color === color && 'nbrq'.includes(p.type)) counts[p.square] = { type: p.type, n: 0 };
  for (const m of c.moves({ verbose: true })) if (counts[m.from]) counts[m.from].n++;
  return counts;
}

/** Stellungs-Check aus Sicht von color. Liefert Sätze, sortiert nach Wichtigkeit. */
export function positionFeatures(fen, color) {
  const c = new Chess(fen);
  const opp = other(color);
  const notes = [];
  // 1. Entwicklung und König
  const undeveloped = Object.entries(START_MINORS[color]).filter(([sq, t]) => { const p = c.get(sq); return p && p.color === color && p.type === t; }).map(([sq, t]) => `${PIECE_NAME[t]} ${sq}`);
  const k = kingInfo(c, color);
  const ok = kingInfo(c, opp);
  if (undeveloped.length) notes.push({ kind: 'entwicklung', text: `Noch nicht entwickelt: ${undeveloped.join(', ')}. Erst alle Figuren raus, dann angreifen.` });
  if (k.center && k.canCastle) notes.push({ kind: 'koenig', text: 'Dein König steht noch in der Mitte. Rochade hat Vorrang.' });
  const fs = fileStatus(c, color);
  if (ok.center && !ok.canCastle || ok.center && ['d', 'e'].some((f) => fs[f])) {
    const lines = ['d', 'e', 'f'].filter((f) => fs[f]);
    notes.push({ kind: 'ziel', text: `Der gegnerische König steht noch in der Mitte${lines.length ? ` und die ${lines.join('-, ')}-Linie ist offen` : ''}. Ziel: Linien öffnen und mit Turm und Dame angreifen.` });
  }
  // 2. Türme und Linien
  const rooks = [];
  for (const row of c.board()) for (const p of row) if (p && p.type === 'r' && p.color === color) rooks.push(p.square);
  const openFiles = FILES.split('').filter((f) => fs[f]);
  const rooksOnOpen = rooks.filter((s) => fs[fileOf(s)]);
  if (openFiles.length && !rooksOnOpen.length && rooks.length) {
    const best = openFiles.sort((a, b) => Math.abs(3.5 - FILES.indexOf(a)) - Math.abs(3.5 - FILES.indexOf(b)))[0];
    notes.push({ kind: 'linie', text: `Die ${best}-Linie ist ${fs[best]}, aber kein Turm steht dort. Ein Turm auf die ${best}-Linie ist fast immer ein guter Plan.` });
  }
  // 3. Schwächste Figur
  const mob = Object.entries(mobility(fen, color)).filter(([sq, v]) => v.type !== 'q' && START_MINORS[color][sq] !== v.type && !(v.type === 'r' && ['a1', 'h1', 'a8', 'h8'].includes(sq)));
  if (mob.length) {
    mob.sort((a, b) => a[1].n - b[1].n);
    const [sq, v] = mob[0];
    if (v.n <= 2) notes.push({ kind: 'figur', text: `Deine schwächste Figur ist ${PIECE_NOM[v.type]} ${sq}. ${v.n === 0 ? `${PRONOUN[v.type]} kann gerade gar nicht ziehen` : `${PRONOUN[v.type]} hat nur ${v.n === 1 ? 'ein Feld' : `${v.n} Felder`}`}. Verbessere ${OBJ[v.type]} zuerst.` });
  }
  // 4. Vorposten und gegnerische Schwächen
  const op = outposts(c, color);
  if (op.length) {
    const knightThere = op.find((s) => { const p = c.get(s); return p && p.color === color && p.type === 'n'; });
    notes.push({ kind: 'vorposten', text: knightThere
      ? `Dein Springer steht schon auf dem Vorposten ${knightThere}. Kein Bauer kann ihn vertreiben.`
      : `Feld ${op.join(' und ')} ${op.length === 1 ? 'ist ein Vorposten' : 'sind Vorposten'}: Dein Bauer deckt, kein gegnerischer Bauer kann vertreiben. Ideal für einen Springer.` });
  }
  const w = pawnWeaknesses(c, opp);
  if (w.isolated.length) notes.push({ kind: 'schwaeche', text: `Schwacher Bauer beim Gegner: ${w.isolated.map((s) => `Bauer ${s}`).join(', ')} ist isoliert. Kein Bauer kann ihn decken, greif ihn mit Figuren an.` });
  if (w.doubled.length) notes.push({ kind: 'schwaeche', text: `Doppelbauern beim Gegner auf der ${w.doubled.join('- und ')}-Linie. Die sind schwer zu verteidigen.` });
  return notes;
}

/** Plan je nach Stand: Vorteil verwerten oder Gegenspiel suchen. */
export function balanceNotes(v) {
  const t = (x) => x.toFixed(1).replace('.', ',');
  if (v >= 3) return [{ kind: 'stand', text: `Du stehst klar besser (+${t(v)}). Plan: Figuren tauschen, nichts riskieren, jede Drohung des Gegners zuerst stoppen. Jeder Tausch macht deinen Vorteil größer.` }];
  if (v <= -3) return [{ kind: 'stand', text: `Du stehst schlechter (−${t(-v)}). Plan: Figuren nicht tauschen, Stellung kompliziert halten, Drohungen gegen den König suchen. In der Unruhe macht der Gegner Fehler.` }];
  return [];
}

/** Beschreibt einen Zug der Engine-Variante als Planschritt. */
function describeStep(c, m, color) {
  const before = new Chess(c.fen());
  const text = germanMove(m, before);
  if (m.flags.includes('k') || m.flags.includes('q')) return { text, why: 'König in Sicherheit, Turm kommt ins Spiel' };
  if (m.captured) return { text, why: m.piece === 'p' ? 'Linien öffnen' : null };
  const after = new Chess(c.fen());
  after.move({ from: m.from, to: m.to, promotion: m.promotion });
  if (START_MINORS[color][m.from] === m.piece) return { text, why: 'Figur entwickeln' };
  if (m.piece === 'p') {
    const dir = color === 'w' ? 1 : -1;
    const contact = adj(m.to[0]).some((f) => { const p = after.get(f + (rankOf(m.to) + dir)); return p && p.type === 'p' && p.color !== color; });
    if (contact) return { text, why: 'Bauernhebel, öffnet Linien' };
    if ('cdef'.includes(m.to[0])) return { text, why: 'mehr Raum im Zentrum' };
    return { text, why: null };
  }
  if (m.piece === 'r') {
    const fs = fileStatus(after, color);
    if (fs[m.to[0]]) return { text, why: `Turm auf die ${fs[m.to[0]]}e ${m.to[0]}-Linie` };
  }
  if ((m.piece === 'n' || m.piece === 'b') && outposts(after, color).includes(m.to)) return { text, why: 'Figur auf einen Vorposten' };
  // Neue Angriffe auf wertvolle Figuren
  const n = new Chess(nullMoveFen(after.fen()));
  const targets = n.moves({ verbose: true }).filter((x) => x.from === m.to && x.captured && VALUE[x.captured] >= 3);
  if (targets.length) return { text, why: `greift ${PIECE_ACC[targets[0].captured]} auf ${targets[0].to} an` };
  const mobBefore = (mobility(c.fen(), color)[m.from] || { n: 0 }).n;
  const mobAfter = (mobility(after.fen(), color)[m.to] || { n: 0 }).n;
  if (mobAfter - mobBefore >= 3) return { text, why: 'mehr Felder für die Figur' };
  return { text, why: null };
}

/** Eigene Züge der Engine-Variante (bis zu 3) als Planschritte, dazu die erwartete Antwort. */
export function planFromPv(fen, pv, color) {
  const c = new Chess(fen);
  const steps = [];
  const ucis = [];
  let reply = null;
  for (let i = 0; i < Math.min(pv.length, 6); i++) {
    const before = new Chess(c.fen());
    const m = tryMove(new Chess(c.fen()), pv[i]);
    if (!m) break;
    if (m.color === color) { steps.push(describeStep(c, m, color)); ucis.push(pv[i]); }
    else if (!reply) reply = germanMove(m, before);
    c.move({ from: m.from, to: m.to, promotion: m.promotion });
  }
  const sentence = steps.map((s, i) => `${i ? 'dann ' : ''}${s.text}${s.why ? ` (${s.why})` : ''}`).join(', ');
  return { steps, ucis, reply, sentence: sentence ? `${sentence[0].toUpperCase()}${sentence.slice(1)}.` : '' };
}

/** Ruhig = kein Schach, kein Schlagabtausch, nichts hängt, kein eigener Materialgewinn. */
function isCalm(fens, moves, i, color) {
  if (moves[i - 1] && moves[i - 1].captured) return false;
  const c = new Chess(fens[i]);
  if (c.inCheck()) return false;
  if (c.moves({ verbose: true }).some((m) => m.captured && seeMove(fens[i], m) >= 1)) return false;
  const n = new Chess(nullMoveFen(fens[i]));
  if (n.moves({ verbose: true }).some((m) => m.captured && seeMove(n.fen(), m) >= 1)) return false;
  return true;
}

/**
 * Wählt bis zu 2 Plan-Momente: den ersten ruhigen Moment nach der Eröffnung und
 * den ruhigen Moment, in dem dein Zug am meisten gekostet hat.
 */
export function pickPlanMoments({ moves, fens, evals, my, series, ep, cls }) {
  const cands = [];
  for (let i = 14; i < Math.min(moves.length, 70); i++) {
    if (moves[i].color !== my) continue;
    if (Math.abs(series[i]) >= 8) continue; // Matt oder völlig entschieden
    const pv = evals[i] && evals[i].pv;
    if (!pv || pv.length < 3) continue;
    if (!isCalm(fens, moves, i, my)) continue;
    cands.push(i);
  }
  const chosen = [];
  const first = cands.find((i) => ep[i] < 0.2); // taktische Patzer stehen schon bei den Momenten
  if (first != null) chosen.push({ ply: first, reason: 'nach der Eröffnung' });
  // Ungenauer, aber kein taktischer Fehler (die stehen schon bei den entscheidenden Momenten)
  const worst = cands.filter((i) => (first == null || Math.abs(i - first) >= 6) && ep[i] < 0.2).sort((a, b) => ep[b] - ep[a])[0];
  if (worst != null && ep[worst] >= 0.03) chosen.push({ ply: worst, reason: 'Zug ohne Plan' });
  return chosen.sort((a, b) => a.ply - b.ply).map(({ ply, reason }) => {
    const fen = fens[ply];
    const plan = planFromPv(fen, evals[ply].pv, my);
    const m = moves[ply];
    const playedUci = m.from + m.to + (m.promotion || '');
    return {
      ply, reason, fen,
      features: [...balanceNotes(series[ply]), ...positionFeatures(fen, my)],
      plan,
      played: germanMove(m, new Chess(fen)), playedUci,
      fits: plan.ucis.includes(playedUci) || (evals[ply].best === playedUci),
      cls: cls[ply],
    };
  });
}
