// yenta/app.js — sign-in, send, and the live conversation (the pure rules are logic.mjs). Firebase project cleo2-1812b,
// the same sign-in as the GSA chat; who may ask is Cleo's (directors; guests in elad-oren-guests, tools/guests.mjs).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js';
import { initializeFirestore, doc, getDoc, onSnapshot, addDoc, collection, query, where, limit, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js';
import { ROOM, access, message, talk, INTERVIEW_START, speechLang, aloudText, unheard, opensInInterview, askingConsent } from './logic.mjs';

const FIREBASE = {"apiKey":"AIzaSyBHs-CAjmEtccqlzAaQ0zpgEKv32RX76Ko","authDomain":"cleo2-1812b.firebaseapp.com","projectId":"cleo2-1812b","storageBucket":"cleo2-1812b.firebasestorage.app","messagingSenderId":"333138022489","appId":"1:333138022489:web:754cafbfba335a0f856148"};
const app = initializeApp(FIREBASE);
const auth = getAuth(app);
const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
const $ = (id) => document.getElementById(id);
const say = (t) => { $('msg').textContent = t; };
let me = null; let stops = [];
const rows = { a: [], b: [] };
const loaded = { a: false, b: false }; // both sides read once ⇒ what is on screen is history, never read aloud
const known = new Set(); let primed = false; let opened = false; // opened: this sign-in already started the first interview

$('google').onclick = () => { say(''); signInWithPopup(auth, new GoogleAuthProvider()).catch((e) => say(e?.code === 'auth/popup-blocked' ? 'הדפדפן חסם את החלון. Allow pop-ups and try again.' : 'הכניסה לא הצליחה. Sign-in failed.')); };
$('pwgo').onclick = () => { say(''); signInWithEmailAndPassword(auth, $('em').value.trim(), $('pw').value).catch(() => say('אימייל או סיסמה לא נכונים. Wrong email or password.')); };
$('out').onclick = () => signOut(auth);

onAuthStateChanged(auth, async (user) => {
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
  // line, its "yes" button is the tap that lets the phone speak, and Yenta's opening is read aloud. A returning person
  // lands in their chat as it was.
  if (!opened && opensInInterview({ loaded: loaded.a && loaded.b, items })) { opened = true; aloud = true; localStorage.setItem('yenta-aloud', 'on'); showAloud(); send(INTERVIEW_START); }
  if (!items.length) items.push({ me: false, text: 'רגע, ינטה מתכוננת לראיון... · Yenta is getting ready...' });
  for (const x of items) { const b = document.createElement('div'); b.className = `b ${x.me ? 'me' : 'them'}`; b.dir = 'auto'; b.textContent = x.text; c.appendChild(b); }
  if (waiting) { const t = document.createElement('div'); t.className = 'typing'; t.textContent = 'ינטה כותבת... · Yenta is typing...'; c.appendChild(t); }
  $('go').disabled = waiting;
  $('consent').hidden = waiting || !askingConsent(items);
  c.scrollTop = c.scrollHeight;
  if (!primed) { if (loaded.a && loaded.b) { items.forEach((x) => known.add(x.id)); primed = true; } return; }
  for (const x of unheard(items, known)) { known.add(x.id); if (aloud) speak(x.text); }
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

// ---- voice: hold to talk with the phone's own recogniser; Yenta's answers read aloud by the phone (architecture V1).
// No audio ever leaves the phone for us: the recogniser (Google on Android, Apple on iPhone) gives text, and the text
// goes as an ordinary message. The server shows the consent line before the first voice interview.
let lang = localStorage.getItem('yenta-lang') === 'en-US' ? 'en-US' : 'he-IL';
let aloud = localStorage.getItem('yenta-aloud') !== 'off';
const showLang = () => { $('lang').textContent = lang === 'he-IL' ? '🗣️ עברית' : '🗣️ English'; };
const showAloud = () => { $('aloud').setAttribute('aria-pressed', String(aloud)); };
showLang(); showAloud();
$('lang').onclick = () => { lang = lang === 'he-IL' ? 'en-US' : 'he-IL'; localStorage.setItem('yenta-lang', lang); showLang(); };
$('aloud').onclick = () => { aloud = !aloud; localStorage.setItem('yenta-aloud', aloud ? 'on' : 'off'); showAloud(); if (!aloud) window.speechSynthesis?.cancel(); };
const consent = async (yes) => { if (yes) { unlock(); aloud = true; localStorage.setItem('yenta-aloud', 'on'); showAloud(); } $('consent').hidden = true; await send(yes ? 'כן' : 'לא'); };
$('cyes').onclick = () => consent(true);
$('cno').onclick = () => consent(false);
$('iv').onclick = async () => { unlock(); aloud = true; localStorage.setItem('yenta-aloud', 'on'); showAloud(); await send(INTERVIEW_START); };

function speak(text, quick = false) {
  if (!('speechSynthesis' in window)) return;
  const l = speechLang(text);
  const u = new SpeechSynthesisUtterance(aloudText(text, l));
  u.lang = l; u.rate = quick ? 1.1 : 1;
  const v = speechSynthesis.getVoices().find((x) => x.lang?.replace('_', '-').startsWith(l.slice(0, 2)));
  if (v) u.voice = v;
  if (!quick) speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
let unlocked = false; // iPhone speaks only after a tap has spoken once
function unlock() { if (unlocked || !('speechSynthesis' in window)) return; unlocked = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SR) {
  $('mic').hidden = false;
  let rec = null; let heard = ''; let downAt = 0;
  const start = (e) => {
    e.preventDefault(); unlock(); window.speechSynthesis?.cancel();
    if (rec || $('go').disabled) return;
    heard = ''; downAt = Date.now();
    rec = new SR(); rec.lang = lang; rec.continuous = true; rec.interimResults = true;
    rec.onresult = (ev) => { heard = Array.from(ev.results).map((r) => r[0].transcript).join(' ').trim(); $('q').value = heard; };
    rec.onerror = (ev) => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') say('אין גישה למיקרופון. אשרו מיקרופון לאתר. · Allow the microphone for this site.'); };
    rec.onend = async () => {
      rec = null; $('mic').classList.remove('on');
      if (heard) { const t = heard; heard = ''; if (await send(t)) { $('q').value = ''; if (aloud) speak(lang === 'he-IL' ? 'הממ, רגע.' : 'Hmm, one moment.', true); } }
      else if (Date.now() - downAt < 700) say('החזיקו את המיקרופון לחוץ בזמן שמדברים. · Hold the mic while you talk.');
    };
    try { rec.start(); $('mic').classList.add('on'); say(''); } catch { rec = null; }
  };
  const stop = () => { if (rec) { try { rec.stop(); } catch { /* already stopped */ } } };
  $('mic').addEventListener('pointerdown', start);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('mic').addEventListener(ev, stop);
  $('mic').addEventListener('contextmenu', (e) => e.preventDefault());
} else {
  $('iv').title = 'הדפדפן הזה לא תומך בזיהוי דיבור. נסו Chrome או Safari. · Use Chrome or Safari for voice.';
}
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); $('ask').requestSubmit(); } });
