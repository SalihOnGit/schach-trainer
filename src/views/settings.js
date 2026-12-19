// Einstellungen, PGN-Import, Verbindungstest, Datensicherung.
import { h, toast, setChildren } from '../ui/dom.js';
import { getSettings, saveSettings, addGames, exportAll, importAll, resetAnalyses, getGames } from '../data/repo.js';
import { db } from '../data/db.js';
import { splitPgns, gameFromPgn } from '../data/pgn.js';
import { testConnection } from '../data/chesscom.js';
import { emit } from '../app.js';
import { queue } from '../engine/queue.js';

const TCS = [['rapid', 'Schnellschach'], ['blitz', 'Blitz'], ['bullet', 'Bullet'], ['daily', 'Fernschach']];

export async function render(root) {
  const s = await getSettings();
  const games = await getGames();

  const username = h('input', { type: 'text', value: s.username, autocapitalize: 'off', autocomplete: 'off', spellcheck: false });
  const tcBoxes = TCS.map(([id, label]) => {
    const cb = h('input', { type: 'checkbox', checked: s.timeClasses.includes(id), value: id });
    return h('label.check', cb, label);
  });
  const depth = h('input', { type: 'range', min: 10, max: 24, value: s.depth });
  const depthVal = h('strong', String(s.depth));
  depth.oninput = () => { depthVal.textContent = depth.value; };
  const movetime = h('select', [0, 3000, 6000, 10000, 20000].map((v) => h('option', { value: v, selected: s.movetime === v }, v ? `${v / 1000} Sekunden` : 'keine Grenze')));
  const maxGames = h('select', [0, 20, 50, 100, 200].map((v) => h('option', { value: v, selected: s.maxGames === v }, v ? `neueste ${v}` : 'alle')));
  const autoAnalyze = h('input', { type: 'checkbox', checked: s.autoAnalyze });
  const dailyLimit = h('select', [3, 4, 5, 6, 8, 10, 0].map((v) => h('option', { value: v, selected: s.dailyLimit === v }, v ? `höchstens ${v}` : 'kein Limit')));
  const proxy = h('input', { type: 'url', value: s.proxy, placeholder: 'leer lassen (direkt)', autocapitalize: 'off' });
  const connStatus = h('p.small');

  const save = async () => {
    const tcs = tcBoxes.map((l) => l.querySelector('input')).filter((c) => c.checked).map((c) => c.value);
    const newName = username.value.trim().toLowerCase();
    if (newName !== s.username) await db.setMeta('months', {});
    Object.assign(s, await saveSettings({
      username: newName || s.username, timeClasses: tcs.length ? tcs : ['rapid'], depth: +depth.value,
      movetime: +movetime.value, maxGames: +maxGames.value, dailyLimit: +dailyLimit.value, autoAnalyze: autoAnalyze.checked, proxy: proxy.value.trim(),
    }));
    toast('Gespeichert');
    emit('games-changed', {});
  };

  // PGN-Import
  const pgnText = h('textarea', { rows: 6, placeholder: 'PGN hier einfügen (eine oder mehrere Partien)' });
  const pgnColor = h('select', h('option', { value: '' }, 'Farbe automatisch (über Namen)'), h('option', { value: 'w' }, 'Ich hatte Weiß'), h('option', { value: 'b' }, 'Ich hatte Schwarz'));
  const importPgn = async () => {
    const parts = splitPgns(pgnText.value);
    if (!parts.length) { toast('Keine PGN gefunden'); return; }
    const recs = [];
    const failed = [];
    for (const p of parts) {
      try { recs.push({ ...gameFromPgn(p, s.username, pgnColor.value || null), source: 'pgn' }); } catch (e) { failed.push(e.message); }
    }
    const added = await addGames(recs);
    toast(`${added} Partie${added === 1 ? '' : 'n'} importiert${failed.length ? `, ${failed.length} fehlerhaft` : ''}`);
    pgnText.value = '';
    emit('games-changed', {});
    queue.start();
  };

  const fileInput = h('input', { type: 'file', accept: 'application/json', hidden: true, onchange: async () => {
    const f = fileInput.files[0];
    if (!f) return;
    try {
      await importAll(JSON.parse(await f.text()));
      toast('Sicherung eingespielt');
      emit('games-changed', {});
    } catch (e) { toast(`Fehler: ${e.message}`); }
  } });

  setChildren(root, 
    h('div.page-head', h('h2', 'Einstellungen')),
    h('section.card.form',
      h('h3', 'Chess.com'),
      h('label.field', h('span', 'Benutzername'), username),
      h('div.field', h('span', 'Partien in Auswertung'), h('div.checks', tcBoxes)),
      h('label.field', h('span', 'Partien pro Tag'), dailyLimit),
      h('p.muted.small', 'Die Regel nach 2 Niederlagen in Folge gilt unabhängig davon.'),
      h('label.field', h('span', 'Proxy-Adresse (nur falls nötig)'), proxy),
      h('div.row',
        h('button.btn.ghost.small', { onclick: async () => {
          connStatus.textContent = 'Teste ...';
          const r = await testConnection(username.value.trim() || s.username, proxy.value.trim());
          connStatus.className = `small ${r.ok ? 'good-text' : 'bad-text'}`;
          connStatus.textContent = r.ok ? '✓ Chess.com ist erreichbar.' : `✗ Nicht erreichbar: ${r.error}. Siehe Anleitung zum Proxy in der README.`;
        } }, 'Verbindung testen')),
      connStatus),
    h('section.card.form',
      h('h3', 'Engine'),
      h('label.field', h('span', 'Suchtiefe ', depthVal, h('span.muted', ' (Standard 18)')), depth),
      h('label.field', h('span', 'Höchstens pro Stellung'), movetime),
      h('label.field', h('span', 'Welche Partien analysieren'), maxGames),
      h('label.check', autoAnalyze, 'Automatisch im Hintergrund analysieren'),
      h('p.muted.small', 'Tipp: Während der Analyse die App offen lassen. Das iPhone hält dabei den Bildschirm an, wenn möglich.')),
    h('button.btn.block', { onclick: save }, 'Einstellungen speichern'),
    h('section.card.form',
      h('h3', 'PGN manuell einfügen'),
      pgnText, pgnColor,
      h('button.btn', { onclick: importPgn }, 'Importieren')),
    h('section.card.form',
      h('h3', 'Daten'),
      h('p.muted.small', `${games.length} Partien gespeichert. Alles liegt nur lokal auf diesem Gerät.`),
      h('div.row.wrap',
        h('button.btn.ghost.small', { onclick: async () => {
          const data = await exportAll();
          const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
          const a = h('a', { href: URL.createObjectURL(blob), download: `schach-trainer-${new Date().toISOString().slice(0, 10)}.json` });
          document.body.appendChild(a); a.click(); a.remove();
        } }, 'Sicherung exportieren'),
        h('button.btn.ghost.small', { onclick: () => fileInput.click() }, 'Sicherung einspielen'), fileInput,
        h('button.btn.ghost.small.danger', { onclick: async () => {
          if (!confirm('Alle Analysen und Puzzles löschen und neu analysieren?')) return;
          queue.stop();
          await resetAnalyses();
          toast('Analysen gelöscht');
          emit('games-changed', {});
        } }, 'Analysen zurücksetzen'))),
    h('p.muted.small.center', 'Schach-Trainer · Stockfish 19 im Browser · Daten von der öffentlichen Chess.com-API'),
  );
}
