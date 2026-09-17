import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

// ============================================================
// Web Push helper — notifikasi yang MUNCUL DI LAYAR HP user
// (lock screen / notification drawer), walau tab/browser
// sedang tidak dibuka. Berbasis standar Web Push + VAPID,
// TANPA layanan pihak ketiga (gratis 100%, didukung Chrome &
// Android; di iPhone/iPad berfungsi setelah user "Add to Home
// Screen" dari menu Share Safari).
// ============================================================

// ⚠️ PENTING: ini kredensial VAPID buat web push notification (public + private key)
// gua generate sendiri pake: npx web-push generate-vapid-keys — private key JANGAN dibocorin.
const vapidSubject =
  process.env.VAPID_SUBJECT || 'mailto:ismanibrahim179@gmail.com';
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || '';
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';

export function getVapidPublicKey(): string {
  return vapidPublicKey;
}

export function isPushConfigured(): boolean {
  return Boolean(vapidPublicKey && vapidPrivateKey);
}

let configured = false;
function ensureVapid() {
  if (!configured) {
    if (!vapidPublicKey || !vapidPrivateKey) {
      throw new Error(
        'Push is not configured. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY ' +
        'in your environment (generate with: npx web-push generate-vapid-keys).'
      );
    }
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    configured = true;
  }
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

// Kirim push ke satu subscription. Mengembalikan status endpoint agar
// pemanggil bisa membersihkan subscription yang sudah kedaluwarsa.
//
// ⚡ Urgency 'high' + TTL panjang adalah kunci agar notifikasi MUNCUL walau
// Chrome sudah ditutup: FCM akan langsung 'wake up' perangkat (bukan menunda
// sampai browser dibuka lagi) dan menyimpan pesan sampai 28 hari jika HP
// sedang offline. Tanpa ini Android bisa menunda pengiriman sampai browser
// dibuka — inilah penyebab notif "hilang" saat Chrome di-close.
export async function sendPushToSubscription(
  subscription: unknown,
  payload: PushPayload
): Promise<'ok' | 'gone' | 'error'> {
  try {
    ensureVapid();
    await webpush.sendNotification(
      subscription as Parameters<typeof webpush.sendNotification>[0],
      JSON.stringify(payload),
      {
        // Tingkatkan prioritas: langsung kirim ke HP, jangan ditunda.
        urgency: 'high',
        // Simpan pesan di push service sampai 28 hari (maksimum standar)
        // kalau HP sedang offline — dikirim segera setelah online lagi.
        TTL: 2419200,
      }
    );
    return 'ok';
  } catch (err: unknown) {
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode?: number }).statusCode)
        : 0;
    if (statusCode === 404 || statusCode === 410) return 'gone';
    console.error('Web push error:', err);
    return 'error';
  }
}

export function getSupabaseAdmin() {
  // ⚠️ ini pake SUPABASE_SERVICE_ROLE_KEY (kredensial admin, melewati RLS)
  // cuma boleh jalan di server, jangan pernah kepakai di client.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
