import { NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/Lib/web-push';

// Simpan / hapus / cek push subscription user di tabel Supabase `push_subscriptions`.
// GET dipakai dashboard admin untuk tahu apakah endpoint (perangkat) ini
// sudah terdaftar sebagai penerima notifikasi pesanan masuk.

interface PushSubscriptionJSON {
  endpoint: string;
  expirationTime?: number | null;
  keys?: { p256dh?: string; auth?: string };
}

export async function POST(req: NextRequest) {
  try {
    const { userKey, subscription } = await req.json();
    if (!userKey || !subscription?.endpoint || !subscription?.keys) {
      return Response.json({ error: 'userKey and subscription are required' }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return Response.json(
        { error: 'Server push storage is not configured (SUPABASE_SERVICE_ROLE_KEY missing)' },
        { status: 500 }
      );
    }

    const sub = subscription as PushSubscriptionJSON;
    const { error } = await admin.from('push_subscriptions').upsert(
      {
        user_key: String(userKey),
        endpoint: sub.endpoint,
        p256dh: sub.keys?.p256dh || '',
        auth: sub.keys?.auth || '',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' }
    );

    if (error) {
      console.error('Failed to save push subscription:', error);
      return Response.json({ error: 'Gagal menyimpan langganan notifikasi' }, { status: 500 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error('subscribe error:', err);
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const endpoint = req.nextUrl.searchParams.get('endpoint');
    if (!endpoint) {
      return Response.json({ error: 'endpoint is required' }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return Response.json({ error: 'Server push storage is not configured' }, { status: 500 });
    }

    const { data, error } = await admin
      .from('push_subscriptions')
      .select('user_key')
      .eq('endpoint', endpoint)
      .maybeSingle();

    if (error) {
      console.error('Failed to check push subscription:', error);
      return Response.json({ error: 'Gagal memeriksa langganan notifikasi' }, { status: 500 });
    }

    return Response.json({
      subscribed: Boolean(data),
      userKey: data?.user_key || null,
    });
  } catch (err) {
    console.error('subscribe GET error:', err);
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { userKey, endpoint } = await req.json();
    if (!userKey) {
      return Response.json({ error: 'userKey is required' }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return Response.json({ error: 'Server push storage is not configured' }, { status: 500 });
    }

    let query = admin.from('push_subscriptions').delete().eq('user_key', String(userKey));
    if (endpoint) {
      query = admin.from('push_subscriptions').delete().eq('user_key', String(userKey)).eq('endpoint', String(endpoint));
    }

    const { error } = await query;
    if (error) {
      console.error('Failed to delete push subscription:', error);
      return Response.json({ error: 'Gagal menghapus langganan notifikasi' }, { status: 500 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    console.error('unsubscribe error:', err);
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
}
