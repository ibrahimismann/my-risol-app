import { NextRequest } from 'next/server';
import {
  getSupabaseAdmin,
  sendPushToSubscription,
  isPushConfigured,
  type PushPayload,
} from '@/Lib/web-push';

// Kirim push notification ke SEMUA perangkat milik seorang user
// (diidentifikasi lewat userKey = nomor HP di app ini).

interface BroadcastBody {
  userKey?: string;
  userKeys?: string[];
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
}

export async function POST(req: NextRequest) {
  try {
    const { userKey, userKeys, title, body, url, tag } = (await req.json()) as BroadcastBody;

    const keys = (userKeys?.length ? userKeys : userKey ? [userKey] : []).filter(Boolean);
    if (keys.length === 0 || !title || !body) {
      return Response.json({ error: 'userKey(s), title, and body are required' }, { status: 400 });
    }
    if (!isPushConfigured()) {
      return Response.json({ error: 'Push is not configured (VAPID keys missing)' }, { status: 500 });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return Response.json(
        { error: 'Server push storage is not configured (SUPABASE_SERVICE_ROLE_KEY missing)' },
        { status: 500 }
      );
    }

    const { data: subs, error } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .in('user_key', keys); 

    if (error) {
      console.error('Failed to load push subscriptions:', error);
      return Response.json({ error: 'Gagal memuat langganan notifikasi' }, { status: 500 });
    }

    const payload: PushPayload = { title, body, url, tag };
    let delivered = 0;
    const staleIds: number[] = [];

    await Promise.all(
      (subs || []).map(async (s) => {
        const result = await sendPushToSubscription(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload
        );
        if (result === 'ok') delivered++;
        if (result === 'gone') staleIds.push(s.id);
      })
    );

    // Bersihkan subscription yang sudah tidak valid (user uninstall/bersihkan data browser)
    if (staleIds.length > 0) {
      await admin.from('push_subscriptions').delete().in('id', staleIds);
    }

    return Response.json({ ok: true, delivered, total: subs?.length || 0 });
  } catch (err) {
    console.error('send push error:', err);
    return Response.json({ error: 'Failed to send push' }, { status: 500 });
  }
}
