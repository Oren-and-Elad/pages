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
  for (const h of ['identitytoolkit', 'securetoken', 'firestore']) assert.ok(p['connect-src'].includes(`https://${h}.googleapis.com`));
  assert.ok(p['script-src'].includes('blob:'), 'the voice note recorder loads its worklet from a blob');
});

// Every host the page's code can talk to: a literal address, or one the server's answer carries, which the code accepts
// only through a pattern that names its host (logic.mjs EL_MARK: `wss:\/\/api\.elevenlabs\.io\/`). Comments are left out.
const files = fs.readdirSync(new URL('../yenta/', import.meta.url)).filter((f) => /\.m?js$/.test(f) && f !== 'sw.js');
const code = files.map((f) => fs.readFileSync(new URL(`../yenta/${f}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')).join('\n');
export function socketHosts(src) {
  return [...src.matchAll(/\b(wss?):\\?\/\\?\/((?:[A-Za-z0-9-]|\\?\.)*)/g)].map(([, scheme, host]) => `${scheme}://${host.replace(/\\/g, '')}`);
}
const connect = () => fs.readFileSync(new URL('../yenta/index.html', import.meta.url), 'utf8').match(/connect-src ([^;]+);/)[1].split(' ');

test('every socket host the code can open is in the policy, the ones read from an answer included', async () => {
  assert.deepEqual(socketHosts(String.raw`/\[x:(wss:\/\/a\.example\.io\/[a-z]+)\]/; new WebSocket('wss://b.example/ws')`), ['wss://a.example.io', 'wss://b.example']);
  const hosts = new Set(socketHosts(code));
  for (const h of hosts) {
    assert.match(h, /^wss:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/, `${h}: a socket address must name its whole host`);
    assert.ok(connect().includes(h), `${h} is missing from the page's connect-src`);
  }
  // the policy names no socket host the code does not use
  assert.deepEqual(connect().filter((v) => v.startsWith('wss:')).sort(), [...hosts].sort());
  // and through the code's own reader: the address an answer carries
  const { elUrl } = await import('../yenta/logic.mjs');
  const u = elUrl('[el:wss://api.elevenlabs.io/v1/convai/conversation?agent_id=a1&conversation_signature=s1]');
  assert.ok(u && connect().includes(new URL(u).origin), 'an ElevenLabs call');
  assert.equal(elUrl('[el:wss://other.example/v1/convai/conversation?agent_id=a1]'), '');
});

test('every request names its host in the code, and the policy has it', () => {
  const calls = [...code.matchAll(/\bfetch\(\s*(.{0,80})/g)].map((m) => m[1]);
  assert.ok(calls.length >= 1);
  for (const c of calls) {
    const u = /^['"`](https:\/\/[^/'"`$]+)\//.exec(c)?.[1];
    assert.ok(u || /^['"`](?!\w+:|\/\/)[^$]/.test(c), `fetch(${c.slice(0, 40)}: write the address here, so this test can see it`);
    if (u) assert.ok(connect().includes(u), `${u} is missing from the page's connect-src`);
  }
  assert.equal([...code.matchAll(/new WebSocket\(/g)].length, 1, 'one place opens sockets (sockCall)');
});
