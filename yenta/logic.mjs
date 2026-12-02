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
  const out = []; const hidden = []; // hidden: the call's plumbing lines, counted only for `waiting`
  for (const r of rows || []) {
    if (!r || seen.has(r.id) || r.kind || r.feedback || r.board || typeof r.text !== 'string') continue;
    const me = r.fromUid === uid;
    if (!me && r.askerUid !== uid) continue;
    seen.add(r.id);
    const x = { id: r.id, me, text: r.text, at: ms(r.createdAt), q: r.questionId || '' };
    if (plumbing(x)) { hidden.push(x); continue; }
    if (!me && callKey(x.text)) { x.key = callKey(x.text); x.text = x.text.replace(RT_MARK, ''); }
    out.push(x);
  }
  out.sort((a, b) => a.at - b.at);
  const all = [...out, ...hidden];
  const lastMine = all.filter((x) => x.me).sort((a, b) => a.at - b.at).pop();
  const waiting = !!lastMine && !all.some((x) => !x.me && (x.q === lastMine.id || x.at > lastMine.at));
  return { items: out, waiting };
}

// ---- voice (Oren, 3 Dec 2026, #mait): the interview is a live call with OpenAI's speech-to-speech model (gpt-realtime)
// over WebRTC, never speech-to-text plus a phone voice. The server answers the start (after the consent line) with a
// two-minute one-use key inside the answer, `[rt:ek_…]`; the page opens the call with it and tells the server the call id
// (`rt-call:rtc_…`, answered "🎙️ ✓"), and `rt-end` when it hangs up. Those three plumbing lines are never shown.
// INTERVIEW_START — the one message the interview button sends; the server answers it with the consent line first.
export const INTERVIEW_START = '🎙️ ראיון קולי · Voice interview';
const RT_MARK = /\s*\[rt:(ek_[A-Za-z0-9_-]{8,200})\]/;
// callKey — the one-use key in an answer, or ''.
export const callKey = (text) => (RT_MARK.exec(String(text || '')) || [])[1] || '';
// plumbing — a line the person never sees: the call id they sent, the end they sent, the server's "🎙️ ✓".
export const plumbing = (r) => (r.me && /^rt-(call:|end)/.test(r.text)) || (!r.me && r.text.trim() === '🎙️ ✓');
// callIdOf — the call id from the Location header OpenAI answers the WebRTC offer with, or ''.
export const callIdOf = (location) => (/\/(rtc_[A-Za-z0-9_-]{6,120})$/.exec(String(location || '')) || [])[1] || '';
// unheard — Yenta's answers not yet in `known` (a Set of ids), oldest first; the page marks everything already on screen
// as known when it opens, so only a call key that arrives while it is open starts a call.
export function unheard(items, known) {
  return (items || []).filter((x) => !x.me && !known.has(x.id));
}

// ---- the opening (Oren, 3 Dec 2026, #mait): a first-time person lands in the voice interview, a returning one in the chat
// opensInInterview — true once both sides are read and the person has no conversation yet (a first visit).
export function opensInInterview({ loaded, items }) {
  return !!loaded && Array.isArray(items) && items.length === 0;
}
// askingConsent — true when Yenta's latest answer is the consent line (it ends "(כן / לא)" / "(yes / no)"), so the page
// shows two buttons; the "yes" tap is also the gesture that lets the phone open the microphone and play her voice.
export function askingConsent(items) {
  const last = (items || [])[(items || []).length - 1];
  return !!last && !last.me && /\((כן \/ לא|yes \/ no)\)/.test(last.text);
}

// ---- a returning person continues (Oren, 3 Dec 2026, #mait): the server counts the 15 minutes across calls and opens a
// later call with "welcome back" and the next part, so the button says "continue" once the person has talked.
// voiceLabel — the voice button's words: the full interview for a first visit, "continue" after any message of theirs.
export const voiceLabel = (items) => ((items || []).some((x) => x.me)
  ? '🎙️ להמשיך עם ינטה · Continue with Yenta'
  : '🎙️ ראיון קולי · Voice interview (15 min)');
