'use client';

// ============================================================
// Client-side helper untuk Web Push:
// - registrasi service worker (/sw.js)
// - subscribe / unsubscribe user (izin notifikasi HP)
// - simpan subscription ke Supabase (tabel push_subscriptions)
// - fallback notifikasi lokal saat aplikasi sedang terbuka
// ============================================================

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

// Konversi kunci publik VAPID (base64url) ke Uint8Array yang diminta
// oleh PushManager.subscribe.
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

async function getVapidPublicKey(): Promise<string> {
  const res = await fetch('/api/push/public-key');
  if (!res.ok) return '';
  const data = await res.json();
  return data.publicKey || '';
}

// Terjemahkan error browser jadi bahasa yang bisa dipahami user.
// Kasus paling sering: halaman dibuka di dalam browser embedded / iframe
// (preview, webview, browser AI) — service worker DILARANG di sana dan
// register() melempar SecurityError.
function describeServiceWorkerError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  const message = err instanceof Error ? err.message : String(err);
  if (
    name === 'SecurityError' ||
    /securityerror|not allowed|blocked by|iframe|embed/i.test(message)
  ) {
    return 'Browser ini memblokir service worker (umumnya terjadi kalau situs dibuka di dalam preview/iframe atau browser embedded). Buka situs ini langsung di Chrome/Edge lalu coba lagi.';
  }
  if (/Failed to fetch|NetworkError|load failed/i.test(message)) {
    return 'Service worker gagal dimuat — cek koneksi internet lalu coba lagi.';
  }
  return `Gagal mendaftarkan service worker: ${message}`;
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  if (!isPushSupported()) {
    throw new Error('Browser ini tidak mendukung push notification');
  }
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch (err) {
    throw new Error(describeServiceWorkerError(err));
  }
}

// Tunggu service worker aktif sebelum subscribe. Dibatasi 10 detik supaya
// tombol toggle tidak menggantung selamanya kalau SW tidak pernah aktif.
async function waitForActive(
  registration: ServiceWorkerRegistration,
  timeoutMs = 10_000
): Promise<ServiceWorkerRegistration> {
  if (registration.active) return registration;
  const worker = registration.installing || registration.waiting;
  if (!worker) return registration;
  await new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' || worker.state === 'redundant') finish();
    });
    worker.addEventListener('error', finish);
  });
  return registration;
}

// Aktifkan notifikasi: minta izin -> subscribe -> simpan ke Supabase.
// userKey = identitas unik user di app ini (kita pakai nomor HP,
// konsisten dengan notifications_<phone> yang sudah ada).
export async function subscribeToPush(
  userKey: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!isPushSupported()) {
      return { ok: false, error: 'Browser ini tidak mendukung push notification' };
    }
    if (!('Notification' in window)) {
      return { ok: false, error: 'Browser ini tidak mendukung notifikasi' };
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { ok: false, error: 'Izin notifikasi tidak diberikan' };
    }

    const publicKey = await getVapidPublicKey();
    if (!publicKey) {
      return { ok: false, error: 'Push belum dikonfigurasi di server (VAPID keys)' };
    }

    const registration = await getRegistration();
    await waitForActive(registration);

    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ||
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      }));

    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userKey, subscription }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { ok: false, error: data.error || 'Gagal menyimpan langganan notifikasi' };
    }
    // Tandai di perangkat ini: jangan tawari banner aktivasi lagi.
    setPushEnabledLocally(userKey, true);
    return { ok: true };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Gagal mengaktifkan notifikasi';
    return { ok: false, error: message };
  }
}

// Matikan notifikasi: hapus subscription di browser + di Supabase.
// endpoint dikirim supaya hanya perangkat INI yang berhenti berlangganan
// (mis. admin mematikan notifikasi di laptop, HP-nya tetap menerima).
export async function unsubscribeFromPush(userKey: string): Promise<boolean> {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const sub = await registration?.pushManager.getSubscription();
    if (sub) await sub.unsubscribe().catch(() => {});
    await fetch('/api/push/subscribe', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userKey, endpoint: sub?.endpoint }),
    });
    // User mematikan notifikasi → izinkan banner penawaran muncul kembali.
    setPushEnabledLocally(userKey, false);
    return true;
  } catch {
    return false;
  }
}

// ============================================================
// Penanda lokal "notifikasi sudah pernah dinyalakan" per user.
// Tujuan: setelah user menekan Nyalakan, banner penawaran TIDAK muncul lagi
// (termasuk kalau browser sempat membuang subscription-nya). Banner baru
// ditawarkan kembali setelah user sendiri mematikan notifikasi.
// ============================================================
const PUSH_ENABLED_PREFIX = 'push_enabled_';

function pushEnabledKey(userKey: string) {
  return PUSH_ENABLED_PREFIX + userKey;
}

export function isPushEnabledLocally(userKey: string): boolean {
  if (typeof window === 'undefined' || !userKey) return false;
  try {
    return localStorage.getItem(pushEnabledKey(userKey)) === '1';
  } catch {
    return false;
  }
}

// Dipakai saat mendeteksi user lama sudah ter-subscribe (sebelum fitur penanda
// ini ada) supaya banner tidak ditawarkan lagi di kunjungan berikutnya.
export function rememberPushEnabled(userKey: string) {
  setPushEnabledLocally(userKey, true);
}

function setPushEnabledLocally(userKey: string, enabled: boolean) {
  if (typeof window === 'undefined' || !userKey) return;
  try {
    if (enabled) {
      localStorage.setItem(pushEnabledKey(userKey), '1');
    } else {
      localStorage.removeItem(pushEnabledKey(userKey));
      // Mematikan notifikasi = reset penawaran. Banner boleh ditawarkan lagi
      // (termasuk kalau dulu user pernah menekan "Tidak").
      localStorage.removeItem('push_banner_dismissed');
    }
  } catch {
    // localStorage tidak tersedia — abaikan, banner tetap jalan seperti biasa
  }
}

// Cek apakah browser ini sudah ter-subscribe push.
export async function isPushSubscribed(): Promise<boolean> {
  if (!isPushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const sub = await registration?.pushManager.getSubscription();
    return Boolean(sub);
  } catch {
    return false;
  }
}

// Fallback: tampilkan notifikasi langsung dari halaman yang sedang terbuka
// (dipakai saat realtime/polling mendeteksi perubahan status pesanan).
// tag opsional: kalau sama dengan tag notifikasi push lain, Chrome
// mengganti notifikasinya, bukan menumpuk dua buah.
export function showLocalNotification(title: string, body: string, url = '/orders', tag?: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  // Dedup lintas-tab: kalau user membuka beberapa tab (home + orders),
  // event realtime sama bisa terdeteksi di semua tab sekaligus. Jangan
  // tampilkan notifikasi sistem yang identik dua kali dalam 60 detik.
  try {
    const seenKey = `risolpro_seen_notif_${title}_${url}`;
    const last = Number(sessionStorage.getItem(seenKey) || 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem(seenKey, String(Date.now()));
  } catch {
    // sessionStorage tidak tersedia — lanjut tampilkan notifikasi saja
  }

  const options: NotificationOptions = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: tag || `risolpro-local-${Date.now()}`,
    data: { url },
  };
  try {
    navigator.serviceWorker?.ready
      .then((reg) => reg.showNotification(title, options))
      .catch(() => {
        new Notification(title, options);
      });
  } catch {
    try {
      new Notification(title, options);
    } catch {
      // diabaikan — notifikasi tidak kritikal
    }
  }
}