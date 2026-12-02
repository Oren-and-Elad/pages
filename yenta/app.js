// yenta/app.js — sign-in, send, and the live conversation (the pure rules are logic.mjs). Firebase project cleo2-1812b,
// the same sign-in as the GSA chat; who may ask is Cleo's (directors; guests in elad-oren-guests, tools/guests.mjs).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js';
import { initializeFirestore, doc, getDoc, onSnapshot, addDoc, collection, query, where, limit, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js';
import { ROOM, access, message, talk } from './logic.mjs';

const FIREBASE = {"apiKey":"AIzaSyBHs-CAjmEtccqlzAaQ0zpgEKv32RX76Ko","authDomain":"cleo2-1812b.firebaseapp.com","projectId":"cleo2-1812b","storageBucket":"cleo2-1812b.firebasestorage.app","messagingSenderId":"333138022489","appId":"1:333138022489:web:754cafbfba335a0f856148"};
const app = initializeApp(FIREBASE);
const auth = getAuth(app);
const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
const $ = (id) => document.getElementById(id);
const say = (t) => { $('msg').textContent = t; };
let me = null; let stops = [];
const rows = { a: [], b: [] };

$('google').onclick = () => { say(''); signInWithPopup(auth, new GoogleAuthProvider()).catch((e) => say(e?.code === 'auth/popup-blocked' ? 'הדפדפן חסם את החלון. Allow pop-ups and try again.' : 'הכניסה לא הצליחה. Sign-in failed.')); };
$('pwgo').onclick = () => { say(''); signInWithEmailAndPassword(auth, $('em').value.trim(), $('pw').value).catch(() => say('אימייל או סיסמה לא נכונים. Wrong email or password.')); };
$('out').onclick = () => signOut(auth);

onAuthStateChanged(auth, async (user) => {
  stops.forEach((s) => s()); stops = []; me = null; rows.a = []; rows.b = [];
  $('chat').hidden = $('ask').hidden = $('out').hidden = true; $('in').hidden = false;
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
  say(''); $('in').hidden = true; $('chat').hidden = $('ask').hidden = $('out').hidden = false; $('q').focus();
  const msgs = collection(db, 'elad-oren-rooms', ROOM, 'messages');
  const watch = (k, field) => stops.push(onSnapshot(query(msgs, where(field, '==', user.uid), limit(500)),
    (s) => { rows[k] = s.docs.map((d) => ({ id: d.id, ...d.data() })); draw(); },
    () => say('לא הצלחתי לקרוא את השיחה. Could not read the chat.')));
  watch('a', 'fromUid'); watch('b', 'askerUid');
});

function draw() {
  const { items, waiting } = talk([...rows.a, ...rows.b], me.user.uid);
  const c = $('chat'); c.textContent = '';
  if (!items.length) items.push({ me: false, text: 'היי! אני ינטה. ספרו לי קצת על עצמכם ונתחיל 💘\nHi! I\'m Yenta. Tell me a little about yourself and we\'ll begin.' });
  for (const x of items) { const b = document.createElement('div'); b.className = `b ${x.me ? 'me' : 'them'}`; b.dir = 'auto'; b.textContent = x.text; c.appendChild(b); }
  if (waiting) { const t = document.createElement('div'); t.className = 'typing'; t.textContent = 'ינטה כותבת... · Yenta is typing...'; c.appendChild(t); }
  $('go').disabled = waiting;
  c.scrollTop = c.scrollHeight;
}

$('ask').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('q').value.trim();
  if (!text || !me || $('go').disabled) return;
  $('go').disabled = true;
  try {
    await addDoc(collection(db, 'elad-oren-rooms', ROOM, 'messages'), { ...message({ name: me.name, uid: me.user.uid, email: me.user.email, text, guest: me.guest }), createdAt: serverTimestamp() });
    $('q').value = '';
  } catch { say('ההודעה לא נשלחה. Not sent, try again.'); $('go').disabled = false; }
};
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); $('ask').requestSubmit(); } });
