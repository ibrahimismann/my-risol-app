/* RisolPro Store — Service Worker untuk Web Push Notification */
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Terima push dari server dan tampilkan sebagai notifikasi sistem HP.
self.addEventListener('push', (event) => {
  let data = { title: 'RisolPro Store', body: 'Ada pembaruan pesanan kamu!', url: '/orders' };
  try {
    if (event.data) {
      data = { ...data, ...event.data.json() };
    }
  } catch (e) {
    if (event.data) data.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag || 'risolpro-order',
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url: data.url || '/orders' },
    })
  );
});

// Buka app ke halaman pesanan saat notifikasi diklik.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/orders';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
