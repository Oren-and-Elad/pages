// tests/yenta.test.mjs — Yenta's chat page: who may ask, the one message shape, and a person's own conversation only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, message, talk } from '../yenta/logic.mjs';
import * as Y from '../yenta/logic.mjs';

test('access: a director asks; a guest of yenta before the end asks; off, ended or another room does not', () => {
  const now = 1000;
  assert.equal(access({ director: true }), 'ask');
  assert.equal(access({ guest: { name: 'Eran', rooms: ['yenta'], until: 2000 }, nowMs: now }), 'ask');
  assert.equal(access({ guest: { name: 'Eran', rooms: ['yenta'], until: 500 }, nowMs: now }), 'closed');
  assert.equal(access({ guest: { name: 'Eran', rooms: ['yenta'], until: 2000, off: true }, nowMs: now }), 'closed');
  assert.equal(access({ guest: { name: 'Eran', rooms: ['yenta'], until: 2000 }, room: { guestsOff: true }, nowMs: now }), 'closed');
  assert.equal(access({ guest: { name: 'G', rooms: ['gsa-chat'], until: 2000 }, nowMs: now }), 'denied');
  assert.equal(access({}), 'denied');
});

test('message: the shape firestore.rules accepts; a guest is marked; text capped at 2000', () => {
  const m = message({ name: 'Eran', uid: 'u1', email: 'e@x.com', text: 'x'.repeat(2500), guest: true });
  assert.deepEqual(Object.keys(m).sort(), ['fromEmail', 'fromUid', 'from', 'guest', 'images', 'relayed', 'text', 'type'].sort());
  assert.equal(m.text.length, 2000);
  assert.equal(message({ name: 'Oren', uid: 'u', email: 'o', text: 'hi' }).guest, undefined);
});

test('talk: only my messages and the answers to me, oldest first; waiting until my latest is answered', () => {
  const rows = [
    { id: 'a2', text: 'answer', askerUid: 'u1', questionId: 'q1', createdAt: 2 },
    { id: 'q1', text: 'hi', fromUid: 'u1', createdAt: 1 },
    { id: 'x', text: 'other', fromUid: 'u2', createdAt: 1.5 },
    { id: 'k', text: 'note', kind: 'silence', askerUid: 'u1', createdAt: 3 },
    { id: 'q2', text: 'more', fromUid: 'u1', createdAt: 4 },
  ];
  const t = talk(rows, 'u1');
  assert.deepEqual(t.items.map((x) => x.id), ['q1', 'a2', 'q2']);
  assert.equal(t.waiting, true);
  assert.equal(talk(rows.slice(0, 2), 'u1').waiting, false);
});

test('voice: the call key is read from the answer and never shown; the call plumbing lines are hidden', async () => {
  const { talk, callKey, callIdOf, INTERVIEW_START } = await import('../yenta/logic.mjs');
  assert.ok(INTERVIEW_START.includes('ראיון'));
  assert.equal(callKey('🎙️ joining [rt:ek_abc12345]'), 'ek_abc12345'); assert.equal(callKey('no key'), '');
  assert.equal(callIdOf('/v1/realtime/calls/rtc_u7_EqlGVp3o'), 'rtc_u7_EqlGVp3o'); assert.equal(callIdOf(null), '');
  const t = (s) => ({ seconds: s });
  const rows = [
    { id: 'q1', fromUid: 'u', text: 'כן', createdAt: t(1) },
    { id: 'a1', askerUid: 'u', questionId: 'q1', text: '🎙️ ינטה עולה לשיחה... [rt:ek_abc12345]', createdAt: t(2) },
    { id: 'q2', fromUid: 'u', text: 'rt-call:rtc_abcdef', createdAt: t(3) },
    { id: 'a2', askerUid: 'u', questionId: 'q2', text: '🎙️ ✓', createdAt: t(4) },
  ];
  const { items, waiting } = talk(rows, 'u');
  assert.deepEqual(items.map((x) => x.id), ['q1', 'a1']);
  assert.equal(items[1].key, 'ek_abc12345'); assert.ok(!items[1].text.includes('ek_'));
  assert.equal(waiting, false);
  assert.equal(talk(rows.slice(0, 3), 'u').waiting, true); // the call id is not answered yet
});
test('voice: only answers that arrive while the page is open are read aloud', async () => {
  const { unheard } = await import('../yenta/logic.mjs');
  const known = new Set(['a1', 'q1']);
  const items = [{ id: 'q1', me: true }, { id: 'a1', me: false }, { id: 'q2', me: true }, { id: 'a2', me: false }];
  assert.deepEqual(unheard(items, known).map((x) => x.id), ['a2']);
});

test('the opening: a first visit opens the interview; the consent line shows its two buttons', async () => {
  const { opensInInterview, askingConsent } = await import('../yenta/logic.mjs');
  assert.equal(opensInInterview({ loaded: true, items: [] }), true);
  assert.equal(opensInInterview({ loaded: false, items: [] }), false);
  assert.equal(opensInInterview({ loaded: true, items: [{ me: true, text: 'hi' }] }), false);
  const consent = 'לפני שמתחילים... מסכים/ה? (כן / לא)\nBefore we start: ... Agree? (yes / no)';
  assert.equal(askingConsent([{ me: true, text: 'x' }, { me: false, text: consent }]), true);
  assert.equal(askingConsent([{ me: false, text: consent }, { me: true, text: 'כן' }]), false);
  assert.equal(askingConsent([{ me: false, text: 'מה שלומך?' }]), false);
  assert.equal(askingConsent([]), false);
});

test('mic label: "talk to me" on a first visit, "continue" once the person has talked; Hebrew and English (Oren, 3 Dec 2026)', async () => {
  const { voiceLabel } = await import('../yenta/logic.mjs');
  assert.equal(voiceLabel([]), 'דברו איתי');
  assert.equal(voiceLabel([{ me: false, text: 'hi' }], 'en'), 'Talk to me');
  assert.equal(voiceLabel([{ me: true, text: 'שלום' }]), 'להמשיך עם ינטה');
  assert.equal(voiceLabel([{ me: true, text: 'hi' }], 'en'), 'Continue with Yenta');
});

test("Yenta's face: she talks while she speaks, listens on an open line, winks at consent, thinks while an answer is on its way", async () => {
  const { mood } = await import('../yenta/logic.mjs');
  assert.equal(mood({ call: true, speaking: true }), 'talk');
  assert.equal(mood({ call: true, speaking: false }), 'listen');
  assert.equal(mood({ call: true, consent: true, waiting: true }), 'listen'); // the call wins
  assert.equal(mood({ consent: true }), 'wink');
  assert.equal(mood({ waiting: true }), 'nu');
  assert.equal(mood({ ended: true }), 'proud');
  assert.equal(mood({}), 'smile'); // at rest: a soft smile, never an open mouth
});

test("Yenta's face: every mood has eyes, a mouth and a hand; the drawing carries the three groups the page swaps", async () => {
  const { MOODS, EYES, MOUTH, HAND, yentaSvg } = await import('../yenta/face.mjs');
  const { mood } = await import('../yenta/logic.mjs');
  for (const m of MOODS) { assert.ok(EYES[m]); assert.ok(MOUTH[m]); assert.equal(typeof HAND[m], 'string'); }
  for (const s of [{}, { call: true }, { call: true, speaking: true }, { consent: true }, { waiting: true }, { ended: true }]) assert.ok(MOODS.includes(mood(s)));
  const svg = yentaSvg('listen');
  for (const id of ['yhead', 'yeyes', 'ymouth', 'yhand']) assert.match(svg, new RegExp(`id="${id}"`));
  assert.match(yentaSvg('talk'), /id="lips"/); // the mouth the page moves with her voice
  assert.equal(yentaSvg('nope'), yentaSvg('smile'));
});

test('language and the bubble: ?lang wins, else the phone; her latest line is the bubble', async () => {
  const { pickLang, lastYenta, TEXT } = await import('../yenta/logic.mjs');
  assert.equal(pickLang('?lang=en', 'he-IL'), 'en'); assert.equal(pickLang('?x=1&lang=he', 'en-AU'), 'he');
  // English first, Hebrew by choice (Oren's card, 13 Dec 2026): the phone's language no longer decides; the saved pick does
  assert.equal(pickLang('', ''), 'en'); assert.equal(pickLang('', 'he-IL'), 'en'); assert.equal(pickLang('', 'he'), 'he'); assert.equal(pickLang('?lang=en', 'he'), 'en');
  assert.equal(TEXT.en.langBtn, 'עב'); assert.equal(TEXT.he.langBtn, 'EN'); assert.equal(TEXT.en.brand, 'Yenta'); assert.equal(TEXT.he.by, 'מבית קליאופטרה');
  assert.deepEqual(Object.keys(TEXT.he).sort(), Object.keys(TEXT.en).sort());
  assert.equal(lastYenta([{ me: false, text: 'a' }, { me: true, text: 'b' }, { me: false, text: 'c' }, { me: true, text: 'd' }]), 'c');
  assert.equal(lastYenta([{ me: true, text: 'x' }]), '');
});

test('one language per bubble: a line written twice shows only the person\'s language; anything else as it is', async () => {
  const { oneLang } = await import('../yenta/logic.mjs');
  const dot = 'תודה על השיחה! · Thank you for the talk!';
  assert.equal(oneLang(dot, 'he'), 'תודה על השיחה!'); assert.equal(oneLang(dot, 'en'), 'Thank you for the talk!');
  const lines = 'לפני שמתחילים... מסכים/ה? (כן / לא)\nBefore we start... Agree? (yes / no)';
  assert.equal(oneLang(lines, 'en'), 'Before we start... Agree? (yes / no)');
  assert.equal(oneLang('🎙️ ינטה עולה לשיחה... · Yenta is joining the call...', 'he'), '🎙️ ינטה עולה לשיחה...');
  assert.equal(oneLang('שלום Rachel, מה נשמע?', 'en'), 'שלום Rachel, מה נשמע?'); // mixed in one line: as it is
  assert.equal(oneLang('Just English.', 'he'), 'Just English.');
  assert.equal(oneLang('', 'he'), '');
  // the consent line Oren saw mixed (#mait, 14 Dec 2026): a title written twice, a Hebrew paragraph naming Google and
  // Claude, then the English paragraph
  const consent = '🎙️ ראיון קולי · Voice interview\nהטלפון הופך את הדיבור לטקסט (Google או Apple), ומודל AI (Claude של Anthropic) מעבד את השיחה. מסכים/ה? (כן / לא)\nBefore we start: I keep only what I learn about you. Agree? (yes / no)';
  assert.equal(oneLang(consent, 'en'), '🎙️ Voice interview\nBefore we start: I keep only what I learn about you. Agree? (yes / no)');
  assert.equal(oneLang(consent, 'he'), '🎙️ ראיון קולי\nהטלפון הופך את הדיבור לטקסט (Google או Apple), ומודל AI (Claude של Anthropic) מעבד את השיחה. מסכים/ה? (כן / לא)');
  assert.equal(oneLang('🎙️ ראיון קולי · Voice interview\nNo problem, we just keep chatting.', 'en'), '🎙️ Voice interview\nNo problem, we just keep chatting.');
  assert.equal(oneLang("ומה המייל של גוני? לשם אשלח הזמנה. · And גוני's email? The invite goes there.", 'en'), "And גוני's email? The invite goes there.");
});

// ---- the permissions step and push (Oren, #mait, 3 Dec 2026)
import { device, nextPerm, gateNow, subLine, pushErrLine, b64urlBytes, steps, plumbing, VAPID_PUBLIC, PERM } from '../yenta/logic.mjs';

test('device: an iPhone, an iPad posing as a Mac, Android, a desktop', () => {
  assert.equal(device({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)' }).ios, true);
  assert.equal(device({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', touch: 5 }).ios, true);
  assert.equal(device({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', touch: 0 }).ios, false);
  assert.equal(device({ ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 7)' }).android, true);
});

test('nextPerm: home screen first on an iPhone, then mic, then notifications granted AND subscribed', () => {
  assert.equal(nextPerm({ ios: true, standalone: false, mic: 'granted', notif: 'granted', subscribed: true }), 'install');
  assert.equal(nextPerm({ ios: true, standalone: true, mic: 'prompt' }), 'mic');
  assert.equal(nextPerm({ mic: 'denied' }), 'mic');
  assert.equal(nextPerm({ mic: 'granted', notif: 'default' }), 'notif');
  assert.equal(nextPerm({ mic: 'granted', notif: 'granted', subscribed: false }), 'notif');
  assert.equal(nextPerm({ mic: 'granted', notif: 'unsupported' }), 'notif');
  assert.equal(nextPerm({ mic: 'granted', notif: 'granted', subscribed: true }), 'ok');
  assert.equal(nextPerm({ ios: true, standalone: true, mic: 'granted', notif: 'granted', subscribed: true }), 'ok');
  assert.deepEqual(steps({ ios: true }), ['install', 'mic', 'notif']);
  assert.deepEqual(steps({}), ['mic', 'notif']);
});

test('gateNow: a returning person at once; a first visit waits for the consent yes', () => {
  assert.equal(gateNow({ loaded: false, items: [{ me: true, text: 'hi' }] }), false);
  assert.equal(gateNow({ loaded: true, items: [] }), false);
  assert.equal(gateNow({ loaded: true, items: [{ me: false, text: 'מתחילים? (כן / לא)' }] }), false);
  assert.equal(gateNow({ loaded: true, items: [{ me: true, text: 'hi' }, { me: false, text: 'שלום' }] }), true);
});

test('the subscription line and its answer are plumbing, never shown', () => {
  const line = subLine({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'x', auth: 'y' }, expirationTime: null });
  assert.equal(line, 'push-sub:{"endpoint":"https://web.push.apple.com/abc","keys":{"p256dh":"x","auth":"y"}}');
  assert.equal(plumbing({ me: true, text: line }), true);
  assert.equal(plumbing({ me: false, text: '🔔 ✓' }), true);
  assert.equal(plumbing({ me: true, text: 'push something' }), false);
  const rows = [{ id: '1', fromUid: 'u', text: line, createdAt: 1 }, { id: '2', askerUid: 'u', text: '🔔 ✓', createdAt: 2, questionId: '1' }];
  assert.deepEqual(talk(rows, 'u').items, []);
});

test('the VAPID public key is a 65-byte P-256 point; every screen has its words in both languages', () => {
  const k = b64urlBytes(VAPID_PUBLIC);
  assert.equal(k.length, 65); assert.equal(k[0], 4);
  for (const l of ['he', 'en']) for (const s of ['install', 'mic', 'notif']) { assert.ok(PERM[l][s].title); assert.ok(PERM[l][s].why); assert.ok(PERM[l][s].denied); }
});

test('a failed push registration sends only its error name to the Mac, as a hidden plumbing line (Oren stuck, 3 Dec)', () => {
  assert.equal(pushErrLine({ name: 'NotAllowedError', message: 'secret words http://x' }), 'push-err:NotAllowedError');
  assert.equal(pushErrLine({ name: 'Abort Error!<script>' }), 'push-err:AbortErrorscript');
  assert.equal(pushErrLine(null), 'push-err:Error');
  assert.equal(pushErrLine({ name: '!!!' }), 'push-err:Error');
  assert.equal(plumbing({ me: true, text: 'push-err:NotAllowedError' }), true);
});

// Oren's Android (3 Dec 2026): the phone's Chrome "Sites" notification channel was off, so Chrome answered 'denied' at
// once with no prompt and the screen looked dead. The denied-at-once road must show the phone's own steps, keep the
// "I've done it" button, and never leave the ask button locked by a prompt that does not answer.
import { permView, askTimed } from '../yenta/logic.mjs';
test('permView: a notification denied at once on Android shows the phone road (Apps → Chrome → Sites), the site toggle, reopen', () => {
  for (const lang of ['he', 'en']) {
    for (const st of [{ notif: 'denied' }, { notif: 'default', refused: ['notif'] }]) {
      const v = permView({ step: 'notif', kind: 'android', mic: 'granted', lang, ...st });
      assert.equal(v.go, false); assert.equal(v.again, true); assert.ok(v.help);
      assert.equal(v.how.length, 3);
      assert.match(v.how[0], /Chrome/); assert.match(v.how[0], /Sites/);
      assert.match(v.how[1], lang === 'he' ? /המנעול/ : /lock/);
      assert.match(v.how[2], lang === 'he' ? /מחדש/ : /again/);
    }
  }
  // iPhone and computer keep their one line; a fresh Android ask shows only the button
  assert.equal(permView({ step: 'notif', kind: 'ios', notif: 'denied' }).how.length, 0);
  assert.deepEqual(permView({ step: 'notif', kind: 'android', notif: 'default' }), { go: true, help: '', tip: false, how: [], again: false });
  // every blocked screen has a way to answer a tap: the ask button or "I've done it"
  for (const kind of ['ios', 'android', 'desktop']) for (const step of ['mic', 'notif']) for (const s of ['denied', 'default', 'unsupported']) {
    const v = permView({ step, kind, mic: s === 'unsupported' ? 'denied' : s, notif: s });
    assert.ok(v.go || v.again, `${kind}/${step}/${s} leaves no button`);
  }
});
test('askTimed: a prompt that never answers ends as default; one that answers at once passes through', async () => {
  assert.equal(await askTimed(() => new Promise(() => {}), 20), 'default');
  assert.equal(await askTimed(() => Promise.resolve('denied'), 1000), 'denied');
});

import { inviteLine, latestInvite, isDirectorEmail, shareText, APP_URL } from '../yenta/logic.mjs';
test('invite: only a good address makes the plumbing line; the answer is read back; neither shows in the talk', () => {
  assert.equal(inviteLine(' Dana@Example.com ', 'Dana'), 'invite:dana@example.com Dana');
  assert.equal(inviteLine('dana@example.com'), 'invite:dana@example.com');
  assert.equal(inviteLine('not an address'), null);
  assert.equal(inviteLine('a@b.co', '<x>'), null);
  assert.ok(isDirectorEmail('Elad.Shultz@gmail.com') && isDirectorEmail('oren001@gmail.com') && !isDirectorEmail('someone@example.com'), 'another address is not a director');
  assert.ok(plumbing({ me: true, text: 'invite:dana@example.com' }));
  assert.ok(plumbing({ me: false, text: '✉️ ✓ [invite:{"ok":true}]' }));
  const rows = [
    { askerUid: 'u', createdAt: 1, text: '✉️ ✓ [invite:{"ok":false,"email":"x@y.z","why":"no"}]' },
    { askerUid: 'u', createdAt: 2, text: '✉️ ✓ [invite:{"ok":true,"email":"dana@example.com","name":"Dana","until":"2026-12-17T07:00:00.000Z"}]' },
    { askerUid: 'other', createdAt: 3, text: '✉️ ✓ [invite:{"ok":true,"email":"z@z.z"}]' },
  ];
  const inv = latestInvite(rows, 'u');
  assert.equal(inv.email, 'dana@example.com');
  const line = shareText(inv);
  assert.ok(line.includes(APP_URL) && line.includes('dana@example.com') && line.includes('Dana'));
});

import { feedbackLine, plumbing as isPlumbing } from '../yenta/logic.mjs';
test('Feedback: a plumbing line hidden in the chat, never empty or over the cap', () => {
  assert.equal(feedbackLine('  the mic button is hard to find  '), 'feedback:the mic button is hard to find');
  assert.equal(feedbackLine('   '), null);
  assert.equal(feedbackLine('x'.repeat(1501)), null);
  assert.equal(isPlumbing({ me: true, text: 'feedback:hello' }), true);
});

// ---- "What Yenta knows about me" (Oren, #mait, 4 Dec 2026)
test('about me: the ask and its answer stay out of the talk, the answer is found by its ask, and reads as blocks', async () => {
  const { talk: tk, ABOUT_ME, aboutAnswer, aboutBlocks } = await import('../yenta/logic.mjs');
  const rows = [
    { id: 'q1', fromUid: 'u', text: 'hi', createdAt: 1 },
    { id: 'a1', askerUid: 'u', questionId: 'q1', text: 'hello', createdAt: 2 },
    { id: 'q2', fromUid: 'u', text: ABOUT_ME, createdAt: 3 },
    { id: 'a2', askerUid: 'u', questionId: 'q2', text: 'כל מה שאני יודעת עליך · Everything I know about you\n\nמה שסיפרת לי:\n• שמו דני (בטוחה)\n\nמה אתה מחפש עכשיו: 55% רציני\n\nמשהו לא נכון? תגיד לי.', createdAt: 4 },
    { id: 'q3', fromUid: 'u', text: ABOUT_ME, createdAt: 5 },
  ];
  const t = tk(rows, 'u');
  assert.deepEqual(t.items.map((x) => x.text), ['hi', 'hello']);
  assert.equal(t.waiting, true, 'an unanswered about-me ask still counts as waiting');
  assert.equal(tk(rows.slice(0, 4), 'u').waiting, false);
  assert.match(aboutAnswer(rows, 'u', 'q2'), /שמו דני/);
  assert.equal(aboutAnswer(rows, 'u', 'q3'), null, 'a new ask waits for its own answer, never an old one');
  assert.equal(aboutAnswer(rows, 'other', 'q2'), null, 'only the asker sees it');
  assert.deepEqual(aboutBlocks(aboutAnswer(rows, 'u', 'q2')), [
    { h: 'מה שסיפרת לי', items: ['שמו דני (בטוחה)'] },
    { h: 'מה אתה מחפש עכשיו', p: '55% רציני' },
    { p: 'משהו לא נכון? תגיד לי.' },
  ]);
});

// ---- push telemetry (Oren, #mait, 4 Dec 2026; Ask: mait/rf5MtgG83CPcNfUlQHPP)
import { telLine, telKey, telPath, TEL_MAX } from '../yenta/logic.mjs';
import fs from 'node:fs';
test('push telemetry: the line carries permission, subscribed and queued events only, and is hidden plumbing', () => {
  const ev = [{ id: 'abcd2345.0', e: 'shown', at: '2026-12-04T03:00:00Z', text: 'secret' }, { id: 'bad', e: 'shown', at: '2026-12-04T03:00:00Z' }, { id: 'abcd2345.0', e: 'clicked', at: '2026-12-04T03:00:00Z' }];
  const line = telLine({ perm: 'granted', sub: true, ev });
  assert.equal(line, 'push-tel:{"perm":"granted","sub":true,"open":true,"ev":[{"id":"abcd2345.0","e":"shown","at":"2026-12-04T03:00:00Z"}]}');
  assert.equal(telLine({ perm: 'weird' }).includes('"perm":"unsupported"'), true);
  assert.equal(plumbing({ me: true, text: line }), true);
  const many = Array.from({ length: 30 }, (_, i) => ({ id: `abcd2345.${i}`, e: 'opened', at: '2026-12-04T03:00:00Z' }));
  assert.equal(JSON.parse(telLine({ perm: 'denied', ev: many }).slice(9)).ev.length, TEL_MAX);
});
test('push telemetry: the service worker\'s queue key and the page\'s reader agree', () => {
  assert.equal(telPath('abcd2345.3', 'opened'), '__push-tel/abcd2345.3/opened');
  assert.equal(telPath('x', 'opened'), '');
  assert.deepEqual(telKey(`https://oren-and-elad.github.io/pages/yenta/${telPath('abcd2345.3', 'opened')}`), { id: 'abcd2345.3', e: 'opened' });
  assert.equal(telKey('https://x/pages/yenta/__push-tel/abcd2345.3/other'), null);
  const sw = fs.readFileSync(new URL('../yenta/sw.js', import.meta.url), 'utf8');
  assert.match(sw, /caches\.open\(TEL\)/);
  assert.match(sw, /const TEL = 'yenta-push-tel'/);
  assert.match(sw, /__push-tel\/\$\{id\}\/\$\{ev\}/);
  assert.match(sw, /tel\(d\.id, 'shown'\)/);
  assert.match(sw, /tel\(e\.notification\.data\?\.id, 'opened'\)/);
});

import { telDoc, devOf } from '../yenta/logic.mjs';
test('Telemetry: one document per step, exactly the rules\' keys, never typed words; a bad event is null', () => {
  const base = { id: '0f8fad5b-d9cb-469f-a165-70867728950e', at: new Date(0), uid: 'U1', session: '0123456789abcdef' };
  assert.deepEqual(telDoc({ ...base, event: 'perm', detail: 'mic=granted', ok: true, ms: 1200.4, dev: 'iphone-app' }), { ...base, event: 'perm', detail: 'mic=granted', ok: true, ms: 1200, dev: 'iphone-app' });
  assert.equal(telDoc({ ...base, event: 'chat', detail: 'hi' }), null);
  assert.equal(telDoc({ ...base, event: 'tap', detail: 'x'.repeat(300) }).detail.length, 120);
  assert.equal(telDoc({ ...base, event: 'tap', ms: 9e9 }).ms, 86400000);
  assert.equal(devOf({ ios: true, standalone: true }), 'iphone-app');
  assert.equal(devOf({ android: true }), 'android-browser');
  assert.equal(devOf({}), 'desktop-browser');
});

test('open sign-up: only the ?join=1 link asks to join, and the join step is a valid telemetry doc', () => {
  assert.equal(Y.joinWanted('?join=1'), true);
  assert.equal(Y.joinWanted('?a=b&join=1'), true);
  assert.equal(Y.joinWanted('?join=10'), false);
  assert.equal(Y.joinWanted(''), false);
  assert.ok(Y.JOIN_WAIT_MS >= 30000);
  const d = Y.telDoc({ id: '12345678-1234-1234-1234-123456789abc', at: new Date(), uid: 'U1', session: '0123456789abcdef', event: 'step', detail: 'join' });
  assert.deepEqual(Object.keys(d).sort(), ['at', 'detail', 'event', 'id', 'session', 'uid']);
});

test('sign-in in the installed app: Google redirect back to this page, state + nonce checked, failure logged anonymously', () => {
  assert.equal(Y.signinWay({ standalone: true }), 'redirect');
  assert.equal(Y.signinWay({ standalone: false }), 'popup');
  assert.equal(Y.signinWay({ standalone: false }, 'auth/popup-blocked'), 'redirect');
  assert.equal(Y.signinWay({ standalone: false }, 'auth/popup-closed-by-user'), 'popup');
  const u = new URL(Y.googleAuthUrl({ state: 'S1', nonce: 'N1' }));
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://oren-and-elad.github.io/pages/yenta/');
  assert.equal(u.searchParams.get('response_type'), 'id_token');
  assert.equal(u.searchParams.get('client_id'), Y.GOOGLE_CLIENT_ID);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const tok = (p) => `${b64({ alg: 'RS256' })}.${b64(p)}.sig`;
  const saved = { state: 'S1', nonce: 'N1', search: '?join=1', t: 1000 };
  const good = tok({ nonce: 'N1', aud: Y.GOOGLE_CLIENT_ID, email: 'x@y.z', name: 'שלום' });
  assert.equal(Y.readReturn('', saved, 2000), null);
  assert.equal(Y.readReturn('#foo=1', saved, 2000), null);
  assert.deepEqual(Y.readReturn(`#state=S1&id_token=${good}`, saved, 2000), { idToken: good, search: '?join=1' });
  assert.deepEqual(Y.readReturn(`#state=S2&id_token=${good}`, saved, 2000), { error: 'yenta/state-mismatch' });
  assert.deepEqual(Y.readReturn(`#state=S1&id_token=${good}`, null, 2000), { error: 'yenta/state-mismatch' });
  assert.deepEqual(Y.readReturn(`#state=S1&id_token=${good}`, saved, 1000 + Y.SIGNIN_MAX_MS + 1), { error: 'yenta/return-too-late' });
  assert.deepEqual(Y.readReturn(`#state=S1&id_token=${tok({ nonce: 'N2', aud: Y.GOOGLE_CLIENT_ID })}`, saved, 2000), { error: 'yenta/nonce-mismatch' });
  assert.deepEqual(Y.readReturn(`#state=S1&id_token=${tok({ nonce: 'N1', aud: 'other' })}`, saved, 2000), { error: 'yenta/wrong-audience' });
  assert.deepEqual(Y.readReturn('#state=S1&error=access_denied', saved, 2000), { error: 'google/access_denied' });
  // the failure record: exactly guest-telemetry's required keys, no account, no email, no free text
  const f = Y.signinFailDoc({ id: '12345678-1234-1234-1234-123456789abc', at: new Date(), session: '0123456789abcdef', way: 'redirect', dev: 'android-app', code: 'auth/network-request-failed <x@y.z>' });
  assert.deepEqual(Object.keys(f).sort(), ['at', 'detail', 'email', 'event', 'id', 'link', 'session']);
  assert.equal(f.email, null); assert.equal(f.link, 'yenta'); assert.equal(f.event, 'signin-fail');
  assert.equal(f.detail, 'redirect android-app other');
  assert.equal(Y.signinFailDoc({ id: '12345678-1234-1234-1234-123456789abc', at: 1, session: '0123456789abcdef', way: 'popup', dev: 'iphone-app', code: 'auth/network-request-failed' }).detail, 'popup iphone-app auth/network-request-failed');
  assert.equal(Y.signinFailDoc({ id: 'bad', session: '0123456789abcdef' }), null);
});

test('a call that does not open is recorded by step, status and OpenAI code, and says plainly when retrying cannot help', async () => {
  const { callErrCode, callFailDetail, callFailSay, CALL_FAILED, CALL_CLOSED } = await import('../yenta/logic.mjs');
  // the real body OpenAI answered on 4 Dec 2026 (message shortened)
  const body = JSON.stringify({ error: { message: 'Your API key has reached its configured spend limit.', type: 'insufficient_quota', code: 'api_key_spend_limit_exceeded', param: '' } });
  assert.equal(callErrCode(body), 'api_key_spend_limit_exceeded');
  assert.equal(callErrCode('{"error":{"type":"invalid_request_error"}}'), 'invalid_request_error');
  assert.equal(callErrCode('not json'), '');
  assert.equal(callErrCode('{"error":{"code":"a b<c>"}}'), 'abc');
  assert.equal(callFailDetail({ step: 'post', status: 429, code: 'api_key_spend_limit_exceeded' }), 'fail:post:429:api_key_spend_limit_exceeded');
  assert.equal(callFailDetail({ step: 'answer', status: 201, code: 'InvalidAccessError' }), 'fail:answer:201:InvalidAccessError');
  assert.equal(callFailDetail({ step: 'sock' }), 'fail:sock:0');
  assert.ok(callFailDetail({ step: 'post', status: 400, code: 'x'.repeat(200) }).length <= 120);
  assert.equal(callFailSay('api_key_spend_limit_exceeded'), CALL_CLOSED);
  assert.equal(callFailSay('insufficient_quota'), CALL_CLOSED);
  assert.equal(callFailSay('TypeError'), CALL_FAILED);
  assert.equal(callFailSay(''), CALL_FAILED);
});

test('reaction to a match: the mark is stripped, three buttons only while the match is her last line, the tap is plumbing', () => {
  const at = (s) => ({ seconds: s });
  const rows = [
    { id: 'q1', fromUid: 'u1', text: 'תמצאי לי', createdAt: at(1) },
    { id: 'a1', askerUid: 'u1', questionId: 'q1', text: 'דנה, 34, חיפה. 62%\n[match:sim07]', createdAt: at(2) },
  ];
  let t = talk(rows, 'u1');
  assert.equal(t.items[1].text, 'דנה, 34, חיפה. 62%');
  assert.equal(t.items[1].match, 'sim07');
  assert.equal(Y.reactOpen(t.items, t.waiting), 'sim07');
  assert.equal(Y.reactOpen(t.items, true), '');
  assert.equal(Y.reactLine('sim07', 'no'), 'react:sim07:no');
  assert.equal(Y.reactLine('sim07', 'love'), null);
  assert.equal(Y.reactLine('bad id', 'no'), null);
  const after = [...rows, { id: 'q2', fromUid: 'u1', text: 'react:sim07:no', createdAt: at(3) }];
  t = talk(after, 'u1');
  assert.equal(t.items.length, 2, 'the tap line is never shown');
  assert.equal(t.waiting, true);
  t = talk([...after, { id: 'a2', askerUid: 'u1', questionId: 'q2', text: 'מה לא התאים לך?', createdAt: at(4) }], 'u1');
  assert.equal(Y.reactOpen(t.items, t.waiting), '', 'the question replaced the buttons');
  assert.ok(Y.TEXT.he.rYes && Y.TEXT.en.rNo && Y.TEXT.he.rMaybe);
});

test('"I have a date" (Oren, #mait, 5 Dec 2026): the button sends the exact line the Mac expects, labelled in both languages, and the page draws it', async () => {
  const fs = await import('node:fs');
  assert.equal(Y.DATE_START, '📅 יש לי דייט · I have a date'); // = proto/date-logic.mjs DATE_START
  assert.equal(Y.TEXT.he.date, 'יש לי דייט');
  assert.equal(Y.TEXT.en.date, 'I have a date');
  assert.ok(!Y.plumbing({ me: true, text: Y.DATE_START }), 'the tap is a visible line in the talk, not plumbing');
  const html = fs.readFileSync(new URL('../yenta/index.html', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.match(html, /<button id="datebtn" type="button">.*data-t="date"/);
  assert.match(app, /\$\('datebtn'\)\.onclick = \(\) => send\(DATE_START\)/);
  assert.match(app, /\$\('datebtn'\)\.hidden = live\.consent \|\| !!pc/);
});

// ---- the match card (Oren, #mait, 5 Dec 2026): the Mac's [mcard:…] (proto react-logic cardMark) is drawn as a card,
// stays until answered, and every match is listed on the "matches" screen
{
  const b64 = (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64url');
  const uid = 'u1';
  const card = { name: 'דנה', age: 34, city: 'ניוטאון', why: 'שניכם אוהבים ים', watch: 'היא גרה רחוק', chance: 62, invented: true };
  const rows = [
    { id: 'q1', fromUid: uid, text: 'תמצאי לי', createdAt: 1 },
    { id: 'a1', askerUid: uid, questionId: 'q1', text: `היי, מצאתי לך את דנה\n[match:sim-7][mcard:${b64(card)}]`, createdAt: 2 },
  ];
  test('a match message carries its card; the marks never show in the text', () => {
    const { items, reacted } = talk(rows, uid);
    const m = items.find((x) => x.match);
    assert.equal(m.match, 'sim-7');
    assert.deepEqual(m.card, card);
    assert.equal(m.text, 'היי, מצאתי לך את דנה');
    assert.deepEqual(reacted, {});
    assert.equal(Y.cardHead(card), 'דנה, 34 · ניוטאון');
    assert.equal(Y.cardHead({ name: 'נועה' }), 'נועה');
  });
  test('the stage keeps the newest unanswered match; a tap answers it; the list keeps them all, newest first', () => {
    let t = talk(rows, uid);
    assert.equal(Y.stageMatch(t.items, t.reacted).id, 'sim-7');
    const more = [...rows, { id: 'q2', fromUid: uid, text: 'react:sim-7:yes', createdAt: 3 }, { id: 'a2', askerUid: uid, questionId: 'q2', text: 'איזה כיף', createdAt: 4 },
      { id: 'a3', askerUid: uid, text: 'עוד אחת\n[match:sim-9]', createdAt: 5 }];
    t = talk(more, uid);
    assert.deepEqual(t.reacted, { 'sim-7': 'yes' });
    assert.ok(!t.items.some((x) => /react:/.test(x.text)), 'the tap line is plumbing');
    const list = Y.matchesOf(t.items, t.reacted);
    assert.deepEqual(list.map((m) => [m.id, m.r, !!m.card]), [['sim-9', '', false], ['sim-7', 'yes', true]]);
    assert.equal(Y.stageMatch(t.items, t.reacted).id, 'sim-9'); // a match from before the card still shows, as its text
  });
  test('a new match opens the reveal once: not answered, not seen, not in a call or while she waits', () => {
    const m = { id: 'sim-7', r: '' };
    assert.equal(Y.revealDue(m, []), m);
    assert.equal(Y.revealDue(m, ['sim-7']), null); // closed or answered on this phone
    assert.equal(Y.revealDue({ id: 'sim-7', r: 'yes' }, []), null);
    assert.equal(Y.revealDue(m, [], { call: true }), null);
    assert.equal(Y.revealDue(m, [], { busy: true }), null);
    assert.equal(Y.revealDue(null, []), null);
    for (const L of ['he', 'en']) for (const k of ['revealT', 'revealS', 'revealLater']) assert.ok(Y.TEXT[L][k], `${L}.${k}`);
  });
  test('a broken or foreign card is no card', () => {
    assert.equal(Y.cardOf('[mcard:!!!!]'), null);
    assert.equal(Y.cardOf(`[mcard:${b64({ age: 30 })}]`), null); // no name
    assert.deepEqual(Y.cardOf(`[mcard:${b64({ name: 'x', age: 300, chance: 150, evil: '<b>' })}]`), { name: 'x' });
  });
  test('the three card buttons: want to meet / not for me / tell me more, in both languages', () => {
    assert.equal(Y.TEXT.he.rYes, 'רוצה להכיר'); assert.equal(Y.TEXT.he.rMaybe, 'ספרי לי עוד');
    assert.equal(Y.TEXT.en.rYes, 'I want to meet'); assert.equal(Y.TEXT.en.rMaybe, 'Tell me more');
    for (const k of ['matches', 'matchesTitle', 'noMatches', 'chance', 'watch', 'invented', 'saidYes', 'saidNo', 'saidMaybe', 'fromYenta']) assert.ok(Y.TEXT.he[k] && Y.TEXT.en[k], k);
  });
}
// ---- the screen never sleeps during a call (Oren, #mait, 5 Dec 2026): the app asks for a screen wake lock when a call
// opens, asks again when it comes back to the front, and lets go when the call ends
test('the app holds a screen wake lock during a call', () => {
  const src = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.match(src, /navigator\.wakeLock\.request\('screen'\)/);
  assert.match(src, /function showCall\(on\) \{\n  keepAwake\(on\);/);
  assert.match(src, /visibilitychange', \(\) => \{ if \(pc && document\.visibilityState === 'visible'\) keepAwake\(true\)/);
  assert.match(src, /w\?\.release\(\)/);
});

// ---- Yenta's notebook (Oren, #mait, 6 Dec 2026)
test('notebook: the ask and its answer stay out of the talk, never make it wait, and the latest answer is read', async () => {
  const { talk: tk, NOTEBOOK, notebookOf, nbPill } = await import('../yenta/logic.mjs');
  const rows = [
    { id: 'm1', fromUid: 'u', text: 'שלום', createdAt: 1 },
    { id: 'a1', askerUid: 'u', questionId: 'm1', text: 'היי!', createdAt: 2 },
    { id: 'n1', fromUid: 'u', text: NOTEBOOK, createdAt: 3 },
    { id: 'n1a', askerUid: 'u', questionId: 'n1', text: '📓 2/6 · not-ready\n• מה אתה מחפש\n• איפה אתה גר', createdAt: 4 },
    { id: 'm2', fromUid: 'u', text: 'עוד משהו', createdAt: 5 },
    { id: 'n2', fromUid: 'u', text: NOTEBOOK, createdAt: 6 },
    { id: 'n2a', askerUid: 'u', questionId: 'n2', text: '📓 3/6 · not-ready\n• מה אתה מחפש', createdAt: 7 },
  ];
  const t = tk(rows, 'u');
  assert.deepEqual(t.items.map((x) => x.id), ['m1', 'a1', 'm2']);
  assert.equal(t.waiting, true, 'a notebook answer is not the answer to a real message');
  assert.equal(tk(rows.slice(0, 4), 'u').waiting, false, 'a notebook ask on its way never shows Yenta thinking');
  assert.equal(tk(rows.slice(0, 3), 'u').waiting, false);
  const nb = notebookOf(rows, 'u');
  assert.deepEqual({ ...nb }, { pages: 3, of: 6, ready: false, missing: ['מה אתה מחפש'], at: 7, q: 'n2' });
  assert.equal(nbPill(nb), '📓 3/6');
  assert.equal(notebookOf(rows, 'other'), null);
  assert.equal(nbPill(null), '📓 0/6');
  const full = notebookOf([{ id: 'x', askerUid: 'u', text: '📓 6/6 · ready\nהמחברת מלאה: אני יכולה לצאת לחפש לך. · My notebook is full.', createdAt: 9 }], 'u');
  assert.equal(full.ready, true); assert.deepEqual(full.missing, []);
  assert.equal(nbPill(full, 'he'), '📓 מוכנה'); assert.equal(nbPill(full, 'en'), '📓 ready');
});
test('notebook: asked once on open and after each newer answer of Yenta, never during a call, a wait or another ask', async () => {
  const { notebookDue, NB_GAP_MS } = await import('../yenta/logic.mjs');
  const items = [{ me: true, at: 1 }, { me: false, at: 2 }];
  const base = { loaded: true, items, now: 100000, lastAsk: 0 };
  assert.equal(notebookDue({ ...base, loaded: false }), false);
  assert.equal(notebookDue({ ...base }), true, 'on app open');
  assert.equal(notebookDue({ ...base, opened: true, nb: { at: 3 } }), false, 'nothing new');
  assert.equal(notebookDue({ ...base, opened: true, nb: { at: 1 } }), true, 'after a message or a call');
  assert.equal(notebookDue({ ...base, opened: true, nb: null }), true);
  assert.equal(notebookDue({ ...base, opened: true, items: [], nb: null }), false, 'an empty talk has nothing new');
  for (const k of ['asking', 'call', 'waiting']) assert.equal(notebookDue({ ...base, [k]: true }), false, k);
  assert.equal(notebookDue({ ...base, lastAsk: base.now - NB_GAP_MS + 1 }), false, 'spaced');
});

// ---- a friend recommends a friend (Oren, card in #mait, 6 Dec 2026) ----
test('recommend a friend: the button line and the choices are plumbing; the nominee mark is stripped and kept', async () => {
  assert.equal(Y.NOMINATE, '__nominate__');
  assert.equal(Y.nomLine('approve'), 'nom:approve'); assert.equal(Y.nomLine('fix'), 'nom:fix'); assert.equal(Y.nomLine('delete'), 'nom:delete'); assert.equal(Y.nomLine('x'), null);
  const at = (s) => ({ toMillis: () => Date.parse(s) });
  const rows = [
    { id: 'a', fromUid: 'U', text: Y.NOMINATE, createdAt: at('2026-12-06T01:00:00Z') },
    { id: 'b', askerUid: 'U', text: 'היי נועה! אורן המליץ/ה עלייך\n• מורה ליוגה (בטוח/ה)\nA friend recommended you. [nom:n0123456789abcdef]', createdAt: at('2026-12-06T01:00:05Z'), questionId: 'a' },
    { id: 'c', fromUid: 'U', text: 'nom:fix', createdAt: at('2026-12-06T01:00:09Z') },
  ];
  const { items } = Y.talk(rows, 'U');
  assert.deepEqual(items.map((x) => x.id), ['b'], 'the button line and the tap are never shown');
  assert.equal(items[0].nom, 'n0123456789abcdef');
  assert.ok(!items[0].text.includes('[nom:'));
  for (const l of ['he', 'en']) for (const k of ['friend', 'nApprove', 'nFix', 'nDelete']) assert.ok(Y.TEXT[l][k], `${l}.${k}`);
});

test('WhatsApp invite: the link token, the join step, the [wa:] message and the button road', () => {
  const tok = 'Ab_cd-EF0123456789abcd';
  assert.equal(Y.inviteToken(`?i=${tok}`), tok);
  assert.equal(Y.inviteToken('?i=short'), '');
  assert.equal(Y.joinWanted(`?lang=en&i=${tok}`), true);
  assert.equal(Y.joinDetail(`?i=${tok}`), `join:${tok}`);
  assert.equal(Y.joinDetail('?join=1'), 'join');
  const full = `חנוכה שמח אסתר! תנסי 😄\nhttps://oren-and-elad.github.io/pages/yenta/?i=${tok}`;
  const b64 = Buffer.from(full, 'utf8').toString('base64url');
  const rows = [
    { id: 'a', fromUid: 'u', text: Y.WA_START, createdAt: { seconds: 1 } },
    { id: 'b', askerUid: 'u', questionId: 'a', text: `חנוכה שמח אסתר! תנסי 😄\n\nלשלוח כמו שזה? [wa:${b64}]`, createdAt: { seconds: 2 } },
  ];
  const { items } = talk(rows, 'u');
  assert.deepEqual(items.map((x) => x.id), ['b'], 'the button line is never shown');
  assert.equal(items[0].wa, full);
  assert.ok(!items[0].text.includes('[wa:'));
  assert.ok(Y.waUrl(full).startsWith('https://wa.me/?text=%D7%97'));
  assert.ok(decodeURIComponent(Y.waUrl(full).split('text=')[1]).endsWith(`?i=${tok}`));
  assert.equal(Y.mayWaInvite('oren001@gmail.com'), true);
  assert.equal(Y.mayWaInvite('yenta-2@trial.cleopatra.global'), true);
  assert.equal(Y.mayWaInvite('someone@gmail.com'), true);
  assert.equal(Y.mayWaInvite(''), false);
  for (const l of ['he', 'en']) for (const k of ['wa', 'waGo', 'waNote', 'invited', 'linkBad']) assert.ok(Y.TEXT[l][k], `${l}.${k}`);
});

test('ask your own ChatGPT: the prompt asks 8 short lines and "not known" rather than a guess; the link carries it; the paste is never shown raw', () => {
  for (const lang of ['he', 'en']) {
    const p = Y.gptPrompt(lang);
    assert.equal((p.match(/^\d\. /gm) || []).length, 8);
    assert.match(p, lang === 'he' ? /לא ידוע/ : /not known/);
    assert.ok(Y.gptUrl(p).startsWith('https://chatgpt.com/?q='));
    assert.equal(decodeURIComponent(Y.gptUrl(p).slice('https://chatgpt.com/?q='.length)), p);
  }
  assert.equal(Y.gptLine('  short '), '');
  assert.equal(Y.gptLine('1. values: honesty and family'), 'chatgpt:1. values: honesty and family');
  assert.ok(Y.gptLine('x'.repeat(5000)).length <= Y.TEXT_MAX);
  const { items } = talk([{ id: 'a', fromUid: 'u', text: 'chatgpt:1. values: honesty and family', createdAt: 1 }, { id: 'b', askerUid: 'u', text: 'למדתי', questionId: 'a', createdAt: 2 }], 'u');
  assert.equal(items[0].text, Y.GPT_SHOWN); assert.equal(items[0].gpt, true);
  assert.equal(Y.gptOffer({ items }), false); // already pasted: the stage stops offering it
  assert.equal(Y.gptOffer({ items: [{ me: false, text: 'hi' }] }), true);
  assert.equal(Y.gptOffer({ items: [{ me: false, text: 'hi' }], consent: true }), false);
  assert.equal(Y.gptOffer({ items: [{ me: false, text: 'hi' }], call: true }), false);
  assert.equal(Y.gptOffer({ items: [] }), false); // before the opening
});

test('ask your own ChatGPT: once the raw paste is deleted, her answer\'s mark still stops the offer, and is never shown', () => {
  const { items } = talk([{ id: 'b', askerUid: 'u', text: 'למדתי ממנו.\nאיך זה מסתדר? [gpt:done]', questionId: 'a', createdAt: 2 }], 'u');
  assert.equal(items[0].text, 'למדתי ממנו.\nאיך זה מסתדר?');
  assert.equal(Y.gptOffer({ items }), false);
});

test('watercolor faces (Oren\'s card, 7 Dec 2026): only an invented card draws one, falls back to the initial, files are small jpgs', async () => {
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.match(app, /if \(c\.invented && \/\^\[a-z0-9\]\{2,40\}\$\/i\.test\(m\.id/);
  assert.match(app, /img\.onerror = \(\) => img\.remove\(\)/);
  const dir = new URL('../yenta/faces/', import.meta.url);
  const files = fs.readdirSync(dir);
  assert.ok(files.length > 0);
  for (const f of files) {
    assert.match(f, /^[a-z0-9]{2,40}\.jpg$/i);
    assert.ok(fs.statSync(new URL(f, dir)).size < 90 * 1024, `${f} is over 90 KB`);
  }
});

// ---- the voice-note interview (7 Dec 2026) ----
test('voice notes: the key ask and its answer are plumbing, never shown, never make the talk wait', () => {
  const rows = [
    { id: 'm1', text: 'שלום', fromUid: 'u', createdAt: 1 },
    { id: 'y1', text: 'היי', askerUid: 'u', questionId: 'm1', createdAt: 2 },
    { id: 'k1', text: Y.VN_KEY, fromUid: 'u', createdAt: 3 },
  ];
  let t = Y.talk(rows, 'u');
  assert.deepEqual(t.items.map((x) => x.id), ['m1', 'y1']);
  assert.equal(t.waiting, false, 'the key ask does not turn her face to "thinking"');
  rows.push({ id: 'y2', text: '[vn:ek_abcdefgh12345]', askerUid: 'u', questionId: 'k1', createdAt: 4 });
  t = Y.talk(rows, 'u');
  assert.deepEqual(t.items.map((x) => x.id), ['m1', 'y1']);
  assert.deepEqual(Y.vnAnswer(rows, 'u', 'k1'), { key: 'ek_abcdefgh12345' });
  assert.equal(Y.vnAnswer(rows, 'u', 'k9'), null);
  assert.equal(Y.vnAnswer(rows, 'u', ''), null);
  const cap = [...rows, { id: 'k2', text: Y.VN_KEY, fromUid: 'u', createdAt: 5 }, { id: 'y3', text: 'התקציב נגמר · Budget used up', askerUid: 'u', questionId: 'k2', createdAt: 6 }];
  assert.deepEqual(Y.vnAnswer(cap, 'u', 'k2'), { text: 'התקציב נגמר · Budget used up' });
  assert.equal(Y.talk(cap, 'u').items.pop().id, 'y3', 'a cap line is a real message, shown');
});

test('voice notes: her voice and the notebook mark are read and stripped; his note is recognised', () => {
  const rows = [
    { id: 'm1', text: '🎙️ 0:31 · 41, ואני פתוח בערך מ-33 עד 42', fromUid: 'u', createdAt: 1 },
    { id: 'y1', text: 'רשמתי.\nאיפה אתה גר?\n[nbq:where:1:2][vo:QUJDREVGR0hJSktMTU5PUA==]', askerUid: 'u', questionId: 'm1', createdAt: 2 },
  ];
  const { items } = Y.talk(rows, 'u');
  assert.deepEqual(items[0].vnote, { clock: '0:31', text: '41, ואני פתוח בערך מ-33 עד 42' });
  assert.equal(items[1].text, 'רשמתי.\nאיפה אתה גר?');
  assert.equal(items[1].vo, 'QUJDREVGR0hJSktMTU5PUA==');
  assert.deepEqual(items[1].nbq, { qid: 'where', page: 1, count: 2 });
  assert.ok(!/\[(vo|nbq|vn):/.test(Y.lastYenta(items)));
  assert.equal(Y.vnoteOf('🎙️ ראיון קולי · Voice interview'), null);
});

test('voice notes: the line, the clock, the transcript in commit order', () => {
  assert.equal(Y.clockOf(31), '0:31'); assert.equal(Y.clockOf(125.7), '2:05');
  assert.equal(Y.vnLine(31, '  שלום   לך '), '🎙️ 0:31 · שלום לך');
  assert.equal(Y.vnLine(400, 'x'), '🎙️ 3:00 · x');
  assert.equal(Y.vnLine(5, '   '), '');
  assert.equal(Y.vnLine(31, 'hi there', 'en'), '🎙️ 0:31 en · hi there'); // her reply speaks the screen's language (14 Dec 2026)
  assert.equal(Y.vnLine(31, 'שלום', 'xx'), '🎙️ 0:31 · שלום');
  assert.deepEqual(Y.vnoteOf('🎙️ 0:31 en · hi there'), { clock: '0:31', text: 'hi there' });
  assert.ok(Y.vnLine(10, 'א'.repeat(5000)).length <= Y.TEXT_MAX - 10);
  let st = Y.vnSegs0();
  for (const e of [
    { type: 'input_audio_buffer.committed', item_id: 'a' },
    { type: 'input_audio_buffer.committed', item_id: 'b' },
    { type: 'conversation.item.input_audio_transcription.completed', item_id: 'b', transcript: 'עולם' },
    { type: 'session.created' },
  ]) st = Y.vnSegs(st, e);
  assert.equal(st.open.size, 1);
  st = Y.vnSegs(st, { type: 'conversation.item.input_audio_transcription.completed', item_id: 'a', transcript: ' שלום ' });
  assert.equal(st.open.size, 0);
  assert.equal(Y.vnTranscript(st), 'שלום עולם');
  st = Y.vnSegs(st, { type: 'input_audio_buffer.committed', item_id: 'c' });
  st = Y.vnSegs(st, { type: 'conversation.item.input_audio_transcription.failed', item_id: 'c' });
  assert.equal(st.open.size, 0); assert.equal(Y.vnTranscript(st), 'שלום עולם');
  assert.equal(Y.vnTranscript(Y.vnSegs0()), '');
});

test('voice notes: the stage — question card, progress bar, dots, and screen 3 when today is done', () => {
  const now = Date.parse('2026-12-07T05:00:00Z');
  const it = (nbq, text = 'רשמתי.\nאיפה אתה גר?', at = now - 1000) => [{ id: 'm', me: true, text: 'x', at: at - 1 }, { id: 'y', me: false, text, nbq, at }];
  assert.equal(Y.vnStage([{ id: 'y', me: false, text: 'hi', at: now }], now), null);
  const a = Y.vnStage(it({ qid: 'where', page: 1, count: 2 }), now);
  assert.deepEqual([a.asking, a.question, a.said, a.done, a.count], [true, 'איפה אתה גר?', 'רשמתי.', false, 2]);
  assert.deepEqual(Y.vnDots(2, true), ['done', 'on', '']);
  assert.deepEqual(Y.vnDots(1, false), ['done', '', '']);
  assert.deepEqual(Y.vnDots(3, false), ['done', 'done', 'done']);
  assert.equal(Y.vnBarLine(a, 0), '📓 דף 1 מתוך 6: מי ואיפה');
  const d = Y.vnStage(it({ qid: '', page: 2, count: 3 }, 'כמעט סיימנו.'), now);
  assert.deepEqual([d.done, d.said, d.question], [true, 'כמעט סיימנו.', '']);
  assert.match(Y.vnBarLine(d, 5), /^📓 5 מתוך 6 דפים · סיימת/);
  const old = Y.vnStage(it({ qid: '', page: 2, count: 3 }, 'x', now - 3 * 86400e3), now);
  assert.deepEqual([old.done, old.count], [false, 0], 'yesterday\'s three do not close today');
  assert.equal(Y.vnStage(it({ qid: 'age', page: 1, count: 1 }, 'רק שאלה?'), now).question, 'רק שאלה?');
  assert.equal(Y.T === undefined, true);
  assert.equal(typeof Y.TEXT.he.vnToday, 'function'); assert.equal(Y.TEXT.he.vnToday(1), 'שאלה 1 היום');
  assert.equal(Y.SHORT_START, '📞 שיחה קצרה · Short call');
});

test('voice notes: the silent unlock sound and her voice as a playable source', () => {
  assert.match(Y.SILENT, /^data:audio\/wav;base64,UklGR/);
  assert.equal(Y.voSrc('QUJDREVGR0hJSktMTU5PUA=='), 'data:audio/mp4;base64,QUJDREVGR0hJSktMTU5PUA==');
  assert.equal(Y.voSrc('<script>'), '');
  assert.equal(Y.voSrc(''), '');
});

test('voice notes: their consent line opens no live mic; the interview\'s still does', () => {
  const vnLine = 'לפני שמתחילים, חשוב לי שתדע/י: ההודעות הקוליות שלך מתומללות אצל OpenAI. מסכים/ה? (כן / לא)\nBefore we start (voice notes are transcribed by OpenAI): Agree? (yes / no)';
  const ivLine = 'לפני שמתחילים, חשוב לי שתדע/י: הראיון הקולי הוא שיחה חיה. מסכים/ה? (כן / לא)\nBefore we start: Agree? (yes / no)';
  assert.equal(Y.vnConsent([{ id: 'a', me: false, text: vnLine }]), true);
  assert.equal(Y.vnConsent([{ id: 'a', me: false, text: ivLine }]), false);
  assert.equal(Y.vnConsent([{ id: 'a', me: false, text: vnLine }, { id: 'b', me: true, text: 'כן' }]), false);
  assert.equal(Y.vnConsent([]), false);
});

test('voice notes: his last note on the stage is cut at a word', () => {
  assert.equal(Y.vnmeText({ clock: '0:08', text: 'אני גר בבונדי' }), '🎙️ 0:08 · אני גר בבונדי');
  const long = Y.vnmeText({ clock: '1:02', text: 'מילה '.repeat(60) }, 90);
  assert.ok(long.endsWith('מילה…') && long.length <= 90 + 12, long);
  assert.equal(Y.vnmeText(null), ''); assert.equal(Y.vnmeText({ clock: '0:01', text: ' ' }), '');
});

// ---- trust fixes (Oren, #mait, 8 Dec 2026; retro 2026-12-08-wapvah7k) ----
test('redialOk: a dropped call that had started rings again, at most twice in 3 minutes; a person\'s end never', () => {
  const now = 1_000_000;
  assert.equal(Y.redialOk({ startedAt: now - 15_000, redials: [], now }), true); // the 6 Dec 07:46 drop after 15 s
  assert.equal(Y.redialOk({ startedAt: now - 15_000, redials: [now - 60_000], now }), true);
  assert.equal(Y.redialOk({ startedAt: now - 15_000, redials: [now - 60_000, now - 30_000], now }), false); // a dead network: no loop
  assert.equal(Y.redialOk({ startedAt: now - 15_000, redials: [now - 400_000, now - 300_000], now }), true); // old redials expire
  assert.equal(Y.redialOk({ startedAt: now - 2_000, now }), false); // never really started
  assert.equal(Y.redialOk({ startedAt: 0, now }), false);
  assert.equal(Y.redialOk({ byUser: true, startedAt: now - 15_000, now }), false);
  assert.ok(Y.DROP_GRACE_MS >= 5000 && Y.DROP_GRACE_MS <= 15000);
});
test('micLevel: still in a quiet room, grows with a voice, never past 1', () => {
  assert.equal(Y.micLevel(0), 0); assert.equal(Y.micLevel(3), 0); assert.equal(Y.micLevel(undefined), 0);
  assert.ok(Y.micLevel(14) > 0.3 && Y.micLevel(14) < 0.7);
  assert.equal(Y.micLevel(128), 1);
});
test('the notebook says in one line what its number means, in both languages', () => {
  for (const l of ['he', 'en']) assert.ok(Y.TEXT[l].nbMeans.includes('6') && Y.TEXT[l].nbMeans.length < 120, l);
  for (const l of ['he', 'en']) assert.ok(Y.TEXT[l].redial && Y.TEXT[l].hears, l);
});
const APP_JS = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
const PAGE_HTML = fs.readFileSync(new URL('../yenta/index.html', import.meta.url), 'utf8');
test('the page: a disconnect gets a grace before it ends, a drop redials, the mic dot is fed, the pill explains itself', () => {
  assert.ok(!/\['failed', 'closed', 'disconnected'\]\.includes\(pc\.connectionState\)\) hangUp\(true\)/.test(APP_JS)); // the old instant hang-up
  assert.ok(/setTimeout\(\(\) => dropped\(p, 'disconnected'\), DROP_GRACE_MS\)/.test(APP_JS));
  assert.ok(/redialOk\(\{ startedAt: p\.upAt/.test(APP_JS) && /liveCall\(callLine\)/.test(APP_JS));
  assert.ok(/hearMe\(mic\)/.test(APP_JS) && /id="miclvl"/.test(PAGE_HTML));
  assert.ok(/b\.title = T\.nbMeans/.test(APP_JS) && /id="nbmeans"/.test(PAGE_HTML));
});

// ---- the short form first (Oren's card, #mait, 8 Dec 2026; form-first.md v2) ----
test('form: ?form=1, a tester with nothing saved, never after it is closed', () => {
  assert.equal(Y.formWanted('?form=1'), true);
  assert.equal(Y.formWanted('?lang=en&form=1'), true);
  assert.equal(Y.formWanted('?form=10'), false);
  assert.equal(Y.formWanted(''), false);
  assert.equal(Y.formShow({ url: true }), true);
  assert.equal(Y.formShow({ tester: true, saved: null }), false, 'chat first: a tester talks too');
  assert.equal(Y.formShow({ tester: true, saved: { name: 'x' } }), false);
  assert.equal(Y.formShow({ tester: false }), false, 'nobody before the Mac says consent (8 Dec: everyone after it)');
  assert.equal(Y.formShow({ url: true, dismissed: true }), false);
});

test('form: the ask, the save and the answers are plumbing — never shown, never make the talk wait', () => {
  assert.equal(Y.plumbing({ me: true, text: Y.FORM_ASK }), true);
  assert.equal(Y.plumbing({ me: true, text: 'form:{"adult":true}' }), true);
  assert.equal(Y.plumbing({ me: false, text: '📝 ✓' }), true);
  assert.equal(Y.plumbing({ me: false, text: '📝 {"tester":true,"saved":null,"guess":{}}' }), true);
  assert.equal(Y.plumbing({ me: false, text: '📝 a note about you' }), false, 'a real line with the emoji stays');
  const rows = [
    { id: 'q1', text: 'hi', fromUid: 'u1', createdAt: 1 }, { id: 'a1', text: 'hello', askerUid: 'u1', questionId: 'q1', createdAt: 2 },
    { id: 'f1', text: Y.FORM_ASK, fromUid: 'u1', createdAt: 3 },
  ];
  const t = Y.talk(rows, 'u1');
  assert.equal(t.waiting, false);
  assert.equal(t.items.length, 2);
});

test('form: the Mac\'s answer is read for this person only, newest wins; a save answer by its id', () => {
  const rows = [
    { id: 'b1', text: '📝 {"tester":false,"saved":null,"guess":{}}', askerUid: 'u1', questionId: 'f0', createdAt: 1 },
    { id: 'b2', text: '📝 {"tester":true,"saved":null,"guess":{"name":"Dana","age":34}}', askerUid: 'u1', questionId: 'f1', createdAt: 2 },
    { id: 'b3', text: '📝 {"tester":true}', askerUid: 'u2', createdAt: 3 },
    { id: 'b4', text: '📝 ✓', askerUid: 'u1', questionId: 's1', createdAt: 4 },
  ];
  const a = Y.formAnswerOf(rows, 'u1');
  assert.equal(a.tester, true); assert.equal(a.guess.name, 'Dana'); assert.equal(a.q, 'f1');
  assert.equal(Y.formAnswerOf(rows, 'u3'), null);
  assert.equal(Y.formSaved(rows, 'u1', 's1'), 'ok');
  assert.equal(Y.formSaved(rows, 'u1', 's2'), '');
  assert.equal(Y.formSaved([{ text: '📝 ✗', askerUid: 'u1', questionId: 's2' }], 'u1', 's2'), 'bad');
});

test('form: a guess starts the answers marked "Yenta thinks"; a saved form wins and is not marked; bad values dropped', () => {
  const g = Y.formStart({ guess: { name: 'Dana', age: 34, ageMin: 29, ageMax: 39, area: 'mars', smoking: 'no' } });
  assert.deepEqual(g.a, { name: 'Dana', age: 34, ageMin: 29, ageMax: 39, smoking: 'no' });
  assert.deepEqual(g.guessed.sort(), ['age', 'ageMax', 'ageMin', 'name', 'smoking']);
  const s = Y.formStart({ saved: { adult: true, name: 'Dana', area: 'east' }, guess: { name: 'Other' } });
  assert.deepEqual(s.a, { adult: true, name: 'Dana', area: 'east' });
  assert.deepEqual(s.guessed, []);
  assert.equal(Y.formStart({ guess: { age: 12 } }).a.age, undefined);
});

test('form: each screen goes on only with its answer; skippable ones always; the range defaults to ±5 within 18-99', () => {
  assert.equal(Y.FORM_SCREENS.length, 15);
  assert.equal(Y.formOk('name', { name: 'Dana' }), true, '18+ now follows from the age (Oren, 9 Dec 2026)');
  assert.equal(Y.formOk('name', { name: ' ', adult: true }), false);
  assert.equal(Y.formOk('name', { name: 'Dana', adult: true }), true);
  assert.equal(Y.formOk('age', { age: 20 }), false, 'Yenta is 21+ (Oren, 9 Dec 2026)');
  assert.equal(Y.formOk('age', { age: 21 }), true);
  assert.equal(Y.formOk('who', { gender: 'self', seeking: 'men' }), false);
  assert.equal(Y.formOk('who', { gender: 'self', genderSelf: 'nb', seeking: 'men' }), true);
  assert.equal(Y.formOk('range', { ageMin: 40, ageMax: 30 }), false);
  assert.equal(Y.formOk('area', {}), false);
  for (const id of ['smoking', 'photo', 'hide', 'oneThing']) assert.equal(Y.formOk(id, {}), true, id);
  assert.deepEqual(Y.formRange(23), { ageMin: 21, ageMax: 28 });
  assert.deepEqual(Y.formRange(97), { ageMin: 92, ageMax: 99 });
});

test('form: the save line holds the known keys only, capped, never a photo; genderSelf only for "self"', () => {
  const l = Y.formLine({ adult: true, name: 'Dana', gender: 'woman', genderSelf: 'x', photo: 'blob:abc', hide: 'z'.repeat(900), age: 34 });
  assert.ok(l.startsWith(Y.FORM_PREFIX));
  const o = JSON.parse(l.slice(Y.FORM_PREFIX.length));
  assert.equal(o.photo, undefined); assert.equal(o.genderSelf, undefined); assert.equal(o.hide.length, 500); assert.equal(o.age, 34);
  assert.ok(l.length <= Y.TEXT_MAX);
});

test('form: her lines in the person\'s gender; the partner question follows who they look for; every choice has words', () => {
  assert.equal(Y.gf({ m: 'אתה', f: 'את', n: 'את/ה' }, 'man'), 'אתה');
  assert.equal(Y.gf({ m: 'אתה', f: 'את', n: 'את/ה' }, 'woman'), 'את');
  assert.equal(Y.gf({ m: 'אתה', f: 'את', n: 'את/ה' }, undefined), 'את/ה');
  assert.equal(Y.gf('plain', 'man'), 'plain');
  assert.equal(Y.partnerOf('women'), 'f');
  for (const lang of ['he', 'en']) for (const [k, list] of Object.entries(Y.FORM_CHOICES)) {
    if (k === 'gender' || k === 'seeking') { for (const v of list) assert.ok(Y.FORM_TEXT[lang].who[k][v], `${lang} ${k} ${v}`); continue; }
    for (const v of list) assert.notEqual(Y.formOptLabel(lang, k, v, 'woman'), v === '1' || v === '2' ? '' : v, `${lang} ${k} ${v}`);
  }
  assert.equal(Y.formOptLabel('he', 'status', 'single', 'woman'), 'רווקה');
});

test('form: the page holds the interview and the permissions step while the form is open; photos never leave the phone', () => {
  assert.match(APP_JS, /if \(!fm\.open && !opened && !waiting && opensInInterview\(/);
  assert.match(APP_JS, /if \(!fm\.open && !gate\.passed && !gate\.busy/);
  assert.match(APP_JS, /if \(!fm\.asked && \(FORM_URL \|\| items\.length \|\| opened\)\)/, 'a first visit asks only after its opening line went (8 Dec: the form for everyone)');
  assert.doesNotMatch(APP_JS.slice(APP_JS.indexOf('the short form first')), /uploadBytes|storage|fetch\(/);
  assert.match(APP_JS, /sc\.key === 'partnerJewish' \? t\.say\[partnerOf\(fm\.a\.seeking\)\]/, 'a woman looking for men is asked about him');
  assert.match(PAGE_HTML, /<section id="form" hidden/);
  assert.match(PAGE_HTML, /body\.formon header button:not\(#out\)/);
});

test('form v3: the partner screen also asks "open to an Israeli / a non-Israeli Jewish partner", smoking still its own screen', async () => {
  const L = await import('../yenta/logic.mjs');
  const ids = L.FORM_SCREENS.map((s) => s.id);
  assert.ok(ids.includes('smoking') && ids.indexOf('smoking') === ids.indexOf('partnerJewish') + 1);
  const base = { partnerJewish: 'yes' };
  assert.equal(L.formOk('partnerJewish', base), false);
  assert.equal(L.formOk('partnerJewish', { ...base, israeli: 'both' }), true);
  assert.equal(L.formOptLabel('he', 'israeli', 'israeli', L.partnerGender('women')), 'ישראלית');
  assert.equal(L.formOptLabel('en', 'israeli', 'jewish', ''), 'A non-Israeli Jewish partner');
  assert.match(L.formLine({ adult: true, israeli: 'both', lang: 'en' }), /"israeli":"both".*"lang":"en"/);
  assert.equal(L.langSearch('?form=1', 'en'), '?form=1&lang=en');
  assert.equal(L.langSearch('?form=1&lang=en', 'he'), '?form=1&lang=he');
});

// ---- the short form for everyone, and matching reads it (Oren's card, #mait, 8 Dec 2026)
test('form for everyone: a new person after the consent, until saved; a person Yenta knew, once; nobody before consent', () => {
  assert.equal(Y.formShow({ consent: true, saved: null }), false, 'chat first (12 Dec 2026): the consent opens the talk, not the form');
  assert.equal(Y.formShow({ consent: false, saved: null }), false, 'never before the consent line is answered');
  assert.equal(Y.formShow({ consent: true, saved: { name: 'x' } }), false, 'a saved form never opens by itself');
  assert.equal(Y.formShow({ consent: true, existing: true, seen: false }), false, 'chat first: never by itself');
  assert.equal(Y.formShow({ consent: true, existing: true, seen: true }), false, 'a person she knew: only once');
  assert.equal(Y.formShow({ consent: true, dismissed: true }), false);
  const rows = [{ id: 'a', askerUid: 'u', text: '📝 {"tester":false,"saved":null,"guess":{"name":"Dana"},"consent":true,"existing":true}', createdAt: 5 }];
  const got = Y.formAnswerOf(rows, 'u');
  assert.equal(got.consent, true); assert.equal(got.existing, true); assert.equal(got.guess.name, 'Dana');
  assert.equal(Y.formNext(got), true, 'no saved form: the consent yes opens the form, not the mic');
  assert.equal(Y.formNext({ saved: { name: 'x' } }), false); assert.equal(Y.formNext(null), false);
});
test('form facts on the notebook screen: the answers in the page language, no free text, edit reopens the form', () => {
  const saved = { name: 'Dana', age: 30, gender: 'woman', seeking: 'men', ageMin: 28, ageMax: 38, area: 'east', kids: '0', wantKids: 'yes', jewish: 'secular', partnerJewish: 'yes', israeli: 'both', hide: 'Avi', oneThing: 'secret' };
  const he = Y.formFacts(saved, 'he'); const en = Y.formFacts(saved, 'en');
  assert.ok(he.includes('גיל: 30') && he.includes('טווח גילים: 28-38') && he.includes('מחפשת: גברים') && he.includes('פתוחה ל: שניהם'), he.join('|'));
  assert.ok(en.includes('Age: 30') && en.includes('Open to: Both'), en.join('|'));
  assert.ok(!he.join(' ').includes('Avi') && !he.join(' ').includes('secret'), 'the private list and the free text never show');
  assert.deepEqual(Y.formFacts(null), []);
  assert.match(PAGE_HTML, /id="nbfacts"/); assert.match(PAGE_HTML, /id="nbedit"/);
  assert.match(APP_JS, /formFacts\(saved, LANG\)/); assert.match(APP_JS, /\$\('nbedit'\)\.onclick = [^\n]*openForm\(\)/);
});
test('form first in the app: the ask goes on a first visit too, the consent yes opens no mic before the form, the photo skip sits under the photos', () => {
  assert.match(APP_JS, /if \(!fm\.asked && \(FORM_URL \|\| items\.length \|\| opened\)\)/);
  assert.match(APP_JS, /if \(yes && !forVn && !formNext\(fm\.got\)\) await openMic\(\)/);
  assert.match(APP_JS, /consent: !!fm\.got\?\.consent, existing: !!fm\.got\?\.existing, seen: formSeen\(\)/);
  assert.match(APP_JS, /b\.append\(ph, none, add, file/, '"no photo for now" right under the photos, above the rules');
});

test('yenta: a save the Mac confirmed becomes the saved form at once, so the notebook lists its facts and the edit button', () => {
  const app = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  const end = app.slice(app.indexOf('function drawEndState()'));
  assert.match(end.slice(0, 600), /s === 'ok' && fm\.savedFor !== fm\.saveId\) \{ fm\.savedFor = fm\.saveId; fm\.got = \{ \.\.\.\(fm\.got \|\| \{\}\), saved: \{ \.\.\.fm\.a \} \}/);
});

test('form v3.1 (Oren 9 Dec): the name screen needs only a name; 18+ follows from the age; the gender is guessed from the name', async () => {
  const L = await import('../yenta/logic.mjs');
  assert.equal(L.formOk('name', { name: 'אורן' }), true);
  assert.equal(L.formOk('name', { name: '  ' }), false);
  assert.equal(L.genderOfName('אורן'), 'man');
  assert.equal(L.genderOfName('נוגה'), 'woman');
  assert.equal(L.genderOfName('Sarah'), 'woman');
  assert.equal(L.genderOfName('Oren'), 'man');
  assert.equal(L.genderOfName('שי'), '');
  assert.equal(L.guessSeeking('man'), 'women');
  assert.equal(L.guessSeeking('woman'), 'men');
  assert.equal(L.guessSeeking(''), '');
});

test('app.js: every function it calls from logic.mjs is imported (a missing import broke the gender guess, 9 Dec 2026)', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  const L = await import('../yenta/logic.mjs');
  const imported = new Set(src.match(/import \{([^}]*)\} from '\.\/logic\.mjs'/)[1].split(',').map((s) => s.trim()));
  const missing = Object.keys(L).filter((k) => typeof L[k] === 'function' && !imported.has(k) && new RegExp(`(?<![\\w.])${k}\\(`).test(src) && !new RegExp(`(function|const|let) ${k}\\b`).test(src));
  assert.deepEqual(missing, []);
});

test('props: every form screen and the end has its own drawing in Yenta\'s style (Oren, 9 Dec 2026)', async () => {
  const { PROPS, propSvg } = await import('../yenta/props.mjs');
  const Y2 = await import('../yenta/logic.mjs');
  for (const id of [...Y2.FORM_SCREENS.map((s) => s.id), 'end']) {
    assert.ok(PROPS[id], `a drawing for ${id}`);
    assert.match(propSvg(id), /^<svg viewBox="0 0 80 80" class="prop" aria-hidden="true">.*<\/svg>$/s);
  }
  assert.equal(propSvg('nope'), '');
  assert.equal(new Set(Object.values(PROPS)).size, Object.keys(PROPS).length, 'no two screens share a drawing');
  const src = (await import('node:fs')).readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.match(src, /propSvg\(end \? 'end' : sc\.id\)/, 'the form draws it');
});

test('push: an open app clears Yenta\'s stale notifications from the tray (Oren, 9 Dec 2026)', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.match(src, /getNotifications\?\.\(\)\) \|\| \[\]\) n\.close\(\)/, 'every open notification is closed');
  assert.match(src, /\nclearTray\(\);\n/, 'on open');
  assert.match(src, /visibilityState === 'visible'\) clearTray\(\)/, 'and on every return to the app');
});

// the colour picker (Oren + Eran, 12 Dec 2026): lime is the default, and every swatch has its palette
test('themes: lime is the default; every picker swatch has a palette and a theme colour', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../yenta/index.html', import.meta.url), 'utf8');
  assert.match(html, /if\(!T\[t\]\)t='lime'/);
  const swatches = [...html.matchAll(/data-th="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(swatches, ['lime', 'cobalt', 'riso', 'kesher', 'classic']);
  for (const t of swatches.filter((x) => x !== 'classic')) assert.match(html, new RegExp(`html\\[data-theme="${t}"\\]\\s*\\{ --cream:`));
  for (const t of swatches) assert.match(html, new RegExp(`${t}:'#[0-9A-F]{6}'`));
});

test('the notebook pill shows the information-map score when the Mac sends one; an older line still reads as pages', async () => {
  const L = await import('../yenta/logic.mjs');
  const row = (text) => [{ askerUid: 'u', text, createdAt: 1 }];
  const s = L.notebookOf(row('📓 2/6 · not-ready · score 42\n• x'), 'u');
  assert.equal(s.score, 42); assert.equal(s.pages, 2); assert.deepEqual(s.missing, ['x']);
  assert.equal(L.nbPill(s), '📓 42/100'); assert.equal(L.nbFill(s), 42);
  const old = L.notebookOf(row('📓 3/6 · not-ready\n• y'), 'u');
  assert.equal(old.score, undefined); assert.equal(L.nbPill(old), '📓 3/6'); assert.equal(L.nbFill(old), 50);
});

test('the written talk stays at its newest line unless he scrolled up to read (Oren, #mait, 14 Dec 2026)', async () => {
  const { atEnd } = await import('../yenta/logic.mjs');
  assert.equal(atEnd({ scrollHeight: 2000, scrollTop: 1400, clientHeight: 600 }), true);
  assert.equal(atEnd({ scrollHeight: 2000, scrollTop: 1370, clientHeight: 600 }), true); // a finger's slack
  assert.equal(atEnd({ scrollHeight: 2000, scrollTop: 900, clientHeight: 600 }), false); // reading higher up: left there
  assert.equal(atEnd({ scrollHeight: 500, scrollTop: 0, clientHeight: 600 }), true); // all of it fits
  const app = (await import('node:fs')).readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.match(app, /new ResizeObserver\(keepEnd\)/); assert.match(app, /visualViewport\?\.addEventListener\('resize', keepEnd\)/);
});

test('the chat screen (Oren, #mait, 14 Dec 2026): a quiet header with a ⋯ menu, her name above her bubbles, a framed panel on a wide screen', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../yenta/index.html', import.meta.url), 'utf8');
  const app = await readFile(new URL('../yenta/app.js', import.meta.url), 'utf8');
  const header = html.match(/<header>([\s\S]*?)<\/header>/)[1];
  const menu = header.match(/<div id="more"[^>]*>([\s\S]*?)<\/div>/)[1];
  // the header row itself carries only the name, the notebook, the matches and the ⋯ button
  const row = header.replace(/<div id="more"[\s\S]*?<\/div>/, '');
  assert.deepEqual([...row.matchAll(/<button id="(\w+)"/g)].map((m) => m[1]), ['nbbtn', 'matchbtn', 'morebtn']);
  for (const id of ['aboutbtn', 'fb', 'langbtn', 'themebtn', 'gear', 'out']) assert.match(menu, new RegExp(`id="${id}"`), id);
  assert.match(html, /body\.formon header button:not\(#out\):not\(#morebtn\)/); // the form still leaves a way to sign out
  assert.match(html, /@media \(min-width: 760px\)[\s\S]*body \{ max-width: 760px;[^}]*border-radius/);
  assert.match(app, /w\.className = 'who'; w\.textContent = T\.brand/);
  for (const l of ['he', 'en']) { assert.ok(Y.TEXT[l].colours && Y.TEXT[l].settingsBtn, l); }
});

test('text first (Eran\'s list; Oren\'s card, 15 Dec 2026): the written talk is home, voice is a remembered choice, the face gives way to the header mark', async () => {
  const fs = await import('node:fs');
  const app = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../yenta/index.html', import.meta.url), 'utf8');
  assert.match(app, /if \(!voiceChosen\(\)\) writing\(true\);/, 'the app opens in the written talk unless voice was chosen');
  assert.doesNotMatch(app, /\$\('tovoice'\)\.onclick = \(\) => \{ modeSet\('voice'\);/, 'the mic in the box records in the box and keeps the written talk (Oren\'s card "א", 15 Dec 2026)');
  assert.match(app, /\$\('kbd'\)\.onclick = \(\) => \{ modeSet\('text'\);/, '"write" remembers text');
  assert.match(html, /#app\.writing #face \{ display: none; \}/, 'no drawn face over the written talk');
  assert.doesNotMatch(html, /#app\.writing #dock, /, 'the dock stays: invite, date and friend remain reachable while writing');
  assert.match(html, /#app\.writing #mic, #app\.writing #miclbl, #app\.writing #kbd/, 'only the voice parts of the dock hide while writing');
});

test('text first, permissions (15 Dec 2026): no microphone step on arrival; the mic step comes when he turns to voice', async () => {
  assert.equal(nextPerm({ mic: 'prompt', notif: 'default', needMic: false }), 'notif');
  assert.equal(nextPerm({ mic: 'denied', notif: 'granted', subscribed: true, needMic: false }), 'ok');
  assert.equal(nextPerm({ ios: true, standalone: false, needMic: false }), 'install');
  assert.equal(nextPerm({ mic: 'prompt' }), 'mic', 'voice still asks for the mic');
  assert.deepEqual(steps({ needMic: false }), ['notif']);
  assert.deepEqual(steps({ ios: true, needMic: false }), ['install', 'notif']);
  assert.deepEqual(steps({ ios: true }), ['install', 'mic', 'notif']);
  const app = (await import('node:fs')).readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.match(app, /runGate\(null, voiceChosen\(\)\)/, 'arrival asks for the mic only when voice was chosen');
  assert.match(app, /if \(!gate\.passed \|\| !gate\.mic\) \{ runGate\(\(\) => \$\('mic'\)\.onclick\(\), true\)/, 'the mic tap asks for the mic');
  assert.doesNotMatch(app, /runGate\(gate\.then\)/, 'a re-check keeps whether the mic was wanted');
});

test('one tap (Oren, 15 Dec 2026): the mic in the chat box starts recording at once, in the box ("א", the screen stays)', async () => {
  const app = (await import('node:fs')).readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  const html = (await import('node:fs')).readFileSync(new URL('../yenta/index.html', import.meta.url), 'utf8');
  const tap = app.match(/\$\('tovoice'\)\.onclick = \(\) => \{[\s\S]*?\n\};/)[0];
  assert.match(tap, /vnStart\(\)/, 'the tap records');
  assert.doesNotMatch(tap, /writing\(false\)|modeSet\('voice'\)/, 'the written talk stays on screen');
  assert.match(app, /\$\('recsend'\)\.onclick = \(\) => vnStop\(\)/, '➤ sends');
  assert.match(app, /\$\('reccancel'\)\.onclick = \(\) => vnCancel\(\)/, '✕ drops it');
  assert.match(html, /<form id="ask"[^>]*>[\s\S]*id="recbox"[\s\S]*<\/form>/, 'the bar lives inside the box');
  assert.match(html, /form#ask\.rec textarea, form#ask\.rec #go, form#ask\.rec #tovoice \{ display: none; \}/);
});

test('a voice note never hangs on "connecting" (Oren, 15 Dec 2026): every wait before recording is bounded', async () => {
  const app = (await import('node:fs')).readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.match(app, /waitFor\(\(\) => vnAnswer\([^)]*\), 30000\)/, 'the Mac\'s key: 30 s');
  assert.equal((app.match(/realtime\/calls', \{ method: 'POST', body: offer\.sdp, signal: AbortSignal\.timeout\(15000\)/g) || []).length, 2, 'both voice lines: 15 s');
  assert.equal((app.match(/realtime\/calls', \{ method: 'POST', body: offer\.sdp, headers/g) || []).length, 0, 'no unbounded voice line');
});

test('voClaim: one reply is played by one open page only (two tabs used to play it twice)', async () => {
  const { voClaim } = await import('../yenta/logic.mjs');
  const a = voClaim(null, 'm1');
  assert.equal(a.ok, true);
  const b = voClaim(a.next, 'm1'); // the second tab, same reply
  assert.equal(b.ok, false);
  assert.equal(voClaim(b.next, 'm2').ok, true);
  assert.equal(voClaim('not json', 'm3').ok, true);
  assert.equal(voClaim(null, '').ok, false);
  let s = null; for (let i = 0; i < 40; i++) s = voClaim(s, `k${i}`).next;
  assert.equal(JSON.parse(s).length, 30);
});

// the voice note records from the tap (Oren's card, #mait, 15 Dec 2026): the holding line keeps every sample until 'go',
// then sends them oldest first with no gap, and says 'drained' once after 'stop' when the last held sample went out
test('the voice note holds what he said while the line connects, then sends it all in order', () => {
  let Proc; const said = [];
  class AudioWorkletProcessor { constructor() { this.port = { postMessage: (m) => said.push(m), onmessage: null }; } }
  new Function('AudioWorkletProcessor', 'registerProcessor', Y.VN_FIFO_SRC)(AudioWorkletProcessor, (name, C) => { assert.equal(name, Y.VN_FIFO); Proc = C; });
  const f = new Proc();
  const frame = (v) => [[Float32Array.from({ length: 4 }, (_, i) => v + i)]];
  const out = () => [[new Float32Array(4)]];
  const sent = [];
  const tick = (input) => { const o = out(); assert.equal(f.process(input, o), true); sent.push(...o[0][0]); };
  tick(frame(0)); tick(frame(10)); // before the line: silence out, both frames held
  assert.deepEqual(sent, [0, 0, 0, 0, 0, 0, 0, 0]); sent.length = 0;
  f.port.onmessage({ data: 'go' });
  tick(frame(20)); tick(frame(30));
  assert.deepEqual(sent, [0, 1, 2, 3, 10, 11, 12, 13]); sent.length = 0; // oldest first, nothing lost
  f.port.onmessage({ data: 'stop' });
  tick(frame(99)); // the mic is closed: not kept
  assert.deepEqual(said, []);
  tick([[]]);
  assert.deepEqual(sent, [20, 21, 22, 23, 30, 31, 32, 33]);
  assert.deepEqual(said, ['drained']);
  tick([[]]); assert.deepEqual(said, ['drained']); // once
});

// the voice note in the written talk's box (Oren's card, #mait, 15 Dec 2026, "א. inside the box, like WhatsApp")
test('boxRec: the box is a recording bar from the tap until the note is sent; ➤ works only while recording', () => {
  assert.deepEqual(Y.boxRec('idle'), { on: false, rec: false, sending: false });
  assert.deepEqual(Y.boxRec(undefined), { on: false, rec: false, sending: false });
  for (const s of ['key', 'conn']) assert.deepEqual(Y.boxRec(s), { on: true, rec: false, sending: false });
  assert.deepEqual(Y.boxRec('rec'), { on: true, rec: true, sending: false });
  assert.deepEqual(Y.boxRec('stop'), { on: true, rec: false, sending: true });
  for (const l of ['he', 'en']) for (const k of ['recHint', 'recSending', 'recSend', 'recCancel']) assert.ok(Y.TEXT[l][k], `${l}.${k}`);
});
test('waveNext: the newest level joins at the end, the oldest falls off, levels stay 0..1', () => {
  assert.deepEqual(Y.waveNext([], 0.5), [0.5]);
  assert.deepEqual(Y.waveNext([0.1, 0.2], 7, 2), [0.2, 1]);
  assert.deepEqual(Y.waveNext(null, -1), [0]);
  let w = []; for (let i = 0; i < 40; i++) w = Y.waveNext(w, i / 40);
  assert.equal(w.length, Y.WAVE_BARS); assert.equal(w[w.length - 1], 39 / 40);
});

test('the start line the page sends by itself is never drawn as if the person typed it (Johnny, English, 15 Dec 2026)', () => {
  const app = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.match(app, /if \(x\.me && \(x\.text === INTERVIEW_START \|\| x\.text === SHORT_START\)\) continue;/);
});

// ---- one next step on every screen (Eran, 16 Dec 2026: "messy, I get stuck, I don't know what to do next") ----
test('nextStep: one line at most, the first that holds wins, and nothing where the screen has its own step', () => {
  const now = Date.parse('2026-12-16T02:00:00Z'); const t = (min) => now - min * 60e3;
  const y = (id, text, min, more = {}) => ({ id, me: false, text, at: t(min), ...more });
  const m = (id, text, min) => ({ id, me: true, text, at: t(min) });
  const long = [m('m1', 'a', 60), y('y1', 'q', 59), m('m2', 'b', 58), y('y2', 'q', 57), m('m3', 'c', 56), y('y3', 'q', 55)];
  const ids = (a) => Y.nextStep({ now, ...a })?.id ?? null;
  // a new talk: answer her here; after a few lines of their own the line rests
  assert.equal(ids({ items: [m('s', Y.INTERVIEW_START, 3), y('y', 'Hi, what is your name?', 2)] }), 'first');
  assert.equal(ids({ items: long }), null);
  assert.equal(ids({ items: [] }), null);
  // offline beats everything and shows in both modes; the rest belongs to the written talk only
  assert.equal(ids({ items: long, online: false, busy: true, mode: 'voice' }), 'offline');
  for (const quiet of [{ busy: true }, { waiting: true }, { mode: 'voice' }]) assert.equal(ids({ items: long, nbReady: true, stage: { done: true }, ...quiet }), null, JSON.stringify(quiet));
  // today's three done: tomorrow, or the short call (one action)
  assert.deepEqual(Y.nextStep({ now, items: long, stage: { done: true } }), { id: 'done', say: 'stepDone', go: 'stepDoneGo', act: 'call' });
  assert.equal(ids({ items: long, stage: { done: false } }), null);
  // a full notebook: one tap asks her to search, and it comes before "done for today"
  assert.deepEqual(Y.nextStep({ now, items: long, nbReady: true, stage: { done: true } }), { id: 'find', say: 'stepFind', go: 'stepFindGo', act: 'find' });
  // the person asked her to search: what happens now, no second button; ten minutes later the ask is offered again
  for (const l of ['he', 'en']) assert.equal(ids({ items: [...long, m('f', Y.FIND_LINE[l], 2), y('y4', 'יוצאת לאולם', 1)], nbReady: true }), 'hall', l);
  assert.equal(Y.nextStep({ now, items: [...long, m('f', 'תמצאי לי', 2)] }).go, '');
  assert.equal(ids({ items: [...long, m('f', 'find me someone', 11)], nbReady: true }), 'find');
  // an open proposal: answer it (before anything else in the talk); answered: keep talking or search again
  const card = y('y5', 'found', 1, { match: 'dana1', card: { name: 'Dana' } });
  assert.equal(ids({ items: [...long, m('f', 'find me', 2), card], nbReady: true, stage: { done: true } }), 'match');
  assert.deepEqual(Y.nextStep({ now, items: [...long, m('f', 'find me', 2), card], reacted: { dana1: 'yes' } }), { id: 'again', say: 'stepAgain', go: 'stepAgainGo', act: 'find' });
  const later = [1, 2, 3, 4].map((i) => y(`z${i}`, 'q', 0.9 - i / 10));
  assert.equal(ids({ items: [...long, card, ...later], reacted: { dana1: 'no' } }), null); // the talk moved on
});
test('nextStep: every line and button has its words in both languages, and the search words really search on the Mac', () => {
  for (const l of ['he', 'en']) {
    for (const k of ['stepOffline', 'stepMatch', 'stepHall', 'stepFind', 'stepFindGo', 'stepDone', 'stepDoneGo', 'stepAgain', 'stepAgainGo', 'stepFirst', 'otherAcct', 'toTalk', 'nbFindGo']) assert.ok(Y.TEXT[l][k], `${l}.${k}`);
    assert.match(Y.FIND_LINE[l], Y.FIND_ASK);
    assert.match(Y.FIND_LINE[l], /תמצא|תמצי|תחפש|לאולם|חפשי|מצאת|מחכה|find me|match me|search|found/i); // proto/logic.mjs wantsMatch, 16 Dec 2026
  }
  assert.match(Y.TEXT.en.stepDone, /tomorrow/); assert.match(Y.TEXT.en.stepHall, /she will write here/);
  assert.doesNotMatch(Y.TEXT.he.stepFirst, /[A-Za-z]/); assert.doesNotMatch(Y.TEXT.en.stepFirst, /[֐-׿]/);
});
test('after a call a writer is back at the box, and a full notebook has one button', () => {
  assert.equal(Y.backToWriting({ voice: false }), true); assert.equal(Y.backToWriting({ voice: true }), false); assert.equal(Y.backToWriting({ voice: false, call: true }), false);
  assert.deepEqual(Y.nbStep({ ready: true }), { say: 'nbFindGo', act: 'find' });
  assert.deepEqual(Y.nbStep({ ready: false }), { say: 'nbTalk', act: 'talk' }); assert.equal(Y.nbStep(null).act, 'talk');
});
test('the page draws the one step: a line and one button above the box, a visible way out of a not-invited account', () => {
  const html = fs.readFileSync(new URL('../yenta/index.html', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.match(html, /<div id="step" hidden><div class="lab" id="stepsay"[^>]*><\/div><button class="vnlater" id="stepgo"[^>]*hidden><\/button><\/div>\s*<form id="ask"/);
  assert.match(html, /<section id="in">[\s\S]*<button id="other"[^>]*data-t="otherAcct" hidden>[\s\S]*?<\/section>/);
  assert.match(app, /not invited yet\.`\); \$\('out'\)\.hidden = \$\('other'\)\.hidden = false;/);
  assert.match(app, /drawStep\(\{ items, reacted, waiting \}\);/);
  assert.match(app, /if \(me && backToWriting\(\{ voice: voiceChosen\(\) \}\)\) writing\(true\);/);
  assert.match(app, /addEventListener\(ev, \(\) => \{ if \(me\) drawStep\(\); \}\)/);
});

// ---- a chat that feels human (Oren, #mait, 16 Dec 2026)
test('bubbles: a blank line splits her answer into short messages; one line stays one', () => {
  assert.deepEqual(Y.bubbles('היי!\n\nמה שלומך?\nספר לי'), ['היי!', 'מה שלומך?\nספר לי']);
  assert.deepEqual(Y.bubbles('one line'), ['one line']);
  assert.deepEqual(Y.bubbles('a\n\n\n  \n\nb'), ['a', 'b']);
});
test('typed: words appear over time, never cut mid-word; dots between bubbles; done at the end', () => {
  const p = ['hello there friend', 'second'];
  assert.deepEqual(Y.typed(p, 0).shown, ['']);
  const mid = Y.typed(p, 200).shown[0];
  assert.ok(p[0].startsWith(mid) && (mid === '' || p[0][mid.length] === ' '), mid);
  const one = Math.round(p[0].length / Y.TYPE_CPS * 1000);
  assert.deepEqual(Y.typed(p, one + 10), { shown: [p[0]], dots: true, done: false });
  assert.equal(Y.typed(p, 60000).done, true);
  assert.deepEqual(Y.typed(p, 60000).shown, p);
  assert.ok(Y.typed(['x'.repeat(5000)], Y.TYPE_MAX_MS).done, 'a long bubble never types longer than the cap');
});

// Oren's card, 17 Dec 2026: the notebook screen shows "how many could fit you now", locked until 3
test('yenta: the notebook reads the fit counter, and an older line has none', async () => {
  const { notebookOf, TEXT } = await import('../yenta/logic.mjs');
  const row = (text, t) => ({ askerUid: 'u', text, createdAt: t });
  const nb = notebookOf([row('📓 3/6 · not-ready · score 76 · fit 4/12\n• habits', '2026-12-17T00:00:00Z')], 'u');
  assert.equal(nb.fit, 4); assert.equal(nb.poolN, 12); assert.equal(nb.score, 76);
  assert.equal('fit' in notebookOf([row('📓 3/6 · not-ready · score 76', '2026-12-17T00:00:00Z')], 'u'), false);
  assert.match(TEXT.he.nbFit(4, 12), /🔒 4 מתוך 12/);
  assert.match(TEXT.en.nbFit(2, 12), /🔓 2 could fit/);
});

// ---- what a failed sign-in may record, and who sees the settings (22 Dec 2026) ----
test('signin-fail records only codes from the fixed list: no wording from an address or an error reaches the store', () => {
  const { signinCode, SIGNIN_CODES } = Y;
  for (const c of ['auth/popup-blocked', 'auth/admin-restricted-operation', 'google/access_denied', 'yenta/state-mismatch', 'yenta/no-storage']) assert.equal(signinCode(c), c);
  assert.equal(signinCode('google/please-read-this-and-do-it'), 'other');
  assert.equal(signinCode('auth/some-new-code'), 'other');
  for (const c of [undefined, null, '', 'hello', 'evil/words', 'auth', '<b>']) assert.equal(signinCode(c), 'other');
  for (const c of SIGNIN_CODES) assert.match(c, /^(auth|google|yenta)\/[a-z_-]{1,50}$/);
  // every code the page itself makes up is on the list, so none is lost
  const src = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../yenta/logic.mjs', import.meta.url), 'utf8');
  for (const [, c] of src.matchAll(/'(yenta\/[a-z-]+)'/g)) assert.ok(SIGNIN_CODES.has(c), c);
});

test('isFounder: directors and trial accounts yes, others no; a tester is listed by hash, never by address', async () => {
  assert.equal(await Y.isFounder('Oren@cleopatra.global'), true);
  assert.equal(await Y.isFounder('x@trial.cleopatra.global'), true);
  assert.equal(await Y.isFounder('someone@example.com'), false);
  assert.equal(await Y.isFounder(null), false);
  assert.ok(Y.FOUNDER_HASHES.length && Y.FOUNDER_HASHES.every((h) => /^[0-9a-f]{64}$/.test(h)));
  const src = fs.readFileSync(new URL('../yenta/logic.mjs', import.meta.url), 'utf8');
  const known = new Set(Y.DIRECTORS);
  for (const [a] of src.matchAll(/[a-z0-9._%+-]+@(?:gmail\.com|cleopatra\.global)/gi)) assert.ok(known.has(a.toLowerCase()), 'only the directors\' own addresses are written out');
});

test('a refused join tells a password sign-in to use Google, in the page\'s language; every other failure says try again', () => {
  const line = (code, how, lang) => Y.oneLang(Y.joinFailLine(code, how), lang);
  assert.equal(line('permission-denied', 'password', 'en'), 'To join, sign in with Google, using the button above.');
  assert.equal(line('permission-denied', 'password', 'he'), 'כדי להצטרף צריך להיכנס עם Google, בכפתור למעלה.');
  for (const [code, how] of [['permission-denied', 'google.com'], ['permission-denied', ''], ['unavailable', 'password'], [undefined, 'password'], [undefined, undefined]]) {
    assert.equal(line(code, how, 'en'), 'Joining failed, try again in a moment.');
    assert.equal(line(code, how, 'he'), 'ההצטרפות לא הצליחה. נסו שוב בעוד רגע.');
  }
  // only a refused ask reaches it: a guest already let in never asks, and an accepted ask goes on to wait as before
  const src = fs.readFileSync(new URL('../yenta/app.js', import.meta.url), 'utf8');
  assert.equal(src.split('joinFailLine(').length, 2, 'said in one place');
  assert.match(src, /await setDoc\(doc\(db, TEL_STORE, d\.id\), d\); \} catch \(e\) \{\n\s+const how = await user\.getIdTokenResult\(\)\.then\(\(t\) => t\.signInProvider, \(\) => ''\);/);
});

test('every failed sign-in is recorded as way, device and one listed code or plain `other`', () => {
  const detail = (way, dev, code) => Y.signinFailDoc({ id: '12345678-1234-1234-1234-123456789abc', at: 1, session: '0123456789abcdef', way, dev, code }).detail;
  const form = /^(popup|redirect) ((iphone|android|desktop|other)-(app|browser)|other) (\S+)$/;
  for (const way of ['popup', 'redirect', undefined]) for (const dev of ['iphone-app', 'android-browser', 'desktop-browser', 'other-app', 'a fridge', undefined]) {
    for (const code of [...Y.SIGNIN_CODES, 'auth/some-new-code', 'google/new_error', 'yenta/x', 'auth/other', '', undefined]) {
      const d = detail(way, dev, code); const m = form.exec(d);
      assert.ok(m && d.length <= 120, d);
      assert.equal(m[5], Y.SIGNIN_CODES.has(code) ? code : 'other');
    }
  }
});

test('foldTap: an identical interview / settings tap within 60s folds into one; typed chat never folds', () => {
  const t0 = 1_000_000;
  const last = { text: Y.INTERVIEW_START, at: t0 };
  assert.equal(Y.foldTap(null, Y.INTERVIEW_START, t0), false);
  assert.equal(Y.foldTap(last, Y.INTERVIEW_START, t0 + 59_999), true);
  assert.equal(Y.foldTap(last, Y.INTERVIEW_START, t0 + 60_000), false);
  assert.equal(Y.foldTap(last, Y.SHORT_START, t0 + 1000), false);
  const s = 'settings:{"provider":"openai","voice":{"openai":"marin"}}';
  assert.equal(Y.foldTap({ text: s, at: t0 }, s, t0 + 5000), true);
  assert.equal(Y.foldTap({ text: s, at: t0 }, s.replace('marin', 'cedar'), t0 + 5000), false);
  assert.equal(Y.foldTap({ text: 'settings?', at: t0 }, 'settings?', t0 + 5000), true);
  assert.equal(Y.foldTap({ text: 'hi', at: t0 }, 'hi', t0 + 1000), false);
});
