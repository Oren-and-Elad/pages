// yenta/app.js — sign-in, send, Yenta's face and the live conversation (the pure rules are logic.mjs, her drawing face.mjs). Firebase project cleo2-1812b,
// the same sign-in as the GSA chat; who may ask is Cleo's (directors; guests in elad-oren-guests, tools/guests.mjs).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithCredential, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js';
import { initializeFirestore, doc, getDoc, setDoc, onSnapshot, addDoc, collection, query, where, limit, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js';
import { joinFailLine, nextStep, nbStep, bubbles, typed, backToWriting, FIND_LINE, ROOM, access, message, talk, INTERVIEW_START, DATE_START, NOMINATE, nomLine, callIdOf, callErrCode, callFailDetail, callFailSay, CALL_FAILED, unheard, voClaim, VO_PLAYED_KEY, atEnd, opensInInterview, askingConsent, voiceLabel, mood, lastYenta, oneLang, pickLang, TEXT, device, nextPerm, permView, askTimed, gateNow, subLine, pushErrLine, TEL_CACHE, foldTap, telKey, telLine, b64urlBytes, PERM, steps, VAPID_PUBLIC, isFounder, joinWanted, JOIN_WAIT_MS, latestSettings, inviteLine, latestInvite, isDirectorEmail, shareText, feedbackLine, telDoc, devOf, TEL_STORE, untilLine, ABOUT_ME, aboutAnswer, NOTEBOOK, notebookOf, WA_START, waUrl, mayWaInvite, inviteToken, joinDetail, notebookDue, nbPill, nbFill, reactLine, aboutBlocks, f32ToPcm16b64, pcm16b64ToF32, signinWay, googleAuthUrl, readReturn, signinFailDoc, SIGNIN_KEY, GUEST_TEL_STORE, cardHead, matchesOf, stageMatch, revealDue, REVEAL_KEY, gptLine, gptUrl, gptPrompt, gptOffer, GPT_KEY, GPT_REOPEN_MS, VN_KEY, vnAnswer, vnLine, clockOf, VN_MAX_SEC, VN_FIFO, VN_FIFO_SRC, boxRec, waveNext, vnSegs0, vnSegs, vnTranscript, vnStage, vnDots, vnBarLine, SHORT_START, SILENT, voSrc, vnConsent, vnmeText, redialOk, micLevel, DROP_GRACE_MS, FORM_TEXT, FORM_ASK, FORM_SCREENS, FORM_CHOICES, formWanted, formAnswerOf, formSaved, formShow, formStart, formRange, formOk, formLine, formOptLabel, gf, partnerOf, partnerGender, LANG_KEY, FORM_DRAFT_KEY, langSearch, FORM_SEEN_KEY, formNext, formFacts, genderOfName, guessSeeking, MIN_AGE } from './logic.mjs';
import { yentaSvg, EYES, MOUTH, HAND } from './face.mjs';
import { propSvg } from './props.mjs';

const FIREBASE = {"apiKey":"AIzaSyBHs-CAjmEtccqlzAaQ0zpgEKv32RX76Ko","authDomain":"cleo2-1812b.firebaseapp.com","projectId":"cleo2-1812b","storageBucket":"cleo2-1812b.firebasestorage.app","messagingSenderId":"333138022489","appId":"1:333138022489:web:754cafbfba335a0f856148"};
const app = initializeApp(FIREBASE);
const auth = getAuth(app);
const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
const $ = (id) => document.getElementById(id);
const say = (t) => { $('msg').textContent = oneLang(t, LANG); }; // a two-language status line shows the page's language only
let me = null; let stops = [];
const rows = { a: [], b: [] };
const loaded = { a: false, b: false }; // both sides read once ⇒ what is on screen is history, never starts a call
const known = new Set(); let primed = false;
// her newest answer types itself out, bubble by bubble (Oren, #mait, 16 Dec 2026): which one, since when, its ticker
const ty = { id: '', t0: 0, box: null, parts: [], timer: 0 }; let opened = false; // opened: this sign-in already started the first interview

// ---- language and Yenta's face (design v5, #mait 2 Dec 2026; Oren 3 Dec: "she needs a face", voice first, writing too)
let LANG_SAVED = ''; try { LANG_SAVED = localStorage.getItem(LANG_KEY) || ''; } catch { /* private mode */ }
const LANG = pickLang(location.search, LANG_SAVED); // English first, Hebrew by the person's pick (Oren's card, 13 Dec 2026)
const T = TEXT[LANG];
document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'he' ? 'rtl' : 'ltr'; // the page is written en/ltr; Hebrew turns it right to left
document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = T[el.dataset.t]; });
// the language switch in the header (Oren's card, 13 Dec 2026): one tap, kept on the phone, the page reloads in it
$('langbtn').textContent = `🌐 ${T.langTip}`; $('langbtn').title = T.langTip; $('langbtn').setAttribute('aria-label', T.langTip);
$('langbtn').onclick = () => { const other = LANG === 'he' ? 'en' : 'he'; try { localStorage.setItem(LANG_KEY, other); } catch { /* private mode */ } location.search = langSearch(location.search, other); };
$('miclvl').setAttribute('aria-label', T.hears); $('miclvl').title = T.hears;
document.querySelector('#in .invited').hidden = !inviteToken(location.search); // a personal invite link: say so before sign-in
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
let meter = null; let micMeter = null;
// analyse — one stream's level: peak() reads the loudest sample now (0..128)
function analyse(stream) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const an = ctx.createAnalyser(); an.fftSize = 256; ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Uint8Array(an.fftSize);
  return { ctx, peak() { let p = 0; an.getByteTimeDomainData(buf); for (const v of buf) p = Math.max(p, Math.abs(v - 128)); return p; } };
}
// hearMe — the small dot beside the call clock grows while the mic hears the person (Oren, 8 Dec 2026): one element, soft
function hearMe(stream) {
  try {
    micMeter = analyse(stream); const m = micMeter;
    const tick = () => { if (micMeter !== m) return; $('miclvl').style.setProperty('--lvl', micLevel(m.peak()).toFixed(2)); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  } catch { micMeter = null; }
}
function listenTo(stream) {
  try {
    meter = analyse(stream);
    const tick = () => {
      if (!meter) return;
      const lips = $('face').querySelector('#lips');
      if (lips) {
        const peak = meter.peak();
        const open = live.speaking ? (peak > 3 ? Math.min(1, peak / 40) : 0.35 + 0.25 * Math.sin(performance.now() / 140)) : 0;
        lips.setAttribute('ry', (2 + open * 7).toFixed(1));
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } catch { meter = null; }
}
function stopMeter() { for (const m of [meter, micMeter]) { try { m?.ctx.close(); } catch { /* closed */ } } meter = null; micMeter = null; $('miclvl').style.setProperty('--lvl', '0'); }
// voice first: the big mic is the one action; "write instead" opens the same talk as text
// the written talk keeps its newest line in view: after each draw, once the layout settles (fonts, a card's photo), and
// when the phone's keyboard opens and shrinks the stage; scrolling up to read lets go until he is back at the bottom
let pinned = true;
const toEnd = () => { pinned = true; const s = $('stage'); s.scrollTop = s.scrollHeight; requestAnimationFrame(() => { if (pinned) s.scrollTop = s.scrollHeight; }); };
const keepEnd = () => { if (pinned && $('app').classList.contains('writing')) $('stage').scrollTop = $('stage').scrollHeight; };
$('stage').addEventListener('scroll', () => { pinned = atEnd($('stage')); }, { passive: true });
if (window.ResizeObserver) { const ro = new ResizeObserver(keepEnd); ro.observe($('stage')); ro.observe($('chat')); }
window.visualViewport?.addEventListener('resize', keepEnd);
$('q').addEventListener('focus', () => setTimeout(keepEnd, 350)); // the keyboard slides up after the focus
const writing = (on) => { $('app').classList.toggle('writing', on); $('chat').hidden = $('ask').hidden = !on; if (on) { $('q').focus(); toEnd(); } drawStep(); };
// Text first (Eran's list; Oren's card, 15 Dec 2026): the written talk is home. A person who picks voice keeps it on this phone.
const MODE_KEY = 'yenta-mode';
const modeSet = (m) => { try { localStorage.setItem(MODE_KEY, m); } catch { /* private mode */ } };
const voiceChosen = () => { try { return localStorage.getItem(MODE_KEY) === 'voice'; } catch { return false; } };
$('kbd').onclick = () => { modeSet('text'); vnCancel(); writing(true); }; // writing instead drops a recording in progress (nothing is sent)
$('friendbtn').onclick = () => send(NOMINATE);
$('wabtn').onclick = () => { writing(true); send(WA_START); }; // 'invite on WhatsApp' (6 Dec 2026): Yenta asks who, writes one message in your voice // 'recommend a friend' (6 Dec 2026): Yenta asks a few short questions
for (const c of ['approve', 'fix', 'delete']) $(`n${c}`).onclick = async () => { $('nom').hidden = true; await send(nomLine(c)); };
$('datebtn').onclick = () => send(DATE_START); // 'I have a date': Yenta asks a few short questions, then 2-3 honest tips
// the mic beside the box records right there: the box becomes the recording bar, the screen stays (Oren's card, 15 Dec 2026, "א")
$('tovoice').onclick = () => {
  if (pc || vn.state !== 'idle') return;
  if (!gate.passed || !gate.mic) { runGate(() => { writing(true); vnStart(); }, true); return; }
  vnStart();
};
$('recsend').onclick = () => vnStop();
$('reccancel').onclick = () => vnCancel();
$('recsend').setAttribute('aria-label', T.recSend); $('reccancel').setAttribute('aria-label', T.recCancel);

// Google: the popup in a browser tab; in the installed app the page's own redirect (logic.mjs signinWay, googleAuthUrl).
$('google').onclick = () => {
  say('');
  if (signinWay(DEV) === 'redirect') return googleRedirect();
  signInWithPopup(auth, new GoogleAuthProvider()).catch((e) => {
    signinFail('popup', e?.code);
    if (signinWay(DEV, e?.code) === 'redirect') return googleRedirect();
    if (e?.code !== 'auth/popup-closed-by-user' && e?.code !== 'auth/cancelled-popup-request') say('הכניסה לא הצליחה. Sign-in failed.');
  });
};
$('pwgo').onclick = () => { say(''); signInWithEmailAndPassword(auth, $('em').value.trim(), $('pw').value).catch(() => say('אימייל או סיסמה לא נכונים. Wrong email or password.')); };
$('out').onclick = $('other').onclick = () => signOut(auth); // 'other': the visible way out of a not-invited account (the menu's sign-out was the only one)

onAuthStateChanged(auth, async (user) => {
  hangUp(false); vnCancel();
  stops.forEach((s) => s()); stops = []; me = null; rows.a = []; rows.b = []; loaded.a = loaded.b = false; known.clear(); primed = false; ty.id = ''; clearTimeout(ty.timer); opened = false;
  gate.passed = false; gate.then = null; gate.busy = false; $('perm').hidden = true; fmReset();
  $('app').hidden = $('out').hidden = $('aboutbtn').hidden = $('other').hidden = true; $('in').hidden = false; writing(false); openAbout(false);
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
  if (a === 'denied' && joinWanted(location.search)) return askToJoin(user);
  if (a !== 'ask') { say(a === 'closed' ? 'הניסיון הסתיים, תודה! · This trial has ended. Thank you!' : `החשבון ${user.email} עוד לא מוזמן. · This account is not invited yet.`); $('out').hidden = $('other').hidden = false; return; }
  me = { user, name: director || guest.name.trim(), guest: !director };
  $('gear').hidden = !director;
  if (!director) isFounder(user.email).then((yes) => { if (yes && me?.user === user) $('gear').hidden = false; });
  say(''); $('in').hidden = true; $('app').hidden = $('out').hidden = $('aboutbtn').hidden = false;
  if (!voiceChosen()) writing(true); // text first
  tel('screen', 'app');
  const msgs = collection(db, 'elad-oren-rooms', ROOM, 'messages');
  const watch = (k, field) => stops.push(onSnapshot(query(msgs, where(field, '==', user.uid), limit(500)),
    (s) => { rows[k] = s.docs.map((d) => ({ id: d.id, ...d.data() })); loaded[k] = true; draw(); },
    () => say('לא הצלחתי לקרוא את השיחה. Could not read the chat.')));
  watch('a', 'fromUid'); watch('b', 'askerUid');
  pushTel(true);
});

// ---- Open sign-up (Oren, card in #mait, 4 Dec 2026): the one link is this page with ?join=1. A signed-in account that
// is not invited writes ONE telemetry step `join` for its own uid (the store firestore.rules already allows); the Mac
// (proto/join.mjs) lets it in while sign-up is open and under its cap, by adding the guest doc. The page waits for its
// own guest doc (which it may read) and reloads into the app; if none comes, sign-up is closed or full.
async function askToJoin(user) {
  say('מכניסה אותך לינטה, רגע... · Letting you in, one moment...'); $('out').hidden = false;
  const d = telDoc({ id: crypto.randomUUID(), at: new Date(), uid: user.uid, session: telSession, event: 'step', detail: joinDetail(location.search), ms: null, ok: null, dev: devOf(DEV) });
  try { if (!d) throw new Error('bad'); await setDoc(doc(db, TEL_STORE, d.id), d); } catch (e) {
    const how = await user.getIdTokenResult().then((t) => t.signInProvider, () => '');
    if (auth.currentUser?.uid === user.uid) say(joinFailLine(e?.code, how));
    return;
  }
  const until = Date.now() + JOIN_WAIT_MS;
  while (Date.now() < until && auth.currentUser?.uid === user.uid) {
    await new Promise((r) => setTimeout(r, 3000));
    try { if ((await getDoc(doc(db, 'elad-oren-guests', user.email.toLowerCase()))).exists()) { location.replace(location.pathname); return; } } catch { /* not yet readable */ }
  }
  if (auth.currentUser?.uid === user.uid) say(inviteToken(location.search) ? `${TEXT.he.linkBad} · ${TEXT.en.linkBad}` : 'ההרשמה סגורה כרגע או שהמקומות נגמרו. תודה שבאת! · Sign-up is closed or full right now. Thank you for coming!');
}

// waCard — Yenta's invite message as the person will send it, and the big WhatsApp button that opens their OWN WhatsApp
// with it (wa.me). The text above the button is exactly what goes, link included at the end by the Mac.
function waCard(x) {
  const box = document.createElement('div'); box.className = 'wacard';
  const msg = document.createElement('div'); msg.className = 'wamsg'; msg.dir = 'auto'; msg.textContent = x.wa.replace(/\n?https:\/\/\S+$/, '');
  const go = document.createElement('a'); go.className = 'wago'; go.href = waUrl(x.wa); go.target = '_blank'; go.rel = 'noopener';
  go.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.2Z"/></svg> ';
  go.append(T.waGo);
  go.addEventListener('click', () => tel('tap', 'wago'));
  const note = document.createElement('div'); note.className = 'wanote'; note.textContent = T.waNote;
  const hint = document.createElement('div'); hint.className = 'wahint'; hint.dir = 'auto'; hint.textContent = oneLang(x.text.split('\n\n').slice(1).join('\n\n'), LANG);
  box.append(msg, go, note, hint); return box;
}
// dotsBubble — her "writing…" bubble: three dots that bounce, in her own bubble, like a messaging app
function dotsBubble() { const d = document.createElement('div'); d.className = 'yb tydots'; d.setAttribute('aria-label', T.typing); d.innerHTML = '<i></i><i></i><i></i>'; return d; }
// tyTick — redraws only the typing answer (never the whole page) until it is all written, then forgets it
function tyTick() {
  clearTimeout(ty.timer); if (!ty.id || !ty.box?.isConnected) return;
  const st = typed(ty.parts, Date.now() - ty.t0); ty.box.textContent = '';
  for (const p of st.shown) { const b = document.createElement('div'); b.className = 'yb'; b.dir = 'auto'; b.textContent = p; ty.box.appendChild(b); }
  if (st.dots) ty.box.appendChild(dotsBubble());
  if ($('app').classList.contains('writing') && pinned) toEnd();
  if (st.done) { (ty.done ||= new Set()).add(ty.id); ty.id = ''; return; }
  ty.timer = setTimeout(tyTick, 50);
}
function draw() {
  const { items, waiting, reacted: r0 } = talk([...rows.a, ...rows.b], me.user.uid);
  const reacted = { ...tapped, ...r0 }; // a tap shows at once, before its line comes back
  mt.list = matchesOf(items, reacted);
  drawSettings(); drawInvite(); drawAbout(); $('fb').hidden = false;
  drawNb(items, waiting);
  const c = $('chat'); c.textContent = '';
  // A first visit opens the interview: the server answers with the consent line. Since 15 Dec 2026 everyone lands in the
  // written talk (text first, Eran's list); her face and the big mic are one tap away (the mic inside the box).
  // only once the send can go: a draw while another line still waits (push-tel, notebook) used to mark it opened and never send
  formTick(items); // the short form (everyone without a saved form) holds the first interview and the permissions step while open
  if (!fm.open && !opened && !waiting && opensInInterview({ loaded: loaded.a && loaded.b, items })) { opened = true; $('go').disabled = false; send(INTERVIEW_START).then((ok) => { if (!ok) opened = false; }); }
  // a returning person (consent already given) meets the permissions step as soon as the talk is read
  if (!fm.open && !gate.passed && !gate.busy && $('perm').hidden && gateNow({ loaded: loaded.a && loaded.b, items })) runGate(null, voiceChosen()); // text first: no mic step on arrival
  const lastWaId = items.filter((x) => !x.me && x.wa).pop()?.id;
  let prevYb = false; // her name sits above each run of her bubbles, so who said what is plain (Oren, 14 Dec 2026)
  const who = (yb) => { if (yb && !prevYb) { const w = document.createElement('div'); w.className = 'who'; w.textContent = T.brand; c.appendChild(w); } prevYb = yb; };
  for (const x of items) {
    if (x.me && (x.text === INTERVIEW_START || x.text === SHORT_START)) continue; // the page's own start line, never typed by the person (and two languages): not drawn (Johnny's walk, 15 Dec 2026)
    who(!x.me && !x.match);
    if (!x.me && x.match) { c.appendChild(matchCard({ id: x.match, card: x.card, text: x.text, r: reacted[x.match] || '' })); continue; }
    if (!x.me && x.wa && x.id === lastWaId) { c.appendChild(waCard(x)); continue; } // only the newest message carries the button
    if (!x.me && x.wa) { const o = document.createElement('div'); o.className = 'yb'; o.dir = 'auto'; o.textContent = x.wa.replace(/\n?https:\/\/\S+$/, ''); c.appendChild(o); continue; }
    if (x.me) { const b = document.createElement('div'); b.className = 'ub'; b.dir = 'auto'; b.textContent = x.text; c.appendChild(b); continue; }
    // a new answer (arrived while the page was open) starts typing; an old one is drawn whole, split like a person writes
    if (primed && !known.has(x.id) && !ty.done?.has(x.id) && ty.id !== x.id) { ty.id = x.id; ty.t0 = Date.now(); }
    const parts = bubbles(oneLang(x.text, LANG));
    if (x.id === ty.id) { const box = document.createElement('div'); box.className = 'tybox'; c.appendChild(box); ty.box = box; ty.parts = parts; tyTick(); continue; }
    for (const p of parts) { const b = document.createElement('div'); b.className = 'yb'; b.dir = 'auto'; b.textContent = p; c.appendChild(b); }
  }
  if (waiting && !ty.id) { who(true); c.appendChild(dotsBubble()); }
  $('go').disabled = waiting;
  live.waiting = waiting; live.consent = !waiting && askingConsent(items);
  $('consent').hidden = !live.consent;
  // the match card replaces the three loose buttons (Oren, #mait, 5 Dec 2026): the newest unanswered match stays on the
  // stage, during the call and after it, until he answers it; every match is on the "matches" screen
  $('react').hidden = true;
  drawStageCard(live.consent ? null : stageMatch(items, reacted)); drawMatchBtn(); drawMatches();
  drawReveal(revealDue(stageMatch(items, reacted), revealSeen(), { call: !!pc, busy: live.consent || waiting || fm.open || !$('perm').hidden }));
  $('mic').hidden = $('miclbl').hidden = live.consent;
  $('datebtn').hidden = live.consent || !!pc;
  const nomId = !waiting && !pc ? (items.filter((x) => !x.me).pop()?.nom || '') : ''; // a nominee's first screen: the friend's words, three choices
  $('nom').hidden = !nomId;
  $('friendbtn').hidden = live.consent || !!pc || !!nomId;
  $('gptbtn').hidden = !!nomId || !gptOffer({ items, consent: live.consent, call: !!pc });
  gptCome();
  $('wabtn').hidden = live.consent || !!pc || !!nomId || !mayWaInvite(me.user.email);
  const lastWa = !waiting && !pc ? items.filter((x) => !x.me).pop() : null; // the newest message Yenta wrote stays on the stage with its button
  $('wastage').hidden = !lastWa?.wa; $('wastage').textContent = ''; if (lastWa?.wa) $('wastage').appendChild(waCard(lastWa));
  if (!pc) {
    const lastY = items.filter((x) => !x.me).pop();
    // a match is read on its card below, not twice: the bubble says only that she found someone (5 Dec 2026)
    const line = lastY?.wa ? '💌' : lastY?.match && !$('mcard').hidden ? T.fromYenta : lastYenta(items);
    $('say').classList.toggle('dots', waiting || !line);
    $('say').textContent = waiting || !line ? '• • •' : oneLang(line, LANG);
    $('miclbl').textContent = voiceLabel(items, LANG);
    vn.items = items; vn.stage = live.consent || nomId ? null : vnStage(items);
    if (!waiting && line) drawSay(vn.stage, lastY);
  }
  drawVn(waiting);
  drawStep({ items, reacted, waiting });
  showFace();
  if ($('app').classList.contains('writing')) toEnd(); else $('stage').scrollTop = 0;
  keepQ();
  if (!primed) { if (loaded.a && loaded.b) { items.forEach((x) => known.add(x.id)); primed = true; } return; }
  for (const x of unheard(items, known)) { known.add(x.id); if (x.key) call(x.key); else if (x.ph) phCall(x.ph); else if (x.el) elCall(x.el); else if (x.vo && !pc) playOnce(x.id, x.vo); }
}

// drawStep — the one next step (logic.mjs nextStep): a quiet line above the box, at most one action under it
// (redrawn with the talk, and when the mode, a recording, a call or the network changes)
function drawStep(a) {
  if (a) drawStep.last = a;
  const busy = !!pc || vn.state !== 'idle' || live.consent || !$('nom').hidden || fm.open;
  const st = me && drawStep.last ? nextStep({ ...drawStep.last, busy, mode: $('app').classList.contains('writing') ? 'text' : 'voice', online: navigator.onLine !== false, stage: vn.stage, nbReady: !!nb.cur?.ready }) : null;
  drawStep.now = st; $('step').hidden = !st; if (!st) return;
  $('stepsay').textContent = T[st.say]; $('stepgo').hidden = !st.go; $('stepgo').textContent = st.go ? T[st.go] : ''; $('stepgo').dataset.t = `step-${st.id}`;
}
const findGo = () => { if (!voiceChosen()) writing(true); return send(FIND_LINE[LANG]); };
$('stepgo').onclick = () => { const act = drawStep.now?.act; if (act === 'call') liveCall(SHORT_START); else if (act === 'find') findGo(); };
for (const ev of ['online', 'offline']) addEventListener(ev, () => { if (me) drawStep(); });
const post = (text) => addDoc(collection(db, 'elad-oren-rooms', ROOM, 'messages'), { ...message({ name: me.name, uid: me.user.uid, email: me.user.email, text, guest: me.guest }), createdAt: serverTimestamp() });
let lastTap = null;
async function send(text) {
  text = String(text || '').trim();
  if (!text || !me || $('go').disabled) return false;
  if (foldTap(lastTap, text, Date.now())) return true; // the same tap again within 60s is the one already sent
  if (/^(rt|ph|el)-call:/.test(text)) { callT0 = Date.now(); tel('call', 'start'); }
  else if (/^rt-end/.test(text)) { tel('call', 'end', { ms: callT0 ? Date.now() - callT0 : null }); callT0 = 0; }
  $('go').disabled = true;
  try { await post(text); lastTap = { text, at: Date.now() }; return true; } catch { say('ההודעה לא נשלחה. Not sent, try again.'); $('go').disabled = false; return false; }
}
for (const r of ['yes', 'no', 'maybe']) {
  const b = $(`r${r}`); b.textContent = T[`r${r[0].toUpperCase()}${r.slice(1)}`];
  b.onclick = async () => { const line = reactLine($('react').dataset.id, r); if (!line) return; $('react').hidden = true; await send(line); };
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
// ---- the screen stays awake during a call (Oren, #mait, 5 Dec 2026, asked several times inside talks): a Screen Wake
// Lock while a call is open, asked again when the page comes back to the front (the browser drops it when hidden), let
// go when the call ends. Where the phone has no wake lock it is one telemetry step, never an error on screen.
let wake = null;
async function keepAwake(on) {
  if (!on) { const w = wake; wake = null; try { await w?.release(); } catch { /* gone */ } return; }
  if (wake || document.visibilityState !== 'visible') return;
  if (!('wakeLock' in navigator)) { tel('step', 'wake:none'); return; }
  try {
    const w = await navigator.wakeLock.request('screen');
    if (!pc) { w.release().catch(() => {}); return; } // the call ended while we asked
    wake = w; w.addEventListener('release', () => { if (wake === w) wake = null; }); tel('step', 'wake:on');
  } catch (e) { tel('step', `wake:fail-${String(e?.name || 'Error').replace(/[^A-Za-z]/g, '').slice(0, 30)}`); }
}
document.addEventListener('visibilitychange', () => { if (pc && document.visibilityState === 'visible') keepAwake(true); });
function showCall(on) {
  keepAwake(on);
  $('mic').classList.toggle('end', on); $('mic').classList.toggle('ring', !on && !live.consent);
  $('mic').setAttribute('aria-label', on ? T.end : 'mic');
  $('kbd').hidden = $('datebtn').hidden = $('friendbtn').hidden = on; if (on) $('gptbtn').hidden = true; $('callinfo').hidden = !on; $('aboutbtn').hidden = on || !me; $('matchbtn').hidden = on || !me || !mt.list.length;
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
// a dropped line (8 Dec 2026, retro wapvah7k): 'disconnected' gets DROP_GRACE_MS to heal by itself; 'failed', or the
// grace running out, ends this call quietly (no rt-end) and rings again once (redialOk), and the server resumes the same
// talk with no greeting. A data channel that closes while the line was up is an ordinary end (she or the timer hung up).
const redials = []; let callLine = INTERVIEW_START;
function dropped(p, why) {
  clearTimeout(p.graceT); if (pc !== p) return;
  const ok = redialOk({ startedAt: p.upAt || 0, redials });
  tel('call', `drop:${why}${ok ? ':redial' : ''}`, { ok: false });
  if (!ok) { hangUp(true); return; }
  redials.push(Date.now()); hangUp(false); say(T.redial);
  let n = 0; const again = () => { if (pc || live.ended) return; if ($('go').disabled && ++n < 60) { setTimeout(again, 300); return; } liveCall(callLine); };
  setTimeout(again, 600);
}
async function call(key) {
  if (pc) return;
  if (!(await openMic())) return;
  live.ended = false;
  let step = 'pc', status = 0, code = '';
  try {
    const p = pc = new RTCPeerConnection();
    showCall(true); showFace();
    pc.ontrack = (e) => { audio.srcObject = e.streams[0]; audio.play().catch(() => say('הקישו כאן כדי לשמוע את ינטה · Tap to hear Yenta')); listenTo(e.streams[0]); };
    pc.onconnectionstatechange = () => {
      if (pc !== p) return; const st = p.connectionState;
      if (st === 'connected') { clearTimeout(p.graceT); p.graceT = null; p.lost = false; p.upAt ||= Date.now(); }
      else if (st === 'disconnected') { p.lost = true; if (!p.graceT) p.graceT = setTimeout(() => dropped(p, 'disconnected'), DROP_GRACE_MS); }
      else if (st === 'failed') dropped(p, 'failed');
      else if (st === 'closed') hangUp(true);
    };
    pc.addTrack(mic.getAudioTracks()[0], mic); hearMe(mic);
    const dc = pc.createDataChannel('oai-events');
    dc.onmessage = (m) => { let e; try { e = JSON.parse(m.data); } catch { return; } onEvent(e); };
    dc.onclose = () => { if (pc !== p) return; if (p.lost) dropped(p, 'dc'); else hangUp(true); };
    step = 'offer'; const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    step = 'post'; const r = await fetch('https://api.openai.com/v1/realtime/calls', { method: 'POST', body: offer.sdp, signal: AbortSignal.timeout(15000), headers: { authorization: `Bearer ${key}`, 'content-type': 'application/sdp' } });
    status = r.status;
    if (!r.ok) { code = callErrCode(await r.text().catch(() => '')); throw new Error(String(r.status)); }
    step = 'answer'; await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
    step = 'id';
    if ($('say').classList.contains('dots')) $('say').textContent = '• • •';
    const id = callIdOf(r.headers.get('location'));
    if (id) await send(`rt-call:${id}`);
  } catch (e) {
    hangUp(false); if (!code && step !== 'post') code = String(e?.name || '').slice(0, 40);
    tel('call', callFailDetail({ step, status, code }), { ok: false }); say(callFailSay(code));
  }
}
// ---- voice over Phonic 1.1 (Oren, #mait, 3 Dec 2026): the server's answer carries a two-minute session token and the
// person's agent, `[ph:…|…]`. The page streams the mic as 24 kHz 16-bit PCM over Phonic's socket and plays her audio;
// when the person starts talking her audio stops (a natural interruption). The call object stands in `pc`, so the mic
// button, the face and hangUp work the same for both roads. The server reads the transcript from Phonic afterwards.
// sockCall — one live call over a provider's socket (Phonic, ElevenLabs): the mic is streamed as 16-bit PCM at `rate`,
// her audio is played as it arrives and stops when the person starts talking. `pc` holds the call, so the mic button,
// the face and hangUp are the same as OpenAI's road. `hello(ws)` opens the session; `frame(b64)` wraps one mic frame;
// `on(m, api)` reads one server message (api: play, stop, said, heard, ready, end).
async function sockCall({ url, rate, hello, frame, on }) {
  if (pc) return;
  if (!(await openMic())) return;
  live.ended = false;
  let ctx = null; let ws = null; let proc = null; let src = null;
  const close = () => { try { ws?.close(1000); } catch { /* closed */ } try { proc?.disconnect(); src?.disconnect(); } catch { /* gone */ } try { ctx?.close(); } catch { /* closed */ } };
  const me2 = { close, connectionState: 'connected' };
  const fail = () => { if (pc === me2) hangUp(false); else close(); tel('call', callFailDetail({ step: 'sock' }), { ok: false }); say(CALL_FAILED); };
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: rate });
    await ctx.resume();
    const out = ctx.createGain(); out.connect(ctx.destination);
    const dest = ctx.createMediaStreamDestination(); out.connect(dest);
    pc = me2; showCall(true); showFace(); listenTo(dest.stream); hearMe(mic);
    let playAt = 0; let ready = false; const srcs = new Set();
    const api = {
      play(b64) {
        const f = pcm16b64ToF32(b64); if (!f.length) return;
        const b = ctx.createBuffer(1, f.length, rate); b.copyToChannel(f, 0);
        const x = ctx.createBufferSource(); x.buffer = b; x.connect(out);
        const t = Math.max(ctx.currentTime + 0.05, playAt); x.start(t); playAt = t + b.duration;
        srcs.add(x); x.onended = () => { srcs.delete(x); if (!srcs.size) { live.speaking = false; showFace(); } };
        live.speaking = true;
      },
      stop() { for (const x of srcs) { try { x.stop(); } catch { /* done */ } } srcs.clear(); playAt = 0; live.speaking = false; $('face').classList.add('lean'); },
      said(t, fresh) { if (fresh) live.said = ''; live.said += t; $('say').classList.remove('dots'); $('say').textContent = live.said; },
      heard(t) { $('face').classList.remove('lean'); $('heard').textContent = String(t).trim(); },
      ready() { ready = true; },
      end() { setTimeout(() => { if (pc === me2) hangUp(true); }, Math.max(500, (playAt - ctx.currentTime) * 1000)); },
      send: (o) => { try { ws.send(JSON.stringify(o)); } catch { /* closed */ } },
      fail,
    };
    src = ctx.createMediaStreamSource(mic); proc = ctx.createScriptProcessor(512, 1, 1);
    const mute = ctx.createGain(); mute.gain.value = 0; src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
    ws = new WebSocket(url);
    proc.onaudioprocess = (e) => { if (ready && ws.readyState === 1) ws.send(JSON.stringify(frame(f32ToPcm16b64(e.inputBuffer.getChannelData(0))))); };
    ws.onopen = () => hello(api);
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } on(m, api); showFace(); };
    ws.onclose = () => { if (pc === me2) hangUp(true); };
    setTimeout(() => { if (pc === me2) hangUp(true); }, 16 * 60e3); // the server counts 15 minutes; this is the hard stop
  } catch { fail(); }
}
// Phonic 1.1: a two-minute session token and the person's agent, 24 kHz both ways.
const phCall = ({ token, agent }) => sockCall({ url: `wss://api.phonic.ai/v1/sts/ws?session_token=${encodeURIComponent(token)}`, rate: 24000,
  hello: (api) => api.send({ type: 'config', agent, project: 'main' }),
  frame: (audio) => ({ type: 'audio_chunk', audio }),
  on: (m, api) => {
    if (m.type === 'ready_to_start_conversation') api.ready();
    else if (m.type === 'conversation_created' && m.conversation_id) send(`ph-call:${m.conversation_id}`);
    else if (m.type === 'audio_chunk') { if (m.audio) api.play(m.audio); if (m.text) api.said(m.text); }
    else if (m.type === 'assistant_started_speaking') api.said('', true);
    else if (m.type === 'user_started_speaking') api.stop();
    else if (m.type === 'input_text' && m.text) api.heard(m.text);
    else if (m.type === 'assistant_ended_conversation') api.end();
    else if (m.type === 'error') api.fail();
  } });
// ElevenLabs Agents (the "סבתא מרוקאית" voice): a signed URL from the server, 16 kHz both ways.
const elCall = (url) => sockCall({ url, rate: 16000,
  hello: (api) => { api.send({ type: 'conversation_initiation_client_data' }); api.ready(); },
  frame: (audio) => ({ user_audio_chunk: audio }),
  on: (m, api) => {
    if (m.type === 'conversation_initiation_metadata') { const id = m.conversation_initiation_metadata_event?.conversation_id; if (id) send(`el-call:${id}`); }
    else if (m.type === 'audio' && m.audio_event?.audio_base_64) api.play(m.audio_event.audio_base_64);
    else if (m.type === 'agent_response' && m.agent_response_event?.agent_response) api.said(m.agent_response_event.agent_response, true);
    else if (m.type === 'user_transcript' && m.user_transcription_event?.user_transcript) api.heard(m.user_transcription_event.user_transcript);
    else if (m.type === 'interruption') api.stop();
    else if (m.type === 'ping') api.send({ type: 'pong', event_id: m.ping_event?.event_id });
  } });

// ---- the voice-note interview (Oren's card, #mait, 7 Dec 2026; logic.mjs vnStage …, the Mac's proto/vn-logic.mjs). The
// red mic records: a tap sends VN_KEY and waits for the Mac's `[vn:ek_…]` (a one-use transcription key), opens a WebRTC
// transcription session with it (the same road as the live call: RTCPeerConnection, the 'oai-events' channel, the SDP
// POSTed to /v1/realtime/calls), and the clock runs; a second tap stops, the last words are committed, and the words
// arrive as `…transcription.completed` events, put together in commit order. The note goes as an ordinary message,
// `🎙️ m:ss · <words>`; nothing heard → she says so and nothing is sent. Her reply carries her voice (`[vo:]`), played at
// once (the tap allowed it); a refused play says "tap to hear". Three minutes at most a note.
const vn = { state: 'idle', stream: null, pc: null, dc: null, hold: null, ready: null, segs: vnSegs0(), t0: 0, tick: null, maxT: null, cancel: false, items: [], stage: null, later: '' };
const MIC_SVG = $('mic').innerHTML;
const STOP_SVG = '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><rect x="3" y="3" width="16" height="16" rx="3" fill="#fff"/></svg>';
const voAudio = new Audio(); voAudio.playsInline = true;
voAudio.addEventListener('playing', () => { if (!pc && voAudio.src.startsWith('data:audio/mp4')) setMood('talk'); });
for (const ev of ['ended', 'pause']) voAudio.addEventListener(ev, () => { if (!pc) showFace(); });
const unlockAudio = () => { try { voAudio.src = SILENT; voAudio.play().catch(() => {}); } catch { /* no audio */ } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms) { const until = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > until || vn.cancel) return null; await sleep(250); } }
function playVo(b64) {
  const src = voSrc(b64); if (!src) return;
  try { voAudio.pause(); } catch { /* idle */ }
  voAudio.src = src;
  voAudio.play().then(() => { if ($('msg').textContent === T.vnTapHear) say(''); }).catch(() => { say(T.vnTapHear); $('msg').onclick = () => { $('msg').onclick = null; say(''); voAudio.play().catch(() => {}); }; });
}
// playOnce — her reply's voice, from one open page only: the page in view claims it at once, a page in the background
// waits a moment so the one in view wins; the claim is read and written under one cross-tab lock (voClaim, logic.mjs)
async function playOnce(id, b64) {
  if (document.hidden) await sleep(1500);
  const claim = () => { try { const r = voClaim(localStorage.getItem(VO_PLAYED_KEY), id); localStorage.setItem(VO_PLAYED_KEY, r.next); return r.ok; } catch { return true; } };
  let ok = true;
  try { ok = navigator.locks ? await navigator.locks.request(VO_PLAYED_KEY, claim) : claim(); } catch { ok = claim(); }
  if (ok) playVo(b64);
}
// drawSay — her bubble in voice-note mode: what she said, then the question in red under "Yenta asks" / "and now", and
// "hear again" when the message carries her voice
function drawSay(st, lastY) {
  const box = $('say');
  const asking = st && st.asking && st.question && vn.later !== st.id;
  if (!asking && !lastY?.vo) return;
  if (asking) {
    box.classList.remove('dots'); box.textContent = '';
    if (st.said) { const sd = el('span', 'sd', oneLang(st.said, LANG)); sd.onclick = () => sd.classList.toggle('open'); box.append(sd); }
    box.append(el('span', `kq${st.said ? ' next' : ''}`, st.said ? T.vnNow : T.vnAsks), el('span', 'qq', st.question));
  }
  if (lastY?.vo) {
    const again = el('button', 'again'); again.type = 'button'; again.dataset.t = 'vn-again';
    again.append(el('i', '', '▶'), ` ${T.vnAgain}`); again.onclick = () => playVo(lastY.vo);
    box.append(document.createElement('br'), again);
  }
}
// drawVn — the bar, his last note, the mic's state, the clock, and screen 3 (today's three done: the short-call card)
function drawVn(waiting = false) {
  drawBox();
  const st = pc ? null : vn.stage; const busy = vn.state !== 'idle'; const rec = vn.state === 'rec';
  const writingOn = $('app').classList.contains('writing');
  const on = !!st && vn.later !== st.id;
  $('vnbar').hidden = !on;
  if (on) {
    $('vnbart').textContent = vnBarLine(st, nb.cur?.pages || 0, LANG);
    const pk = $('vnpacks'); pk.textContent = '';
    vnDots(st.count, st.asking).forEach((d, i) => pk.appendChild(el('span', d, d === 'on' ? T.vnToday(i + 1) : String(i + 1))));
  }
  const lastMe = vn.items.filter((x) => x.me).pop();
  const showMe = !pc && !!lastMe?.vnote && vn.items.slice(-2).includes(lastMe);
  $('vnme').hidden = !showMe; if (showMe) $('vnme').textContent = vnmeText(lastMe.vnote, on && st.asking ? 90 : 150);
  const card = on && st.done && !busy && !waiting && !writingOn;
  $('vncall').hidden = $('vnbtns').hidden = !card;
  $('dock').hidden = card;
  $('app').classList.toggle('vnmode', on || busy); $('app').classList.toggle('vnme-on', showMe); $('app').classList.toggle('vndone', card); $('app').classList.toggle('vnasking', on && st.asking);
  if (pc) { $('vnclock').hidden = true; $('vnlater').hidden = true; return; }
  $('mic').classList.toggle('end', rec); $('mic').classList.toggle('ring', !busy && !live.consent);
  if ($('mic').dataset.vn !== String(rec)) { $('mic').dataset.vn = String(rec); $('mic').innerHTML = rec ? STOP_SVG : MIC_SVG; }
  $('mic').disabled = busy && !rec;
  $('vnclock').hidden = !rec;
  if (busy) $('miclbl').textContent = rec ? T.vnRec : vn.state === 'stop' ? T.vnWait : T.vnConn;
  else if (waiting && vn.items.filter((x) => x.me).pop()?.vnote) $('miclbl').textContent = T.vnWait; // her answer to his note is on its way
  else if (on) $('miclbl').textContent = T.vnTap;
  $('vnlater').hidden = !(busy || (on && st.asking));
  if (busy || (on && st.asking)) for (const id of ['datebtn', 'friendbtn', 'gptbtn', 'wabtn']) $(id).hidden = true; // the other links rest while she asks
  keepQ();
}
// keepQ — her question is the focal point: when the bubble is taller than the stage, its bottom stays in view
// (or, on screen 3, the short-call buttons do)
function keepQ() {
  if (pc || $('app').classList.contains('writing')) return;
  const target = $('say').querySelector('.qq') ? $('say') : !$('vnbtns').hidden ? $('vnbtns') : null;
  if (!target) return;
  const over = target.getBoundingClientRect().bottom - $('stage').getBoundingClientRect().bottom + 8;
  if (over > 0) $('stage').scrollTop += over;
}
function vnTickClock() { $('vnclock').textContent = $('recclock').textContent = clockOf((Date.now() - vn.t0) / 1000); }
// the box's recording bar (logic.mjs boxRec): shown while a note is on its way, with its clock and a wave of his voice
let wave = []; let waveM = null; let waveT = null;
function drawBox() {
  const b = boxRec(vn.state); drawStep();
  $('ask').classList.toggle('rec', b.on); $('recbox').hidden = !b.on; $('recbox').classList.toggle('sending', b.sending);
  $('recsend').disabled = !b.rec;
  $('reccap').textContent = b.sending ? T.recSending : T.recHint;
  if (!b.on) $('recclock').textContent = clockOf(0);
}
function drawWave() {
  const w = $('recwave');
  while (w.children.length < wave.length) w.appendChild(document.createElement('i'));
  [...w.children].forEach((x, i) => { x.style.height = `${4 + Math.round(22 * (wave[i] || 0))}px`; });
}
function waveStart(stream) {
  waveStop();
  try { waveM = analyse(stream); const m = waveM; waveT = setInterval(() => { if (waveM !== m) return; wave = waveNext(wave, micLevel(m.peak())); drawWave(); }, 90); } catch { waveM = null; }
}
function waveStop() { clearInterval(waveT); waveT = null; try { waveM?.ctx.close(); } catch { /* closed */ } waveM = null; wave = []; $('recwave').textContent = ''; }
function vnReset() {
  clearInterval(vn.tick); clearTimeout(vn.maxT); waveStop();
  try { vn.pc?.close(); } catch { /* closed */ }
  try { vn.hold?.ctx.close(); } catch { /* closed */ }
  vn.stream?.getTracks().forEach((t) => t.stop());
  Object.assign(vn, { state: 'idle', stream: null, pc: null, dc: null, hold: null, ready: null, segs: vnSegs0(), t0: 0, tick: null, maxT: null });
  if (me) draw(); else drawVn();
}
function vnCancel() { if (vn.state === 'idle') return; vn.cancel = true; tel('step', 'vn:cancel'); vnReset(); }
// vnCtx — the holding line's AudioContext, made inside the tap (before any await) so a phone lets it run; null where the
// browser has no AudioWorklet, and then the note records only once the line is open, as before
function vnCtx() {
  try { const C = window.AudioContext || window.webkitAudioContext; const ctx = new C(); if (!ctx.audioWorklet) { ctx.close(); return null; } ctx.resume().catch(() => {}); return ctx; } catch { return null; }
}
async function vnHold(ctx, stream) {
  const url = URL.createObjectURL(new Blob([VN_FIFO_SRC], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  const node = new AudioWorkletNode(ctx, VN_FIFO); const dest = ctx.createMediaStreamDestination();
  ctx.createMediaStreamSource(stream).connect(node); node.connect(dest);
  const h = { ctx, node, track: dest.stream.getAudioTracks()[0], drained: false };
  node.port.onmessage = (e) => { if (e.data === 'drained') h.drained = true; };
  return h;
}
function vnBeginRec() {
  vn.state = 'rec'; vn.t0 = Date.now(); vnTickClock(); vn.tick = setInterval(vnTickClock, 250);
  vn.maxT = setTimeout(vnStop, VN_MAX_SEC * 1000); waveStart(vn.stream);
  tel('step', 'vn:rec'); drawVn();
}
async function vnStart() {
  if (vn.state !== 'idle' || pc || !me) return;
  say(''); unlockAudio(); vn.cancel = false;
  vn.state = 'key'; drawVn();
  const ctx = vnCtx();
  try { vn.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch { try { ctx?.close(); } catch { /* closed */ } vnReset(); say('אין גישה למיקרופון. אשרו מיקרופון לאתר ונסו שוב. · Allow the microphone for this site and try again.'); return; }
  if (ctx) vn.hold = await vnHold(ctx, vn.stream).catch(() => null);
  if (vn.hold && ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), sleep(500)]);
  if (ctx && (!vn.hold || ctx.state !== 'running')) { try { ctx.close(); } catch { /* closed */ } vn.hold = null; tel('step', 'vn:no-hold', { ok: false }); } // a phone that kept it asleep records as before
  if (vn.cancel) return;
  if (vn.hold) vnBeginRec(); // he talks from the tap; the line opens behind him
  vn.ready = vnConnect();
  if (await vn.ready && !vn.hold && !vn.cancel) vnBeginRec();
}
// vnConnect — the key and the line; true once the line is open (the held words start going out), false after it said why
async function vnConnect() {
  let ask = '';
  try { ask = (await post(VN_KEY)).id; } catch { vnReset(); say(T.vnFail); return false; }
  const got = await waitFor(() => vnAnswer(rows.b, me?.user.uid, ask), 30000);
  if (vn.cancel) return false;
  if (!got?.key) { tel('step', got ? 'vn:refused' : 'vn:no-key', { ok: false }); vnReset(); if (!got) say(T.vnFail); return false; } // a cap line is her own message, shown on the stage
  if (!vn.hold) { vn.state = 'conn'; drawVn(); }
  let step = 'pc';
  try {
    const p = new RTCPeerConnection(); vn.pc = p;
    p.addTrack(vn.hold ? vn.hold.track : vn.stream.getAudioTracks()[0]);
    const dc = p.createDataChannel('oai-events'); vn.dc = dc;
    dc.onmessage = (m) => { let e; try { e = JSON.parse(m.data); } catch { return; } if (p === vn.pc) vn.segs = vnSegs(vn.segs, e); };
    const open = new Promise((ok) => { dc.onopen = () => ok(true); setTimeout(() => ok(false), 10000); });
    step = 'offer'; const offer = await p.createOffer(); await p.setLocalDescription(offer);
    step = 'post'; const r = await fetch('https://api.openai.com/v1/realtime/calls', { method: 'POST', body: offer.sdp, signal: AbortSignal.timeout(15000), headers: { authorization: `Bearer ${got.key}`, 'content-type': 'application/sdp' } });
    if (!r.ok) throw new Error(`post ${r.status}`);
    step = 'answer'; await p.setRemoteDescription({ type: 'answer', sdp: await r.text() });
    step = 'open'; if (!(await open)) throw new Error('channel');
  } catch (e) {
    if (vn.cancel) return false;
    tel('step', `vn:fail-${step}`, { ok: false }); vnReset(); say(T.vnFail); return false;
  }
  if (vn.cancel) return false;
  vn.hold?.node.port.postMessage('go');
  tel('step', 'vn:open', { ms: vn.t0 ? Date.now() - vn.t0 : 0 });
  return true;
}
async function vnStop() {
  if (vn.state !== 'rec') return;
  const sec = (Date.now() - vn.t0) / 1000; const h = vn.hold;
  vn.state = 'stop'; clearInterval(vn.tick); clearTimeout(vn.maxT); clearInterval(waveT); unlockAudio(); drawVn();
  h?.node.port.postMessage('stop'); // the mic ends here; what is held still goes out
  if (!(await vn.ready) || vn.cancel) return; // a line that failed has already said so
  const p = vn.pc;
  if (h) await waitFor(() => h.drained || p !== vn.pc, 60000); // the held words are still going out
  await sleep(700); // the last words are still on their way over the line
  try { vn.dc.send(JSON.stringify({ type: 'input_audio_buffer.commit' })); } catch { /* closed: what was committed stays */ }
  const t1 = Date.now();
  await waitFor(() => p !== vn.pc || (Date.now() - t1 > 1500 && vn.segs.open.size === 0), 15000);
  if (vn.cancel || p !== vn.pc) return;
  const words = vnTranscript(vn.segs);
  vnReset();
  if (!words) { tel('step', 'vn:empty'); say(T.vnEmpty); return; }
  tel('step', 'vn:sent', { ms: Math.round(sec * 1000) });
  await send(vnLine(sec, words, LANG));
}
$('vnlater').onclick = () => { if (vn.state !== 'idle') { vnCancel(); return; } if (vn.stage) vn.later = vn.stage.id; draw(); };
$('vncalllater').onclick = () => { if (vn.stage) vn.later = vn.stage.id; draw(); };
$('vncallgo').onclick = () => liveCall(SHORT_START);
$('vncallvn').onclick = () => $('mic').onclick();

// ---- the founders' settings (Oren, #mait, 3 Dec 2026): provider and voice for the interview; "the person chooses"
// exists and stays off for now. Shown only to the founders; the server checks the sender again before it changes anything.
let setOpen = false;
function drawSettings() {
  if (!setOpen || !me) return;
  const st = latestSettings(rows.b, me.user.uid);
  const box = $('setbody');
  if (!st) { box.textContent = '• • •'; return; }
  const names = { openai: 'OpenAI', phonic: 'Phonic', elevenlabs: 'ElevenLabs' };
  box.innerHTML = '';
  for (const p of st.providers) {
    const row = document.createElement('label'); row.className = 'setrow';
    const r = document.createElement('input'); r.type = 'radio'; r.name = 'prov'; r.value = p; r.checked = st.provider === p;
    const sel = document.createElement('select'); sel.dataset.p = p;
    for (const v of st.voices[p]) { const o = document.createElement('option'); o.value = v; o.textContent = st.labels?.[v] || v; o.selected = st.voice[p] === v; sel.appendChild(o); }
    row.append(r, document.createTextNode(` ${names[p] || p} `), sel); box.appendChild(row);
  }
  const uc = document.createElement('label'); uc.className = 'setrow muted';
  const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = st.userChoice; cb.disabled = true;
  uc.append(cb, document.createTextNode(' המשתמש בוחר קול (בקרוב) · The user picks the voice (soon)')); box.appendChild(uc);
}
$('gear').onclick = async () => { setOpen = !$('settings').hidden ? false : true; $('settings').hidden = !setOpen; if (setOpen) { $('setbody').textContent = '• • •'; drawSettings(); drawInvite(); await send('settings?'); } };
$('setclose').onclick = () => { setOpen = false; $('settings').hidden = true; };
// ---- the directors' Invite (Oren, #mait, 3 Dec 2026): an address → the Mac adds the guest (room yenta, 14 days) and
// answers who has access until when; the page shows a ready line to copy. Nothing is sent to the person by itself.
let invAsked = 0;
function drawInvite() {
  $('invite').hidden = !(me && isDirectorEmail(me.user.email));
  if (!invAsked || !me) return;
  const inv = latestInvite(rows.b, me.user.uid);
  if (!inv || inv.at < invAsked - 30000) return; // an answer from before this ask is not this one's
  if (!inv.ok) { $('invout').textContent = `✗ ${inv.email || ''}: ${inv.why || ''}`; $('invshare').hidden = true; $('invcopy').hidden = true; return; }
  $('invout').textContent = `✓ ${inv.name || ''} ${inv.email} — גישה עד ${untilLine(inv.until)} · access until then`;
  $('invshare').value = shareText(inv); $('invshare').hidden = false; $('invcopy').hidden = false;
}
$('invgo').onclick = async () => {
  const line = inviteLine($('invemail').value, $('invname').value);
  if (!line) { $('invout').textContent = 'כתובת לא תקינה · Not a valid address'; return; }
  invAsked = Date.now(); $('invout').textContent = '• • •'; $('invshare').hidden = true; $('invcopy').hidden = true;
  if (!(await send(line))) $('invout').textContent = '✗';
};
$('invcopy').onclick = async () => { try { await navigator.clipboard.writeText($('invshare').value); $('invcopy').textContent = '✓'; setTimeout(() => { $('invcopy').textContent = 'העתקה · Copy'; }, 1500); } catch { $('invshare').select(); } };
$('setsave').onclick = async () => {
  const prov = document.querySelector('input[name="prov"]:checked')?.value; if (!prov) return;
  const voice = document.querySelector(`#setbody select[data-p="${prov}"]`)?.value;
  if (await send(`settings:${JSON.stringify({ provider: prov, voice: { [prov]: voice } })}`)) $('setbody').textContent = '• • •';
};

function hangUp(tell) {
  if (!pc) return;
  const p = pc; pc = null;
  try { p.close(); } catch { /* closed */ }
  mic?.getTracks().forEach((t) => t.stop()); mic = null; audio.srcObject = null; stopMeter();
  live.speaking = false; live.ended = tell; showCall(false);
  if (me && backToWriting({ voice: voiceChosen() })) writing(true); // a writer lands back at the box after a call
  if (tell) { say(''); send('rt-end'); }
  if (me) draw();
}
// the red mic records a voice note (Oren's card, 7 Dec 2026); during a live call it still ends the call
$('mic').onclick = async () => {
  if (pc) { hangUp(true); return; }
  if (vn.state === 'rec') { vnStop(); return; }
  if (vn.state !== 'idle') return; // connecting, or her words are still arriving
  if (!gate.passed || !gate.mic) { runGate(() => $('mic').onclick(), true); return; }
  vnStart();
};
// liveCall — the existing live call (the two-minute one from screen 3 sends SHORT_START)
async function liveCall(line = INTERVIEW_START) {
  if (pc || vn.state !== 'idle') return;
  if (!gate.passed || !gate.mic) { runGate(() => liveCall(line), true); return; }
  callLine = line; // a dropped line rings again with the same kind of call
  say('');
  if (await openMic()) await send(line);
}
const consent = async (yes) => {
  if (yes && !gate.passed) { runGate(() => consent(true), voiceChosen()); return; } // after the consent line's yes, before any talk
  // the voice notes' consent (vnConsent): a yes opens no live mic, the next mic tap records
  // the form before the call (Oren's card, 8 Dec 2026): when the Mac holds no saved form its answer to this yes is the form,
  // not a call (proto form-logic formFirst), so no microphone opens here; the form's end offers the talk
  const forVn = vnConsent(vn.items); $('consent').hidden = true; if (yes && !forVn && !formNext(fm.got)) await openMic();
  if (yes && !forVn && formNext(fm.got)) writing(true); // chat first (12 Dec 2026): the Mac answers this yes with her first written question
  await send(yes ? (LANG === 'he' ? 'כן' : 'Yes') : (LANG === 'he' ? 'לא' : 'No')); }; // her answer follows his language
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
const gate = { passed: false, mic: false, needMic: true, then: null, busy: false, last: '' }; // mic: the gate was passed with the microphone
const refused = new Set(); // a prompt the person said no to in this visit
let pushErr = ''; // why the push registration failed on this device, this visit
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
  // a granted permission whose push registration failed on this device does not lock the app (Oren stuck, 3 Dec):
  // the reason is shown once, and the registration is tried again on the next visit
  return { ...DEV, mic: await micState(), notif, subscribed: !!sub || (notif === 'granted' && !!pushErr), sub };
}
async function runGate(then, needMic = true) {
  if (gate.busy) return;
  gate.busy = true; gate.then = then; gate.needMic = needMic;
  try {
    const st = { ...(await permState()), needMic };
    const step = nextPerm(st);
    if (step === 'ok') { gate.passed = true; gate.mic = gate.mic || needMic; showPerm(null); syncSub(st.sub); const t = gate.then; gate.then = null; if (t) t(); gate.last = 'ok'; return 'ok'; }
    showPerm(step, st); return (gate.last = step + ':' + st.mic + ':' + st.notif);
  } finally { gate.busy = false; }
}
function showPerm(step, st = {}) {
  if (!step) { $('perm').hidden = true; if (me && !ab.open) $('app').hidden = false; if (me && !pc) $('aboutbtn').hidden = false; return; }
  openAbout(false); $('app').hidden = $('aboutbtn').hidden = true; $('perm').hidden = false; say('');
  tel('screen', `perm-${step}`);
  const list = steps({ ...DEV, needMic: gate.needMic }); const n = list.indexOf(step) + 1;
  $('pdots').innerHTML = list.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  $('pstep').textContent = PT.step(n, list.length);
  $('pface').innerHTML = yentaSvg({ install: 'smile', mic: 'listen', notif: 'wink' }[step]);
  const w = PT[step]; const v = permView({ step, kind: KIND, mic: st.mic, notif: st.notif, refused: [...refused], lang: LANG });
  $('ptitle').textContent = w.title; $('pwhy').textContent = w.why;
  $('phow').hidden = !v.how.length; $('phow').innerHTML = v.how.map((x) => `<li>${x}</li>`).join('');
  $('pgo').hidden = !v.go; $('pgo').textContent = w.btn || ''; $('pgo').dataset.step = step;
  $('phelp').hidden = !v.help; $('phelp').classList.toggle('tip', !!v.tip); $('phelp').textContent = v.help || '';
  $('pagain').hidden = !v.again; $('pagain').textContent = PT.again;
  return v;
}
$('pgo').onclick = async () => {
  const step = $('pgo').dataset.step; $('pgo').disabled = true;
  try {
    if (step === 'mic') {
      try { const m = await navigator.mediaDevices.getUserMedia({ audio: true }); m.getTracks().forEach((t) => t.stop()); localStorage.setItem('yenta-mic-ok', '1'); refused.delete('mic'); tel('perm', 'mic=granted', { ok: true }); }
      catch (e) { refused.add('mic'); tel('perm', `mic=${e?.name || 'denied'}`, { ok: false }); }
    } else if (step === 'notif') {
      const p = await askTimed(() => Notification.requestPermission());
      tel('perm', `notif=${p}`, { ok: p === 'granted' });
      if (p !== 'granted') refused.add('notif');
      else {
        refused.delete('notif');
        const r = await swReady;
        let why = null;
        if (!r) why = { name: 'NoServiceWorker', message: 'service worker not ready' };
        else if (!(await r.pushManager.getSubscription())) {
          try { await Promise.race([r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlBytes(VAPID_PUBLIC) }), new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('push timeout'), { name: 'PushTimeout' })), 20000))]); }
          catch (e) { why = e || { name: 'Error' }; }
        }
        if (why) {
          pushErr = String(why.name || 'Error') + ': ' + String(why.message || why).slice(0, 120);
          if (me) post(pushErrLine(why)).catch(() => { /* the screen already says it */ });
        }
        if (pushErr) say(LANG === 'he' ? `ההתראות אושרו, אבל הרישום שלהן במכשיר הזה נכשל (${pushErr}). אפשר להמשיך, ואנסה שוב בכניסה הבאה.` : `Notifications are allowed, but registering them on this device failed (${pushErr}). You can go on; I'll try again next visit.`);
      }
    }
  } catch { say(PT.failed); }
  $('pgo').disabled = false;
  runGate(gate.then, gate.needMic);
};
// "I've done it": every tap answers. If nothing changed, the screen says so instead of silently drawing itself again
// (Oren's Android, 3 Dec: the phone blocked Chrome's notifications and the button looked dead).
$('pagain').onclick = async () => {
  const before = gate.last; $('pagain').disabled = true; say('');
  refused.clear();
  try { const now = await runGate(gate.then, gate.needMic); if (now && now !== 'ok' && now === before) say(PT.still); }
  finally { $('pagain').disabled = false; }
};
// syncSub — the device's subscription reaches the Mac once per person and device (and again if it changes)
// pushTel — the push telemetry (logic.mjs telLine): on each app open the permission state and whether this device is
// subscribed, plus whatever the service worker queued (shown / opened by push id); an entry leaves the queue only after
// its line was written. The service worker's message ('push-tel') sends the queue again while the app is open.
let telBusy = false;
async function pushTel(open) {
  if (!me || telBusy) return;
  telBusy = true;
  try {
    const c = 'caches' in window ? await caches.open(TEL_CACHE).catch(() => null) : null;
    const keys = c ? (await c.keys()).filter((k) => telKey(k.url)).slice(0, 20) : [];
    if (!open && !keys.length) return;
    const ev = []; for (const k of keys) ev.push({ ...telKey(k.url), at: (await (await c.match(k))?.text()) || '' });
    const notif = notifState(); const r = notif === 'granted' ? await swReady : null;
    const sub = r ? !!(await r.pushManager.getSubscription().catch(() => null)) : false;
    await post(telLine({ perm: notif, sub, open, ev }));
    for (const k of keys) await c.delete(k);
  } catch { /* the queue stays; the next open sends it */ } finally { telBusy = false; }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'push-tel') pushTel(false); });
// clearTray — the app is open, so a Yenta notification still in the phone's tray is stale: what it announced is on the
// screen now, or was already answered (Oren, #mait, 9 Dec 2026: he said no to a match in the app, then tapped its old
// "Yenta found someone" notification and landed in a chat with no card). Closed on every open and every return.
async function clearTray() {
  try { const r = await swReady; for (const n of (await r?.getNotifications?.()) || []) n.close(); } catch { /* nothing to clear */ }
}
clearTray();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') clearTray(); });
async function syncSub(sub) {
  if (!sub || !me) return;
  const k = `yenta-push:${me.user.uid}`;
  if (localStorage.getItem(k) === sub.endpoint) return;
  try { await post(subLine(sub.toJSON())); localStorage.setItem(k, sub.endpoint); } catch { /* next visit tries again */ }
}

// ---- Feedback (Oren, #mait, 3 Dec 2026): anyone signed in can tell the people who build Yenta; it reaches room mait
$('fb').onclick = async () => {
  const t = prompt(oneLang('מה לספר לאנשים שבונים את ינטה? · What should the people who build Yenta know?', LANG));
  if (t == null) return;
  const line = feedbackLine(t);
  if (!line) { alert(oneLang('ריק או ארוך מדי (עד 1500 תווים) · Empty or too long (1500 max)', LANG)); return; }
  await send(line);
};

// ---- the match card and the matches screen (Oren, #mait, 5 Dec 2026: "I have never seen a single match"; logic.mjs
// cardOf). A card: the warm tile with the initial and "name, age · city", Yenta's line, why / what to watch, the chance,
// and want to meet / tell me more / not for me (react yes / maybe / no, the same plumbing line as before). A match from
// before the card shows its text in the same frame. Answered cards say what he answered instead of the buttons.
const tapped = {}; const mt = { list: [], open: false };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function matchCard(m) {
  const c = m.card || {};
  const box = el('div', 'mc'); box.dir = 'auto'; box.dataset.id = m.id;
  const tile = el('div', 'tile');
  const ini = el('div', 'ini', (c.name || '♥').trim().charAt(0));
  tile.appendChild(ini);
  // a watercolor portrait for an invented person (Oren's card, #mait, 7 Dec 2026: "ג. ציור בצבעי מים"); a real person
  // keeps the initial until they give a photo. A missing picture falls back to the initial.
  if (c.invented && /^[a-z0-9]{2,40}$/i.test(m.id || '')) {
    const img = el('img', 'face'); img.alt = ''; img.loading = 'lazy'; img.src = `faces/${m.id}.jpg`;
    img.onload = () => { tile.classList.add('has-face'); ini.remove(); };
    img.onerror = () => img.remove();
    tile.appendChild(img);
  }
  if (c.name) tile.appendChild(el('div', 'badge', cardHead(c)));
  if (c.invented) tile.appendChild(el('div', 'tag', T.invented));
  box.appendChild(tile);
  box.appendChild(el('div', 'kick', T.fromYenta));
  if (m.card) {
    if (c.why) box.appendChild(el('div', 'q', `״${c.why}״`));
    if (c.watch) { // the why is the red line above; the list carries what to watch
      const ul = el('ul'); const li = el('li'); li.appendChild(el('i', '', '△'));
      const t = el('span'); t.appendChild(el('b', '', `${T.watch}: `)); t.appendChild(document.createTextNode(c.watch)); li.appendChild(t); ul.appendChild(li); box.appendChild(ul);
    }
    if (c.chance) { const ch = el('div', 'ch', `${T.chance}: ${c.chance}%`); const bar = el('div', 'bar'); const i = el('i'); i.style.width = `${c.chance}%`; bar.appendChild(i); ch.appendChild(bar); box.appendChild(ch); }
  } else box.appendChild(el('div', 'txt', oneLang(m.text.split('\n\n☕')[0], LANG)));
  if (m.r) box.appendChild(el('div', 'done', { yes: T.saidYes, no: T.saidNo, maybe: T.saidMaybe }[m.r]));
  else {
    const btns = el('div', 'btns');
    for (const [r, cls, label] of [['yes', 'b1', T.rYes], ['maybe', 'b2', T.rMaybe], ['no', 'b3', T.rNo]]) {
      const b = el('button', cls, label); b.type = 'button'; b.dataset.t = `match-${r}`;
      b.onclick = async () => { const line = reactLine(m.id, r); if (!line) return; tapped[m.id] = r; draw(); if (!(await send(line))) { delete tapped[m.id]; draw(); } };
      btns.appendChild(b);
    }
    box.appendChild(btns);
  }
  return box;
}
const cardKey = (m) => (m ? `${m.id}|${m.r}|${m.card ? JSON.stringify(m.card) : m.text.length}` : '');
function drawStageCard(m) {
  const box = $('mcard'); const k = cardKey(m);
  if (box.dataset.k === k) return; // a snapshot that changes nothing keeps the card still
  box.dataset.k = k; box.textContent = ''; box.hidden = !m;
  if (m) { box.appendChild(matchCard(m)); tel('screen', 'match-card'); }
}
// the reveal (Oren, #mait, 10 Dec 2026): a new match opens on its own screen, Yenta proud on top, the card whole and big,
// the three answers in reach; "later" or an answer closes it for good on this phone, and the card stays on the stage
const revealSeen = () => { try { return JSON.parse(localStorage.getItem(`${REVEAL_KEY}:${me?.user?.uid}`) || '[]'); } catch { return []; } };
function revealDone(id) {
  const k = `${REVEAL_KEY}:${me?.user?.uid}`; const s = revealSeen();
  if (id && !s.includes(id)) { s.push(id); try { localStorage.setItem(k, JSON.stringify(s.slice(-50))); } catch { /* full */ } }
  drawReveal(null);
}
function drawReveal(m) {
  const box = $('reveal'); const k = cardKey(m);
  if (box.dataset.k === k) return;
  box.dataset.k = k; box.hidden = !m;
  const card = $('rvcard'); card.textContent = '';
  if (!m) return;
  const c = matchCard(m); c.classList.add('big');
  c.querySelectorAll('.btns button').forEach((b) => b.addEventListener('click', () => revealDone(m.id)));
  card.appendChild(c);
  $('rvlater').onclick = () => { tel('reveal', 'later'); revealDone(m.id); };
  box.scrollTop = 0; tel('screen', 'reveal');
}
$('rvface').innerHTML = yentaSvg('proud');
function drawMatchBtn() {
  // the header is narrow on a phone: the pill is the heart and the count; its name is for screen readers
  $('matchbtn').textContent = `💛 ${mt.list.length}`; $('matchbtn').setAttribute('aria-label', T.matches);
  $('matchbtn').hidden = !me || !!pc || mt.open || ab.open || nb.open || gp.open || !mt.list.length;
}
function drawMatches() {
  if (!mt.open) return;
  const body = $('matchbody'); const k = mt.list.map(cardKey).join('/');
  if (body.dataset.k === k) return;
  body.dataset.k = k; body.textContent = '';
  if (!mt.list.length) { body.appendChild(el('p', 'note', T.noMatches)); const b = el('button', 'vnlater', T.toTalk); b.type = 'button'; b.dataset.t = 'to-talk'; b.onclick = () => $('matchback').onclick(); body.appendChild(b); return; }
  for (const m of mt.list) body.appendChild(matchCard(m));
}
function openMatches(on) {
  if (on && !mt.open) tel('screen', 'matches');
  mt.open = on; $('matches').hidden = !on;
  if (on) { $('app').hidden = true; $('aboutbtn').hidden = true; $('matchbody').dataset.k = ''; drawMatches(); }
  else if (me && $('perm').hidden && !ab.open) { $('app').hidden = false; $('aboutbtn').hidden = !!pc; }
  drawMatchBtn();
}
$('matchback').textContent = `${LANG === 'he' ? '→' : '←'} ${T.back}`;
$('matchbtn').onclick = () => { if (pc || mt.open) return; openMatches(true); history.pushState({ yentaMatches: 1 }, ''); };
$('matchback').onclick = () => { if (history.state?.yentaMatches) history.back(); else openMatches(false); };
addEventListener('popstate', () => { if (mt.open) openMatches(false); });

// ---- "What Yenta knows about me" (Oren, #mait, 4 Dec 2026): the header pill sends ABOUT_ME (plumbing, never a chat
// line) and opens a calm screen that shows the Mac's answer as text to read (built from the person's card, no model
// call, quotes never shown). Not a bubble and not read aloud; "back" (or the phone's back) returns to the talk.
const ab = { open: false, qid: '', late: false, timer: null };
$('aface').innerHTML = yentaSvg('proud');
$('aboutback').textContent = `${LANG === 'he' ? '→' : '←'} ${T.back}`;
function openAbout(on) {
  if (on && !ab.open) tel('screen', 'about');
  ab.open = on; $('about').hidden = !on;
  if (on) { $('app').hidden = true; $('aboutbtn').hidden = true; $('matchbtn').hidden = true; }
  else { clearTimeout(ab.timer); ab.qid = ''; ab.late = false; $('aboutbody').dataset.k = ''; if (me && $('perm').hidden) { $('app').hidden = false; $('aboutbtn').hidden = !!pc; } }
}
async function askAbout() {
  if (!me || pc) return;
  if (!ab.open) { openAbout(true); history.pushState({ yentaAbout: 1 }, ''); }
  ab.qid = ''; ab.late = false; drawAbout();
  try { ab.qid = (await post(ABOUT_ME)).id; } catch { ab.late = true; }
  clearTimeout(ab.timer);
  ab.timer = setTimeout(() => { if (ab.open && !aboutAnswer(rows.b, me?.user.uid, ab.qid)) { ab.late = true; drawAbout(); } }, 45000);
  drawAbout();
}
function drawAbout() {
  if (!ab.open || !me) return;
  const body = $('aboutbody');
  const text = ab.qid ? aboutAnswer(rows.b, me.user.uid, ab.qid) : null;
  const k = text ? `t:${text}` : (ab.late ? 'late' : 'dots');
  if (body.dataset.k === k) return; // a snapshot that changes nothing here never resets the reader's scroll
  body.dataset.k = k; body.textContent = '';
  if (text) {
    clearTimeout(ab.timer);
    for (const b of aboutBlocks(text)) {
      if (b.items || b.h) {
        const sec = document.createElement('section');
        if (b.h) { const h = document.createElement('h3'); h.textContent = b.h; sec.appendChild(h); }
        if (b.items) { const ul = document.createElement('ul'); for (const t of b.items) { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); } sec.appendChild(ul); }
        if (b.p) { const p = document.createElement('p'); p.textContent = b.p; sec.appendChild(p); }
        body.appendChild(sec);
      } else { const p = document.createElement('p'); p.className = 'note'; p.textContent = b.p; body.appendChild(p); }
    }
    body.scrollTop = 0;
  } else if (ab.late) {
    const p = document.createElement('p'); p.className = 'note'; p.textContent = T.aboutLate; body.appendChild(p);
    const again = document.createElement('button'); again.type = 'button'; again.className = 'b2'; again.textContent = T.again; again.onclick = askAbout;
    const w = document.createElement('div'); w.style.textAlign = 'center'; w.appendChild(again); body.appendChild(w);
  } else { const d = document.createElement('div'); d.className = 'dots'; d.textContent = '• • •'; body.appendChild(d); }
}
$('aboutbtn').onclick = askAbout;
$('aboutback').onclick = () => { if (history.state?.yentaAbout) history.back(); else openAbout(false); };
addEventListener('popstate', () => { if (ab.open) openAbout(false); });

// ---- Yenta's notebook (Oren, #mait, 6 Dec 2026: no skipping; the person always knows they are inside a process). A small
// pill in the header, always there once signed in: '📓 3/6' filling page by page, '📓 ready' when full. It asks the Mac
// (NOTEBOOK, plumbing, no model call, nothing kept) on app open and after every answer of Yenta's (a message, a call's
// end); tapping it opens a calm screen with what Yenta still needs to know, one line each, and "let's talk about it",
// which starts the voice call. Asking her to search before it is full: she says so herself (the Mac's peekLine).
const nb = { cur: null, opened: false, asking: '', lastAsk: 0, open: false, timer: null };
$('nbface').innerHTML = yentaSvg('proud');
$('nbback').textContent = `${LANG === 'he' ? '→' : '←'} ${T.back}`;
$('nbtalk').textContent = `🎙️ ${T.nbTalk}`;
async function askNb() {
  nb.opened = true; nb.lastAsk = Date.now(); nb.asking = 'sending';
  try { nb.asking = (await post(NOTEBOOK)).id; } catch { nb.asking = ''; return; }
  clearTimeout(nb.timer); nb.timer = setTimeout(() => { nb.asking = ''; }, 30000); // a lost answer never blocks the next ask
}
function drawNb(items, waiting) {
  if (!me) return;
  const got = notebookOf(rows.b, me.user.uid);
  if (got && (!nb.cur || got.at >= nb.cur.at)) nb.cur = got;
  if (nb.asking && got && got.q === nb.asking) { nb.asking = ''; clearTimeout(nb.timer); }
  if (notebookDue({ loaded: loaded.a && loaded.b, items, nb: nb.cur, opened: nb.opened, asking: !!nb.asking, call: !!pc, waiting, lastAsk: nb.lastAsk })) askNb();
  const b = $('nbbtn'); const c = nb.cur;
  b.hidden = !c || nb.open || gp.open;
  if (!c) return;
  b.textContent = nbPill(c, LANG);
  b.style.setProperty('--nb', `${nbFill(c)}%`);
  b.classList.toggle('full', c.ready);
  b.setAttribute('aria-label', `${T.nb}: ${c.ready ? T.nbReady : T.nbOf(c.pages, c.of)}. ${T.nbMeans}`); b.title = T.nbMeans; // what the number means (Oren, 8 Dec 2026)
  drawNbScreen();
}
function drawNbScreen() {
  const c = nb.cur; if (!nb.open || !c) return;
  const pages = $('nbpages'); pages.textContent = '';
  for (let i = 0; i < c.of; i++) { const d = document.createElement('i'); if (i < c.pages) d.className = 'on'; pages.appendChild(d); }
  $('nbcount').textContent = c.ready ? T.nbFull : `${Number.isFinite(c.score) ? `${c.score}/100 · ` : ''}${T.nbOf(c.pages, c.of)}`;
  $('nbfit').textContent = !c.ready && Number.isFinite(c.fit) && c.poolN > 0 ? T.nbFit(c.fit, c.poolN) : ''; $('nbfit').hidden = !$('nbfit').textContent; // the counter (Oren's card, 17 Dec 2026)
  $('nbmeans').textContent = T.nbMeans;
  const saved = fm.got?.saved || null; // the short form's facts (the Mac keeps them on pages 1-4; they never count as full pages)
  $('nbwhy').textContent = c.ready ? '' : (c.missing.length ? (saved ? T.nbWhyForm : T.nbWhy) : T.nbEmpty); $('nbwhy').hidden = c.ready;
  const facts = formFacts(saved, LANG); const fl = $('nbfacts'); fl.textContent = '';
  for (const f of facts) { const li = document.createElement('li'); li.dir = 'auto'; li.textContent = f; fl.appendChild(li); }
  $('nbformh').hidden = fl.hidden = !facts.length; $('nbedit').hidden = !saved || !!pc;
  const ul = $('nblist'); ul.textContent = '';
  for (const m of c.missing) { const li = document.createElement('li'); li.dir = 'auto'; li.textContent = m; ul.appendChild(li); }
  ul.hidden = !c.missing.length;
  $('nbtalk').hidden = !!pc; $('nbtalk').textContent = c.ready ? T.nbFindGo : `🎙️ ${T.nbTalk}`; $('nbgpt').hidden = c.ready; // full: one step, ask her to search
}
function openNb(on) {
  if (on && !nb.open) tel('screen', 'notebook');
  if (on && (ab.open || mt.open)) { openAbout(false); openMatches(false); }
  nb.open = on; $('nb').hidden = !on;
  if (on) { $('app').hidden = true; $('aboutbtn').hidden = true; $('matchbtn').hidden = true; drawNbScreen(); }
  else if (me && $('perm').hidden && !ab.open && !mt.open) { $('app').hidden = false; $('aboutbtn').hidden = !!pc; drawMatchBtn(); }
  $('nbbtn').hidden = on || !nb.cur;
}
$('nbbtn').onclick = () => { if (pc || nb.open || !$('perm').hidden) return; openNb(true); history.pushState({ yentaNb: 1 }, ''); };
$('nbback').onclick = () => { if (history.state?.yentaNb) history.back(); else openNb(false); };
// edit the form: it opens on its first screen with the saved answers; a save replaces the facts on the Mac
$('nbedit').onclick = () => { if (history.state?.yentaNb) history.back(); openNb(false); fm.dismissed = false; fm.touched = false; fm.saveId = ''; const st = formStart({ saved: fm.got?.saved }); fm.a = st.a; fm.guessed = []; openForm(); };
$('nbtalk').onclick = () => { const act = nbStep(nb.cur).act; if (history.state?.yentaNb) history.back(); openNb(false); if (act === 'find') findGo(); else $('mic').onclick(); };
addEventListener('popstate', () => { if (nb.open) openNb(false); });

// ---- "Ask your own ChatGPT about me" (Oren, #mait, 7 Dec 2026; logic.mjs gptPrompt, the Mac's gpt-logic.mjs). No login:
// step 1 opens the person's OWN ChatGPT (app or site) with the question in it; step 2, back here, is ONE big button that
// reads the clipboard on the tap (navigator.clipboard.readText) and sends it; where the phone refuses, a paste box.
// The consent line sits above both steps. Coming back from ChatGPT, the screen is still (or again) open.
const gp = { open: false };
$('gface').innerHTML = yentaSvg('proud');
$('gptback').textContent = `${LANG === 'he' ? '→' : '←'} ${T.back}`;
$('gptpaste').textContent = `📋 ${T.gptPaste}`;
$('gptopen').href = gptUrl(gptPrompt(LANG));
function openGpt(on) {
  if (on && !gp.open) tel('screen', 'chatgpt');
  if (on && (ab.open || mt.open || nb.open)) { openAbout(false); openMatches(false); openNb(false); }
  gp.open = on; $('gpt').hidden = !on;
  if (on) { $('app').hidden = true; $('aboutbtn').hidden = true; $('matchbtn').hidden = true; $('nbbtn').hidden = true; $('gptmsg').textContent = ''; }
  else if (me && $('perm').hidden) { $('app').hidden = false; $('aboutbtn').hidden = !!pc; $('nbbtn').hidden = !nb.cur; drawMatchBtn(); }
}
function gptGo() { if (pc || gp.open || !me) return; openGpt(true); history.pushState({ yentaGpt: 1 }, ''); }
$('gptbtn').onclick = gptGo;
$('nbgpt').onclick = () => { if (history.state?.yentaNb) history.back(); openNb(false); setTimeout(gptGo, 50); };
$('gptback').onclick = () => { try { localStorage.removeItem(GPT_KEY); } catch { /* private mode */ } if (history.state?.yentaGpt) history.back(); else openGpt(false); };
addEventListener('popstate', () => { if (gp.open) openGpt(false); });
$('gptopen').addEventListener('click', () => { try { localStorage.setItem(GPT_KEY, String(Date.now())); } catch { /* private mode */ } });
$('gptcopy').onclick = async () => { try { await navigator.clipboard.writeText(gptPrompt(LANG)); $('gptmsg').textContent = T.gptCopied; tel('step', 'gpt:copied'); } catch { $('gptmsg').textContent = ''; tel('step', 'gpt:copy-refused'); } };
async function gptSend(t) {
  const line = gptLine(t);
  if (!line) { $('gptmsg').textContent = T.gptShort; tel('step', 'gpt:short'); return; }
  writing(false);
  if (!(await send(line))) return;
  try { localStorage.removeItem(GPT_KEY); } catch { /* private mode */ }
  $('gpttext').value = ''; $('gptbox').hidden = true;
  tel('step', 'gpt:sent');
  if (history.state?.yentaGpt) history.back(); else openGpt(false);
}
$('gptpaste').onclick = async () => {
  let t = '';
  try { t = await navigator.clipboard.readText(); tel('step', 'gpt:read'); } catch (e) { tel('step', `gpt:read-${String(e?.name || 'Error').replace(/[^A-Za-z]/g, '').slice(0, 30)}`); }
  if (t && t.trim().length >= 20) return gptSend(t);
  $('gptbox').hidden = false; $('gptmsg').textContent = t ? T.gptShort : T.gptBox; $('gpttext').focus();
};
$('gptsend').onclick = () => gptSend($('gpttext').value);
// gptCome — back from ChatGPT (the page reloaded, or the installed app was reopened): the screen opens by itself
function gptCome() {
  let at = 0; try { at = Number(localStorage.getItem(GPT_KEY)) || 0; } catch { /* private mode */ }
  if (!at || gp.open || pc || !me || !$('perm').hidden || live.consent) return;
  if (Date.now() - at > GPT_REOPEN_MS) { try { localStorage.removeItem(GPT_KEY); } catch { /* */ } return; }
  gptGo();
}

// ---- Telemetry (Oren, #mait, 3 Dec 2026): every screen, tap, permission answer, call and error, per signed-in tester,
// into its own write-only store (cleo2 #1754, rules: own uid only). Fire and forget: a refused or failed write never
// touches the app. Never a word typed or said: the control's id, the screen, the result, times.
let callT0 = 0, telLast = 0;
const telSession = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
function tel(event, detail = '', { ms = null, ok = null } = {}) {
  if (!me) return;
  const now = Date.now();
  const d = telDoc({ id: crypto.randomUUID(), at: new Date(now), uid: me.user.uid, session: telSession, event, detail, ms: ms ?? (telLast ? now - telLast : null), ok, dev: devOf(DEV) });
  telLast = now;
  if (d) setDoc(doc(db, TEL_STORE, d.id), d).catch(() => {});
}
document.addEventListener('click', (e) => { const b = e.target?.closest?.('button'); if (b) tel('tap', b.id || b.dataset.t || 'button'); }, true);
addEventListener('error', (e) => tel('error', e?.error?.name || 'Error', { ok: false }));
addEventListener('unhandledrejection', (e) => tel('error', e?.reason?.name || 'Rejection', { ok: false }));

// ---- Google sign-in inside the installed app (Oren, #mait, 4 Dec 2026; the rules and why: logic.mjs signinWay). The page
// goes to Google itself and comes back here with an ID token in the #fragment; Firebase takes it with signInWithCredential.
// Every failure, before anyone is signed in, is ONE anonymous guest-telemetry record (logic.mjs signinFailDoc: the way,
// the device, the error code; no account, no email), so the next failure is visible on the Mac.
function signinFail(way, code) {
  const d = signinFailDoc({ id: crypto.randomUUID(), at: new Date(), session: telSession, way, dev: devOf(DEV), code });
  if (d) setDoc(doc(db, GUEST_TEL_STORE, d.id), d).catch(() => {});
}
function googleRedirect() {
  const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  const saved = { state: rnd(), nonce: rnd(), search: location.search, t: Date.now() };
  try { localStorage.setItem(SIGNIN_KEY, JSON.stringify(saved)); } catch { signinFail('redirect', 'yenta/no-storage'); say('הכניסה לא הצליחה. Sign-in failed.'); return; }
  say(T.moment);
  location.assign(googleAuthUrl(saved));
}
(() => {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(SIGNIN_KEY) || 'null'); } catch { saved = null; }
  const r = readReturn(location.hash, saved);
  if (!r) return;
  try { localStorage.removeItem(SIGNIN_KEY); } catch { /* gone */ }
  // the token leaves the address at once; the page's own ?query (?join=1, ?lang=en) comes back
  history.replaceState(null, '', location.pathname + (r.search || ''));
  if (r.error) { signinFail('redirect', r.error); if (r.error !== 'google/access_denied') say('הכניסה לא הצליחה. Sign-in failed.'); return; }
  say(T.moment);
  signInWithCredential(auth, GoogleAuthProvider.credential(r.idToken)).catch((e) => { signinFail('redirect', e?.code); say('הכניסה לא הצליחה. Sign-in failed.'); });
})();

// ---- the short form first (Oren's card, #mait, 8 Dec 2026; ~/god-work/mait/form-first.md "v2 after Fable's review").
// For everyone signed in without a saved form (Oren's card, 8 Dec 2026, "open the form to every user"): a new person right
// after the consent's yes (the Mac answers that yes with the form instead of a call), a person Yenta already knew once,
// pre-filled with her guess ("ינטה חושבת ש…"), nothing saved until they go through it. One question a screen,
// Yenta's face and her line, big buttons, a thin progress line, back on every screen. While it is open the first
// interview and the permissions step wait; its end offers the talk or a voice note later. Saved once, at the end, as
// one `form:` line (proto/form-logic.mjs validates and keeps data/<uid>/form.json). Photos never leave the phone.
const FT = FORM_TEXT[LANG];
const FORM_URL = formWanted(location.search);
const fm = { open: false, dismissed: false, asked: '', got: null, touched: false, i: 0, a: {}, guessed: [], saveId: '', photos: [], consent: false, autoRange: false };
const fmReset = () => { Object.assign(fm, { open: false, dismissed: false, asked: '', got: null, touched: false, i: 0, a: {}, guessed: [], saveId: '', photos: [], consent: false, autoRange: false }); document.body.classList.remove('formon'); $('form').hidden = true; };
$('fback').textContent = `${LANG === 'he' ? '→' : '←'} ${FT.back}`;
const fel = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fsay = (x) => gf(x, fm.a.gender);
// formTick — from draw(): ask the Mac once a sign-in (a first visit only after its first line went, so the interview's
// opening stays first), read its newest answer, open the form
const seenKey = () => `${FORM_SEEN_KEY}:${me?.user?.uid || ''}`;
const formSeen = () => { try { return !!localStorage.getItem(seenKey()); } catch { return false; } };
function formTick(items) {
  if (!me || !(loaded.a && loaded.b)) return;
  if (!fm.asked && (FORM_URL || items.length || opened)) { fm.asked = 'sending'; post(FORM_ASK).then((r) => { fm.asked = r.id; }, () => { fm.asked = ''; }); }
  const got = formAnswerOf(rows.b, me.user.uid);
  if (got && (!fm.got || got.at > fm.got.at)) {
    fm.got = got;
    if (!fm.touched) { const s = formStart({ saved: got.saved, guess: got.guess }); fm.a = { ...s.a, ...fm.a }; fm.guessed = s.guessed.filter((k) => fm.a[k] === s.a[k]); if (fm.open) drawForm(); }
  }
  if (!fm.open && !pc && vn.state === 'idle' && $('perm').hidden && formShow({ url: FORM_URL, tester: !!fm.got?.tester, saved: fm.got?.saved, dismissed: fm.dismissed, consent: !!fm.got?.consent, existing: !!fm.got?.existing, seen: formSeen() })) {
    if (fm.got?.existing) { try { localStorage.setItem(seenKey(), '1'); } catch { /* private mode */ } } // a person she knew: once
    openForm();
  }
  if (fm.open) { $('app').hidden = true; if (fm.i === FORM_SCREENS.length) drawEndState(); }
}
function openForm() {
  fm.open = true; fm.i = 0;
  try { const d = JSON.parse(sessionStorage.getItem(FORM_DRAFT_KEY) || 'null'); sessionStorage.removeItem(FORM_DRAFT_KEY); if (d?.a) { fm.a = { ...fm.a, ...d.a }; fm.i = Math.max(0, Math.min(FORM_SCREENS.length - 1, d.i | 0)); fm.touched = !!d.touched; } } catch { /* none */ } openAbout(false); drawReveal(null); $('app').hidden = true; $('form').hidden = false; document.body.classList.add('formon');
  tel('screen', 'form'); drawForm();
}
function closeForm(redraw = true) {
  fm.open = false; fm.dismissed = true; $('form').hidden = true; document.body.classList.remove('formon');
  if (me) $('app').hidden = false;
  if (redraw && me) draw();
}
const touch = (k) => { fm.touched = true; fm.guessed = fm.guessed.filter((g) => g !== k); };
function go(step) {
  fm.i = Math.max(0, Math.min(FORM_SCREENS.length, fm.i + step));
  if (fm.i === FORM_SCREENS.length && step > 0) saveForm();
  drawForm(); $('form').scrollTop = 0;
}
$('fback').onclick = () => { if (fm.i === 0) closeForm(); else go(-1); };
async function saveForm() {
  fm.saveId = 'sending';
  try { fm.saveId = (await post(formLine({ ...fm.a, adult: formOk('age', fm.a), lang: LANG }))).id; } catch { fm.saveId = 'failed'; }
  drawEndState();
}
function guessNote(keys, label) {
  if (!keys.some((k) => fm.guessed.includes(k))) return null;
  return fel('div', 'guess', `${FT.thinks} ${label}. ${FT.right}`);
}
function goBtns({ ok = true, skip = false, nextText = FT.next }) {
  const g = fel('div', 'go');
  const n = fel('button', 'b1', nextText); n.type = 'button'; n.disabled = !ok; n.onclick = () => go(1); g.append(n);
  if (skip) { const s = fel('button', 'b2', skip === true ? FT.skip : skip); s.type = 'button'; s.onclick = () => go(1); g.append(s); }
  return g;
}
function opts(key, list, { two = false, auto = true, gender = fm.a.gender } = {}) {
  const box = fel('div', two ? 'opts two' : 'opts');
  for (const v of list) {
    const b = fel('button', 'opt' + (String(fm.a[key]) === v ? ' on' : ''), formOptLabel(LANG, key === 'gender' || key === 'seeking' ? '' : key, v, gender));
    if (key === 'gender' || key === 'seeking') b.textContent = FT.who[key][v];
    b.type = 'button';
    b.onclick = () => { fm.a[key] = v; touch(key); if (key === 'gender' || key === 'seeking') fm.whoSet = true; if (auto && !(key === 'area' && v === 'outside')) { drawForm(); clearTimeout(fm.adv); const at = fm.i; fm.adv = setTimeout(() => { if (fm.open && fm.i === at) go(1); }, 180); } else drawForm(); };
    box.append(b);
  }
  return box;
}
function stepper(key, { min = 18, max = 99, small = false } = {}) {
  const s = fel('div', 'step');
  const inp = fel('input'); inp.type = 'text'; inp.inputMode = 'numeric'; inp.value = fm.a[key] ?? ''; inp.style.cssText = `width:${small ? 64 : 96}px;text-align:center;font:400 ${small ? 30 : 40}px "Secular One",Heebo,sans-serif;padding:4px;border:0;background:none`;
  const set = (n) => { n = Math.max(min, Math.min(max, n)); fm.a[key] = n; touch(key); if (key !== 'age') fm.autoRange = false; drawForm(); };
  const minus = fel('button', '', '−'); minus.type = 'button'; minus.onclick = () => set((fm.a[key] ?? 30) - 1);
  const plus = fel('button', '', '+'); plus.type = 'button'; plus.onclick = () => set((fm.a[key] ?? 30) + 1);
  inp.onchange = () => { const n = parseInt(inp.value, 10); if (Number.isInteger(n)) set(n); else drawForm(); };
  s.append(plus, inp, minus); return s;
}
function drawForm() {
  if (!fm.open) return;
  const N = FORM_SCREENS.length; const end = fm.i === N; const sc = FORM_SCREENS[fm.i] || { id: 'end' };
  $('fprog').style.width = `${Math.round((100 * Math.min(fm.i, N)) / N)}%`;
  $('fstep').textContent = end ? '' : FT.step(fm.i + 1, N);
  $('fface').innerHTML = yentaSvg(end ? 'proud' : sc.id === 'name' ? 'wink' : sc.id === 'hide' ? 'listen' : 'smile') + propSvg(end ? 'end' : sc.id); // a drawing per screen (Oren, 9 Dec 2026)
  const t = FT[sc.kind === 'choice' ? sc.key : sc.id] || {};
  $('fsay').textContent = sc.key === 'partnerJewish' ? t.say[partnerOf(fm.a.seeking)] : fsay(t.say); // the partner's word follows who they look for
  const b = $('fbody'); b.textContent = '';
  const ok = formOk(sc.id, fm.a);
  if (sc.id === 'name') {
    // v3: the language is a small switch, not a question; the page reloads in it and the answers wait (FORM_DRAFT_KEY)
    const other = LANG === 'he' ? 'en' : 'he';
    const lb = fel('button', 'flang', FT.lang.o[other]); lb.type = 'button';
    lb.onclick = () => { try { localStorage.setItem(LANG_KEY, other); sessionStorage.setItem(FORM_DRAFT_KEY, JSON.stringify({ a: fm.a, i: fm.i, touched: fm.touched })); } catch { /* private mode */ } location.search = langSearch(location.search, other); };
    b.append(lb, fel('div', 'fq', t.q));
    const inp = fel('input'); inp.type = 'text'; inp.maxLength = 40; inp.placeholder = t.ph; inp.value = fm.a.name || ''; inp.autocomplete = 'given-name'; inp.dir = 'auto';
    const nx = goBtns({ ok });
    const g = guessNote(['name'], fm.a.name);
    // the gender (and so who they look for) follows the name until they choose it themselves (Oren, 9 Dec 2026)
    const byName = () => { const gg = genderOfName(fm.a.name); if (!fm.whoSet) { fm.a.gender = gg || undefined; fm.a.seeking = guessSeeking(gg) || undefined; fm.guessed = [...fm.guessed.filter((k) => k !== 'gender' && k !== 'seeking'), ...(gg ? ['gender', 'seeking'] : [])]; } };
    inp.oninput = () => { fm.a.name = inp.value; touch('name'); if (g) g.remove(); byName(); nx.querySelector('.b1').disabled = !formOk('name', fm.a); };
    inp.onkeydown = (e) => { if (e.key === 'Enter' && formOk('name', fm.a)) go(1); };
    if (fm.a.name && !fm.a.gender) byName();
    if (g) b.append(g);
    b.append(inp, nx);
  } else if (sc.id === 'age') {
    b.append(fel('div', 'fq', t.q)); const g = guessNote(['age'], fm.a.age); if (g) b.append(g);
    const inp = fel('input', 'big'); inp.type = 'text'; inp.inputMode = 'numeric'; inp.maxLength = 2; inp.placeholder = '00'; inp.value = fm.a.age ?? ''; inp.autocomplete = 'off';
    const nx = goBtns({ ok });
    inp.oninput = () => { inp.value = inp.value.replace(/\D/g, ''); const n = parseInt(inp.value, 10); fm.a.age = Number.isInteger(n) ? n : undefined; fm.a.adult = formOk('age', fm.a); touch('age'); nx.querySelector('.b1').disabled = !formOk('age', fm.a); yg.hidden = !(n >= 10 && n < MIN_AGE); };
    inp.onkeydown = (e) => { if (e.key === 'Enter' && formOk('age', fm.a)) go(1); };
    const yg = fel('div', 'note red', t.young); yg.hidden = !(fm.a.age >= 10 && fm.a.age < MIN_AGE);
    b.append(inp, yg, nx); setTimeout(() => { if (fm.open && FORM_SCREENS[fm.i]?.id === 'age') inp.focus(); }, 50);
  } else if (sc.id === 'who') {
    b.append(fel('div', 'fq', t.q)); const g = guessNote(['gender', 'seeking'], `${FT.who.gender[fm.a.gender] || ''}${fm.a.seeking ? ` · ${fsay(t.q2)} ${FT.who.seeking[fm.a.seeking]}` : ''}`); if (g) b.append(g);
    b.append(opts('gender', FORM_CHOICES.gender, { auto: false }));
    if (fm.a.gender === 'self') { const inp = fel('input'); inp.type = 'text'; inp.maxLength = 40; inp.placeholder = t.self; inp.value = fm.a.genderSelf || ''; inp.dir = 'auto'; inp.oninput = () => { fm.a.genderSelf = inp.value; $('fbody').querySelector('.go .b1').disabled = !formOk('who', fm.a); }; b.append(inp); }
    b.append(fel('div', 'fq', fsay(t.q2)), opts('seeking', FORM_CHOICES.seeking, { auto: false }), goBtns({ ok }));
  } else if (sc.id === 'range') {
    b.append(fel('div', 'fq', t.q)); const g = guessNote(['ageMin', 'ageMax'], `${fm.a.ageMin}–${fm.a.ageMax}`); if (g) b.append(g);
    if (Number.isInteger(fm.a.age) && (fm.a.ageMin == null || fm.autoRange)) { Object.assign(fm.a, formRange(fm.a.age)); fm.autoRange = true; } // ±5 around the age until they move it
    const r = fel('div', 'rng'); const c1 = fel('div'); const c2 = fel('div');
    c1.append(fel('div', 'note', t.from), stepper('ageMin', { small: true })); c2.append(fel('div', 'note', t.to), stepper('ageMax', { small: true }));
    r.append(c1, c2); b.append(r, goBtns({ ok: formOk('range', fm.a) }));
  } else if (sc.kind === 'choice') {
    b.append(fel('div', 'fq', fsay(t.q)));
    const g = guessNote([sc.key], formOptLabel(LANG, sc.key, fm.a[sc.key], fm.a.gender)); if (g) b.append(g);
    b.append(opts(sc.key, FORM_CHOICES[sc.key], { two: ['kids', 'wantKids', 'smoking', 'status', 'jewish'].includes(sc.key) || sc.key === 'area', auto: !sc.key2 }));
    if (sc.key2) { const pg = partnerGender(fm.a.seeking); b.append(fel('div', 'fq', fsay(FT[sc.key2].q)), opts(sc.key2, FORM_CHOICES[sc.key2], { auto: false, gender: pg })); }
    if (sc.key === 'area' && fm.a.area === 'outside') b.append(fel('div', 'note red', t.wait));
    if ((fm.a[sc.key] && (!sc.key2 || fm.a[sc.key2])) || sc.skip) b.append(goBtns({ ok, skip: sc.skip && !fm.a[sc.key] }));
  } else if (sc.id === 'photo') {
    b.append(fel('div', 'fq', t.q));
    const ph = fel('div', 'ph');
    const file = fel('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
    for (let k = 0; k < 3; k++) { if (fm.photos[k]) { const im = fel('img'); im.src = fm.photos[k]; im.alt = ''; ph.append(im); } else { const sp = fel('span', '', '+'); sp.onclick = () => file.click(); ph.append(sp); } }
    file.onchange = () => { const f = file.files?.[0]; if (f && fm.photos.length < 3) { fm.photos.push(URL.createObjectURL(f)); fm.touched = true; } drawForm(); };
    const add = fel('button', 'b2', t.add); add.type = 'button'; add.onclick = () => file.click(); add.disabled = fm.photos.length >= 3;
    const c = fel('label', 'chk'); const cb = fel('input'); cb.type = 'checkbox'; cb.checked = fm.consent;
    cb.onchange = () => { fm.consent = cb.checked; drawForm(); };
    c.append(cb, fel('span', '', fsay(t.agree)));
    // "no photo for now" right under the photos: seen without scrolling on a 390x844 phone (Oren's card, 8 Dec 2026)
    const none = fel('button', 'b2', t.none); none.type = 'button'; none.id = 'fnophoto'; none.onclick = () => go(1); none.hidden = fm.photos.length > 0;
    b.append(ph, none, add, file, fel('div', 'note', t.rule), c, fel('div', 'note', t.test));
    const g = goBtns({ ok: fm.photos.length > 0 && fm.consent }); b.append(g);
  } else if (sc.kind === 'text') {
    b.append(fel('div', 'fq', t.q));
    const ta = fel('textarea'); ta.maxLength = sc.max; ta.placeholder = t.ph; ta.value = fm.a[sc.key] || ''; ta.dir = 'auto';
    ta.oninput = () => { fm.a[sc.key] = ta.value; fm.touched = true; };
    b.append(ta);
    if (sc.id === 'hide') b.append(fel('div', 'note', t.note));
    if (sc.id === 'oneThing') b.append(fel('div', 'soon', t.voice));
    b.append(goBtns({ ok: true, nextText: sc.id === 'oneThing' ? t.done : FT.next }));
  } else {
    const e = FT.end;
    $('fsay').textContent = e.say;
    const nbm = fel('div', 'nbmini');
    const r1 = fel('div', 'ok'); r1.append(fel('b', '', e.basics), fel('span', '', e.basicsOk));
    const r2 = fel('div'); r2.append(fel('b', '', e.heart), fel('span', '', e.heartHow));
    nbm.append(r1, r2);
    b.append(nbm, fel('div', 'note', fsay(e.more)));
    if (fm.a.area === 'outside') b.append(fel('div', 'note red', fsay(e.wait)));
    const st = fel('div', 'note'); st.id = 'fsaved'; b.append(st);
    const g = fel('div', 'go');
    const talkB = fel('button', 'b1', e.talk); talkB.type = 'button'; talkB.onclick = () => { closeForm(false); opened = true; liveCall(INTERVIEW_START); };
    const later = fel('button', 'b2', e.later); later.type = 'button'; later.onclick = () => closeForm();
    g.append(talkB, later); b.append(g);
    drawEndState();
  }
}
function drawEndState() {
  const el = $('fsaved'); if (!el || !me) return;
  const s = fm.saveId === 'failed' ? 'bad' : formSaved(rows.b, me.user.uid, fm.saveId);
  if (s === 'ok' && fm.savedFor !== fm.saveId) { fm.savedFor = fm.saveId; fm.got = { ...(fm.got || {}), saved: { ...fm.a } }; } // a save the Mac confirmed is the saved form at once: the notebook lists it, no wait for a new 📝 answer
  el.textContent = s === 'ok' ? FT.end.saved : s === 'bad' ? FT.end.bad : FT.end.saving;
  el.className = s === 'bad' ? 'note red' : 'note';
}
