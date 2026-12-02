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
