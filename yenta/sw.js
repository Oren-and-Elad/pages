// yenta/sw.js — Yenta's service worker (Oren, #mait, 3 Dec 2026): it makes the page installable and shows the pushes the
// Mac sends (~/god-work/mait/proto/push.mjs). It caches no page: the page is always the latest one from the network (its
// one cache is the small push-telemetry queue below).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* network only; a fetch handler keeps older browsers' install prompt */ });
// Telemetry (Oren, #mait, 4 Dec 2026): each push carries its id; 'shown' (here, once the notification is up) and 'opened'
// (notificationclick) are queued in Cache Storage 'yenta-push-tel' (key __push-tel/<id>/<event>, body the time; the shape
// of logic.mjs telPath) and an open page is told to send the queue; otherwise the next app open sends it. Ids only.
const TEL = 'yenta-push-tel';
async function tel(id, ev) {
  if (!/^[a-z0-9]{8}\.\d{1,2}$/.test(String(id || ''))) return;
  try {
    const c = await caches.open(TEL);
    await c.put(new URL(`__push-tel/${id}/${ev}`, self.registration.scope).href, new Response(new Date().toISOString()));
    for (const w of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) w.postMessage('push-tel');
  } catch { /* telemetry never blocks a notification */ }
}
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const home = new URL('./', self.registration.scope).href;
  const url = typeof d.url === 'string' && d.url.startsWith(home) ? d.url : home;
  e.waitUntil(self.registration.showNotification(d.title || 'ינטה · מבית קליאופטרה', { body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', lang: 'he', dir: 'auto', data: { url, id: d.id || '' }, tag: 'yenta' }).then(() => tel(d.id, 'shown')));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || self.registration.scope;
  e.waitUntil((async () => {
    const logged = tel(e.notification.data?.id, 'opened'); // in parallel: opening the window never waits for it
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = all.find((c) => c.url.startsWith(self.registration.scope));
    if (open) { await open.focus(); if (open.url !== url && 'navigate' in open) try { await open.navigate(url); } catch { /* cross-scope */ } }
    else await self.clients.openWindow(url);
    await logged;
  })());
});
