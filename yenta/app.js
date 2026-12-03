// yenta/app.js — sign-in, send, Yenta's face and the live conversation (the pure rules are logic.mjs, her drawing face.mjs). Firebase project cleo2-1812b,
// the same sign-in as the GSA chat; who may ask is Cleo's (directors; guests in elad-oren-guests, tools/guests.mjs).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js';
import { initializeFirestore, doc, getDoc, onSnapshot, addDoc, collection, query, where, limit, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js';
import { ROOM, access, message, talk, INTERVIEW_START, callIdOf, unheard, opensInInterview, askingConsent, voiceLabel, mood, lastYenta, oneLang, pickLang, TEXT, device, nextPerm, gateNow, subLine, b64urlBytes, PERM, steps, VAPID_PUBLIC } from './logic.mjs';
import { yentaSvg, EYES, MOUTH, HAND } from './face.mjs';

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

// ---- language and Yenta's face (design v5, #mait 2 Dec 2026; Oren 3 Dec: "she needs a face", voice first, writing too)
const LANG = pickLang(location.search, navigator.language);
const T = TEXT[LANG];
if (LANG === 'en') { document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr'; }
document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = T[el.dataset.t]; });
$('q').placeholder = T.placeholder;
$('face0').innerHTML = yentaSvg('wink');
$('face').innerHTML = yentaSvg('smile');
let face = 'smile';
function setMood(m) {
  if (m === face) return;
  face = m;
  const svg = $('face');
  svg.querySelector('#yeyes').innerHTML = EYES[m]; svg.querySelector('#ymouth').innerHTML = MOUTH[m]; svg.querySelector('#yhand').innerHTML = HAND[m];
}
// a blink every few seconds, never while her eyes are already closed (listen, proud)
(function blink() {
  setTimeout(() => {
    if (!['listen', 'proud'].includes(face) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      $('face').classList.add('blink'); setTimeout(() => $('face').classList.remove('blink'), 140);
    }
    blink();
  }, 3500 + Math.random() * 3500);
})();
const live = { speaking: false, ended: false, waiting: false, consent: false, said: '' }; // what the call and the talk are doing now
function showFace() { setMood(mood({ call: !!pc, speaking: live.speaking, waiting: live.waiting, consent: live.consent, ended: live.ended })); }
// her mouth follows her voice: the level of the call's sound, read each frame while she speaks
let meter = null;
function listenTo(stream) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const an = ctx.createAnalyser(); an.fftSize = 256; ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize); meter = { ctx, an, buf };
    const tick = () => {
      if (!meter) return;
      const lips = $('face').querySelector('#lips');
      if (lips) {
        let peak = 0; meter.an.getByteTimeDomainData(meter.buf); for (const v of meter.buf) peak = Math.max(peak, Math.abs(v - 128));
        const open = live.speaking ? (peak > 3 ? Math.min(1, peak / 40) : 0.35 + 0.25 * Math.sin(performance.now() / 140)) : 0;
        lips.setAttribute('ry', (2 + open * 7).toFixed(1));
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } catch { meter = null; }
}
function stopMeter() { try { meter?.ctx.close(); } catch { /* closed */ } meter = null; }
// voice first: the big mic is the one action; "write instead" opens the same talk as text
const writing = (on) => { $('app').classList.toggle('writing', on); $('chat').hidden = $('ask').hidden = !on; if (on) { $('q').focus(); $('stage').scrollTop = $('stage').scrollHeight; } };
$('kbd').onclick = () => writing(true);
$('tovoice').onclick = () => writing(false);

$('google').onclick = () => { say(''); signInWithPopup(auth, new GoogleAuthProvider()).catch((e) => say(e?.code === 'auth/popup-blocked' ? 'הדפדפן חסם את החלון. Allow pop-ups and try again.' : 'הכניסה לא הצליחה. Sign-in failed.')); };
$('pwgo').onclick = () => { say(''); signInWithEmailAndPassword(auth, $('em').value.trim(), $('pw').value).catch(() => say('אימייל או סיסמה לא נכונים. Wrong email or password.')); };
$('out').onclick = () => signOut(auth);

onAuthStateChanged(auth, async (user) => {
  hangUp(false);
  stops.forEach((s) => s()); stops = []; me = null; rows.a = []; rows.b = []; loaded.a = loaded.b = false; known.clear(); primed = false; opened = false;
  gate.passed = false; gate.then = null; gate.busy = false; $('perm').hidden = true;
  $('app').hidden = $('out').hidden = true; $('in').hidden = false; writing(false);
  if (!user) return;
  say(T.moment);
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
  say(''); $('in').hidden = true; $('app').hidden = $('out').hidden = false;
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
  // line, its "yes" button is the tap that opens the microphone, and Yenta's call opens with her voice. Everyone lands on
  // Yenta's face with the big mic (voice first); the written talk is one tap away ("write instead").
  if (!opened && opensInInterview({ loaded: loaded.a && loaded.b, items })) { opened = true; send(INTERVIEW_START); }
  // a returning person (consent already given) meets the permissions step as soon as the talk is read
  if (!gate.passed && !gate.busy && $('perm').hidden && gateNow({ loaded: loaded.a && loaded.b, items })) runGate(null);
  for (const x of items) { const b = document.createElement('div'); b.className = x.me ? 'ub' : 'yb'; b.dir = 'auto'; b.textContent = x.me ? x.text : oneLang(x.text, LANG); c.appendChild(b); }
  if (waiting) { const t = document.createElement('div'); t.className = 'lab'; t.textContent = T.typing; c.appendChild(t); }
  $('go').disabled = waiting;
  live.waiting = waiting; live.consent = !waiting && askingConsent(items);
  $('consent').hidden = !live.consent;
  $('mic').hidden = $('miclbl').hidden = live.consent;
  if (!pc) {
    const line = lastYenta(items);
    $('say').classList.toggle('dots', waiting || !line);
    $('say').textContent = waiting || !line ? '• • •' : oneLang(line, LANG);
    $('miclbl').textContent = voiceLabel(items, LANG);
  }
  showFace();
  $('stage').scrollTop = $('app').classList.contains('writing') ? $('stage').scrollHeight : 0;
  if (!primed) { if (loaded.a && loaded.b) { items.forEach((x) => known.add(x.id)); primed = true; } return; }
  for (const x of unheard(items, known)) { known.add(x.id); if (x.key) call(x.key); }
}

const post = (text) => addDoc(collection(db, 'elad-oren-rooms', ROOM, 'messages'), { ...message({ name: me.name, uid: me.user.uid, email: me.user.email, text, guest: me.guest }), createdAt: serverTimestamp() });
async function send(text) {
  text = String(text || '').trim();
  if (!text || !me || $('go').disabled) return false;
  $('go').disabled = true;
  try { await post(text); return true; } catch { say('ההודעה לא נשלחה. Not sent, try again.'); $('go').disabled = false; return false; }
}
$('ask').onsubmit = async (e) => { e.preventDefault(); if (await send($('q').value)) $('q').value = ''; };

// ---- voice: a live call with OpenAI's speech-to-speech model (gpt-realtime) over WebRTC (Oren, 3 Dec 2026, #mait).
// The "yes" tap (or the mic) opens the microphone, the tap the phone needs; the server's answer carries a two-minute
// one-use key, the page opens the call with it and tells the server the call id, and the server listens in to keep the
// transcript (Claude learns from it), count the cost and close at 15 minutes. Audio goes only to OpenAI.
// While the call is on, her face follows it: she leans in and listens while the person speaks, and her mouth moves with
// her voice while she answers; the bubble shows what she is saying, the line under it what she heard.
let mic = null; let pc = null; let clock = null;
const audio = new Audio(); audio.autoplay = true; audio.playsInline = true;
function showCall(on) {
  $('mic').classList.toggle('end', on); $('mic').classList.toggle('ring', !on && !live.consent);
  $('mic').setAttribute('aria-label', on ? T.end : 'mic');
  $('kbd').hidden = on; $('callinfo').hidden = !on;
  if (on) {
    writing(false); $('miclbl').textContent = T.end; $('say').classList.add('dots'); $('say').textContent = T.connecting; $('heard').textContent = '';
    const t0 = Date.now(); clearInterval(clock);
    clock = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000);
  } else { clearInterval(clock); $('heard').textContent = ''; $('face').classList.remove('lean'); }
}
async function openMic() {
  if (mic) return true;
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); audio.play().catch(() => {}); return true; }
  catch { say('אין גישה למיקרופון. אשרו מיקרופון לאתר ונסו שוב. · Allow the microphone for this site and try again.'); return false; }
}
function onEvent(e) {
  if (e.type === 'output_audio_buffer.started') { live.speaking = true; live.said = ''; }
  else if (e.type === 'output_audio_buffer.stopped' || e.type === 'output_audio_buffer.cleared') live.speaking = false;
  else if (e.type === 'input_audio_buffer.speech_started') { live.speaking = false; $('face').classList.add('lean'); }
  else if (e.type === 'input_audio_buffer.speech_stopped') $('face').classList.remove('lean');
  else if (e.type === 'response.output_audio_transcript.delta') { live.said += e.delta || ''; $('say').classList.remove('dots'); $('say').textContent = live.said; }
  else if (e.type === 'response.output_audio_transcript.done') { live.said = ''; $('say').classList.remove('dots'); $('say').textContent = e.transcript; }
  else if (e.type === 'conversation.item.input_audio_transcription.completed' && e.transcript) $('heard').textContent = e.transcript.trim();
  showFace();
}
async function call(key) {
  if (pc) return;
  if (!(await openMic())) return;
  live.ended = false;
  try {
    pc = new RTCPeerConnection();
    showCall(true); showFace();
    pc.ontrack = (e) => { audio.srcObject = e.streams[0]; audio.play().catch(() => say('הקישו כאן כדי לשמוע את ינטה · Tap to hear Yenta')); listenTo(e.streams[0]); };
    pc.onconnectionstatechange = () => { if (pc && ['failed', 'closed', 'disconnected'].includes(pc.connectionState)) hangUp(true); };
    pc.addTrack(mic.getAudioTracks()[0], mic);
    const dc = pc.createDataChannel('oai-events');
    dc.onmessage = (m) => { let e; try { e = JSON.parse(m.data); } catch { return; } onEvent(e); };
    dc.onclose = () => hangUp(true);
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    const r = await fetch('https://api.openai.com/v1/realtime/calls', { method: 'POST', body: offer.sdp, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/sdp' } });
    if (!r.ok) throw new Error(String(r.status));
    await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
    if ($('say').classList.contains('dots')) $('say').textContent = '• • •';
    const id = callIdOf(r.headers.get('location'));
    if (id) await send(`rt-call:${id}`);
  } catch { hangUp(false); say('השיחה לא נפתחה. נסו שוב את המיקרופון. · The call did not open; tap the mic again.'); }
}
function hangUp(tell) {
  if (!pc) return;
  const p = pc; pc = null;
  try { p.close(); } catch { /* closed */ }
  mic?.getTracks().forEach((t) => t.stop()); mic = null; audio.srcObject = null; stopMeter();
  live.speaking = false; live.ended = tell; showCall(false);
  if (tell) { say(''); send('rt-end'); }
  if (me) draw();
}
$('mic').onclick = async () => {
  if (pc) { hangUp(true); return; }
  if (!gate.passed) { runGate(() => $('mic').onclick()); return; }
  say('');
  if (await openMic()) await send(INTERVIEW_START);
};
const consent = async (yes) => {
  if (yes && !gate.passed) { runGate(() => consent(true)); return; } // after the consent line's yes, before any talk
  $('consent').hidden = true; if (yes) await openMic(); await send(yes ? 'כן' : 'לא'); };
$('cyes').onclick = () => consent(true);
$('cno').onclick = () => consent(false);
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); $('ask').requestSubmit(); } });

// ---- the permissions step (Oren, #mait, 3 Dec 2026): nothing starts before every permission the app needs is granted.
// After sign-in and the consent line, before any talk: an iPhone first puts Yenta on the home screen (Web Push works only
// there, iOS 16.4+), then the microphone, then notifications; each is one calm screen with Yenta saying why. The page
// does not go on until each is granted, and shows what to do when one was refused. The push subscription goes to the
// Mac as a plumbing message (`push-sub:{…}`, logic.mjs subLine), stored per uid; ~/god-work/mait/proto/push.mjs sends.
const swReady = 'serviceWorker' in navigator ? navigator.serviceWorker.register('sw.js', { scope: './' }).then(() => navigator.serviceWorker.ready).catch(() => null) : Promise.resolve(null);
const DEV = device({ ua: navigator.userAgent, touch: navigator.maxTouchPoints || 0, standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true });
const PT = PERM[LANG];
const KIND = DEV.ios ? 'ios' : (DEV.android ? 'android' : 'desktop');
const gate = { passed: false, then: null, busy: false };
const refused = new Set(); // a prompt the person said no to in this visit
async function micState() {
  let q = 'unknown'; try { q = (await navigator.permissions.query({ name: 'microphone' })).state; } catch { /* Firefox: no query */ }
  if (q === 'denied') return 'denied';
  if (q === 'granted' || localStorage.getItem('yenta-mic-ok')) return 'granted'; // iOS asks again per visit; once allowed is enough here
  return refused.has('mic') ? 'denied' : q;
}
const notifState = () => ('Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator ? Notification.permission : 'unsupported');
async function permState() {
  const notif = notifState(); const r = notif === 'granted' ? await swReady : null;
  const sub = r ? await r.pushManager.getSubscription() : null;
  return { ...DEV, mic: await micState(), notif, subscribed: !!sub, sub };
}
async function runGate(then) {
  if (gate.busy) return;
  gate.busy = true; gate.then = then;
  try {
    const st = await permState();
    const step = nextPerm(st);
    if (step === 'ok') { gate.passed = true; showPerm(null); syncSub(st.sub); const t = gate.then; gate.then = null; if (t) t(); return; }
    showPerm(step, st);
  } finally { gate.busy = false; }
}
function showPerm(step, st = {}) {
  if (!step) { $('perm').hidden = true; if (me) $('app').hidden = false; return; }
  $('app').hidden = true; $('perm').hidden = false; say('');
  const list = steps(DEV); const n = list.indexOf(step) + 1;
  $('pdots').innerHTML = list.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  $('pstep').textContent = PT.step(n, list.length);
  $('pface').innerHTML = yentaSvg({ install: 'smile', mic: 'listen', notif: 'wink' }[step]);
  const w = PT[step];
  $('ptitle').textContent = w.title; $('pwhy').textContent = w.why;
  $('phow').hidden = step !== 'install'; $('phow').innerHTML = step === 'install' ? w.how.map((x) => `<li>${x}</li>`).join('') : '';
  const blocked = step === 'notif' && st.notif === 'unsupported' ? w.unsupported : ((step === 'mic' && st.mic === 'denied') || (step === 'notif' && (st.notif === 'denied' || refused.has('notif'))) ? w.denied[KIND] : '');
  $('pgo').hidden = step === 'install' || !!blocked; $('pgo').textContent = w.btn || ''; $('pgo').dataset.step = step;
  $('phelp').hidden = !(blocked || step === 'install'); $('phelp').classList.toggle('tip', step === 'install' && !blocked); $('phelp').textContent = step === 'install' ? w.denied : blocked;
  $('pagain').hidden = !blocked; $('pagain').textContent = PT.again;
}
$('pgo').onclick = async () => {
  const step = $('pgo').dataset.step; $('pgo').disabled = true;
  try {
    if (step === 'mic') {
      try { const m = await navigator.mediaDevices.getUserMedia({ audio: true }); m.getTracks().forEach((t) => t.stop()); localStorage.setItem('yenta-mic-ok', '1'); refused.delete('mic'); }
      catch { refused.add('mic'); }
    } else if (step === 'notif') {
      const p = await Notification.requestPermission();
      if (p !== 'granted') refused.add('notif');
      else {
        refused.delete('notif');
        const r = await swReady;
        if (r && !(await r.pushManager.getSubscription())) await Promise.race([r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlBytes(VAPID_PUBLIC) }), new Promise((_, no) => setTimeout(() => no(new Error('push timeout')), 20000))]);
      }
    }
  } catch { say(PT.failed); }
  $('pgo').disabled = false;
  runGate(gate.then);
};
$('pagain').onclick = () => { refused.clear(); runGate(gate.then); };
// syncSub — the device's subscription reaches the Mac once per person and device (and again if it changes)
async function syncSub(sub) {
  if (!sub || !me) return;
  const k = `yenta-push:${me.user.uid}`;
  if (localStorage.getItem(k) === sub.endpoint) return;
  try { await post(subLine(sub.toJSON())); localStorage.setItem(k, sub.endpoint); } catch { /* next visit tries again */ }
}
