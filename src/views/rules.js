// Regeln-Karte: vor dem Spielen kurz durchlesen.
import { h, setChildren } from '../ui/dom.js';
import { getGames, getSettings } from '../data/repo.js';
import { todayStatus } from '../analysis/stats.js';
import { PLAN_OVERVIEW } from '../analysis/repertoire.js';

export const RULES = [
  { n: 1, title: 'Zielfeld-Blick vor jedem Zug', text: 'Bauern? Springer? Diagonalen? Linien? Wenn das Feld angegriffen und nicht gedeckt ist: anderer Zug.' },
  { n: 2, title: 'Schachs zuerst', text: 'Vor jedem Zug alle eigenen Schachs anschauen, erst dann Schlagzüge.' },
  { n: 3, title: 'Auf Schach', text: 'Erst schlagen, dann dazwischenstellen, erst zuletzt den König bewegen.' },
  { n: 4, title: 'Nach 2 Niederlagen in Folge', text: 'Schluss für heute.' },
  { n: 5, title: 'Nach 23 Uhr', text: 'Keine gewerteten Partien.' },
];

export const QUESTIONS = [
  { n: 1, text: 'Was hat der letzte Zug des Gegners angegriffen oder geöffnet? Deckt meine Figur gerade etwas, das hängt, wenn ich sie wegziehe?' },
  { n: 2, text: 'Habe ich ein Schach, einen Schlagzug oder ein Matt? Auch Rückwärtszüge, besonders mit dem Springer.' },
  { n: 3, text: 'Kann der Gegner nach meinem Zug etwas schlagen? Schlage ich eine gedeckte Figur mit einer wertvolleren? Steht meine Figur auf einem Springerfeld?' },
];

export async function render(root) {
  const limit = (await getSettings()).dailyLimit;
  const st = todayStatus(await getGames(), limit);
  setChildren(root, 
    h('div.page-head', h('h2', 'Meine Regeln')),
    st.banners.length ? h('div', st.banners.map((b) => h(`div.banner.${b.level}`, h('span.banner-icon', '⚠'), h('div', h('strong', b.title), h('div', b.text))))) : null,
    h('section.card.rules',
      RULES.map((r) => h('div.rule', h('div.rule-n', String(r.n)), h('div', h('strong', r.title), h('p', r.text))))),
    h('section.card.rules',
      h('h3', 'Vor jedem Zug: die 3 Fragen'),
      QUESTIONS.map((q) => h('div.rule', h('div.rule-n.q', `F${q.n}`), h('p', q.text)))),
    h('section.card.rules',
      h('div.rule', h('div.rule-n.t', '8'), h('div', h('strong', 'Regel 8: Im kritischen Moment 20 Sekunden'), h('p', 'Stehe ich im Schach, kann ich etwas schlagen oder wird eine Figur angegriffen? Dann mindestens 20 Sekunden nachdenken. Bei 15 + 10 ist dafür immer Zeit.'))),
      h('p.muted.small', limit ? `Heute gespielt: ${st.count} von maximal ${limit} Partien.` : `Heute gespielt: ${st.count} ${st.count === 1 ? 'Partie' : 'Partien'}.`)),
    h('section.card',
      h('h3', 'Plan bauen'),
      h('p', 'Was mache ich, wenn nichts hängt und nichts droht? Die 5 Schritte zum Plan und typische Pläne für deine Eröffnungen.'),
      h('a.btn', { href: '#/plan' }, 'Plan bauen lernen')),
    h('section.card',
      h('h3', 'Repertoire'),
      PLAN_OVERVIEW.map((p) => h('div.plan', h('strong', p.title), h('p', p.text)))),
  );
}
