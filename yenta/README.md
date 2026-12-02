# yenta — Yenta's prototype chat (MAIT)

Live: https://oren-and-elad.github.io/pages/yenta/ (Oren, 2 Dec 2026, #mait). A chat with Yenta, the personal
matchmaker of the MAIT dating-app idea. Directors sign in with Google; guests are added in Cleo with
`node tools/guests.mjs add <email> --name <name> --room yenta --until <date>`.

The page writes each message into Cleo's answerer room `yenta`; the relay asks the prototype server on the Mac
(`~/god-work/mait/proto/server.mjs`, port 21170, launchd `com.eladoren.yenta-proto`) and posts the answer back. Each
person sees only their own conversation. `logic.mjs` is the pure part (tests/yenta.test.mjs), `app.js` the wiring.

**Voice and scanning (Oren, 2 Dec 2026, #mait; `~/god-work/mait/architecture.md`, first build step, option V1, free).**
The 🎤 button is hold-to-talk: the phone's own speech recogniser (Hebrew or English, the 🗣️ button) turns speech into
text and the text goes as an ordinary message; no audio reaches us. Yenta's answers that arrive while the page is open
are read aloud by the phone (🔊 turns it off). "🎙️ ראיון קולי" starts the 15-minute interview; the server shows a
consent line first. A personal-site link in a message is read by the server (robots.txt, same site, at most 10 pages);
LinkedIn, X and Instagram are never fetched. "מחקי אותי" / "delete me" deletes the person's data and their messages here.

**The opening (Oren, 3 Dec 2026, #mait).** A first-time person (no conversation yet) lands in the voice interview at
once: the page sends the interview start, the server shows the consent line with two buttons, and the "yes" tap (also
the tap the phone needs before it may speak) brings Yenta's spoken opening. A returning person lands in the chat. The
interview's goal, character and prompt live in `~/god-work/mait/interview.md`; the server reads its prompt block on
every interview turn.
