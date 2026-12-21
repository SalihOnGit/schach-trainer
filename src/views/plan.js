// Plan bauen lernen: Methode in 5 Schritten und typische Pläne für das eigene Repertoire.
import { h, setChildren } from '../ui/dom.js';

export const PLAN_STEPS = [
  { n: 1, title: 'Sicherheit zuerst', text: 'Erst die 3 Fragen: Was droht der Gegner? Habe ich Schach, Schlagzug oder Matt? Hängt nach meinem Zug etwas? Ein Plan kommt nur in ruhigen Stellungen dran.' },
  { n: 2, title: 'Fertig entwickelt?', text: 'Alle Springer und Läufer raus, rochiert, die Türme sehen sich. Fehlt etwas davon, ist genau das dein Plan.' },
  { n: 3, title: 'Schwächste Figur verbessern', text: 'Welche eigene Figur hat am wenigsten Felder? Bring sie auf ein besseres Feld: Springer auf einen Vorposten, Turm auf eine offene Linie, Läufer auf eine freie Diagonale.' },
  { n: 4, title: 'Ziel suchen', text: 'Wo ist der Gegner schwach? König in der Mitte, ein Bauer, den kein Bauer decken kann, ein Loch für deinen Springer. Dorthin bringst du deine Figuren.' },
  { n: 5, title: 'Linien öffnen', text: 'Mit einem Bauernhebel (dein Bauer greift einen gegnerischen Bauern an) öffnest du Linien. Mach das dort, wo du mehr Figuren hast.' },
];

const SYSTEMS = [
  {
    title: 'Mit Weiß: Aufbau mit Springer f3, Läufer c4, Springer c3, d3, Rochade, h3',
    items: [
      'Läufer e3 stellt sich gegen den schwarzen Läufer c5. Schlägt Schwarz auf e3, nimmst du mit dem Bauern f2 zurück und dein Turm f1 bekommt die f-Linie.',
      'Springer c3 über e2 nach g3, dann Springer f5. Von f5 greift der Springer die Königsseite an.',
      'Feld d5 ist stark für deinen Springer, solange Schwarz nicht c6 gespielt hat.',
      'Erst wenn alles entwickelt ist: Bauernhebel d4, um das Zentrum zu öffnen.',
    ],
  },
  {
    title: 'Mit Schwarz: c6, d5, Läufer f5, e6',
    items: [
      'Läufer f5 (oder g4) raus, bevor du e6 spielst. Sonst sperrst du ihn ein.',
      'Bauernhebel c5 greift das weiße Zentrum auf d4 an. Das ist dein wichtigster Plan.',
      'Gegen den Vorstoß e5: Läufer f5, e6, c5, Springer c6, Dame b6. Alles drückt auf d4 und b2.',
      'Hast du mit c schlägt d5 zurückgenommen, ist die c-Linie halboffen: Türme dorthin, später b5 und b4 gegen den weißen Damenflügel.',
      'Springer d7 nach f6, kurz rochieren, Türme auf c- und d-Linie.',
    ],
  },
];

const BALANCE = [
  { title: 'Du stehst klar besser', text: 'Figuren tauschen, nichts riskieren, jede Drohung zuerst stoppen. Jeder Tausch macht deinen Vorteil größer. Dann Bauern vorschieben und umwandeln.' },
  { title: 'Ausgeglichen', text: 'Die 5 Schritte oben. Kleine Verbesserungen sammeln, bis sich eine Chance ergibt.' },
  { title: 'Du stehst schlechter', text: 'Nicht tauschen, Stellung kompliziert halten, Drohungen gegen den König suchen. In der Unruhe macht der Gegner Fehler.' },
];

export async function render(root) {
  setChildren(root,
    h('div.page-head', h('h2', 'Plan bauen')),
    h('section.card',
      h('p', 'Ein Plan ist ein Satz: ', h('strong', 'Ich bringe Figur X nach Feld Y, um Z anzugreifen.')),
      h('p.muted.small', 'Ohne Plan ziehst du einfach irgendwas, das gerade nicht hängt. Mit Plan arbeitet jeder Zug für dasselbe Ziel. Sobald es taktisch wird (Schach, Schlagen, Drohung), gelten zuerst die 3 Fragen.')),
    h('section.card.rules',
      h('h3', 'In 5 Schritten zum Plan'),
      PLAN_STEPS.map((s) => h('div.rule', h('div.rule-n', String(s.n)), h('div', h('strong', s.title), h('p', s.text))))),
    h('section.card',
      h('h3', 'Je nach Stand'),
      BALANCE.map((b) => h('div.plan', h('strong', b.title), h('p', b.text)))),
    ...SYSTEMS.map((sys) => h('section.card',
      h('h3', 'Typische Pläne'),
      h('div.plan', h('strong', sys.title), h('ul.plan-list', sys.items.map((t) => h('li', t)))))),
    h('section.card',
      h('h3', 'So übst du'),
      h('p', 'Jede analysierte Partie hat Plan-Momente. Schau dir die Stellung an und bilde zuerst selbst deinen Satz. Erst dann tippst du auf Auflösung zeigen und vergleichst mit der Engine.'),
      h('a.btn', { href: '#/partien' }, 'Zu den Partien')),
  );
}
