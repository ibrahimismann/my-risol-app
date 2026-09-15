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
export async function sendPushToSubscription(
  subscription: unknown,
  payload: PushPayload
): Promise<'ok' | 'gone' | 'error'> {
  try {
    ensureVapid();
    await webpush.sendNotification(
      subscription as Parameters<typeof webpush.sendNotification>[0],
      JSON.stringify(payload)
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
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
