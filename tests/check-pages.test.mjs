// tests/check-pages.test.mjs — the check every pull request passes (.github/check-pages.mjs): what it refuses, and that
// this repo is clean under it. The key-shaped strings are put together at run time, so this file never carries one.
// Run: `node --test tests/check-pages.test.mjs`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRepo } from '../.github/check-pages.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
function findings(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'pages-check-'));
  try {
    for (const [name, body] of Object.entries(files)) { mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); writeFileSync(path.join(dir, name), body); }
    return checkRepo(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const page = (body) => `<!doctype html><html><body>${body}</body></html>`;
const x = (n) => 'aB3'.repeat(20).slice(0, n);

test('this repo is clean', () => assert.deepEqual(checkRepo(ROOT), []));

test('key shapes are refused', () => {
  const shapes = {
    'openai project': ['sk', 'proj', x(40)].join('-'), anthropic: ['sk', 'ant', x(40)].join('-'), google: 'AI' + 'za' + x(35),
    'google client': 'GOC' + 'SPX-' + x(28), slack: ['xo' + 'xb', '1234567890', x(24)].join('-'), stripe: 'sk_' + 'live_' + x(24),
    vercel: 'vc' + 'a_' + x(40), github: 'gh' + 'r_' + x(36), jwt: ['ey' + 'J' + x(20), 'ey' + 'J' + x(20), x(30)].join('.'),
  };
  for (const [name, v] of Object.entries(shapes)) assert.equal(findings({ 'a/notes.txt': `key = ${v}` }).length, 1, name);
});

test('any text file is read, whatever its extension', () => {
  const v = ['sk', 'proj', x(40)].join('-');
  for (const f of ['.env', 'tool.py', 'app.toml', 'NOTES', 'a/data.csv']) assert.equal(findings({ [f]: v }).length, 1, f);
});

test('the public web key passes only in the files that use it', () => {
  const k = `apiKey: "${'AI' + 'za' + x(35)}"`;
  assert.deepEqual(findings({ 'gsa-chat/firebase-config.mjs': k }), []);
  assert.equal(findings({ 'new-page/app.js': k }).length, 1);
});

test('a script from a host off the list is refused; the listed ones and local files pass', () => {
  assert.equal(findings({ 'p/index.html': page('<script async src="https://cdn.example.net/x.js"></script>') }).length, 1);
  assert.equal(findings({ 'p/index.html': page('<script src="//cdn.example.net/x.js"></script>') }).length, 1);
  assert.equal(findings({ 'p/app.mjs': "import x from 'https://esm.example.net/x';" }).length, 1);
  assert.equal(findings({ 'p/app.mjs': "const x = await import('https://esm.example.net/x');" }).length, 1);
  assert.deepEqual(findings({ 'p/index.html': page('<script type="module" src="app.js"></script>'), 'p/app.js': "import { a } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js';" }), []);
});

test('a service worker is allowed only in yenta/', () => {
  assert.equal(findings({ 'sw.js': '' }).length, 1);
  assert.equal(findings({ 'start/service-worker.js': '' }).length, 1);
  assert.equal(findings({ 'start/app.js': "navigator.serviceWorker.register('w.js')" }).length, 1);
  assert.deepEqual(findings({ 'yenta/sw.js': '', 'yenta/app.js': "navigator.serviceWorker.register('sw.js')" }), []);
});

test('the workflow: main\'s copy checks a pull request, actions are pinned by commit, no input is pasted into a shell line', () => {
  const yml = readFileSync(path.join(ROOT, '.github/workflows/check.yml'), 'utf8');
  assert.match(yml, /git show FETCH_HEAD:\.github\/check-pages\.mjs/);
  for (const [, ref] of yml.matchAll(/uses:\s*\S+@(\S+)/g)) assert.match(ref, /^[0-9a-f]{40}$/);
  const runs = [...yml.matchAll(/run:\s*(\|\n(?:\s{10,}.*\n?)+|.*)/g)].map((m) => m[1]);
  assert.ok(runs.length >= 3);
  for (const r of runs) assert.doesNotMatch(r, /\$\{\{/);
  assert.match(yml, /run: npm test/);
});
