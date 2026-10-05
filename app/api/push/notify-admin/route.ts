import { NextRequest } from 'next/server';
import {
  getSupabaseAdmin,
  sendPushToSubscription,
  isPushConfigured,
} from '@/Lib/web-push';
import {
  buildAdminOrderNotification,
  ADMIN_PUSH_KEY,
  type OrderLike,
} from '@/Lib/order-notification';

// ============================================================
// Kirim web push "PESANAN MASUK" ke SEMUA perangkat admin.
//
// Subscription admin tersimpan di tabel `push_subscriptions`
// dengan user_key = 'admin' (diaktifkan dari tab Settings di
// dashboard seller). Dipanggil dari halaman checkout tepat
// setelah pesanan berhasil dimasukkan ke Supabase (COD & QR
// E-Wallet) — isinya detail pesanan yang lengkap.
// ============================================================

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      orderId?: number | string;
      order?: OrderLike;
    };

    const orderId = body.orderId ?? body.order?.id;
    if (orderId === undefined || orderId === null || orderId === '') {
      return Response.json({ error: 'orderId is required' }, { status: 400 });
    }
    if (!isPushConfigured()) {
      return Response.json(
        { error: 'Push is not configured (VAPID keys missing)' },
        { status: 500 }
      );
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return Response.json(
        { error: 'Server push storage is not configured (SUPABASE_SERVICE_ROLE_KEY missing)' },
        { status: 500 }
      );
    }

    let finalOrder: OrderLike | null = null;

    // Kalau orderId numerik, ambil data pesanan langsung dari DB
    // supaya detail notifikasi SELALU lengkap & akurat (tidak
    // bergantung pada data yang dikirim browser pembeli). Kalau
    // barisnya tidak ada (mis. insert gagal / pembatalan QR),
    // jangan kirim notifikasi palsu ke admin.
    if (typeof orderId === 'number') {
      const { data } = await admin
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .maybeSingle();
      if (!data) {
        return Response.json({ ok: false, reason: 'order not found' }, { status: 404 });
      }
      finalOrder = data as OrderLike;
    } else if (body.order) {
      finalOrder = body.order;
    }

    if (!finalOrder) {
      return Response.json({ error: 'orderId or order data required' }, { status: 400 });
    }
    if (!finalOrder.id) finalOrder = { ...finalOrder, id: orderId };

    const payload = buildAdminOrderNotification(finalOrder);

    // Kirim ke semua perangkat yang terdaftar sebagai admin.
    const { data: subs, error } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_key', ADMIN_PUSH_KEY);

    if (error) {
      console.error('Failed to load admin push subscriptions:', error);
      return Response.json({ error: 'Gagal memuat langganan notifikasi admin' }, { status: 500 });
    }
    if (!subs || subs.length === 0) {
      return Response.json({ ok: true, delivered: 0, total: 0 });
    }

    let delivered = 0;
    const staleIds: number[] = [];
    await Promise.all(
      subs.map(async (s) => {
        const result = await sendPushToSubscription(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload
        );
        if (result === 'ok') delivered++;
        if (result === 'gone') staleIds.push(s.id);
      })
    );

    // Bersihkan subscription admin yang sudah tidak valid.
    if (staleIds.length > 0) {
      await admin.from('push_subscriptions').delete().in('id', staleIds);
    }

    return Response.json({ ok: true, delivered, total: subs.length });
  } catch (err) {
    console.error('notify-admin push error:', err);
    return Response.json({ error: 'Failed to send admin push' }, { status: 500 });
  }
}
