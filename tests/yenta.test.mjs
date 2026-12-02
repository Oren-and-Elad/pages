// tests/yenta.test.mjs — Yenta's chat page: who may ask, the one message shape, and a person's own conversation only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access, message, talk } from '../yenta/logic.mjs';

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

test('voice: the speech language follows the letters; read aloud keeps the matching half and drops emoji', async () => {
  const { speechLang, aloudText, unheard, INTERVIEW_START } = await import('../yenta/logic.mjs');
  assert.equal(speechLang('שלום, מה שלומך?'), 'he-IL');
  assert.equal(speechLang('Hi there'), 'en-US');
  assert.equal(speechLang(''), 'en-US');
  assert.equal(aloudText('מחקתי הכל 💘 · Done, all deleted', 'he-IL'), 'מחקתי הכל');
  assert.equal(aloudText('מחקתי הכל · Done, all deleted', 'en-US'), 'Done, all deleted');
  assert.equal(aloudText('רק עברית 🎙️'), 'רק עברית');
  assert.match(INTERVIEW_START, /ראיון/);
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
