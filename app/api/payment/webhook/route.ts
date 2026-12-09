// app/api/payment/webhook/route.ts
// ============================================================
// Webhook notifikasi pembayaran dari Midtrans.
//
//   POST /api/payment/webhook
//
// Alur:
//   1. Signature dicek (SHA512 order_id+status_code+gross_amount+secret).
//   2. Pesanan dicari lewat kolom orders.payment_ref.
//   3. Nominal notifikasi dicocokkan dengan orders.total_price.
//   4. transaction_status = settlement/capture → payment_verified = true,
//      status = 'Diproses', paid_at diisi. Halaman checkout yang sedang
//      polling langsung berubah jadi struk tanpa admin klik apa pun.
//
// Endpoint ini WAJIB idempoten — Midtrans bisa mengirim notifikasi yang
// sama lebih dari sekali. Update hanya dilakukan kalau belum terverifikasi.
//
// Daftarkan URL ini di Midtrans Dashboard → Settings → Notification URL:
//   https://<domain-kamu>/api/payment/webhook
// ============================================================
import {
  getGatewayConfig,
  mapTransactionStatus,
  verifyMidtransSignature,
} from '@/Lib/payment-gateway';

type MidtransNotification = {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  transaction_status?: string;
  fraud_status?: string;
  transaction_id?: string;
  payment_type?: string;
};

export async function POST(request: Request) {
  const config = getGatewayConfig();
  if (!config.configured) {
    console.error('[Webhook] MIDTRANS_SERVER_KEY belum diisi — notifikasi tidak bisa diverifikasi.');
    return Response.json({ error: 'Gateway belum dikonfigurasi.' }, { status: 503 });
  }

  let payload: MidtransNotification;
  try {
    payload = (await request.json()) as MidtransNotification;
  } catch {
    return Response.json({ error: 'Body harus JSON.' }, { status: 400 });
  }

  // 1) Pastikan notifikasi benar dari Midtrans.
  if (!verifyMidtransSignature(payload, config.signatureSecret)) {
    console.warn('[Webhook] Signature tidak valid untuk order:', payload.order_id);
    return Response.json({ error: 'Signature tidak valid.' }, { status: 401 });
  }

  const outcome = mapTransactionStatus(payload.transaction_status, payload.fraud_status);
  const gatewayOrderId = payload.order_id as string;

  let supabaseAdmin: (typeof import('@/Lib/supabase-admin'))['supabaseAdmin'];
  try {
    ({ supabaseAdmin } = await import('@/Lib/supabase-admin'));
  } catch (err) {
    console.error('[Webhook] Supabase admin tidak siap:', err);
    return Response.json({ error: 'Server belum dikonfigurasi.' }, { status: 500 });
  }

  // 2) Cari pesanan berdasarkan referensi gateway.
  const { data: order, error: orderError } = await supabaseAdmin
    .from('orders')
    .select(
      'id, buyer_name, email, phone, address, payment_method, total_price, status, payment_verified, products, shipping_option'
    )
    .eq('payment_ref', gatewayOrderId)
    .maybeSingle();

  if (orderError) {
    console.error('[Webhook] Gagal mencari pesanan:', orderError);
    return Response.json({ error: 'Gagal mencari pesanan.' }, { status: 500 });
  }
  if (!order) {
    console.warn('[Webhook] Tidak ada pesanan dengan payment_ref:', gatewayOrderId);
    // Balas 200 supaya Midtrans berhenti mengirim ulang notifikasi yatim.
    return Response.json({ ok: true, ignored: 'order-not-found' });
  }

  // 3) Nominal harus sama dengan total pesanan.
  const paidAmount = Math.round(Number.parseFloat(payload.gross_amount || '0'));
  if (paidAmount !== Math.round(Number(order.total_price))) {
    console.error(
      `[Webhook] Nominal tidak cocok untuk #ORD-${order.id}: notifikasi ${paidAmount}, pesanan ${order.total_price}`
    );
    return Response.json({ ok: true, ignored: 'amount-mismatch' });
  }

  if (outcome === 'paid') {
    // Idempoten: sudah pernah diverifikasi → tidak perlu apa-apa lagi.
    if (order.payment_verified) {
      return Response.json({ ok: true, alreadyVerified: true });
    }

    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({
        payment_verified: true,
        status: 'Diproses',
        paid_at: new Date().toISOString(),
      })
      .eq('id', order.id)
      .eq('payment_verified', false);

    if (updateError) {
      console.error('[Webhook] Gagal menandai lunas:', updateError);
      // 500 → Midtrans akan mengirim ulang notifikasi, jadi update dicoba lagi.
      return Response.json({ error: 'Gagal menyimpan status pembayaran.' }, { status: 500 });
    }

    console.log(`[Webhook] Pembayaran #ORD-${order.id} lunas (tx: ${payload.transaction_id}).`);

    // 4) Efek samping sama seperti tombol "Verifikasi Bayar" di dashboard:
    //    email konfirmasi + push notification ke pembeli.
    const origin = new URL(request.url).origin;
    const notifyJobs: Promise<unknown>[] = [];

    if (order.email) {
      notifyJobs.push(
        fetch(`${origin}/api/send-order-confirmation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: order.buyer_name,
            email: order.email,
            orderId: order.id,
            totalPrice: order.total_price,
            paymentMethod: 'QR E-Wallet',
            address: order.address,
            shippingOption: order.shipping_option || null,
            items: order.products || [],
          }),
        }).catch(() => null)
      );
    }

    if (order.phone) {
      notifyJobs.push(
        fetch(`${origin}/api/push/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userKey: order.phone,
            title: `Pembayaran QR E-Wallet #ORD-${order.id} terverifikasi!`,
            body: 'Pesanan kamu langsung diproses oleh dapur kami. Pantau statusnya di sini ya!',
            url: `/orders?orderId=${order.id}`,
            tag: `order-${order.id}-Diproses`,
          }),
        }).catch(() => null)
      );
    }

    await Promise.allSettled(notifyJobs);

    return Response.json({ ok: true, verified: true });
  }

  // QR kedaluwarsa / ditolak: pesanan dibiarkan "Menunggu Konfirmasi" supaya
  // pembeli bisa ulangi pembayaran & admin bisa cek manual. Cukup dicatat.
  console.log(
    `[Webhook] #ORD-${order.id} status gateway "${payload.transaction_status}" (${outcome}) — tidak ada perubahan.`
  );
  return Response.json({ ok: true, outcome });
}
