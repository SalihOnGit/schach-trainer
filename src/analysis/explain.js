// Erklärtexte auf Deutsch (ohne Gedankenstriche zwischen Satzteilen).
import { PIECE_NAME, PIECE_ACC, PIECE_NOM, PIECE_DAT } from './notation.js';
import { GROUPS, CATEGORIES } from './categories.js';
import { FAST_SECONDS } from './timing.js';

const PLURAL = { p: 'Bauern', n: 'Springer', b: 'Läufer', r: 'Türme', q: 'Damen', k: 'Könige' };
const ORDER = ['q', 'r', 'b', 'n', 'p'];

export function piecesText(list) {
  if (!list || !list.length) return '';
  const cnt = {};
  for (const p of list) cnt[p] = (cnt[p] || 0) + 1;
  const parts = ORDER.filter((p) => cnt[p]).map((p) => (cnt[p] === 1 ? PIECE_ACC[p] : `${cnt[p]} ${PLURAL[p]}`));
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}`;
}

/** Netto-Material als Text: "eine Figur", "einen Bauern" ... */
export function materialText(pawns) {
  const v = Math.round(pawns);
  if (v >= 9) return 'Material im Wert einer Dame';
  if (v >= 5) return 'Material im Wert eines Turms';
  if (v >= 3) return 'eine Figur';
  if (v === 2) return 'zwei Bauern';
  if (v === 1) return 'einen Bauern';
  return 'Material';
}

const POSS = { p: 'Dein Bauer', n: 'Dein Springer', b: 'Dein Läufer', r: 'Dein Turm', q: 'Deine Dame', k: 'Dein König' };

/** Eine Figur namentlich, mehrere als Nettomaterial. */
function netText(list, net) {
  if (list && list.length === 1) return piecesText(list);
  return materialText(net);
}

function joinList(arr) {
  if (arr.length <= 1) return arr.join('');
  return `${arr.slice(0, -1).join(', ')} und ${arr[arr.length - 1]}`;
}

/** Erklärung pro Kategorie. */
export function tagSentence(tag, d, ctx) {
  switch (tag) {
    case 'drohung_angriff': {
      let s = `Der Gegner drohte ${d.threatText}`;
      if (d.threatMate != null) s += ` mit Matt in ${d.threatMate}`;
      else if (d.threatLoss >= 1) s += ` und damit ${netText(d.threatLost, d.threatLoss)} zu gewinnen`;
      s += `. Dein Zug ${d.myText} hat darauf nicht reagiert.`;
      if (ctx.prevOppText) s += ` Sein letzter Zug war ${ctx.prevOppText}.`;
      return s;
    }
    case 'deckung_weg':
      return `${POSS[d.uncovered.defender]} auf ${d.uncovered.from} hat ${PIECE_ACC[d.uncovered.type]} auf ${d.uncovered.square} gedeckt. Nach dem Wegziehen hängt ${PIECE_NOM[d.uncovered.type]}.`;
    case 'gedeckt_geschlagen':
      return `Du hast mit ${PIECE_DAT[d.myMove.piece]} ${PIECE_ACC[d.myMove.captured]} auf ${d.myMove.to} geschlagen, aber das Feld war gedeckt. Der Gegner schlägt zurück, und du verlierst ${materialText(d.materialLoss)}.`;
    case 'springerfeld': {
      const k = d.knightMove;
      const ft = (d.forkTargets || []).map((t) => `${PIECE_ACC[t.type]} auf ${t.square}`);
      if (ft.length >= 2) return `Nach deinem Zug kommt Springer ${k.captured ? 'schlägt ' : ''}${k.to}${/[+#]$/.test(k.san) ? ' Schach' : ''}. Der Springer greift ${joinList(ft)} gleichzeitig an (Gabel).`;
      return `Nach deinem Zug greift der gegnerische Springer an (Springer ${k.captured ? 'schlägt ' : ''}${k.to}), und du verlierst ${materialText(d.materialLoss)}.`;
    }
    case 'gedecktes_feld': {
      const by = [...new Set((d.coveredBy || []).map((t) => PIECE_NAME[t]))];
      return `Das Feld ${d.myMove.to} war vom Gegner gedeckt${by.length ? ` (${joinList(by)})` : ''}. Er schlägt mit ${d.replyText}.`;
    }
    case 'matt_zugelassen':
      return d.oppMateIn <= 3
        ? `Nach deinem Zug hat der Gegner Matt in ${d.oppMateIn}: ${d.replyLine.slice(0, d.oppMateIn * 2 - 1).join(', ')}.`
        : `Nach deinem Zug hat der Gegner ein erzwungenes Matt in ${d.oppMateIn} Zügen. Dein König wird zu schwach. Erster Zug: ${d.replyText}.`;
    case 'hingestellt_sonst':
      return `Nach deinem Zug gewinnt der Gegner ${materialText(d.materialLoss)}: ${d.replyLine.slice(0, 3).join(', ')}.`;
    case 'matt_verpasst':
      return `Du hattest Matt in ${d.bestMateIn}: ${d.bestLine.slice(0, d.bestMateIn * 2 - 1).join(', ')}.`;
    case 'schach_verpasst':
      return `Das Schach ${d.bestText} war der stärkste Zug.`;
    case 'material_verpasst':
      return `${capital(d.bestText)} hätte ${netText(d.bestWon, d.bestGain)} gewonnen.`;
    case 'rueckwaerts':
      return `Der beste Zug war ein Rückwärtszug${d.best && d.best.piece === 'n' ? ' mit dem Springer' : ''}. Solche Züge übersieht man leicht.`;
    case 'schach_falsch':
      return `Du standest im Schach und hast den König gezogen. ${capital(d.checkerCaptureText)} hätte die schachgebende Figur geschlagen (Regel 3).`;
    case 'zu_schnell':
      return `Du hast nur ${Math.round(ctx.seconds)} Sekunden überlegt, obwohl es ein kritischer Moment war (${ctx.criticalReason}). Regel 8: mindestens ${FAST_SECONDS} Sekunden.`;
    case 'stellung':
      if (d.oppPromotes) return `Kein direkter Materialverlust, aber danach läuft ein gegnerischer Bauer durch und wird zur Dame: ${d.replyLine.slice(0, 3).join(', ')}.`;
      if (d.best && d.bestGain >= 1) return `Kein direkter Materialverlust, aber du hast eine Gewinnchance verpasst: ${d.bestText} hätte ${netText(d.bestWon, d.bestGain)} gewonnen.`;
      if (ctx.afterValue != null && ctx.afterValue >= 3) return 'Du stehst weiter klar besser, aber dein Zug verschenkt einen Teil deines Vorteils.';
      return 'Kein direkter Materialverlust, aber deine Stellung wird deutlich schlechter.';
    default:
      return CATEGORIES[tag] ? CATEGORIES[tag].label : '';
  }
}

export function capital(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** "Besser war ... weil ..." */
export function betterSentence(err, bestEvalText) {
  const d = err.details;
  if (!d.best) return 'Dein Zug war der Engine-Zug, der Verlust entsteht durch Ungenauigkeit der Engine.';
  let why;
  if (d.bestMateIn != null) why = `Das setzt Matt in ${d.bestMateIn}.`;
  else if (d.bestGain >= 1) why = `Das gewinnt ${netText(d.bestWon, d.bestGain)}.`;
  else if (err.primary === 'drohung' || err.primary === 'hingestellt') why = 'Damit bleibt dein Material sicher.';
  else why = 'Danach stehst du deutlich besser als nach deinem Zug.';
  const line = d.bestLine && d.bestLine.length > 1 ? ` Variante: ${d.bestLine.slice(0, 4).join(', ')}.` : '';
  return `Besser war ${d.bestText} (${bestEvalText}). ${why}${line}`;
}

export function questionSentence(primary) {
  const g = GROUPS[primary];
  return g ? `Gefehlt hat ${g.label}. Die Frage lautet: ${g.question}` : '';
}
