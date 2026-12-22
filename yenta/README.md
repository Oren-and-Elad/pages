# yenta — Yenta's prototype chat (MAIT)

Live: https://oren-and-elad.github.io/pages/yenta/ (Oren, 2 Dec 2026, #mait). A chat with Yenta, the personal
matchmaker of the MAIT dating-app idea. Directors sign in with Google; guests are added in Cleo with
`node tools/guests.mjs add <email> --name <name> --room yenta --until <date>`.

The page writes each message into Cleo's answerer room `yenta`; the relay asks the prototype server on the Mac
(`~/god-work/mait/proto/server.mjs`, port 21170, launchd `com.eladoren.yenta-proto`) and posts the answer back. Each
person sees only their own conversation. `logic.mjs` is the pure part (tests/yenta.test.mjs), `app.js` the wiring.

**The voice interview (Oren, 3 Dec 2026, #mait): a live call with OpenAI's speech-to-speech model (`gpt-realtime`).**
Never speech-to-text plus a phone voice. After the consent line's "yes" (or "🎙️ ראיון קולי"), the page opens the
microphone; the server's answer carries a two-minute one-use key (`[rt:ek_…]`, hidden on screen), the page opens the
call over WebRTC and sends `rt-call:<call id>`; the server joins the call with the Mac's key to keep both sides'
transcripts (Claude builds the card from them), count the cost against a weekly A$20 cap (a Sydney week from Monday; Oren, 3 Dec 2026) and close at 15 minutes.
"⏹ End call" hangs up and sends `rt-end`. Design and price: `~/god-work/mait/architecture.md` section B.
A personal-site link in a message is read by the server (robots.txt, same site, at most 10 pages); LinkedIn, X and
Instagram are never fetched. "מחקי אותי" / "delete me" deletes the person's data and their messages here.

**The opening (Oren, 3 Dec 2026, #mait).** A first-time person (no conversation yet) lands in the voice interview at
once: the page sends the interview start, the server shows the consent line with two buttons, and the "yes" tap opens the
microphone and the call, and Yenta speaks first. A returning person lands in the chat. The
interview's goal, character and prompt live in `~/god-work/mait/interview.md`; the server reads its prompt block on
every interview turn.

**The face and the screen (Oren, 3 Dec 2026, #mait: "very dry", "she needs a face").** The page follows the chosen design
v5 (`~/god-work/mait/design/v5.html`, decided 2 Dec): cream, ink, red and mustard, Secular One and Heebo, and Yenta drawn
as an aunt (`face.mjs`). On each screen of the short form she holds up a small drawing of what she asks, a cake for the
age, a ring for the status, candles for Jewish life (`props.mjs`, Oren 9 Dec 2026: "more drawings, so it feels fun"). Voice first: everyone lands on her face, a speech bubble with her latest line and the big round
mic; "לכתוב במקום · Write instead" opens the same talk as text, and the small mic beside the text box goes back. Her face
is calm and alive: she breathes slowly and blinks; on a call she leans in and listens while the person speaks, her mouth
moves with her voice while she answers (the call's sound level), she winks at the consent question and thinks while a
written answer is on its way (`mood()` in `logic.mjs`). English by default, Hebrew by choice (Oren, 13 Dec 2026): the EN / עב button in the header switches and is kept on the phone, or
the address carries `?lang=he` / `?lang=en`. Reduced motion turns the breathing and the pulse off.

**Permissions and push (Oren, 3 Dec 2026, #mait: nothing starts before every permission the app needs is granted).**
After sign-in and the consent line, before any talk, the page walks one calm screen per permission, Yenta saying why in
one line: on an iPhone first "add me to the home screen" (Web Push works only from the home-screen app, iOS 16.4+), then
the microphone, then notifications. A returning person meets it as soon as the talk is read; a first-time person at the
consent line's "yes". It does not go on until each is granted, and a refused one shows how to allow it in the phone's or
browser's settings plus "try again" (`nextPerm()` in `logic.mjs`). The page is an installable app (`manifest.webmanifest`,
icons drawn from her face, `sw.js` which caches nothing and shows pushes). The push subscription goes to the Mac as a
hidden plumbing line (`push-sub:{…}`, answered "🔔 ✓"); `proto/server.mjs` keeps it in `data/<uid>/push.json`, and
"delete me" deletes it with the rest. Only the VAPID public key is in the page; the pair lives on the Mac in
`~/.yenta-push/vapid.json`. Send: `node ~/god-work/mait/proto/push.mjs send --to <uid|oren|elad|directors|all> --text '…'`.
A director gets it at once; anyone else (a guest) is client contact, so the push is held and a decision card with the
exact text is raised, and it goes only after a director's YES (`push.mjs send --card <room>/<id>`, checked by
`push-logic.mjs approved`).

**Push telemetry (Oren, 4 Dec 2026, #mait: did each push reach the phone, was it shown, was it opened, who allowed it).**
Each send has an id and each device gets `<send>.<n>` inside the payload. `push.mjs` writes the push service's answer per
device (accepted / gone / failed) to `proto/data/push-sends.jsonl`. `sw.js` queues `shown` (push event) and `opened`
(notificationclick) by that id in Cache Storage `yenta-push-tel`; the page sends the queue on each app open, together with
the notification permission (granted / denied / default) and whether the device is subscribed, as one hidden plumbing line
`push-tel:{…}` (`telLine()` in `logic.mjs`) through the same road as every message, so no rules change. The Mac keeps it in
`data/<uid>/push-tel.json`. A `shown` reaches the Mac only at the person's next app open (or at once while the app is open).
No text and no personal content: ids, states and times. Read it: `node ~/god-work/mait/proto/push.mjs stats [--json]`.

**The directors' Invite (Oren, 3 Dec 2026, #mait).** In the ⚙️ card a director (Oren, Elad; never a founder tester) types an
address and an optional name. The page sends `invite:<email> [name]` (plumbing, never shown); the server checks that every recent line of
the sender is from a director's address, runs `tools/guests.mjs add <email> --room yenta --until <14 days>` and answers
`✉️ ✓ [invite:{ok,email,name,until}]`. The page shows who has access until when, and a ready line with the link to copy.
Nothing is sent to the person by itself. Every invite is logged in `proto/data/invites.jsonl` and `proto/guests.txt`.
Test: `tests/yenta.test.mjs` (page) and `proto/logic.test.mjs` (server).

**What Yenta knows about me (Oren, 4 Dec 2026, #mait).** The header pill "מה ינטה יודעת עליי" sends `__about_me__` (plumbing,
never a chat line) and opens a calm reading screen: the Mac answers from the person's card with no model call
(`proto/logic.mjs aboutMeText`: facts and how sure she is, the serious/fun/unsure mix, her doubts, how they talk, her guesses
about what they need; quotes and the style card's example line are never shown). The answer is kept out of the talk, never
read aloud, drawn as calm blocks (`aboutAnswer`, `aboutBlocks` in `logic.mjs`); "חזרה" or the phone's back returns to the talk.

**Sign-in inside the installed app (Oren, #mait, 4 Dec 2026: Google sign-in did not work for him in the home-screen app).**
Firebase's popup loses its window in an installed app (Android and iPhone), and its redirect loses its state when the
phone walls storage per site (its helper lives on cleo2-1812b.firebaseapp.com). So in the installed app the page signs
in with Google itself: it goes to Google's sign-in page, Google sends it back here with a one-time ID token in the
address's #fragment, the page checks the state and nonce it saved and hands the token to Firebase
(`signInWithCredential`). A browser tab keeps the popup; a blocked popup falls back to the redirect. Firebase's own
option 5 (https://firebase.google.com/docs/auth/web/redirect-best-practices). It depends on the OAuth web client
(Google Cloud, cleo2-1812b) listing origin `https://oren-and-elad.github.io` and redirect
`https://oren-and-elad.github.io/pages/yenta/`, added 4 Dec 2026. Every failed sign-in is ONE anonymous record in
cleo2's `guest-telemetry` (link `yenta`, event `signin-fail`, detail `<popup|redirect> <device> <error code>`, the
code one of `SIGNIN_CODES` or `<side>/other`, so no free text; no account, no email): read it with `node kernel2/tools/guest-telemetry.mjs --link yenta --json`. `logic.mjs`
`signinWay`/`googleAuthUrl`/`readReturn`/`signinFailDoc`, tests in tests/yenta.test.mjs.

**A call that does not open (Oren, 4 Dec 2026, #mait).** When OpenAI refuses the call, the page writes one telemetry
`call` event, `ok:false`, detail `fail:<step>:<HTTP status>:<OpenAI error code>` (step = pc, offer, post, answer, id;
`sock` for the Phonic/ElevenLabs road), never the error's text. A code retrying cannot fix (`logic.mjs NO_RETRY`, e.g.
`api_key_spend_limit_exceeded`) tells the person voice is unavailable and to write instead of "tap the mic again".

**Yenta's notebook (Oren, 6 Dec 2026, #mait: no skipping; the person always knows they are inside a process).** Yenta
searches only when her notebook on the person is full. A small pill in the header, always there once signed in, shows
`📓 3/6` filling page by page (mustard), and `📓 ready` when full. The page sends `__notebook__` (plumbing, never shown,
never makes the talk wait) on app open and after every answer of Yenta's (a message, a call's end), spaced 15 s; the Mac
answers with no model call and nothing kept (`~/god-work/mait/proto/logic.mjs notebookLine`): `📓 <pages>/6 ·
ready|not-ready` and the missing items as `• …` lines. Tapping the pill opens a calm screen: six pages, what Yenta still
needs to know (one line each) and "let's talk about it", which starts the voice call. `notebookOf`, `notebookDue`,
`nbPill` in `logic.mjs`; tests in `tests/yenta.test.mjs`.

**The short form first (Oren's card, 8 Dec 2026, #mait; design `~/god-work/mait/form-first.md`, "v2 after Fable's
review").** Approval stage: shown only with `?form=1` in the address, or to a person the Mac says is in tester mode
(`tester.on`) with no form saved yet. A first visit sends nothing new, so nobody else's flow changes. 15 screens, one
question each, with Yenta's face and her line (in the person's gender once known), big buttons, a thin progress line,
and back on every screen (back on the first closes it). The order: 18+ and name; age; who and whom; age range; area
(outside Sydney = the waitlist, said plainly); here for how long; status; kids now; want kids; Jewish life; partner must
be Jewish; smoking (skippable); photo (optional, reciprocal, with consent on the screen); "don't show me to…" (optional,
private); one thing Yenta should know (a line; the 30-second voice note is marked "soon"). The end: "I know the basics,
not you yet", a small notebook (basics ✓, character and heart = only a talk), and [talk now] (the existing interview
call) or [a voice note later]. While it is open, the first interview and the permissions step wait. The page sends
`__form__` (plumbing) and the Mac answers `📝 {tester, saved, guess}` — the guess (name, age, gender, area, smoking, no
kids, Jewish life, read from Yenta's card) shows as "ינטה חושבת ש: … נכון?" and is saved only when the person goes
through the form. The answers go once, at the end, as `form:{json}`; the Mac validates them
(`~/god-work/mait/proto/form-logic.mjs formOf`) and keeps `data/<uid>/form.json`, answering `📝 ✓` or `📝 ✗`. Photos
never leave the phone (no storage service yet). Nothing reads the form yet: matching, the judge and the prompts are
unchanged. `formWanted`, `formShow`, `formAnswerOf`, `formSaved`, `formStart`, `formOk`, `formLine`, `gf` in logic.mjs.

**One next step on every screen** (Eran, 16 Dec 2026: "messy, I get stuck, I don't know what to do next"). Above the
written talk's box sits ONE quiet line and at most one button under it (`#step`; `nextStep` in logic.mjs picks it, the
first that holds wins): no network → "Yenta will answer when you are back online" (the only one also shown on the voice
stage); an unanswered proposal → "the proposal above is waiting for your answer"; the person just asked her to search
(`FIND_ASK`, ten minutes) → "it can take a few minutes, she will write here when she has someone"; a full notebook →
[Find me someone] (sends `FIND_LINE`, the words a person may type; the Mac's `wantsMatch` reads them); today's three
questions done → "come back tomorrow, or have a short call now" with [📞 Short call, 2 minutes] (the short-call card
lives on the voice stage, which a writer never saw); a proposal just answered → keep talking, or [Search again]; the
first three lines of a new talk → "write, or tap the mic and say it". Nothing shows during a call, a recording, her
consent buttons, a nominee's choices, the form, or while she is answering: those screens carry their own step. Also:
after a call ends or fails a writer lands back in the written talk (`backToWriting`), so "write to me here" is true; a
full notebook's screen has one button, [Ask Yenta to search] (`nbStep`; the ChatGPT button rests); a not-invited
account gets a visible [Use another account] under the sign-in button; the empty matches screen has [Back to the
talk]. The page cannot know she is really in the hall (no mark says so): it reads the person's own ask.

**How many could fit you now** (Oren's card, 17 Dec 2026). The notebook line may carry ` · fit <n>/<hall>`: how many in
the hall could still fit the person by what Yenta knows (the Mac's `coverage-logic.mjs fitOf`; a tester's hall is the
invented people, and Yenta's chat says so). The notebook screen shows it under the score: 🔒 while more than 3, 🔓 at 3 or
fewer, when the Mac opens proposals (`fitOpen`, with a score of 50 or more). An older Mac sends no `fit`, and nothing shows.
