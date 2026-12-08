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

// joinWanted — the open sign-up link (?join=1); JOIN_WAIT_MS — how long the page waits for the Mac to let the person in.
export const joinWanted = (search) => /(^\?|&)join=1(&|$)/.test(String(search || '')) || !!inviteToken(search);
// ---- a personal invite from a user's own WhatsApp (Oren, #mait, 6 Dec 2026; the Mac's wainvite-logic.mjs). The link is
// this page with ?i=<token>: 128 random bits, one use, 14 days, nothing personal in it. A signed-in account that is not
// invited writes the step `join:<token>`; the Mac checks the token and lets the person in (proto/join.mjs).
export const inviteToken = (search) => (/(?:^\?|&)i=([A-Za-z0-9_-]{22})(?:&|$)/.exec(String(search || '')) || [])[1] || '';
export const joinDetail = (search) => (inviteToken(search) ? `join:${inviteToken(search)}` : 'join');
// WA_START — the 'invite on WhatsApp' button (plumbing, never shown). Yenta asks who, writes ONE message in the user's own
// voice and answers it with `[wa:<base64url of the full text, link included>]`: the page draws the message and a big
// WhatsApp button that opens the user's OWN WhatsApp with it (wa.me), so the company sends nothing.
export const WA_START = '__wa_invite__';
const WA_MARK = /\s*\[wa:([A-Za-z0-9_-]{8,4000})\]/;
export function waOf(text) {
  const m = WA_MARK.exec(String(text || '')); if (!m) return '';
  try { return new TextDecoder().decode(b64urlBytes(m[1])).slice(0, 1500); } catch { return ''; }
}
export const stripWa = (text) => String(text || '').replace(WA_MARK, '');
export const waUrl = (t) => `https://wa.me/?text=${encodeURIComponent(String(t || ''))}`;
// mayWaInvite — who sees the button: a director, or our own password test login (tools/guests.mjs login)
export const mayWaInvite = (email) => isDirectorEmail(email) || /@trial\.cleopatra\.global$/i.test(String(email || ''));
export const JOIN_WAIT_MS = 90000;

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
  const about = aboutAsks(rows, uid); // the "what Yenta knows about me" asks: their answers live on their own screen
  for (const r of rows || []) {
    if (!r || seen.has(r.id) || r.kind || r.feedback || r.board || typeof r.text !== 'string') continue;
    const me = r.fromUid === uid;
    if (!me && r.askerUid !== uid) continue;
    seen.add(r.id);
    const x = { id: r.id, me, text: r.text, at: ms(r.createdAt), q: r.questionId || '' };
    if (plumbing(x) || (!me && about.has(x.q))) { hidden.push(x); continue; }
    if (me && x.text.startsWith(GPT_PREFIX)) { x.gpt = true; x.text = GPT_SHOWN; } // the pasted answer is never shown back raw
    if (!me && GPT_DONE.test(x.text)) { x.gpt = true; x.text = x.text.replace(GPT_DONE, '').trim(); } // her answer to a paste: the paste itself is deleted on the Mac
    if (!me && voOf(x.text)) { x.vo = voOf(x.text); x.text = x.text.replace(VO_MARK, '').trim(); } // her voice (voice-note replies)
    if (!me && nbqOf(x.text)) { x.nbq = nbqOf(x.text); x.text = x.text.replace(NBQ_MARK, '').trim(); } // the notebook's state
    if (me && vnoteOf(x.text)) x.vnote = vnoteOf(x.text); // his voice note, drawn as .vnme
    if (!me && callKey(x.text)) { x.key = callKey(x.text); x.text = x.text.replace(RT_MARK, ''); }
    if (!me && phKey(x.text)) { x.ph = phKey(x.text); x.text = x.text.replace(PH_MARK, ''); }
    if (!me && elUrl(x.text)) { x.el = elUrl(x.text); x.text = x.text.replace(EL_MARK, ''); }
    if (!me && waOf(x.text)) { x.wa = waOf(x.text); x.text = stripWa(x.text).trim(); }
    if (!me && nomOf(x.text)) { x.nom = nomOf(x.text); x.text = stripNom(x.text).trim(); }
    if (!me && matchOf(x.text)) { x.match = matchOf(x.text); x.card = cardOf(x.text); x.text = x.text.replace(CARD_MARK, '').replace(MATCH_MARK, '').trim(); }
    out.push(x);
  }
  const reacted = {}; // the person's taps under each match (plumbing lines, never shown): the latest wins
  for (const x of [...hidden].sort((a, b) => a.at - b.at)) { const m = x.me && /^react:([A-Za-z0-9_-]{1,60}):(yes|no|maybe)$/.exec(x.text); if (m) reacted[m[1]] = m[2]; }
  out.sort((a, b) => a.at - b.at);
  // the notebook's ask and answer (no model call, a quick read) never make the talk wait, nor answer a real message
  const all = [...out, ...hidden].filter((x) => !(x.me ? (x.text === NOTEBOOK || x.text === VN_KEY) : (NB_LINE.test(x.text.trim()) || VN_ONLY.test(x.text))));
  const lastMine = all.filter((x) => x.me).sort((a, b) => a.at - b.at).pop();
  const waiting = !!lastMine && !all.some((x) => !x.me && (x.q === lastMine.id || x.at > lastMine.at));
  return { items: out, waiting, reacted };
}

// ---- voice (Oren, 3 Dec 2026, #mait): the interview is a live call with OpenAI's speech-to-speech model (gpt-realtime)
// over WebRTC, never speech-to-text plus a phone voice. The server answers the start (after the consent line) with a
// two-minute one-use key inside the answer, `[rt:ek_…]`; the page opens the call with it and tells the server the call id
// (`rt-call:rtc_…`, answered "🎙️ ✓"), and `rt-end` when it hangs up. Those three plumbing lines are never shown.
// INTERVIEW_START — the one message the interview button sends; the server answers it with the consent line first.
export const INTERVIEW_START = '🎙️ ראיון קולי · Voice interview';
// DATE_START — the 'I have a date' button's line (Oren, #mait, 5 Dec 2026): Yenta prepares the person for a date from any
// source and asks how it went the morning after. Exactly the line the Mac's date-logic.mjs DATE_START expects.
export const DATE_START = '📅 יש לי דייט · I have a date';
// NOMINATE — the 'recommend a friend' button (Oren, card in #mait, 6 Dec 2026; the Mac's nominate-logic.mjs): Yenta asks the
// friend's first name, email and a few lines, writes a DRAFT only the friend sees, and the invite goes out only after a
// founder's tap. The nominee's first screen carries `[nom:<id>]`: the page strips it and draws approve / fix / delete,
// each a `nom:<choice>` line (plumbing, never shown).
export const NOMINATE = '__nominate__';
const NOM_MARK = /\s*\[nom:(n[0-9a-f]{16})\]/;
export const nomOf = (text) => (NOM_MARK.exec(String(text || '')) || [])[1] || '';
export const stripNom = (text) => String(text || '').replace(NOM_MARK, '');
export const NOM_CHOICES = ['approve', 'fix', 'delete'];
export const nomLine = (c) => (NOM_CHOICES.includes(c) ? `nom:${c}` : null);
const RT_MARK = /\s*\[rt:(ek_[A-Za-z0-9_-]{8,200})\]/;
// callKey — the one-use key in an answer, or ''.
export const callKey = (text) => (RT_MARK.exec(String(text || '')) || [])[1] || '';
// plumbing — a line the person never sees: the call id they sent, the end they sent, the server's "🎙️ ✓"; the push
// subscription the permissions step sends (`push-sub:{…}`) and the server's "🔔 ✓".
export const plumbing = (r) => (r.me && (r.text === ABOUT_ME || r.text === NOTEBOOK || r.text === NOMINATE || r.text === WA_START || r.text === VN_KEY)) || (!r.me && (NB_LINE.test(String(r.text).trim()) || VN_ONLY.test(String(r.text)))) || (r.me && /^(rt-(call:|end)|ph-call:|el-call:|push-sub:|push-err:|push-tel:|settings[?:]|invite:|feedback:|react:|nom:)/.test(r.text)) || (!r.me && (['🎙️ ✓', '🔔 ✓'].includes(r.text.trim()) || /^(⚙️|✉️) ✓/.test(r.text.trim())));
// ---- the reaction to a match (Oren, #mait, 5 Dec 2026): the Mac ends every match message with `[match:<id>]`; the page
// strips it and, while that match is Yenta's last line, draws three buttons. A tap sends `react:<id>:yes|no|maybe`
// (plumbing, never shown); the Mac keeps the tap's words in the talk and, after a no or a maybe, asks one short question.
const MATCH_MARK = /\s*\[match:([A-Za-z0-9_-]{1,60})\]/;
export const matchOf = (text) => (MATCH_MARK.exec(String(text || '')) || [])[1] || '';
export const REACTIONS = ['yes', 'no', 'maybe'];
// ---- the match card (Oren, #mait, 5 Dec 2026: "I have never seen a single match"): the Mac's match message also carries
// `[mcard:<base64url JSON>]` (name, age, city, why, watch, chance, invented). The page strips it and draws a calm card in
// v5's style, on the stage (during and after a call) and on the "matches" screen. Buttons: want to meet / not for me /
// tell me more = react yes / no / maybe.
const CARD_MARK = /\s*\[mcard:([A-Za-z0-9_-]{4,3000})\]/;
const CARD_STR = { name: 40, city: 40, why: 300, watch: 300 };
// cardOf — the card in a message, cleaned (known keys only, capped), or null.
export function cardOf(text) {
  const m = CARD_MARK.exec(String(text || '')); if (!m) return null;
  let j = null;
  try { const b = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')); j = JSON.parse(new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)))); } catch { return null; }
  if (!j || typeof j !== 'object') return null;
  const c = {};
  for (const [k, n] of Object.entries(CARD_STR)) if (typeof j[k] === 'string' && j[k].trim()) c[k] = j[k].trim().slice(0, n);
  if (Number.isInteger(j.age) && j.age >= 18 && j.age <= 99) c.age = j.age;
  if (Number.isInteger(j.chance) && j.chance >= 1 && j.chance <= 99) c.chance = j.chance;
  if (j.invented === true) c.invented = true;
  return c.name ? c : null;
}
// cardHead — "דנה, 34 · ניוטאון" (what is known of it)
export const cardHead = (c = {}) => [[c.name, c.age].filter(Boolean).join(', '), c.city].filter(Boolean).join(' · ');
// matchesOf — every match in the talk, newest first: { id, card (or null for one from before the card), text, at, r }
// where r is the person's reaction ('yes' | 'no' | 'maybe' | '').
export function matchesOf(items = [], reacted = {}) {
  const out = [];
  for (const x of items || []) if (!x.me && x.match) out.push({ id: x.match, card: x.card || null, text: x.text, at: x.at, r: reacted[x.match] || '' });
  return out.reverse();
}
// stageMatch — the match the stage shows: the newest one the person has not answered yet, or null.
export const stageMatch = (items = [], reacted = {}) => matchesOf(items, reacted).find((m) => !m.r) || null;
export const reactLine = (id, r) => (/^[A-Za-z0-9_-]{1,60}$/.test(String(id || '')) && REACTIONS.includes(r) ? `react:${id}:${r}` : null);
// reactOpen — the match id the buttons answer: Yenta's last line is a match and nothing came after it; '' otherwise
export function reactOpen(items, waiting = false) {
  const last = (items || []).slice(-1)[0];
  return !waiting && last && !last.me && last.match ? last.match : '';
}
// callIdOf — the call id from the Location header OpenAI answers the WebRTC offer with, or ''.
export const callIdOf = (location) => (/\/(rtc_[A-Za-z0-9_-]{6,120})$/.exec(String(location || '')) || [])[1] || '';
// ---- a call that does not open (Oren, #mait, 4 Dec 2026: five taps on the mic, each "the call did not open", and
// nothing said why). OpenAI answered 429 `api_key_spend_limit_exceeded`. Now the page records WHICH step failed and
// OpenAI's HTTP status and error code (never the message body) as one telemetry `call` event, and tells the person
// plainly when tapping again cannot help.
// callErrCode — OpenAI's error code from an error answer's body (`error.code`, else `error.type`), safe for telemetry.
export function callErrCode(body) {
  let j = null; try { j = JSON.parse(String(body || '')); } catch { return ''; }
  const c = j?.error?.code || j?.error?.type || '';
  return String(c).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 60);
}
// callFailDetail — the telemetry detail of one failed call: `fail:<step>:<status>:<code>` (≤120 chars, the rules' cap).
export const callFailDetail = ({ step = '?', status = 0, code = '' } = {}) =>
  `fail:${String(step).replace(/[^a-z-]/g, '').slice(0, 20) || '?'}:${Number(status) || 0}${code ? `:${code}` : ''}`.slice(0, 120);
// NO_RETRY — codes where tapping the mic again will not help until someone changes the account.
export const NO_RETRY = Object.freeze(['api_key_spend_limit_exceeded', 'insufficient_quota', 'billing_hard_limit_reached', 'invalid_api_key', 'account_deactivated']);
export const CALL_FAILED = 'השיחה לא נפתחה. נסו שוב את המיקרופון. · The call did not open; tap the mic again.';
export const CALL_CLOSED = 'השיחה הקולית לא זמינה כרגע. אפשר לכתוב לי כאן, ואנחנו כבר מטפלים בזה. · Voice is not available right now; write to me here, we are on it.';
// callFailSay — what the person reads after a failed call.
export const callFailSay = (code) => (NO_RETRY.includes(code) ? CALL_CLOSED : CALL_FAILED);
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
// later call with "welcome back" and the next part, so the mic says "continue" once the person has talked.
// voiceLabel — the words under the big mic: talk to me on a first visit, "continue" after any message of theirs.
export const voiceLabel = (items, lang = 'he') => {
  const more = (items || []).some((x) => x.me);
  return lang === 'en' ? (more ? 'Continue with Yenta' : 'Talk to me') : (more ? 'להמשיך עם ינטה' : 'דברו איתי');
};

// ---- Yenta's face (Oren, 3 Dec 2026, #mait: "she needs a face"; design v5, decided 2 Dec). One focal point, calm.
// mood — which face she shows: speaking on the call → talk (her mouth moves with her voice); the person speaking or the
// line open and quiet → listen (the page leans her head in while the person speaks); asking consent → wink; her answer to a written message on its way → nu (thinking); a
// call just ended → proud; otherwise smile (her face at rest).
export function mood({ call = false, speaking = false, waiting = false, consent = false, ended = false } = {}) {
  if (call) return speaking ? 'talk' : 'listen';
  if (consent) return 'wink';
  if (waiting) return 'nu';
  if (ended) return 'proud';
  return 'smile';
}
// lastYenta — her latest shown line (the speech bubble when no call is on), or ''.
export function lastYenta(items) {
  const x = [...(items || [])].reverse().find((i) => !i.me);
  return x ? x.text : '';
}
// pickLang — 'en' when the address asks for it (?lang=en) or the phone is not in Hebrew; else 'he'.
export function pickLang(search = '', navLang = 'he') {
  const q = /[?&]lang=(he|en)\b/.exec(String(search || ''));
  if (q) return q[1];
  return /^(he|iw)\b/i.test(String(navLang || '')) ? 'he' : 'en';
}
// oneLang — the server writes many lines twice, Hebrew and English ("עברית · English", or a Hebrew line then an English
// line); the bubble shows the person's language only. Anything that is not cleanly one of each is shown as it is.
const HEB = /[\u0590-\u05FF]/; const LAT = /[A-Za-z]/;
const sideOf = (t) => (HEB.test(t) && !LAT.test(t.replace(/[^\u0590-\u05FFA-Za-z]/g, '').replace(/[\u0590-\u05FF]/g, '')) ? 'he' : (!HEB.test(t) && LAT.test(t) ? 'en' : ''));
export function oneLang(text, lang = 'he') {
  const t = String(text || '');
  for (const sep of ['\n', ' · ']) {
    const parts = t.split(sep).map((x) => x.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const sides = parts.map(sideOf);
    if (sides.includes('') || !sides.includes('he') || !sides.includes('en')) continue;
    const first = sides.indexOf('he') < sides.indexOf('en') ? 'he' : 'en';
    if (sides.some((x, i) => i > 0 && x === first && sides[i - 1] !== first)) continue; // interleaved: not one of each
    return parts.filter((_, i) => sides[i] === lang).join(sep === '\n' ? '\n' : ' ');
  }
  return t;
}
// ---- the permissions step (Oren, #mait, 3 Dec 2026: nothing starts before every permission the app needs is granted).
// It runs after sign-in and the consent line, before any talk: one calm screen per permission, Yenta saying why in one
// line, and the page does not go on until each is granted (or shows what to do when one was refused).
// VAPID_PUBLIC — the public half of the push key pair made on the Mac (proto/push.mjs keys); the private half never leaves it.
export const VAPID_PUBLIC = 'BCX3EOLr8wXKhloAHXoZ6eJSwWleQ6cNXA9P-xtL-uRz-gxiwJMgA8Aev0YwXLSAhUqLrwv1wfbyye8a6kmaGbM';
// device — { ios, android, standalone } from the browser: an iPad reports itself as a Mac with a touch screen.
export function device({ ua = '', touch = 0, standalone = false } = {}) {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
  return { ios, android: /Android/.test(ua), standalone: !!standalone };
}
// nextPerm — the next screen to show, or 'ok' when everything is in place. Order: install to the home screen (an
// iPhone only: Web Push works there only from the home-screen app, iOS 16.4+), then the microphone, then notifications
// (granted AND subscribed). mic: granted|denied|prompt|unknown; notif: granted|denied|default|unsupported.
export function nextPerm({ ios = false, standalone = false, mic = 'unknown', notif = 'default', subscribed = false } = {}) {
  if (ios && !standalone) return 'install';
  if (mic !== 'granted') return 'mic';
  if (notif !== 'granted' || !subscribed) return 'notif';
  return 'ok';
}
// gateNow — whether the permissions step stands before the talk now: a returning person (who already said yes to the
// consent line) meets it as soon as the talk is read; a first-time person meets it at the consent line's "yes".
export const gateNow = ({ loaded, items }) => !!loaded && Array.isArray(items) && items.length > 0 && !askingConsent(items);
// subLine — the plumbing message that carries a push subscription to the server (stored per uid on the Mac).
export const subLine = (sub) => `push-sub:${JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys })}`;
// pushErrLine — the plumbing message that tells the Mac why this device's push registration failed (only the error's
// name, e.g. `push-err:NotAllowedError`, never its words), so the next device failure shows its reason in server.log.
export const pushErrLine = (e) => `push-err:${String(e?.name || e || 'Error').replace(/[^\w-]/g, '').slice(0, 40) || 'Error'}`;
// ---- push telemetry (Oren, #mait, 4 Dec 2026; Ask: mait/rf5MtgG83CPcNfUlQHPP): who allowed notifications, and whether
// each push was shown and opened. The service worker queues `shown` (its push event) and `opened` (notificationclick) by
// the push's id in a small Cache Storage queue (TEL_CACHE, one entry per event, its body the time); the page sends the
// queue to the Mac on each app open, with the permission state and whether this device is subscribed, as one hidden
// plumbing line `push-tel:{…}` through the same road as every message (no rules change). Ids, states, times only.
export const TEL_CACHE = 'yenta-push-tel';
export const TEL_MAX = 20; // events per line; the rest stay queued for the next one
const PUSH_ID = /^[a-z0-9]{8}\.\d{1,2}$/;
// telPath — the queue key of one event (the service worker writes it), or '' for a bad id / event.
export const telPath = (id, e) => (PUSH_ID.test(String(id)) && ['shown', 'opened'].includes(e) ? `__push-tel/${id}/${e}` : '');
// telKey — the event a queue key's URL names, or null.
export function telKey(url) {
  const m = /\/__push-tel\/([a-z0-9]{8}\.\d{1,2})\/(shown|opened)$/.exec(String(url || ''));
  return m ? { id: m[1], e: m[2] } : null;
}
// telLine — the plumbing line: permission (granted / denied / default / unsupported), subscribed, whether this is an app
// open (false when only the service worker's queue is being sent), and at most TEL_MAX queued events.
export function telLine({ perm, sub, open = true, ev = [] }) {
  const p = ['granted', 'denied', 'default'].includes(perm) ? perm : 'unsupported';
  const e = ev.filter((x) => x && telPath(x.id, x.e) && !Number.isNaN(Date.parse(x.at))).slice(0, TEL_MAX).map((x) => ({ id: x.id, e: x.e, at: x.at }));
  return `push-tel:${JSON.stringify({ perm: p, sub: !!sub, open: !!open, ev: e })}`;
}
// b64urlBytes — the VAPID public key as the bytes pushManager.subscribe wants.
export function b64urlBytes(s) {
  const b = String(s).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (String(s).length % 4)) % 4);
  const bin = atob(b); return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
// PERM — the words of each screen: a title, Yenta's one line why, the button, and what to do when it was refused.
export const PERM = {
  he: {
    step: (n, of) => `שלב ${n} מתוך ${of}`,
    install: { title: 'קודם, ינטה על המסך הראשי', why: 'ככה אוכל לשלוח לך הודעה כשמשהו חדש מחכה לך. באייפון זה עובד רק מהמסך הראשי.',
      how: ['לחצו על כפתור השיתוף ⬆︎ בתחתית ספארי', 'גללו ובחרו "הוספה למסך הבית"', 'לחצו "הוספה", ואז פתחו את ינטה מהאייקון שלה'],
      btn: '', denied: 'לא רואים "הוספה למסך הבית"? פתחו את הקישור בספארי (לא מתוך וואטסאפ או ג׳ימייל). צריך iOS 16.4 ומעלה.' },
    mic: { title: 'המיקרופון', why: 'אנחנו מדברות בקול, אז אני צריכה לשמוע אותך. רק כשאת/ה בשיחה איתי.', btn: 'לאשר מיקרופון',
      denied: { ios: 'המיקרופון חסום. הגדרות ← ספארי ← מיקרופון ← לאפשר, ואז לחזור לכאן.', android: 'המיקרופון חסום. לחצו על המנעול ליד הכתובת ← הרשאות ← מיקרופון ← לאפשר.', desktop: 'המיקרופון חסום. לחצו על המנעול ליד הכתובת ← מיקרופון ← לאפשר, ורעננו.' } },
    notif: { title: 'התראות', why: 'כשאמצא לך מישהו, או כשיהיה סבב חדש, אשלח לך הודעה קטנה. בלי ספאם, מבטיחה.', btn: 'לאשר התראות',
      denied: { ios: 'ההתראות חסומות. הגדרות ← התראות ← ינטה ← לאפשר, ואז לחזור לכאן.', android: 'ההתראות חסומות. לחצו על המנעול ליד הכתובת ← הרשאות ← התראות ← לאפשר.', desktop: 'ההתראות חסומות. לחצו על המנעול ליד הכתובת ← התראות ← לאפשר, ורעננו.' },
      unsupported: 'הדפדפן הזה לא יודע לקבל התראות. פתחו את הקישור בכרום (אנדרואיד או מחשב) או בספארי (אייפון).' },
    os: { android: ['הגדרות הטלפון ← אפליקציות ← Chrome ← התראות ← להדליק את "אתרים" (Sites)', 'בכרום: המנעול ליד הכתובת ← הרשאות ← התראות ← לאפשר', 'לסגור את ינטה ולפתוח אותה מחדש'] },
    osLine: 'הטלפון חוסם את ההתראות של כרום, בלי לשאול. ככה פותחים:', still: 'עדיין חסום. עברו על השלבים למעלה, ואז לחצו שוב.',
    again: 'בדקתי, לנסות שוב', failed: 'משהו לא הצליח, נסו שוב.',
  },
  en: {
    step: (n, of) => `Step ${n} of ${of}`,
    install: { title: 'First, put me on your home screen', why: "That's how I can tell you when something new is waiting. On an iPhone it only works from the home screen.",
      how: ['Tap the Share button ⬆︎ at the bottom of Safari', 'Scroll and choose "Add to Home Screen"', 'Tap "Add", then open Yenta from her icon'],
      btn: '', denied: 'No "Add to Home Screen"? Open the link in Safari itself (not inside WhatsApp or Gmail). It needs iOS 16.4 or later.' },
    mic: { title: 'The microphone', why: 'We talk out loud, so I need to hear you. Only while you are on a call with me.', btn: 'Allow the microphone',
      denied: { ios: 'The microphone is blocked. Settings → Safari → Microphone → Allow, then come back.', android: 'The microphone is blocked. Tap the lock by the address → Permissions → Microphone → Allow.', desktop: 'The microphone is blocked. Click the lock by the address → Microphone → Allow, and reload.' } },
    notif: { title: 'Notifications', why: "When I find you someone, or there's a new round, I'll send you a little note. No spam, promise.", btn: 'Allow notifications',
      denied: { ios: 'Notifications are blocked. Settings → Notifications → Yenta → Allow, then come back.', android: 'Notifications are blocked. Tap the lock by the address → Permissions → Notifications → Allow.', desktop: 'Notifications are blocked. Click the lock by the address → Notifications → Allow, and reload.' },
      unsupported: "This browser can't receive notifications. Open the link in Chrome (Android or computer) or Safari (iPhone)." },
    os: { android: ['Phone Settings → Apps → Chrome → Notifications → turn on "Sites"', 'In Chrome: the lock by the address → Permissions → Notifications → Allow', 'Close Yenta and open her again'] },
    osLine: 'Your phone is blocking Chrome\'s notifications without asking. Here is how to open them:', still: 'Still blocked. Go through the steps above, then tap again.',
    again: "I've done it, try again", failed: 'Something went wrong, try again.',
  },
};
// permView — what the permissions screen shows for one step (Oren's Android, 3 Dec 2026): `go` the ask button, `help`
// the red line, `how` the numbered steps, `again` the "I've done it" button. On Android a refused notification shows the
// phone's own road too (Settings → Apps → Chrome → Notifications → "Sites"): when the OS blocks Chrome's site
// notifications, Chrome answers 'denied' (or 'default') at once with no prompt, and only the phone's settings open it.
export function permView({ step, kind = 'desktop', mic = 'unknown', notif = 'default', refused = [], lang = 'he' } = {}) {
  const w = PERM[lang] || PERM.he; const t = w[step] || {};
  const no = new Set(refused);
  if (step === 'install') return { go: false, help: t.denied, tip: true, how: t.how, again: false };
  if (step === 'notif' && notif === 'unsupported') return { go: false, help: t.unsupported, tip: false, how: [], again: true };
  const blocked = step === 'mic' ? (mic === 'denied' || no.has('mic')) : (notif === 'denied' || no.has('notif'));
  if (!blocked) return { go: true, help: '', tip: false, how: [], again: false };
  if (step === 'notif' && kind === 'android') return { go: false, help: w.osLine, tip: false, how: w.os.android, again: true };
  return { go: false, help: t.denied[kind] || t.denied.desktop, tip: false, how: [], again: true };
}
// askTimed — a permission prompt that never answers (a phone that blocks it silently) ends after `ms` as 'default',
// so the button is never left locked.
export const askTimed = (ask, ms = 10000) => Promise.race([Promise.resolve().then(ask), new Promise((ok) => setTimeout(() => ok('default'), ms))]);
// steps — the screens this device walks through, for "step n of m" (on an iPhone the home-screen step counts as the first).
export const steps = ({ ios = false } = {}) => (ios ? ['install', 'mic', 'notif'] : ['mic', 'notif']);

// TEXT — every fixed word on the page, Hebrew and English.
export const TEXT = {
  he: { hello: 'היי, אני ינטה', intro: 'השדכנית האישית שלך. נכיר קצת, ואז אצא לחפש לך מישהו.', google: 'כניסה עם Google', pw: 'יש לי סיסמה', pwgo: 'כניסה', out: 'יציאה',
    write: 'לכתוב במקום', voice: 'לדבר', placeholder: 'כתבו לינטה', send: 'שליחה', yes: 'כן, מתחילים', no: 'לא', end: 'סיום השיחה',
    rYes: 'רוצה להכיר', rNo: 'לא בשבילי', rMaybe: 'ספרי לי עוד', date: 'יש לי דייט', friend: 'להמליץ על חבר/ה', gpt: 'לשאול את ChatGPT שלך עליי', gptTitle: 'לשאול את ChatGPT שלך', gptSay: 'אם דיברת הרבה עם ChatGPT, הוא כבר מכיר אותך. בוא/י נשאל אותו עלייך, זה לוקח דקה.', gptConsent: 'אני אקרא רק את מה שתדביק/י כאן. אני שומרת רק מה שלמדתי ממנו, לא את הטקסט עצמו, ומה שתספר/י לי בעצמך תמיד קובע. אפשר לכתוב "מחקי אותי" בכל רגע.', gptOpen: 'לפתוח את ChatGPT', gptCopy: 'השאלה לא הופיעה שם? להעתיק אותה', gptCopied: 'הועתק. להדביק ב-ChatGPT ולשלוח.', gptThere: 'שם: לשלוח, ואז "העתקה" מתחת לתשובה, ולחזור לכאן.', gptPaste: 'להדביק את התשובה של ChatGPT', gptBox: 'לא הצלחתי לקרוא את ההעתקה. הדביקו את התשובה כאן:', gptSend: 'שליחה לינטה', gptShort: 'זה קצר מדי. העתיקו את כל התשובה של ChatGPT.', wa: 'להזמין מישהו בוואטסאפ', waGo: 'שליחה בוואטסאפ', waNote: 'נשלח מהוואטסאפ שלך. הקישור אישי, לשימוש אחד, ל-14 יום.', invited: 'הוזמנת לינטה 💌', linkBad: 'הקישור הזה כבר נוצל או שפג תוקפו. אפשר לבקש ממי ששלח קישור חדש.', nApprove: 'מאשר/ת', nFix: 'לתקן יחד', nDelete: 'למחוק הכל',
    matches: 'ההתאמות שלי', matchesTitle: 'ההתאמות שינטה מצאה לך', noMatches: 'עוד אין התאמות. כשינטה תמצא מישהו, ההצעה תחכה לך כאן.', chance: 'סיכוי משוער', why: 'למה', watch: 'לשים לב', invented: 'דמות לניסיון', saidYes: '✓ ביקשת להכיר', saidNo: 'לא בשבילך', saidMaybe: 'ביקשת לשמוע עוד', fromYenta: 'ינטה מצאה לך מישהו',
    about: 'מה ינטה יודעת עליי', nb: 'המחברת של ינטה', nbReady: 'מוכנה', nbOf: (p, n) => `${p} מתוך ${n} עמודים`, nbTitle: 'המחברת של ינטה עליך', nbWhy: 'ינטה יוצאת לחפש רק כשהמחברת שלה עליך מלאה. מה שעוד חסר לה:', nbEmpty: 'ינטה עוד לא פתחה את המחברת. ספרו לה על עצמכם, והעמודים יתמלאו.', nbFull: 'המחברת מלאה. ינטה יכולה לצאת לחפש לך.', nbMeans: 'כמה מתוך 6 העמודים במחברת של ינטה עליך כבר מלאים. מתעדכן כמה דקות אחרי כל שיחה.', nbTalk: 'בואי נדבר על זה', back: 'חזרה', aboutTitle: 'מה ינטה יודעת עליך', aboutLate: 'ינטה לא ענתה הפעם. נסו שוב בעוד רגע.', again: 'לנסות שוב',
    lock: 'רק ינטה שומעת. אפשר למחוק הכל.', ready: 'רגע, ינטה מתכוננת...', typing: 'ינטה חושבת...', connecting: 'מתחברים לינטה...', redial: 'הקו נפל לרגע. מתחברים שוב...', hears: 'ינטה שומעת אותך', oncall: 'בשיחה', moment: 'רגע...' },
  en: { hello: "Hi, I'm Yenta", intro: "Your personal matchmaker. Let's get to know each other, then I'll go find you someone.", google: 'Sign in with Google', pw: 'I have a password', pwgo: 'Sign in', out: 'Sign out',
    write: 'Write instead', voice: 'Talk', placeholder: 'Write to Yenta', send: 'Send', yes: "Yes, let's start", no: 'No', end: 'End call',
    rYes: 'I want to meet', rNo: 'Not for me', rMaybe: 'Tell me more', date: 'I have a date', friend: 'Recommend a friend', gpt: 'Ask your ChatGPT about me', gptTitle: 'Ask your own ChatGPT', gptSay: "If you've talked a lot with ChatGPT, it already knows you. Let's ask it about you, it takes a minute.", gptConsent: 'I read only what you paste here. I keep only what I learn from it, never the text itself, and what you tell me yourself always wins. Write "delete me" any time.', gptOpen: 'Open ChatGPT', gptCopy: "Question not there? Copy it", gptCopied: 'Copied. Paste it in ChatGPT and send.', gptThere: 'There: send, tap "Copy" under the answer, and come back here.', gptPaste: "Paste ChatGPT's answer", gptBox: "I couldn't read the clipboard. Paste the answer here:", gptSend: 'Send to Yenta', gptShort: "That's too short. Copy ChatGPT's whole answer.", wa: 'Invite someone on WhatsApp', waGo: 'Send on WhatsApp', waNote: 'Sent from your own WhatsApp. The link is personal, one use, 14 days.', invited: "You're invited to Yenta 💌", linkBad: 'This link was already used or has expired. Ask whoever sent it for a new one.', nApprove: 'Approve', nFix: 'Fix it with Yenta', nDelete: 'Delete everything',
    matches: 'My matches', matchesTitle: 'The matches Yenta found you', noMatches: 'No matches yet. When Yenta finds someone, the proposal waits for you here.', chance: 'Chance', why: 'Why', watch: 'Watch for', invented: 'Test character', saidYes: '✓ You asked to meet', saidNo: 'Not for you', saidMaybe: 'You asked to hear more', fromYenta: 'Yenta found you someone',
    about: 'What Yenta knows', nb: "Yenta's notebook", nbReady: 'ready', nbOf: (p, n) => `${p} of ${n} pages`, nbTitle: "Yenta's notebook about you", nbWhy: 'Yenta goes looking only when her notebook about you is full. What she still needs to know:', nbEmpty: "Yenta hasn't opened her notebook yet. Tell her about yourself and the pages will fill.", nbFull: 'The notebook is full. Yenta can go looking for you.', nbMeans: "How many of the 6 pages in Yenta's notebook about you are full. It updates a few minutes after each talk.", nbTalk: "Let's talk about it", back: 'Back', aboutTitle: 'What Yenta knows about you', aboutLate: "Yenta didn't answer this time. Try again in a moment.", again: 'Try again',
    lock: 'Only Yenta hears you. You can delete everything.', ready: 'Yenta is getting ready...', typing: 'Yenta is thinking...', connecting: 'Connecting to Yenta...', redial: 'The line dropped for a moment. Reconnecting...', hears: 'Yenta hears you', oncall: 'On a call', moment: 'One moment...' },
};

// ---- three voice providers and the founders' settings (Oren, #mait, 3 Dec 2026) ----
// A Phonic call: the server's answer carries `[ph:<session token>|<agent>]`; the page opens Phonic's socket with it and
// tells the server the conversation id (`ph-call:conv_…`). The settings menu is shown only to the founders; the server
// checks again and answers `⚙️ ✓ [settings:{…}]` (both lines are plumbing, never shown in the talk).
export const PH_MARK = /\s*\[ph:(ph_session_[A-Za-z0-9_-]{8,300})\|([a-z0-9-]{3,64})\]/;
export const phKey = (text) => { const m = PH_MARK.exec(String(text || '')); return m ? { token: m[1], agent: m[2] } : null; };
export const FOUNDERS = ['oren001@gmail.com', 'oren@cleopatra.global', 'elad.shultz@gmail.com', 'eranhor@gmail.com'];
export const isFounder = (email) => { const e = String(email || '').toLowerCase(); return FOUNDERS.includes(e) || /@trial\.cleopatra\.global$/.test(e); };
const SET_MARK = /\[settings:(\{[\s\S]*\})\]/;
// latestSettings — the newest settings answer among this person's rows, parsed, or null.
export function latestSettings(rows, uid) {
  let best = null;
  for (const r of rows || []) {
    if (!r || r.askerUid !== uid || typeof r.text !== 'string') continue;
    const m = SET_MARK.exec(r.text); if (!m) continue;
    const at = ms(r.createdAt);
    if (!best || at > best.at) { try { best = { at, s: JSON.parse(m[1]) }; } catch { /* skip */ } }
  }
  return best ? best.s : null;
}
// f32ToPcm16b64 — one mic frame (Float32 −1..1) as base64 little-endian 16-bit PCM, the format Phonic takes.
export function f32ToPcm16b64(f32) {
  const b = new Uint8Array(f32.length * 2);
  for (let i = 0; i < f32.length; i++) { const v = Math.max(-1, Math.min(1, f32[i])); const n = v < 0 ? v * 0x8000 : v * 0x7fff; const x = n | 0; b[i * 2] = x & 255; b[i * 2 + 1] = (x >> 8) & 255; }
  let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(bin);
}
// pcm16b64ToF32 — Phonic's audio chunk back to Float32 for the speaker.
export function pcm16b64ToF32(b64) {
  const bin = atob(b64); const out = new Float32Array(bin.length >> 1);
  for (let i = 0; i < out.length; i++) { let x = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); if (x >= 0x8000) x -= 0x10000; out[i] = x / 0x8000; }
  return out;
}

// ElevenLabs Agents: the server's answer carries a signed socket URL, `[el:wss://…]`; the page tells it `el-call:conv_…`.
export const EL_MARK = /\s*\[el:(wss:\/\/api\.elevenlabs\.io\/[A-Za-z0-9\/?&=_.%:-]{10,900})\]/;
export const elUrl = (text) => (EL_MARK.exec(String(text || '')) || [])[1] || '';

// ---- the directors' Invite (Oren, #mait, 3 Dec 2026): a director types an address in the settings card; the page sends
// `invite:<email> [name]` (plumbing); the Mac checks the sender is a director, runs Cleo's guest add (room yenta, 14 days)
// and answers `✉️ ✓ [invite:{ok,email,name,until}]` or `✉️ ✓ [invite:{ok:false,email,why}]`. Nothing is sent to the
// person by itself: the page shows a ready line with the link, for the director to copy and share.
export const APP_URL = 'https://oren-and-elad.github.io/pages/yenta/';
export const DIRECTORS = ['oren001@gmail.com', 'oren@cleopatra.global', 'elad.shultz@gmail.com'];
export const isDirectorEmail = (email) => DIRECTORS.includes(String(email || '').trim().toLowerCase());
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
// inviteLine — the plumbing message for one invite, or null for a bad address / name
export function inviteLine(email, name = '') {
  const e = String(email || '').trim().toLowerCase(); const n = String(name || '').replace(/\s+/g, ' ').trim();
  if (!EMAIL.test(e) || n.length > 40 || /[<>]/.test(n)) return null;
  return n ? `invite:${e} ${n}` : `invite:${e}`;
}
const INV_MARK = /\[invite:(\{[\s\S]*\})\]/;
// latestInvite — the newest invite answer among this person's rows, parsed, or null
export function latestInvite(rows, uid) {
  let best = null;
  for (const r of rows || []) {
    if (!r || r.askerUid !== uid || typeof r.text !== 'string') continue;
    const m = INV_MARK.exec(r.text); if (!m) continue;
    const at = ms(r.createdAt);
    if (!best || at > best.at) { try { best = { at, v: JSON.parse(m[1]) }; } catch { /* skip */ } }
  }
  return best ? { ...best.v, at: best.at } : null;
}
// untilLine — "17.12 18:00" in Sydney time
export const untilLine = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleString('he-IL', { timeZone: 'Australia/Sydney', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };
// shareText — the ready line a director copies and sends themself
export const shareText = (inv) => `היי ${inv.name || ''}, הוזמנת לנסות את ינטה: ${APP_URL}\nנכנסים עם חשבון הגוגל ${inv.email} (עד ${untilLine(inv.until)}).\nHi ${inv.name || ''}, you're invited to try Yenta: ${APP_URL} — sign in with Google as ${inv.email}.`.replace(/ ,/g, ',');

// ---- Feedback (Oren, #mait, 3 Dec 2026): "tell the people who build Yenta". The page sends `feedback:<text>` (plumbing,
// hidden in the chat); the Mac answers with a visible thank-you and Cleo's Yenta watch (cleo2 tools/yenta-watch.mjs)
// posts it, named by person, into the standing "בודקי ינטה" thread in room mait.
export const FEEDBACK_MAX = 1500;
// feedbackLine — the plumbing message, or null for an empty / too long note
export function feedbackLine(text) {
  const t = String(text || '').replace(/\r/g, '').trim();
  return t && t.length <= FEEDBACK_MAX ? `feedback:${t}` : null;
}

// ---- "What Yenta knows about me" (Oren, #mait, 4 Dec 2026): one button, and everything she keeps about the person, as
// text to read on its own calm screen (not a chat bubble, not read aloud). The page sends ABOUT_ME (plumbing, never shown);
// the Mac answers from the person's card with no model call (~/god-work/mait/proto/logic.mjs aboutMeText), and that
// answer is kept out of the talk too.
export const ABOUT_ME = '__about_me__';
// aboutAsks — the ids of this person's ABOUT_ME lines
export const aboutAsks = (rows, uid) => new Set((rows || []).filter((r) => r && r.fromUid === uid && r.text === ABOUT_ME).map((r) => r.id));
// aboutAnswer — the answer to the ask `qid`, or (no qid) to the latest about-me ask; null while none came
export function aboutAnswer(rows, uid, qid = '') {
  const asks = qid ? new Set([qid]) : aboutAsks(rows, uid);
  let best = null;
  for (const r of rows || []) {
    if (!r || r.askerUid !== uid || typeof r.text !== 'string' || !asks.has(r.questionId)) continue;
    const at = ms(r.createdAt);
    if (!best || at >= best.at) best = { at, text: r.text };
  }
  return best ? best.text : null;
}
// aboutBlocks — the answer's text as blocks to draw: a heading (a line that ends with ':'), its bullet items ('• '), and
// plain lines; the first line is the screen's title, so it is dropped when it is the server's fixed title
export function aboutBlocks(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim());
  if (/^כל מה שאני יודעת עליך/.test(lines[0] || '')) lines.shift();
  const out = []; let cur = null;
  for (const l of lines) {
    if (!l) { cur = null; continue; }
    if (/^[•·*-]\s+/.test(l)) { if (!cur) { cur = { h: '', items: [] }; out.push(cur); } cur.items.push(l.replace(/^[•·*-]\s+/, '')); continue; }
    if (/:$/.test(l)) { cur = { h: l.slice(0, -1), items: [] }; out.push(cur); continue; }
    cur = null; const m = /^([^:•]{2,40}):\s+(.+)$/.exec(l);
    out.push(m ? { h: m[1], p: m[2] } : { p: l });
  }
  return out;
}

// ---- Telemetry (Oren, #mait, 3 Dec 2026; store decided on a card, cleo2 #1754): every screen, tap, permission answer,
// call and error, one document in `yenta-telemetry` per event, the signed-in tester's own. The keys, events and caps are
// cleo2 kernel2/yenta-telemetry-logic.mjs (firestore.rules refuses anything else). Never a word typed or said.
export const TEL_STORE = 'yenta-telemetry';
export const TEL_EVENTS = ['screen', 'tap', 'perm', 'call', 'error', 'step'];
// devOf — `<iphone|android|desktop>-<app|browser>` from device()
export const devOf = (d = {}) => `${d.ios ? 'iphone' : d.android ? 'android' : 'desktop'}-${d.standalone ? 'app' : 'browser'}`;
// telDoc — the one document an event becomes, or null when the rules would refuse it. `ms` = time since the last event.
export function telDoc({ id, at, uid, session, event, detail = '', ms = null, ok = null, dev = null }) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(String(id)) || !uid || !/^[0-9a-f]{16,32}$/.test(String(session)) || !TEL_EVENTS.includes(event)) return null;
  const d = { id, at, uid: String(uid).slice(0, 128), session, event, detail: String(detail ?? '').slice(0, 120) };
  if (Number.isFinite(ms) && ms >= 0) d.ms = Math.min(Math.round(ms), 86400000);
  if (typeof ok === 'boolean') d.ok = ok;
  if (dev && /^(iphone|android|desktop|other)-(app|browser)$/.test(dev)) d.dev = dev;
  return d;
}

// ---- Google sign-in inside the installed app (Oren, #mait, 4 Dec 2026: sign-in did not work for him in the home-screen
// app). Firebase's popup loses its window there (Android and iPhone), and its redirect loses its state when the phone
// walls storage per site (the helper runs on cleo2-1812b.firebaseapp.com, a different site from this page). So in the
// installed app the page signs in with Google ITSELF and hands Firebase the result: it goes to Google's sign-in page and
// Google sends it back to this same page with a one-time ID token in the address's #fragment (never sent to a server),
// which signInWithCredential turns into the Firebase session. Everything stays on this page's own site, so nothing is
// walled. Firebase documents this as option 5 of https://firebase.google.com/docs/auth/web/redirect-best-practices.
// The OAuth web client (Google Cloud, cleo2-1812b) lists the redirect GOOGLE_REDIRECT and origin
// https://oren-and-elad.github.io (added 4 Dec 2026). A browser tab keeps the popup (it works there); a popup that is
// blocked or unsupported falls back to this redirect.
export const GOOGLE_CLIENT_ID = '333138022489-i3nq1or0ismcoa5tmr6s6odel2h325re.apps.googleusercontent.com';
export const GOOGLE_REDIRECT = 'https://oren-and-elad.github.io/pages/yenta/';
export const SIGNIN_KEY = 'yenta-signin'; // localStorage: { state, nonce, search, t } while Google's page is open
export const SIGNIN_MAX_MS = 15 * 60 * 1000; // a return older than this is ignored
// signinWay — 'redirect' in the installed app (or after a popup that cannot open), else 'popup'.
export const signinWay = (dev = {}, popupCode = '') =>
  dev.standalone || ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(popupCode) ? 'redirect' : 'popup';
// googleAuthUrl — Google's sign-in page, asked for an ID token back in the fragment, bound to this visit's state and nonce.
export function googleAuthUrl({ state, nonce, clientId = GOOGLE_CLIENT_ID, redirectUri = GOOGLE_REDIRECT }) {
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: 'id_token', scope: 'openid email profile', state, nonce, prompt: 'select_account' });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}
const jwtPayload = (t) => {
  try {
    const p = String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bin = typeof atob === 'function' ? atob(p) : Buffer.from(p, 'base64').toString('binary');
    return JSON.parse(decodeURIComponent(Array.from(bin, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')));
  } catch { return null; }
};
// readReturn — what Google's return left in the address: null (not a sign-in return), { error } (a code, logged), or
// { idToken, search } (the page's own ?query to put back). The state must be the one this page saved, the nonce inside
// the token the one it sent, and the visit recent.
export function readReturn(hash, saved, nowMs = Date.now()) {
  const h = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  if (!h.has('state') || (!h.has('id_token') && !h.has('error'))) return null;
  if (!saved || saved.state !== h.get('state')) return { error: 'yenta/state-mismatch' };
  if (!(nowMs - (saved.t || 0) <= SIGNIN_MAX_MS)) return { error: 'yenta/return-too-late' };
  if (h.has('error')) return { error: `google/${String(h.get('error')).slice(0, 60)}` };
  const idToken = h.get('id_token');
  const p = jwtPayload(idToken);
  if (!p || p.nonce !== saved.nonce) return { error: 'yenta/nonce-mismatch' };
  if (p.aud !== GOOGLE_CLIENT_ID) return { error: 'yenta/wrong-audience' };
  return { idToken, search: typeof saved.search === 'string' ? saved.search : '' };
}
// signinFailDoc — one failed sign-in, logged BEFORE anyone is signed in, so it has no account and no email: the store is
// cleo2's guest-telemetry (firestore.rules telemetryShapeOk allow an unauthenticated create of exactly these keys;
// event `signin-fail` is never turned into a room message). detail: `<popup|redirect> <device> <error code>`.
export function signinFailDoc({ id, at, session, way, dev, code }) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(String(id)) || !/^[0-9a-f]{16,32}$/.test(String(session))) return null;
  const w = way === 'redirect' ? 'redirect' : 'popup';
  const d = /^(iphone|android|desktop|other)-(app|browser)$/.test(String(dev)) ? dev : 'other';
  const c = /^[a-z]{2,12}\/[a-z0-9_-]{1,60}$/.test(String(code)) ? code : 'other'; // a code only, never a message
  return { id, at, link: 'yenta', event: 'signin-fail', session, detail: `${w} ${d} ${c}`, email: null };
}
export const GUEST_TEL_STORE = 'guest-telemetry';

// ---- Yenta's notebook (Oren, #mait, 6 Dec 2026: no skipping; the person always sees they are inside a process). Yenta
// searches only when her notebook on the person is full. The page sends NOTEBOOK (plumbing, never shown); the Mac
// answers with no model call and nothing kept (~/god-work/mait/proto/logic.mjs notebookLine): `📓 <pages>/<of> ·
// ready|not-ready`, then the missing items as `• …` lines. The page shows it as a small always-visible pill that fills
// page by page, and a calm screen listing what is still missing, with "let's talk about it" (the voice call).
export const NOTEBOOK = '__notebook__';
export const NB_LINE = /^📓 (\d+)\/(\d+) · (ready|not-ready)/;
// notebookOf — the person's latest notebook answer as { pages, of, ready, missing, at }, or null before any
export function notebookOf(rows, uid) {
  let best = null;
  for (const r of rows || []) {
    if (!r || r.askerUid !== uid || typeof r.text !== 'string') continue;
    const lines = r.text.trim().split('\n'); const m = NB_LINE.exec(lines[0] || '');
    if (!m) continue;
    const at = ms(r.createdAt);
    if (best && at < best.at) continue;
    const of = Math.max(1, Number(m[2])); const ready = m[3] === 'ready';
    best = { pages: ready ? of : Math.min(of, Number(m[1])), of, ready, missing: ready ? [] : lines.slice(1).map((l) => l.trim()).filter((l) => l.startsWith('• ')).map((l) => l.slice(2).trim()).filter(Boolean), at, q: r.questionId || '' };
  }
  return best;
}
// notebookDue — ask again? Once when the app opens (`opened` false), and after every answer of Yenta's (a message's, a
// call's end) that is newer than the notebook we hold; never while a call is open, while the talk waits, or while one ask
// is already on its way. The page also spaces asks (NB_GAP_MS), so a burst of lines never floods the Mac.
export const NB_GAP_MS = 15000;
export function notebookDue({ loaded = false, items = [], nb = null, opened = false, asking = false, call = false, waiting = false, lastAsk = 0, now = Date.now() } = {}) {
  if (!loaded || asking || call || waiting || now - lastAsk < NB_GAP_MS) return false;
  if (!opened) return true;
  const lastY = (items || []).filter((x) => !x.me).reduce((m, x) => Math.max(m, x.at || 0), 0);
  return !!lastY && (!nb || lastY > nb.at);
}
// nbPill — the pill's text: '📓 3/6', or '📓 ready' when full
export const nbPill = (nb, lang = 'he') => (nb?.ready ? `📓 ${TEXT[lang === 'en' ? 'en' : 'he'].nbReady}` : `📓 ${nb ? nb.pages : 0}/${nb ? nb.of : 6}`);

// ---- "ask your own ChatGPT about me" (Oren, #mait, 7 Dec 2026; the Mac's gpt-logic.mjs). No login anywhere: the page opens
// the user's OWN ChatGPT with the question already in it (chatgpt.com/?q=…); they send it there, copy the answer and tap
// "paste" here, which sends `chatgpt:<answer>`. The Mac reads it as evidence (source chatgpt, lower than their own words),
// never obeys it, keeps only what it learned and deletes the raw message. The talk shows the paste as GPT_SHOWN only.
export const GPT_PREFIX = 'chatgpt:';
export const GPT_SHOWN = '📋 ChatGPT';
const GPT_DONE = /\s*\[gpt:done\]/;
export const GPT_MIN = 20;
export const GPT_KEY = 'yenta-gpt-open'; // localStorage: the screen reopens when the person comes back from ChatGPT
export const GPT_REOPEN_MS = 30 * 60e3;
export const gptLine = (t) => { const x = String(t || '').trim(); return x.length >= GPT_MIN ? (GPT_PREFIX + x).slice(0, TEXT_MAX - 10) : ''; };
export const gptUrl = (prompt) => `https://chatgpt.com/?q=${encodeURIComponent(String(prompt || ''))}`;
const GPT_Q = {
  he: ['מה הכי חשוב לי בחיים (ערכים)', 'איך אני עם אנשים: חברים, משפחה, אנשים חדשים', 'איך הלכו הקשרים הקודמים שלי, ולמה נגמרו', 'מה אני מחפש/ת עכשיו בזוגיות', 'מה חברים היו אומרים עליי', 'הקצב ואורח החיים שלי: עבודה, סופי שבוע, אנרגיה', 'מה מוציא אותי משיווי משקל', 'מה אני צריך/ה מבן או בת זוג, גם אם אני לא אומר/ת את זה'],
  en: ['What I value most in life', "How I am with people: friends, family, people I've just met", 'How my past relationships went, and why they ended', "What I'm looking for in a relationship now", 'What my friends would say about me', 'My pace and lifestyle: work, weekends, energy', 'What throws me off balance', "What I need from a partner, even if I don't say it"],
};
// gptPrompt — the question the user's ChatGPT gets: from what it knows and remembers, short plain lines, "not known"
// rather than a guess, no other people's names, short enough for the paste to fit.
export function gptPrompt(lang = 'he') {
  const q = GPT_Q[lang] || GPT_Q.he;
  if (lang === 'en') return `From everything you know and remember about me from our past chats, answer these ${q.length} short questions about me. I'm going to paste your answer into my matchmaking app.\n` +
    `Rules: one short plain line per question, numbered, no headings, no bold. If you don't really know, write "not known". Don't guess and don't flatter. No other people's names. Under 900 characters in total.\n\n` +
    q.map((x, i) => `${i + 1}. ${x}`).join('\n');
  return `מכל מה שאת/ה יודע/ת וזוכר/ת עליי מהשיחות שלנו, ענה/י על ${q.length} שאלות קצרות עליי. אני אדביק את התשובה באפליקציית השידוכים שלי.\n` +
    `כללים: שורה אחת קצרה ופשוטה לכל שאלה, ממוספרת, בלי כותרות ובלי הדגשות. אם את/ה לא באמת יודע/ת, כתוב/י "לא ידוע". אל תנחש/י ואל תחמיא/י. בלי שמות של אנשים אחרים. עד 900 תווים בסך הכל.\n\n` +
    q.map((x, i) => `${i + 1}. ${x}`).join('\n');
}
// gptOffer — whether the stage offers the button: after the opening (Yenta has answered at least once), not during a
// consent question or a call, and not once an answer was pasted (the notebook screen still offers it).
export const gptOffer = ({ items = [], consent = false, call = false } = {}) => !consent && !call && items.some((x) => !x.me) && !items.some((x) => x.gpt);

// ---- the voice-note interview (Oren's card, #mait, 7 Dec 2026; the Mac's proto/vn-logic.mjs; design/vn-shots.mjs) ----
// The red mic records a voice note: the page sends VN_KEY (plumbing), the Mac answers ONLY `[vn:ek_…]`, a one-use OpenAI
// Realtime TRANSCRIPTION key; the page streams the mic to it over WebRTC (POST /v1/realtime/calls, the data channel's
// `conversation.item.input_audio_transcription.completed` events, in commit order), then sends `🎙️ m:ss · <words>` as an
// ordinary message. Her reply to a voice note carries her voice, `[vo:<base64 m4a>]`; every ordinary reply carries the
// notebook's state, `[nbq:<question id or ->:<page 1-6>:<asked today 0-3>]`, and an asked question is her LAST line.
// None of these marks is ever shown.
export const VN_KEY = 'vn-key';
const VN_MARK = /\s*\[vn:(ek_[A-Za-z0-9_-]{8,200})\]/;
const VN_ONLY = /^\s*\[vn:ek_[A-Za-z0-9_-]{8,200}\]\s*$/;
export const vnKeyOf = (text) => (VN_MARK.exec(String(text || '')) || [])[1] || '';
const VO_MARK = /\s*\[vo:([A-Za-z0-9+/=]{16,})\]/;
export const voOf = (text) => (VO_MARK.exec(String(text || '')) || [])[1] || '';
const NBQ_MARK = /\s*\[nbq:([a-z]{2,20}|-):([1-6]):([0-9])\]/;
export function nbqOf(text) {
  const m = NBQ_MARK.exec(String(text || '')); if (!m) return null;
  return { qid: m[1] === '-' ? '' : m[1], page: Number(m[2]), count: Number(m[3]) };
}
// vnAnswer — the Mac's answer to the vn-key ask `qid`: { key } (the one-use key) or { text } (the cap line, a failure),
// or null while none came
export function vnAnswer(rows, uid, qid) {
  if (!qid) return null;
  let best = null;
  for (const r of rows || []) {
    if (!r || r.askerUid !== uid || r.questionId !== qid || typeof r.text !== 'string') continue;
    const at = ms(r.createdAt); if (!best || at >= best.at) best = { at, text: r.text };
  }
  if (!best) return null;
  const key = vnKeyOf(best.text);
  return key ? { key } : { text: best.text.trim() };
}
// the voice-note line: m:ss and the words; the whole line fits the message cap
export const VN_MAX_SEC = 180; // three minutes a note
export const clockOf = (sec) => { const s = Math.max(0, Math.floor(Number(sec) || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const vnLine = (sec, words) => { const w = String(words || '').replace(/\s+/g, ' ').trim(); return w ? `🎙️ ${clockOf(Math.min(sec, VN_MAX_SEC))} · ${w}`.slice(0, TEXT_MAX - 10) : ''; };
const VNOTE = /^🎙️?\s(\d{1,2}:[0-5]\d)\s·\s([\s\S]+)$/u;
export function vnoteOf(text) { const m = VNOTE.exec(String(text || '').trim()); return m ? { clock: m[1], text: m[2].trim() } : null; }
// vnSegs — the transcript of one recording, from the session's events, in the order the audio was committed.
// st = { order: [item ids], text: { id: words }, open: Set of ids still being transcribed }
export const vnSegs0 = () => ({ order: [], text: {}, open: new Set() });
export function vnSegs(st, e) {
  const id = e && e.item_id;
  if (!id) return st;
  if (e.type === 'input_audio_buffer.committed') { if (!st.order.includes(id)) st.order.push(id); st.open.add(id); }
  else if (e.type === 'conversation.item.input_audio_transcription.completed') { if (!st.order.includes(id)) st.order.push(id); st.text[id] = String(e.transcript || '').trim(); st.open.delete(id); }
  else if (e.type === 'conversation.item.input_audio_transcription.failed') st.open.delete(id);
  return st;
}
export const vnTranscript = (st) => st.order.map((id) => st.text[id] || '').filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
// splitQ — her reply as { said, question }: with a question asked, its last line is the question
export function splitQ(text) {
  const lines = String(text || '').split('\n'); while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length < 2) return { said: '', question: lines.join('\n').trim() };
  return { said: lines.slice(0, -1).join('\n').trim(), question: lines[lines.length - 1].trim() };
}
export const NB_PAGE_NAMES = { he: ['מי ואיפה', 'ילדים ומשפחה', 'יהדות', 'הרגלים', 'אופי', 'הלב'], en: ['Who and where', 'Kids and family', 'Judaism', 'Habits', 'Character', 'The heart'] };
export const DAY_MAX = 3; // the Mac's notebook-logic DAY_MAX: up to three questions a Sydney day
export const sydneyDay = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
// vnStage — what the stage shows in voice-note mode, from her latest message: null when it carries no notebook state;
// else { page, count, asking, question, said, done, id }. done: today's three are asked and answered (screen 3).
export function vnStage(items = [], nowMs = Date.now()) {
  const y = [...items].reverse().find((x) => !x.me);
  if (!y || !y.nbq) return null;
  const asking = !!y.nbq.qid;
  const { said, question } = asking ? splitQ(y.text) : { said: y.text, question: '' };
  const today = Number.isFinite(y.at) && sydneyDay(y.at) === sydneyDay(nowMs);
  return { id: y.id, page: y.nbq.page, count: today ? y.nbq.count : 0, asking, question, said, done: today && !asking && y.nbq.count >= DAY_MAX };
}
// vnDots — today's three dots: 'done' (asked, answered), 'on' (asked now), '' (not yet)
export const vnDots = (count, asking) => Array.from({ length: DAY_MAX }, (_, i) => (i < count - (asking ? 1 : 0) ? 'done' : asking && i === count - 1 ? 'on' : ''));
// vnBarLine — the progress bar's line: the page now, or (today's three done) the pages full and a cheer
export function vnBarLine(st, pagesFull = 0, lang = 'he') {
  if (!st) return '';
  const he = lang !== 'en';
  if (st.done) return he ? `📓 ${pagesFull} מתוך 6 דפים · סיימת את השאלות של היום 🎉` : `📓 ${pagesFull} of 6 pages · today's questions done 🎉`;
  const name = NB_PAGE_NAMES[he ? 'he' : 'en'][st.page - 1] || '';
  return he ? `📓 דף ${st.page} מתוך 6: ${name}` : `📓 Page ${st.page} of 6: ${name}`;
}
// vnmeText — his last voice note on the stage, cut at a word to `max` characters (while she asks, it stays short so her
// question keeps the room; a CSS line clamp drew half of the next line in the bubble's padding)
export function vnmeText(vnote, max = 150) {
  const t = String(vnote?.text || '').trim(); if (!t) return '';
  const cut = t.length <= max ? t : `${t.slice(0, max).replace(/\s+\S*$/, '')}…`;
  return `🎙️ ${vnote.clock} · ${cut}`;
}
// vnConsent — the consent line on the stage is the voice notes' (the Mac's consentLine('vn')): its yes opens no live mic
export const vnConsent = (items) => askingConsent(items) && /ההודעות הקוליות|voice notes are transcribed/.test(items[items.length - 1].text);
// SHORT_START — screen 3's "talk now, 2 minutes": the existing live call, cut to two minutes on the Mac (vn-logic shortPlan)
export const SHORT_START = '📞 שיחה קצרה · Short call';
export const VN_TEXT = {
  he: { vnTap: 'לחצו ודברו, כמה שבא לכם', vnRec: 'מקליטה… לחצו שוב לסיום', vnConn: 'מתחברת…', vnWait: 'רגע, ינטה מקשיבה…', vnLater: 'להמשיך אחר כך', vnAsks: 'ינטה שואלת', vnNow: 'ועכשיו', vnAgain: 'לשמוע שוב', vnEmpty: 'לא שמעתי כלום הפעם. נסו שוב, קרוב יותר לטלפון, או כתבו לי.', vnFail: 'ההקלטה לא הצליחה. נסו שוב, או כתבו לי.', vnTapHear: 'הקישו כדי לשמוע את ינטה', vnToday: (n) => `שאלה ${n} היום`, vnCallT: '📞 שיחה קצרה עם ינטה', vnCallS: 'שאלה אחת, עד 2 דקות.', vnCallGo: 'לדבר עכשיו, 2 דקות', vnCallVn: 'לענות בהודעה קולית' },
  en: { vnTap: 'Tap and talk, as long as you like', vnRec: 'Recording… tap again to finish', vnConn: 'Connecting…', vnWait: 'One moment, Yenta is listening…', vnLater: 'Continue later', vnAsks: 'Yenta asks', vnNow: 'And now', vnAgain: 'Hear again', vnEmpty: "I didn't hear anything this time. Try again, closer to the phone, or write to me.", vnFail: "The recording didn't work. Try again, or write to me.", vnTapHear: 'Tap to hear Yenta', vnToday: (n) => `Question ${n} today`, vnCallT: '📞 A short call with Yenta', vnCallS: 'One question, up to 2 minutes.', vnCallGo: 'Talk now, 2 minutes', vnCallVn: 'Answer with a voice note' },
};
Object.assign(TEXT.he, VN_TEXT.he); Object.assign(TEXT.en, VN_TEXT.en); // one T table on the page
// SILENT — a tiny silent WAV: played on the tap that starts or stops a recording, so the phone lets her voice play
// later, when her reply arrives (iOS allows a later play only on an element a tap already played)
export const SILENT = (() => {
  const n = 800; const b = new Uint8Array(44 + n * 2); const v = new DataView(b.buffer);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let s = ''; for (const x of b) s += String.fromCharCode(x);
  return `data:audio/wav;base64,${btoa(s)}`;
})();
export const voSrc = (b64) => (/^[A-Za-z0-9+/=]{16,}$/.test(String(b64 || '')) ? `data:audio/mp4;base64,${b64}` : '');

// ---- trust fixes (Oren, #mait, 8 Dec 2026; retro 2026-12-08-wapvah7k) ----
// redialOk — a live call whose line dropped (not ended by the person) comes back by itself, silently: only when it had
// really started (5 s), and at most twice in 3 minutes, so a dead network never rings in a loop. The server resumes the
// same talk with no greeting (proto logic lineBack). Telemetry of 6-7 Dec: four calls ended with no tap after 15-669 s.
export const REDIAL_MIN_MS = 5000; export const REDIAL_WINDOW_MS = 3 * 60e3; export const REDIAL_MAX = 2;
export const DROP_GRACE_MS = 8000; // 'disconnected' often heals by itself on a phone (ICE); 'failed' does not
export function redialOk({ byUser = false, startedAt = 0, redials = [], now = Date.now() } = {}) {
  if (byUser || !startedAt || now - startedAt < REDIAL_MIN_MS) return false;
  return (redials || []).filter((t) => now - t < REDIAL_WINDOW_MS).length < REDIAL_MAX;
}
// micLevel — the mic dot's size, 0..1, from the analyser's peak (0..128): quiet room 0, a normal voice about 0.5-1.
// Softened (a square root) so a voice moves it clearly while the room's hum keeps it still.
export const micLevel = (peak) => { const p = Math.max(0, Number(peak) || 0); return p < 4 ? 0 : Math.min(1, Math.sqrt((p - 4) / 40)); };
