// yenta/app.js — sign-in, send, and the live conversation (the pure rules are logic.mjs). Firebase project cleo2-1812b,
// the same sign-in as the GSA chat; who may ask is Cleo's (directors; guests in elad-oren-guests, tools/guests.mjs).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js';
import { initializeFirestore, doc, getDoc, onSnapshot, addDoc, collection, query, where, limit, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js';
import { ROOM, access, message, talk, INTERVIEW_START, callIdOf, unheard, opensInInterview, askingConsent, voiceLabel } from './logic.mjs';

const FIREBASE = {"apiKey":"AIzaSyBHs-CAjmEtccqlzAaQ0zpgEKv32RX76Ko","authDomain":"cleo2-1812b.firebaseapp.com","projectId":"cleo2-1812b","storageBucket":"cleo2-1812b.firebasestorage.app","messagingSenderId":"333138022489","appId":"1:333138022489:web:754cafbfba335a0f856148"};
const app = initializeApp(FIREBASE);
const auth = getAuth(app);
const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
const $ = (id) => document.getElementById(id);
const say = (t) => { $('msg').textContent = t; };
let me = null; let stops = [];
const rows = { a: [], b: [] };
const loaded = { a: false, b: false }; // both sides read once ⇒ what is on screen is history, never starts a call
const known = new Set(); let primed = false; let opened = false; // opened: this sign-in already started the first interview

$('google').onclick = () => { say(''); signInWithPopup(auth, new GoogleAuthProvider()).catch((e) => say(e?.code === 'auth/popup-blocked' ? 'הדפדפן חסם את החלון. Allow pop-ups and try again.' : 'הכניסה לא הצליחה. Sign-in failed.')); };
$('pwgo').onclick = () => { say(''); signInWithEmailAndPassword(auth, $('em').value.trim(), $('pw').value).catch(() => say('אימייל או סיסמה לא נכונים. Wrong email or password.')); };
$('out').onclick = () => signOut(auth);

onAuthStateChanged(auth, async (user) => {
  hangUp(false);
  stops.forEach((s) => s()); stops = []; me = null; rows.a = []; rows.b = []; loaded.a = loaded.b = false; known.clear(); primed = false; opened = false;
  $('chat').hidden = $('ask').hidden = $('out').hidden = $('voicebar').hidden = $('consent').hidden = true; $('in').hidden = false;
  if (!user) return;
  say('רגע... · One moment...');
  let director = null;
  try { const d = (await getDoc(doc(db, 'elad-oren-config', 'app'))).data()?.directors || {}; director = ({ 'oren001@gmail.com': 'Oren', ...d })[user.email] || null; } catch { /* a guest cannot read it */ }
  let guest = null; let room = null;
  if (!director) {
    try { guest = user.emailVerified && user.email ? (await getDoc(doc(db, 'elad-oren-guests', user.email.toLowerCase()))).data() || null : null; } catch { guest = null; }
    try { room = (await getDoc(doc(db, 'elad-oren-rooms', ROOM))).data() || {}; } catch { room = { guestsOff: true }; }
  }
  const a = access({ director: !!director, guest, room });
  if (a !== 'ask') { say(a === 'closed' ? 'הניסיון הסתיים, תודה! · This trial has ended. Thank you!' : `החשבון ${user.email} עוד לא מוזמן. · This account is not invited yet.`); $('out').hidden = false; return; }
  me = { user, name: director || guest.name.trim(), guest: !director };
  say(''); $('in').hidden = true; $('chat').hidden = $('ask').hidden = $('out').hidden = $('voicebar').hidden = false; $('q').focus();
  const msgs = collection(db, 'elad-oren-rooms', ROOM, 'messages');
  const watch = (k, field) => stops.push(onSnapshot(query(msgs, where(field, '==', user.uid), limit(500)),
    (s) => { rows[k] = s.docs.map((d) => ({ id: d.id, ...d.data() })); loaded[k] = true; draw(); },
    () => say('לא הצלחתי לקרוא את השיחה. Could not read the chat.')));
  watch('a', 'fromUid'); watch('b', 'askerUid');
});

function draw() {
  const { items, waiting } = talk([...rows.a, ...rows.b], me.user.uid);
  const c = $('chat'); c.textContent = '';
  // A first visit opens straight into the voice interview (Oren, 3 Dec 2026, #mait): the server answers with the consent
  // line, its "yes" button is the tap that opens the microphone, and Yenta's call opens with her voice. A returning person
  // lands in their chat as it was.
  if (!opened && opensInInterview({ loaded: loaded.a && loaded.b, items })) { opened = true; send(INTERVIEW_START); }
  if (!items.length) items.push({ me: false, text: 'רגע, ינטה מתכוננת לראיון... · Yenta is getting ready...' });
  for (const x of items) { const b = document.createElement('div'); b.className = `b ${x.me ? 'me' : 'them'}`; b.dir = 'auto'; b.textContent = x.text; c.appendChild(b); }
  if (waiting) { const t = document.createElement('div'); t.className = 'typing'; t.textContent = 'ינטה כותבת... · Yenta is typing...'; c.appendChild(t); }
  $('go').disabled = waiting;
  $('iv').textContent = voiceLabel(items);
  $('consent').hidden = waiting || !askingConsent(items);
  c.scrollTop = c.scrollHeight;
  if (!primed) { if (loaded.a && loaded.b) { items.forEach((x) => known.add(x.id)); primed = true; } return; }
  for (const x of unheard(items, known)) { known.add(x.id); if (x.key) call(x.key); }
}

async function send(text) {
  text = String(text || '').trim();
  if (!text || !me || $('go').disabled) return false;
  $('go').disabled = true;
  try {
    await addDoc(collection(db, 'elad-oren-rooms', ROOM, 'messages'), { ...message({ name: me.name, uid: me.user.uid, email: me.user.email, text, guest: me.guest }), createdAt: serverTimestamp() });
    return true;
  } catch { say('ההודעה לא נשלחה. Not sent, try again.'); $('go').disabled = false; return false; }
}
$('ask').onsubmit = async (e) => { e.preventDefault(); if (await send($('q').value)) $('q').value = ''; };

// ---- voice: a live call with OpenAI's speech-to-speech model (gpt-realtime) over WebRTC (Oren, 3 Dec 2026, #mait).
// The "yes" tap (or the interview button) opens the microphone, the tap the phone needs; the server's answer carries a
// two-minute one-use key, the page opens the call with it and tells the server the call id, and the server listens in to
// keep the transcript (Claude learns from it), count the cost and close at 15 minutes. Audio goes only to OpenAI.
let mic = null; let pc = null;
const audio = new Audio(); audio.autoplay = true; audio.playsInline = true;
const showCall = (on) => { $('iv').hidden = on; $('end').hidden = !on; $('ask').hidden = on; };
async function openMic() {
  if (mic) return true;
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); audio.play().catch(() => {}); return true; }
  catch { say('אין גישה למיקרופון. אשרו מיקרופון לאתר ונסו שוב. · Allow the microphone for this site and try again.'); return false; }
}
async function call(key) {
  if (pc) return;
  if (!(await openMic())) return;
  say('מתחברים לינטה... · Connecting to Yenta...');
  showCall(true);
  try {
    pc = new RTCPeerConnection();
    pc.ontrack = (e) => { audio.srcObject = e.streams[0]; audio.play().catch(() => say('הקישו כאן כדי לשמוע את ינטה · Tap to hear Yenta')); };
    pc.onconnectionstatechange = () => { if (pc && ['failed', 'closed', 'disconnected'].includes(pc.connectionState)) hangUp(true); };
    pc.addTrack(mic.getAudioTracks()[0], mic);
    const dc = pc.createDataChannel('oai-events');
    dc.onmessage = (m) => { let e; try { e = JSON.parse(m.data); } catch { return; } if (e.type === 'response.output_audio_transcript.done') say(e.transcript); };
    dc.onclose = () => hangUp(true);
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    const r = await fetch('https://api.openai.com/v1/realtime/calls', { method: 'POST', body: offer.sdp, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/sdp' } });
    if (!r.ok) throw new Error(String(r.status));
    await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
    say('🔴 בשיחה עם ינטה · On a call with Yenta');
    const id = callIdOf(r.headers.get('location'));
    if (id) await send(`rt-call:${id}`);
  } catch { hangUp(false); say('השיחה לא נפתחה. נסו שוב את הכפתור 🎙️. · The call did not open; try 🎙️ again.'); }
}
function hangUp(tell) {
  if (!pc) return;
  const p = pc; pc = null;
  try { p.close(); } catch { /* closed */ }
  mic?.getTracks().forEach((t) => t.stop()); mic = null; audio.srcObject = null;
  showCall(false);
  if (tell) { say(''); send('rt-end'); }
}
$('end').onclick = () => hangUp(true);
const consent = async (yes) => { $('consent').hidden = true; if (yes) await openMic(); await send(yes ? 'כן' : 'לא'); };
$('cyes').onclick = () => consent(true);
$('cno').onclick = () => consent(false);
$('iv').onclick = async () => { if (await openMic()) await send(INTERVIEW_START); };
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); $('ask').requestSubmit(); } });
