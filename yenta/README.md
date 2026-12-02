# yenta — Yenta's prototype chat (MAIT)

Live: https://oren-and-elad.github.io/pages/yenta/ (Oren, 2 Dec 2026, #mait). A chat with Yenta, the personal
matchmaker of the MAIT dating-app idea. Directors sign in with Google; guests are added in Cleo with
`node tools/guests.mjs add <email> --name <name> --room yenta --until <date>`.

The page writes each message into Cleo's answerer room `yenta`; the relay asks the prototype server on the Mac
(`~/god-work/mait/proto/server.mjs`, port 21170, launchd `com.eladoren.yenta-proto`) and posts the answer back. Each
person sees only their own conversation. `logic.mjs` is the pure part (tests/yenta.test.mjs), `app.js` the wiring.
