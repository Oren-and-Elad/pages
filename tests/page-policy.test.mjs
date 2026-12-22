// tests/page-policy.test.mjs — each of these pages says what it may load and talk to (a Content-Security-Policy), and the
// policy covers every host its own code names. Run: `node --test tests/page-policy.test.mjs`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
export function policyOf(html) {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(m, 'the page has a policy');
  assert.ok(m.index < html.search(/<(?:script|link|style)\b/), 'the policy comes before anything it governs');
  return Object.fromEntries(m[1].split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
}

for (const [page, files] of [['gsa-chat', ['ask.js']], ['gsa-team', ['ask.js']], ['voice-sandbox', ['sandbox.js']]]) {
  test(`${page}: default is nothing, no inline script, no wildcard`, () => {
    const html = read(`${page}/index.html`); const p = policyOf(html);
    assert.deepEqual(p['default-src'], ["'none'"]);
    for (const k of ['script-src', 'connect-src', 'frame-src']) for (const v of p[k] || []) assert.ok(!/^(\*|https?:|wss?:|'unsafe-inline'|'unsafe-eval')$/.test(v), `${k} ${v}`);
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>|\son[a-z]+\s*=\s*"/, 'an inline script would not run');
    const js = files.map((f) => read(`${page}/${f}`)).join('\n');
    for (const [, u] of js.matchAll(/(?:from|import)\s*\(?\s*'(https:[^']+)'/g)) assert.ok(p['script-src'].some((v) => u.startsWith(v)), u);
    for (const [, u] of js.matchAll(/fetch\('(https:[^']+)'/g)) assert.ok(p['connect-src'].some((v) => u.startsWith(v)), u);
  });
}

test('the two GSA pages keep one policy, with the sign-in services it needs', () => {
  const a = policyOf(read('gsa-chat/index.html'));
  assert.deepEqual(a, policyOf(read('gsa-team/index.html')));
  for (const h of ['identitytoolkit', 'securetoken', 'firestore']) assert.ok(a['connect-src'].includes(`https://${h}.googleapis.com`));
  assert.deepEqual(a['frame-src'], ['https://cleo2-1812b.firebaseapp.com']);
});
