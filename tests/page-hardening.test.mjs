// tests/page-hardening.test.mjs — small rules the pages keep: the voice sandbox stores no key, the book demo takes no
// card, an answer links only to official NSW sites, and working documents stay out of search engines.
// Run: `node --test tests/page-hardening.test.mjs`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('voice-sandbox: the key is never written to storage, and an old saved one is removed', () => {
  const js = read('voice-sandbox/sandbox.js');
  const writes = [...js.matchAll(/(?:localStorage|sessionStorage)\.setItem\(([^,]+),/g)].map((m) => m[1].trim());
  assert.deepEqual(writes, ['PREFS']);
  assert.match(js, /localStorage\.removeItem\(OLD_KEY\)/);
  assert.match(js, /OLD_KEY = 'voiceSandbox\.openaiKey'/);
  assert.doesNotMatch(js, /getItem\((?:OLD_)?KEY\)/);
  assert.doesNotMatch(js, /prefs\.(?:key|openaiKey)/);
});

test('kids-book: the payment step has nothing to type a card into', () => {
  const html = read('kids-book/index.html');
  const pay = html.match(/<section class="step" id="s-pay">[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(pay, /<input|<textarea|contenteditable/);
  assert.match(pay, /id="pay"/);
  assert.doesNotMatch(html, /"cnum"|"ccvc"|"cexp"|err_card/);
});

for (const dir of ['gsa-chat', 'gsa-team']) {
  test(`${dir}: an answer's link is kept only for an official NSW site`, async () => {
    const { linkOk, splitAnswer, resultCard } = await import(`../${dir}/ask-logic.mjs`);
    for (const u of ['https://www.caselaw.nsw.gov.au/decision/1', 'https://www.planningportal.nsw.gov.au/x', 'https://www.woollahra.nsw.gov.au/']) assert.ok(linkOk(u), u);
    for (const u of ['https://example.net/', 'https://nsw.gov.au.example.net/', 'https://xnsw.gov.au/', 'http://www.caselaw.nsw.gov.au/',
      'https://www.caselaw.nsw.gov.au@example.net/', 'https://a:b@www.caselaw.nsw.gov.au/', 'https://www.caselaw.nsw.gov.au:8443/', 'javascript:alert(1)', '', null]) assert.ok(!linkOk(u), String(u));
    const answer = (url) => splitAnswer(`Two jobs.\n\nSources (from your project files):\n1. Woollahra · 1 Test St — approved\n   page 2\n   “quote”\n   ↗ Open ${url}`);
    const good = answer('https://www.caselaw.nsw.gov.au/decision/1').sources[0];
    const bad = answer('https://example.net/x').sources[0];
    assert.equal(good.link?.url, 'https://www.caselaw.nsw.gov.au/decision/1');
    assert.equal(bad.link, undefined); assert.equal(bad.where, 'page 2'); assert.equal(bad.quote, 'quote');
    assert.equal(resultCard({ head: 'x', link: { text: 't', url: 'https://example.net/x' } }).link, undefined);
  });
}

test('working documents are not indexed', () => {
  for (const f of ['proposal-1117/index.html', 'yael/plan/index.html', 'voice-sandbox/index.html']) assert.match(read(f), /<meta name="robots" content="noindex">/, f);
});
