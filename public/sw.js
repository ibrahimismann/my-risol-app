/* RisolPro Store — Service Worker untuk Web Push Notification
 *
 * Notifikasi ini muncul di layar HP (lock screen / notification drawer)
 * WALAU Chrome sudah ditutup, karena:
 * 1. Server mengirim push dengan urgency: 'high' (lihat Lib/web-push.ts) —
 *    FCM langsung membangunkan perangkat, tidak menunda sampai browser dibuka.
 * 2. Service worker hidup independen dari tab/browser: begitu push tiba,
 *    event 'push' di bawah jalan dan menampilkan notifikasi sistem.
 */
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
      // 'requireInteraction' tidak dipakai: di Android justru bisa menahan
      // notif agar tidak masuk drawer. Default (auto-dismiss) paling aman.
      data: { url: data.url || '/orders' },
    })
  );
});

// Buka app ke halaman pesanan saat notifikasi diklik.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/orders', self.location.origin).href;

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // 1) Kalau ada jendela app yang sudah terbuka (termasuk PWA standalone),
      //    fokuskan + arahkan ke URL tujuan.
      for (const client of clientList) {
        if ('focus' in client) {
          try {
            await client.navigate(url);
          } catch (e) {
            // navigate boleh gagal (mis. cross-origin) — fokus saja.
          }
          return client.focus();
        }
      }
      // 2) Kalau tidak ada, buka jendela baru.
      return self.clients.openWindow(url);
    })()
  );
});

// ============ AUTO-RENEW SUBSCRIPTION ============
// Subscription push bisa hangus (mis. browser clear data, key rotasi, atau
// HP lama tidak online >28 hari). Saat browser memberi tahu, coba
// re-subscribe OTOMATIS agar notifikasi berikutnya tetap sampai.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const vapidKey = await fetch('/api/push/public-key')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.publicKey || '')
        .catch(() => '');
      if (!vapidKey) return;

      let newSub = null;
      try {
        newSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey),
        });
      } catch (e) {
        return; // tidak bisa re-subscribe — biarkan user aktifkan manual lagi
      }

      // Cari userKey lama di server lewat endpoint subscription lama
      // (SW tidak bisa baca localStorage, tapi server menyimpan
      // user_key per endpoint di tabel push_subscriptions).
      const oldEndpoint = event.oldSubscription && event.oldSubscription.endpoint;
      let userKey = '';
      if (oldEndpoint) {
        try {
          const check = await fetch(
            `/api/push/subscribe?endpoint=${encodeURIComponent(oldEndpoint)}`
          );
          if (check.ok) {
            const data = await check.json();
            userKey = data.userKey || '';
          }
        } catch (e) {
          userKey = '';
        }
      }
      if (!userKey) return; // tidak terdaftar di server — biarkan dashboard memulihkan saat dibuka
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userKey, subscription: newSub.toJSON() }),
      }).catch(() => {});
    })()
  );
});

// Helper: decode VAPID public key base64url → Uint8Array.
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}
