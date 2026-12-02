// yenta/logic.mjs — the pure part of Yenta's prototype chat page (Oren, 2 Dec 2026, #mait). No DOM, no Firestore.
// The page writes a person's message into Cleo's answerer room `yenta`; the relay asks the prototype server and posts
// the answer back with `askerUid` (Cleo kernel2/answerer-logic.mjs answerStamp). A person sees only their own side.
export const ROOM = 'yenta';
export const TEXT_MAX = 2000; // firestore.rules guestCreateOk and answerer-logic QUESTION_MAX

const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : (t && Number.isFinite(t.seconds) ? t.seconds * 1000 : (typeof t === 'number' ? t : Infinity)));

// access — 'ask' for a director, or a guest whose doc lists the room, has a name, is not off and is before `until`;
// 'closed' for a known guest past the end or switched off; else 'denied'.
export function access({ director = false, guest = null, room = null, nowMs = Date.now() } = {}) {
  if (director) return 'ask';
  if (!guest || !Array.isArray(guest.rooms) || !guest.rooms.includes(ROOM) || typeof guest.name !== 'string' || !guest.name.trim()) return 'denied';
  const until = ms(guest.until);
  if (guest.off === true || room?.guestsOff === true || !Number.isFinite(until) || !(nowMs < until)) return 'closed';
  return 'ask';
}

// message — the one doc a message becomes (firestore.rules: a guest's carries `guest: true`); createdAt is added by the page.
export function message({ name, uid, email, text, guest = false }) {
  return { type: 'text', from: name, text: String(text).slice(0, TEXT_MAX), images: [], relayed: false, fromUid: uid, fromEmail: email, ...(guest ? { guest: true } : {}) };
}

// talk — this person's conversation, oldest first: their messages (fromUid) and the answers to them (askerUid), each
// { id, me, text, at }; a row with a `kind`, a feedback or a board row is never shown. `waiting` is true while their
// latest message has no answer yet.
export function talk(rows, uid) {
  const seen = new Set();
  const out = [];
  for (const r of rows || []) {
    if (!r || seen.has(r.id) || r.kind || r.feedback || r.board || typeof r.text !== 'string') continue;
    const me = r.fromUid === uid;
    if (!me && r.askerUid !== uid) continue;
    seen.add(r.id);
    out.push({ id: r.id, me, text: r.text, at: ms(r.createdAt), q: r.questionId || '' });
  }
  out.sort((a, b) => a.at - b.at);
  const lastMine = [...out].reverse().find((x) => x.me);
  const waiting = !!lastMine && !out.some((x) => !x.me && (x.q === lastMine.id || x.at > lastMine.at));
  return { items: out, waiting };
}
