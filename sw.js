/* Albero di Famiglia — recebe os avisos de aniversário e mostra a notificação.
   Não guarda páginas em cache: o programa sempre abre na versão mais nova. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  const titulo = d.title || 'Albero di Famiglia';
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.body || '',
    icon: 'img/icone-192.png',
    badge: 'img/icone-192.png',
    tag: d.tag || undefined,
    data: { url: d.url || './#avisos' }
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const alvo = new URL((e.notification.data && e.notification.data.url) || './#avisos', self.registration.scope).href;
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of abertas) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
        try { if ('navigate' in c) await c.navigate(alvo); } catch (err) { /* segue */ }
        return c.focus();
      }
    }
    return self.clients.openWindow(alvo);
  })());
});
