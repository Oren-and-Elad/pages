// yenta/sw.js — Yenta's service worker (Oren, #mait, 3 Dec 2026): it makes the page installable and shows the pushes the
// Mac sends (~/god-work/mait/proto/push.mjs). It caches nothing: the page is always the latest one from the network.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* network only; a fetch handler keeps older browsers' install prompt */ });
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const home = new URL('./', self.registration.scope).href;
  const url = typeof d.url === 'string' && d.url.startsWith(home) ? d.url : home;
  e.waitUntil(self.registration.showNotification(d.title || 'ינטה · Yenta', { body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', lang: 'he', dir: 'auto', data: { url }, tag: 'yenta' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || self.registration.scope;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = all.find((c) => c.url.startsWith(self.registration.scope));
    if (open) { await open.focus(); if (open.url !== url && 'navigate' in open) try { await open.navigate(url); } catch { /* cross-scope */ } return; }
    await self.clients.openWindow(url);
  })());
});
