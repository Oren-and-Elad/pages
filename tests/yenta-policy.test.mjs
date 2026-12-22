// tests/yenta-policy.test.mjs — the yenta page says what it may load and talk to (a Content-Security-Policy). Run:
// `node --test tests/yenta-policy.test.mjs`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// ---- the page's policy (22 Dec 2026): what it may load and talk to ----
test('the page policy: nothing by default, every inline script by its hash, every host the code names', async () => {
  const { createHash } = await import('node:crypto');
  const read = (n) => fs.readFileSync(new URL(`../yenta/${n}`, import.meta.url), 'utf8');
  const html = read('index.html'); const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(m && m.index < html.search(/<(?:script|link|style)\b/), 'the policy comes first');
  const p = Object.fromEntries(m[1].split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepEqual(p['default-src'], ["'none'"]);
  for (const k of ['script-src', 'connect-src', 'frame-src']) for (const v of p[k]) assert.ok(!/^(\*|https?:|wss?:|'unsafe-inline'|'unsafe-eval')$/.test(v), `${k} ${v}`);
  for (const [, body] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    const h = `'sha256-${createHash('sha256').update(body).digest('base64')}'`;
    assert.ok(p['script-src'].includes(h), `an inline script changed: put ${h} in the page's script-src`);
  }
  assert.doesNotMatch(html.replace(/<script>[\s\S]*?<\/script>/g, ''), /\son[a-z]+\s*=\s*"/, 'an inline handler would not run');
  const js = read('app.js');
  for (const [, u] of js.matchAll(/from '(https:[^']+)'/g)) assert.ok(p['script-src'].some((v) => u.startsWith(v)), u);
  for (const [, u] of js.matchAll(/(?:fetch|new WebSocket)\([`']((?:https|wss):\/\/[^/`']+)/g)) assert.ok(p['connect-src'].includes(u), u);
  for (const h of ['identitytoolkit', 'securetoken', 'firestore']) assert.ok(p['connect-src'].includes(`https://${h}.googleapis.com`));
  assert.ok(p['script-src'].includes('blob:'), 'the voice note recorder loads its worklet from a blob');
});
