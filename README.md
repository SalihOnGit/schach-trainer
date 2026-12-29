# Schach-Trainer

Persönliche Trainings-App für Chess.com-Partien. Lädt deine Partien automatisch, analysiert sie mit Stockfish direkt im Browser und wertet deine Fehler nach deinen eigenen Kategorien aus. Läuft komplett ohne eigenen Server, alle Daten bleiben auf dem Gerät.

## Funktionen

- **Import** von Chess.com (öffentliche API, ohne Login), standardmäßig nur Schnellschach. Neue Partien per „Aktualisieren“ (↻), bereits analysierte Partien werden nie neu analysiert. PGN lässt sich auch manuell einfügen (Mehr › PGN manuell einfügen).
- **Engine:** Stockfish 19 Lite als WebAssembly im Web Worker. Tiefe einstellbar (Standard 18). Alle Bewertungen aus deiner Sicht.
- **Fehlerkategorien:** Frage 1 (Drohung übersehen, Deckung weggezogen), Frage 2 (Matt, Schach, Gratis-Material verpasst), Frage 3 (gedeckte Figur mit wertvollerer geschlagen, Springerfeld, gedecktes Feld, Matt zugelassen), Regel 8 (zu schnell), Auf Schach falsch reagiert, Rückwärtszug übersehen.
- **Eröffnungen:** Punkte und Bewertung nach Zug 10 pro Eröffnung auf der Übersicht.
- **Partie-Analyse:** Urteil, Bewertungskurve, Repertoire-Check (meldet nur Abweichungen, die Bewertung gekostet haben, obwohl ein Planzug am besten war), 3 bis 5 entscheidende Momente mit Pfeilen (grün = bester Zug, rot = dein Zug, gelb = Drohung), Tabelle der kritischen Züge, ganze Partie durchklicken.
- **Partiebericht wie bei Chess.com:** Genauigkeit für beide Seiten und jeder Zug bewertet (Brillant, Großartig, Bester Zug, Ausgezeichnet, Gut, Buch, Ungenau, Fehler, Verpasst, Patzer). Berechnet über Gewinnwahrscheinlichkeit wie bei Lichess.
- **Stark gespielt:** Pro Partie bis zu 3 Höhepunkte mit Brett und Erklärung: Matt gesetzt, Brillant, Großartig, Fehler bestraft, Taktik gefunden, Drohung erkannt, Regel 8 eingehalten. Auf der Übersicht die Karte „Deine Stärken“ mit Trend.
- **Plan-Momente:** Pro Partie bis zu 2 ruhige Stellungen mit Stellungs-Check (Entwicklung, König, offene Linien, schwächste Figur, Vorposten, Schwächen) und dem Plan der Engine in Worten. Erst selbst nachdenken, dann Auflösung.
- **Plan bauen:** Eigene Seite mit 5 Schritten zum Plan und typischen Plänen für das Repertoire.
- **Endspiel-Matt üben:** Gegen Stockfish aus zufälligen Stellungen mattsetzen: Dame, Turm, zwei Türme (Treppenmatt), Dame und Turm, Übermacht. Mit Zugziel, Patt-Erkennung, Tipp, Zurück und Bilanz.
- **Spieltage und Bedenkzeit:** Rating-Veränderung an Tagen über und unter dem Tageslimit, Ergebnisse je Bedenkzeit (letzte 60 Tage).
- **Übersicht:** Rating-Verlauf, Fehler in 10er-Blöcken mit Trend, Hauptziel „unter 1 hingestellte Figur pro Partie“, Rückblick alle 10 Partien mit Fokus-Vorschlag, Bedenkzeit kritisch gegen ruhig, Tilt-Statistik.
- **Puzzles** aus deinen Fehlern mit Spaced Repetition, Filter nach Kategorie, Trefferquote. Filter „Frühe Matts“ mit deinen Matt-Fehlern aus den ersten 15 Zügen und 12 festen Matt-Mustern (Matt finden und Matt verhindern). Filter „Drohung erkennen“: erst den Drohzug des Gegners selbst ziehen, dann abwehren.
- **Warnungen:** 2 Niederlagen in Folge, Spielen nach 23 Uhr, Anzahl Partien heute (Ziel einstellbar, Standard höchstens 5).

## Aufs iPhone bringen (ohne eigenen Server)

Die App ist eine statische Webseite. Sie braucht nur einen kostenlosen Hoster mit HTTPS.

### Weg A: GitHub Pages (empfohlen, aktualisiert sich automatisch)

1. Auf github.com ein kostenloses Konto anlegen (falls noch nicht vorhanden).
2. Neues Repository anlegen, z. B. `schach-trainer` (privat oder öffentlich; GitHub Pages aus privaten Repositories braucht ein bezahltes Konto, also am einfachsten öffentlich).
3. Diesen Ordner hochladen (ohne `node_modules` und `dist`). Mit Git:
   ```bash
   git init && git add . && git commit -m "Schach-Trainer"
   git branch -M main
   git remote add origin https://github.com/DEIN-NAME/schach-trainer.git
   git push -u origin main
   ```
4. Im Repository: **Settings › Pages › Build and deployment › Source: GitHub Actions**.
5. Unter **Actions** läuft „Deploy“ an (ca. 1 Minute). Danach ist die App erreichbar unter `https://DEIN-NAME.github.io/schach-trainer/`.

### Weg B: Netlify Drop (ohne Git)

1. Am Computer `npm install` und `npm run build` ausführen.
2. app.netlify.com/drop öffnen und den Ordner `dist` hineinziehen (kostenloses Konto nötig, damit die Seite dauerhaft bleibt).

### Auf den Home-Bildschirm legen

1. Die Adresse auf dem iPhone in **Safari** öffnen.
2. Teilen-Symbol › **Zum Home-Bildschirm**.
3. Ab jetzt startet die App im Vollbild wie eine normale App, auch offline (nur das Laden neuer Partien braucht Internet).

Wichtig: Die Daten liegen in der Home-Bildschirm-App. Safari im Browser und die Home-Bildschirm-App haben getrennte Speicher. Unter **Mehr › Daten** kannst du eine Sicherung exportieren und wieder einspielen.

## Chess.com und CORS

Getestet: Die Chess.com Published-Data API sendet `Access-Control-Allow-Origin: *`. Die App kann deine Partien also **direkt aus dem Browser** laden, ein Proxy ist nicht nötig.

Chess.com bremst sehr schnelle Abrufserien. Die App lädt deshalb schonend (Pause zwischen den Monaten, alte Monate nur einmal, automatische Wiederholung).

### Falls Chess.com nicht direkt erreichbar ist (nur dann)

Unter **Mehr › Verbindung testen** siehst du, ob es klappt. Falls nicht, hilft ein kleiner kostenloser Proxy bei Cloudflare:

1. Auf dash.cloudflare.com ein kostenloses Konto anlegen.
2. **Workers & Pages › Create › Create Worker**, Namen vergeben, **Deploy**.
3. **Edit code**, den Inhalt von `proxy/cloudflare-worker.js` einfügen, **Deploy**.
4. Die Adresse des Workers kopieren (z. B. `https://schach-proxy.DEIN-NAME.workers.dev`).
5. In der App unter **Mehr › Proxy-Adresse** eintragen, speichern, **Verbindung testen**.

Der Proxy leitet ausschließlich Anfragen an `api.chess.com/pub` weiter.

## Analyse

- Eine Partie dauert auf dem iPhone je nach Länge etwa 1 bis 3 Minuten (Tiefe 18). Die App analysiert im Hintergrund, die neuesten Partien zuerst. Während der Analyse die App offen lassen; der Bildschirm bleibt dabei an, wenn das iPhone es erlaubt.
- Wer es schneller will: unter **Mehr** die Tiefe senken oder nur die neuesten 50 Partien analysieren.
- Wird die Fehlerlogik später verbessert, rechnet die App alle Berichte aus den gespeicherten Engine-Daten neu, ohne Stockfish neu laufen zu lassen.

### Regeln der Auswertung

- Fehler = Bewertungsverlust ab 1,0 Bauern, grober Fehler ab 2,0. Bewertungen werden bei ±8 gekappt (ob +12 oder +9 ist egal). In schon verlorenen Stellungen (−6 oder schlechter) zählt nichts mehr als Fehler.
- „Matt verpasst“ gilt für Matt in höchstens 3 Zügen.
- Kritischer Moment (Regel 8): du stehst im Schach, kannst etwas schlagen oder eine deiner Figuren wird angegriffen. Unter 20 Sekunden wird markiert. Bedenkzeit = Uhr vorher minus Uhr nachher plus Inkrement.
- Tilt-Partie = gespielt nach 2 Niederlagen in Folge am selben Tag oder ab 23 Uhr.
- „Sieg durch Gegnerfehler“ = Sieg, obwohl du nach der Eröffnung bei −2,0 oder schlechter standest.

## Entwickeln

```bash
npm install
npm run dev      # Entwicklungsserver, im WLAN auch vom iPhone erreichbar
npm test         # Tests der Fehlerkategorien mit echter Engine
npm run build    # fertige App in dist/
node test/real-games.mjs <ordner-mit-monats-json> 5 16   # echte Partien analysieren und Berichte ausgeben
```

### Aufbau

```
src/
  main.js              App-Gerüst, Router, Fortschrittsbalken, Aktualisieren
  data/                chesscom.js (Import), pgn.js, db.js (IndexedDB), repo.js, sync.js
  engine/              uci.js (UCI-Protokoll), browserEngine.js (Web Worker), queue.js (Hintergrund-Analyse)
  analysis/            evals.js, material.js, classify.js (Kern: Kategorien), categories.js (Liste der Kategorien),
                       explain.js (Texte), report.js (Bericht pro Partie), repertoire.js, timing.js, stats.js, notation.js
  puzzles/srs.js       Spaced Repetition
  views/               dashboard, games, game, puzzles, rules, settings
  ui/                  board.js (chessground mit Pfeilen), charts.js, dom.js
test/                  Kategorie-Tests mit Stockfish in Node
```

**Neue Fehlerkategorie ergänzen:** in `analysis/categories.js` eintragen (Gruppe, Name, Tipp), in `analysis/classify.js` erkennen und den Tag setzen, in `analysis/explain.js` einen Erklärsatz ergänzen. `REPORT_VERSION` in `report.js` erhöhen, dann werden alle Partien automatisch neu ausgewertet.

## Lizenzen

Stockfish (GPL-3.0) und chessground (GPL-3.0). Für die private Nutzung ohne Einschränkung. Wenn du den Code veröffentlichst, gilt für das Gesamtprojekt die GPL-3.0.
