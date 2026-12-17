// Definition meiner Fehlerkategorien. Neue Kategorien hier ergänzen.

export const GROUPS = {
  drohung: { id: 'drohung', label: 'Frage 1: Drohung übersehen', short: 'Drohung übersehen', color: '#e76624',
    question: 'Was hat der letzte Zug des Gegners angegriffen oder geöffnet?' },
  chance: { id: 'chance', label: 'Frage 2: Eigene Chance verpasst', short: 'Chance verpasst', color: '#338ced',
    question: 'Habe ich ein Schach, einen Schlagzug oder ein Matt?' },
  hingestellt: { id: 'hingestellt', label: 'Frage 3: Figur hingestellt', short: 'Figur hingestellt', color: '#eb6263',
    question: 'Kann der Gegner nach meinem Zug etwas schlagen?' },
  zeit: { id: 'zeit', label: 'Regel 8: Zu schnell', short: 'Zu schnell', color: '#d28e05',
    question: 'Habe ich mir im kritischen Moment 20 Sekunden genommen?' },
  schach: { id: 'schach', label: 'Auf Schach falsch reagiert', short: 'Schach falsch', color: '#9887ef',
    question: 'Kann ich die schachgebende Figur schlagen?' },
  rueckwaerts: { id: 'rueckwaerts', label: 'Rückwärtszug übersehen', short: 'Rückwärtszug', color: '#00a888',
    question: 'Habe ich auch Rückwärtszüge angeschaut, besonders mit dem Springer?' },
  stellung: { id: 'stellung', label: 'Sonstiger Stellungsfehler', short: 'Stellungsfehler', color: '#9c9c9c',
    question: 'Verbessert mein Zug meine schlechteste Figur?' },
};

export const CATEGORIES = {
  drohung_angriff: { group: 'drohung', label: 'Drohung nicht beachtet' },
  deckung_weg: { group: 'drohung', label: 'Deckung weggezogen' },
  matt_verpasst: { group: 'chance', label: 'Matt verpasst' },
  schach_verpasst: { group: 'chance', label: 'Schach verpasst' },
  material_verpasst: { group: 'chance', label: 'Gratis-Material verpasst' },
  gedeckt_geschlagen: { group: 'hingestellt', label: 'Gedeckte Figur mit wertvollerer geschlagen' },
  springerfeld: { group: 'hingestellt', label: 'Auf Springerfeld gestellt' },
  gedecktes_feld: { group: 'hingestellt', label: 'Auf gedecktes Feld gestellt' },
  matt_zugelassen: { group: 'hingestellt', label: 'Matt zugelassen' },
  hingestellt_sonst: { group: 'hingestellt', label: 'Material hängt (sonstiges)' },
  zu_schnell: { group: 'zeit', label: 'Zu schnell im kritischen Moment' },
  schach_falsch: { group: 'schach', label: 'König gezogen statt Schachgeber schlagen' },
  rueckwaerts: { group: 'rueckwaerts', label: 'Rückwärtszug übersehen' },
  stellung: { group: 'stellung', label: 'Stellungsfehler ohne direkten Materialverlust' },
};

export const GROUP_ORDER = ['drohung', 'chance', 'hingestellt', 'zeit', 'schach', 'rueckwaerts', 'stellung'];

/** Fokus-Vorschläge für den Rückblick (ohne Gedankenstriche). */
export const ADVICE = {
  drohung: 'Bevor du ziehst: Was hat der letzte Zug des Gegners angegriffen? Welche Linie ist neu offen? Welche Figur von dir deckt gerade etwas?',
  chance: 'Regel 2: Vor jedem Zug zuerst alle eigenen Schachs anschauen, dann alle Schlagzüge. Erst danach ruhige Züge.',
  hingestellt: 'Regel 1: Zielfeld-Blick. Bauern? Springer? Diagonalen? Linien? Ist das Feld angegriffen und nicht gedeckt, spiel einen anderen Zug.',
  zeit: 'Regel 8: Steht etwas unter Angriff oder kannst du schlagen, nimm dir mindestens 20 Sekunden. Bei 15+10 hast du die Zeit.',
  schach: 'Regel 3: Auf Schach zuerst schlagen, dann dazwischenstellen, erst zuletzt den König bewegen.',
  rueckwaerts: 'Schau bei der Zugsuche bewusst auch nach hinten. Springer und Läufer gewinnen oft mit Rückwärtszügen.',
  stellung: 'Wenn nichts hängt und nichts droht: Welche Figur steht am schlechtesten? Verbessere sie.',
};

export const isGrob = (loss) => loss >= 2.0;
