// Führt die Prüfungen aus, die ohne Netz auskommen – eine nach der anderen,
// mit einer Zusammenfassung am Ende.
//
//   npm run check
//
// Warum es das gibt: die Einzelprüfungen sind über Monate entstanden, und jede
// hat ihren Anlass. Aufgerufen hat sie danach niemand mehr. Ein Tippfehler in
// `bookAliases.json` oder eine Stammesgrenze, die einen biblisch benannten Ort
// verfehlt, fällt erst auf, wenn jemand zufällig hinsieht.
//
// Hier stehen nur die Prüfungen, die **von sich aus** dasselbe Ergebnis
// liefern. Was von fremden Servern abhängt (`check:bp`, `check:links`,
// `check:urls` und `check:gospel-links`), bleibt draußen: ein Anbieter, der
// gerade nicht antwortet, darf keine Veröffentlichung aufhalten und keinen
// falschen Befund erzeugen. Die vier laufen täglich für sich, in
// `.github/workflows/agent-links.yml`.

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CHECKS = [
  { name: 'Agenten-Entwurf', script: 'check-agent-draft.mjs' },
  { name: 'Podcast-Bericht', script: 'check-media-report.mjs' },
  { name: 'Podcast-Archiv', script: 'check-media-rss.mjs' },
  // Zuerst die Büchertabelle: check:passages und parseRef messen daran.
  { name: 'Büchertabelle', script: 'check-books.mjs', ts: true },
  { name: 'Buchkürzel', script: 'check-aliases.mjs' },
  { name: 'Übersetzungen', script: 'check-i18n-keys.mjs' },
  { name: 'Zeitdokumente', script: 'check-sources.mjs', ts: true },
  { name: 'Stammesgrenzen', script: 'check-tribes.mjs', ts: true },
  { name: 'Farbkontraste', script: 'check-contrast.mjs' },
  { name: 'Tastatur auf der Karte', script: 'check-map-keyboard.mjs' },
  { name: 'Nachgeladene Pakete', script: 'check-chunks.mjs' },
  { name: 'Jesus-Sektion', script: 'check-gospel.mjs', ts: true },
  { name: 'Israel-Karte', script: 'check-israel.mjs', ts: true },
  { name: 'Kirchengeschichte', script: 'check-church.mjs', ts: true },
  { name: 'Kachelquellen', script: 'check-tiles.mjs' },
  // Liest den echten Code statt einer Nachbildung und braucht dafür Node mit
  // TypeScript und den Auflöser aus scripts/lib.
  { name: 'Quizfragen', script: 'check-quiz.mjs', ts: true },
  { name: 'Heilsgeschichte', script: 'check-history.mjs', ts: true },
  { name: 'Feste Israels', script: 'check-feasts.mjs', ts: true },
  { name: 'Bücherregal', script: 'check-shelf.mjs', ts: true },
  { name: 'Buchporträts', script: 'check-portraits.mjs', ts: true },
  { name: 'Leseplläne', script: 'check-plans.mjs', ts: true },
  { name: 'Weg zur Quelle', script: 'check-improve.mjs', ts: true },
  { name: 'Fahrplan', script: 'check-roadmap.mjs', ts: true },
  { name: 'Philosophieregal', script: 'check-philosophie.mjs', ts: true },
  { name: 'Reisen & Mission', script: 'check-journeys.mjs', ts: true },
  { name: 'Kamera im Gehen', script: 'check-walk.mjs', ts: true },
  { name: 'Wege über die Straßen', script: 'check-roads.mjs', ts: true },
  { name: 'Schlüsselstellen', script: 'check-passages.mjs', ts: true },
  { name: 'Religionsvergleich', script: 'check-compare.mjs', ts: true },
  { name: 'Zeitbaum', script: 'check-genealogy.mjs', ts: true },
  { name: 'Völkertafel', script: 'check-nations.mjs', ts: true },
  { name: 'Gebietsstände', script: 'check-israel-geo.mjs', ts: true },
  { name: 'Startzahlen', script: 'build-counts.mjs', ts: true, args: ['--pruefen'] },
  { name: 'Ortsdatei', script: 'build-places-compact.mjs', ts: true, args: ['--pruefen'] },
];

const results = [];
for (const check of CHECKS) {
  const args = check.ts
    ? ['--experimental-strip-types', '--import', './scripts/lib/ts-loader.mjs']
    : [];
  const r = spawnSync(process.execPath, [...args, path.join(ROOT, 'scripts', check.script), ...(check.args ?? [])], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const ok = r.status === 0;
  results.push({ ...check, ok, status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() });
  // Die letzte Zeile ist bei allen das Ergebnis in einem Satz.
  const last = (results.at(-1).out.split('\n').filter(Boolean).at(-1) ?? '').slice(0, 96);
  console.log(`${ok ? '✓' : '✗'} ${check.name.padEnd(16)} ${last}`);
}

const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.error(`\n${failed.length} von ${CHECKS.length} Prüfungen schlagen fehl:\n`);
  for (const f of failed) {
    console.error(`── ${f.name} (Exit ${f.status})`);
    console.error(f.out.replace(/^/gm, '   '));
    console.error('');
  }
  process.exit(1);
}
console.log(`\nAlle ${CHECKS.length} Prüfungen sauber.`);
console.log('Nicht dabei: check:bp, check:links, check:urls und check:gospel-links –');
console.log('die brauchen Netz und fremde Server. Sie laufen täglich für sich (Agent – Links).');
