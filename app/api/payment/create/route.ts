// app/api/payment/create/route.ts
// ============================================================
// Buat transaksi QRIS di payment gateway untuk satu pesanan.
//
//   POST /api/payment/create  { "orderId": 123 }
//   → { configured: true, qrUrl, gatewayOrderId, amount }
//   → { configured: false }  kalau MIDTRANS_SERVER_KEY belum diisi
//     (checkout otomatis balik pakai QRIS dinamis lokal)
//
// Nominal diambil dari kolom orders.total_price (bukan dari browser),
// jadi total yang ditagih gateway nggak bisa dimanipulasi dari client.
// ============================================================
import { createQrisCharge, getGatewayConfig } from '@/Lib/payment-gateway';

type Body = { orderId?: number | string };

export async function POST(request: Request) {
  const config = getGatewayConfig();
  if (!config.configured) {
    return Response.json({ configured: false, reason: 'MIDTRANS_SERVER_KEY belum diisi' });
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: 'Body harus JSON.' }, { status: 400 });
  }

  const orderId = Number(body.orderId);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return Response.json({ error: 'orderId tidak valid.' }, { status: 400 });
  }

  // Import dinamis: Lib/supabase-admin melempar error saat diimpor kalau
  // service role key belum ada — route ini tetap harus bisa jawab rapi.
  let supabaseAdmin: (typeof import('@/Lib/supabase-admin'))['supabaseAdmin'];
  try {
    ({ supabaseAdmin } = await import('@/Lib/supabase-admin'));
  } catch (err) {
    console.error('[Payment] Supabase admin tidak siap:', err);
    return Response.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY belum diisi di .env.local.' },
      { status: 500 }
    );
  }

  const { data: order, error: orderError } = await supabaseAdmin
    .from('orders')
    .select('id, buyer_name, email, phone, payment_method, total_price, status, payment_verified')
    .eq('id', orderId)
    .maybeSingle();

  if (orderError) {
    console.error('[Payment] Gagal memuat pesanan:', orderError);
    return Response.json({ error: 'Gagal memuat pesanan.' }, { status: 500 });
  }
  if (!order) {
    return Response.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
  }
  if (order.payment_verified) {
    return Response.json({ configured: true, alreadyPaid: true });
  }
  if (!(order.payment_method || '').toUpperCase().includes('QR')) {
    return Response.json({ error: 'Pesanan ini bukan pembayaran QR.' }, { status: 400 });
  }

  const amount = Math.round(Number(order.total_price));
  if (!Number.isFinite(amount) || amount <= 0) {
    return Response.json({ error: 'Total pesanan tidak valid.' }, { status: 400 });
  }

  // order_id Midtrans harus unik per transaksi → pakai timestamp.
  const gatewayOrderId = `RISOLPRO-${order.id}-${Date.now()}`;

  try {
    const charge = await createQrisCharge({
      orderId: gatewayOrderId,
      amount,
      customer: {
        name: order.buyer_name || undefined,
        email: order.email || undefined,
        phone: order.phone || undefined,
      },
    });

    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({
        payment_ref: gatewayOrderId,
        payment_gateway: 'midtrans',
      })
      .eq('id', order.id);

    if (updateError) {
      console.error('[Payment] Gagal menyimpan payment_ref:', updateError);
    }

    return Response.json({
      configured: true,
      qrUrl: charge.qrUrl,
      gatewayOrderId: charge.gatewayOrderId,
      amount,
    });
  } catch (err) {
    console.error('[Payment] Gagal membuat QRIS gateway:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat QRIS di gateway.' },
      { status: 502 }
    );
  }
}
