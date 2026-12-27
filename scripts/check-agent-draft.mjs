// Echte Shell-Schritte der Composite-Action mit lokalem Bare-Remote und gh-Stub.
// Prüft insbesondere: Push gelingt, PR scheitert, gleicher Baum wird erneut gebaut.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const action = fs.readFileSync(path.join(root, '.github/actions/entwurf/action.yml'), 'utf8');
const steps = [...action.matchAll(/^      run: \|\n((?:        .*\n|\n)+)/gm)]
  .map((m) => m[1].replace(/^        /gm, ''));
assert.equal(steps.length, 2, 'Beide Shell-Schritte aus der echten Action lesen');
assert.match(action, /if: steps\.commit\.outputs\.changed == 'true'/);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bibelmap-draft-'));
try {
  const repo = path.join(tmp, 'repo');
  const remote = path.join(tmp, 'remote.git');
  const bin = path.join(tmp, 'bin');
  fs.mkdirSync(repo);
  fs.mkdirSync(bin);
  const output = path.join(tmp, 'output');
  const calls = path.join(tmp, 'calls');
  const env = {
    ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
    GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: path.join(tmp, 'summary'),
    BRANCH: 'agent/podcasts', MSG: 'Test update', BASE: 'main',
    TITLE: 'Test draft', BODY: 'Test report', GH_TOKEN: 'test-placeholder',
    TEST_GH_CALLS: calls, TEST_EXISTING_PR: '', TEST_FAIL_CREATE: '0',
  };
  fs.writeFileSync(path.join(bin, 'gh'), `#!/usr/bin/env bash
set -euo pipefail
echo "$1 $2" >> "$TEST_GH_CALLS"
case "$1 $2" in
  'pr list') printf '%s' "$TEST_EXISTING_PR" ;;
  'pr create')
    if [ "$TEST_FAIL_CREATE" = 1 ]; then
      echo 'GitHub Actions is not permitted to create or approve pull requests' >&2
      exit 1
    fi
    echo 'https://github.invalid/test/pull/1' ;;
  'pr edit') exit 0 ;;
  *) echo 'Unerwarteter gh-Aufruf' >&2; exit 1 ;;
esac
`, { mode: 0o755 });
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: repo, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '--bare', remote);
  git('init', '--initial-branch=main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  fs.writeFileSync(path.join(repo, 'index.txt'), 'original\n');
  git('add', '.');
  git('commit', '-m', 'Initial');
  git('remote', 'add', 'origin', remote);
  git('push', 'origin', 'main');
  const shell = (script, extra = {}) => spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], {
    cwd: repo, env: { ...env, ...extra }, encoding: 'utf8',
  });
  const prepare = () => {
    git('checkout', 'main');
    fs.writeFileSync(path.join(repo, 'index.txt'), 'updated\n');
    fs.writeFileSync(output, '');
    const r = shell(steps[0]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(fs.readFileSync(output, 'utf8'), /changed=true/);
  };
  prepare();
  const pushed = git('--git-dir', remote, 'rev-parse', 'refs/heads/agent/podcasts');
  assert.equal(shell(steps[1], { TEST_FAIL_CREATE: '1' }).status, 1);

  prepare();
  assert.equal(git('--git-dir', remote, 'rev-parse', 'refs/heads/agent/podcasts'), pushed,
    'Gleicher Baum wird nicht erneut gepusht');
  const retry = shell(steps[1]);
  assert.equal(retry.status, 0, retry.stderr);
  assert.match(fs.readFileSync(output, 'utf8'), /url=https:\/\/github.invalid\/test\/pull\/1/);
  assert.equal(fs.readFileSync(calls, 'utf8'), 'pr list\npr create\npr list\npr create\n');

  prepare();
  const edit = shell(steps[1], { TEST_EXISTING_PR: 'https://github.invalid/test/pull/1' });
  assert.equal(edit.status, 0, edit.stderr);
  assert.match(fs.readFileSync(calls, 'utf8'), /pr list\npr edit\n$/);

  git('checkout', 'main');
  fs.writeFileSync(output, '');
  const clean = shell(steps[0]);
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(fs.readFileSync(output, 'utf8'), 'changed=false\n');
  console.log('Neuer Zweig, PR-Fehler mit Wiederholung ohne Push, bestehender PR und leerer Lauf geprüft.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
