// Den echten Builder und die Workflow-Auswertung mit isolierten Feeds prüfen.
// Kein Netz, keine Änderungen am veröffentlichten Index.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bibelmap-media-'));
try {
  for (const file of [
    'scripts/build-media.mjs', 'scripts/lib', 'src/data', 'src/lib/places.ts',
    'public/data/places.json',
  ]) {
    const target = path.join(tmp, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(path.join(root, file), target, { recursive: true });
  }
  fs.mkdirSync(path.join(tmp, 'data/media/raw'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'data/media/sources.json'), JSON.stringify({
    sources: [{ id: 'mindmaps', title: 'Test', kind: 'podcast', feed: null }],
  }));
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/agent-podcasts.yml'), 'utf8');
  const awk = workflow.match(/defekt=\$\(awk '([\s\S]*?)' bericht\.txt \| wc -l\)/)?.[1];
  assert.ok(awk, 'Gesundheitsprüfung aus dem echten Workflow lesen');
  const item = (title, date) => `<item><title>${title}</title><pubDate>${date}</pubDate></item>`;
  const date = 'Sun, 13 Dec 2026 05:00:00 &#43;0000';
  const run = (items) => {
    fs.writeFileSync(path.join(tmp, 'data/media/raw/mindmaps.xml'),
      `<rss><channel>${items.join('')}</channel></rss>`);
    const result = spawnSync(process.execPath, [
      '--experimental-strip-types', '--import', './scripts/lib/ts-loader.mjs',
      'scripts/build-media.mjs', '--dry',
    ], { cwd: tmp, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const health = spawnSync('awk', [awk], { input: result.stdout, encoding: 'utf8' });
    assert.equal(health.status, 0, health.stderr);
    return { report: result.stdout, defects: health.stdout.trim() };
  };

  const topical = run([item('Gedanken zur Freiheit', date)]);
  assert.match(topical.report, /mindmaps\s+1 Einträge,\s+0 mit Bibelstelle,\s+1 mit Datum/);
  assert.equal(topical.defects, '', 'Thematische Folgen mit Datum sind gesund');
  const mixed = run([item('Gedanken zur Freiheit', date), item('Genesis 1:1', date)]);
  assert.match(mixed.report, /mindmaps\s+2 Einträge,\s+1 mit Bibelstelle,\s+2 mit Datum/);
  assert.equal(mixed.defects, '');
  const broken = run([item('Genesis 1:1', 'kein Datum')]);
  assert.equal(broken.defects, 'datumslos', 'Echte Datumsfehler bleiben sichtbar');
  assert.equal(run([]).defects, 'leer', 'Leere Feeds bleiben sichtbar');
  const generated = spawnSync('awk', [awk], {
    input: '  bibleproject 61 Einträge, 61 mit Bibelstelle, 0 mit Datum\n', encoding: 'utf8',
  });
  assert.equal(generated.status, 0, generated.stderr);
  assert.equal(generated.stdout, '', 'Generierte Buchübersichten brauchen kein Sendedatum');
  console.log('Feed-Datum ohne Bibelstelle, gemischte Folgen, leere/defekte Feeds und Guides geprüft.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
