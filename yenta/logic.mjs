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

// ---- voice (Oren, 2 Dec 2026, #mait; architecture.md B, option V1): the phone's own recogniser and voice ----
// INTERVIEW_START — the one message the interview button sends; the server answers it with the consent line first.
export const INTERVIEW_START = '🎙️ ראיון קולי · Voice interview';
// speechLang — the voice to read a text in: Hebrew when it has more Hebrew letters than Latin ones, else English.
export function speechLang(text) {
  const s = String(text || '');
  const he = (s.match(/[\u0590-\u05FF]/g) || []).length;
  const en = (s.match(/[A-Za-z]/g) || []).length;
  return he >= en && he > 0 ? 'he-IL' : 'en-US';
}
// aloudText — what is read aloud: only the part in the answer's own language (a bilingual "A · B" line keeps the part
// that matches the chosen speech language), without emoji.
export function aloudText(text, lang = 'he-IL') {
  let s = String(text || '');
  const parts = s.split(/\s·\s|\n(?=[A-Za-z])/);
  if (parts.length > 1) { const mine = parts.filter((p) => speechLang(p) === lang); if (mine.length) s = mine.join(' '); }
  return s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim();
}
// unheard — Yenta's answers not yet in `known` (a Set of ids), oldest first; the page marks everything already on screen
// as known when it opens, so only answers that arrive while it is open are read aloud.
export function unheard(items, known) {
  return (items || []).filter((x) => !x.me && !known.has(x.id));
}

// ---- the opening (Oren, 3 Dec 2026, #mait): a first-time person lands in the voice interview, a returning one in the chat
// opensInInterview — true once both sides are read and the person has no conversation yet (a first visit).
export function opensInInterview({ loaded, items }) {
  return !!loaded && Array.isArray(items) && items.length === 0;
}
// askingConsent — true when Yenta's latest answer is the consent line (it ends "(כן / לא)" / "(yes / no)"), so the page
// shows two buttons; the "yes" tap is also the gesture that lets the phone speak her opening.
export function askingConsent(items) {
  const last = (items || [])[(items || []).length - 1];
  return !!last && !last.me && /\((כן \/ לא|yes \/ no)\)/.test(last.text);
}
