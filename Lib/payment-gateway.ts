// Lib/payment-gateway.ts
// ============================================================
// Adapter payment gateway untuk QRIS dengan verifikasi OTOMATIS.
// Saat ini memakai Midtrans Core API (QRIS, acquirer GoPay/ShopeePay).
// Semua akses di file ini SERVER-SIDE saja (memakai node:crypto).
//
// ALUR:
//   checkout  → POST /api/payment/create    → charge QRIS dibuat, dapet qrUrl
//   pembeli   → scan & bayar di e-wallet
//   Midtrans  → POST /api/payment/webhook   → signature dicek, order ditandai lunas
//   checkout  → polling payment_verified    → struk muncul otomatis
//
// ENV yang dibutuhkan (.env.local):
//   MIDTRANS_SERVER_KEY=SB-Mid-server-xxxxxxxx
//   MIDTRANS_SIGNATURE_SECRET_KEY=xxxx      (opsional; default = server key)
//   MIDTRANS_IS_PRODUCTION=false            ("true" untuk produksi)
//
// Tidak pakai SDK — cuma HTTP + crypto supaya nggak nambah dependency.
// ============================================================
import { createHash, timingSafeEqual } from 'node:crypto';

export type GatewayConfig = {
  serverKey: string;
  signatureSecret: string;
  isProduction: boolean;
  configured: boolean;
  baseUrl: string;
};

export function getGatewayConfig(): GatewayConfig {
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').trim();
  // Sejak 28 Okt 2026 Midtrans memakai "Signature Secret Key" untuk
  // signature_key; kalau belum diisi, jatuh ke server key (perilaku lama).
  const signatureSecret =
    (process.env.MIDTRANS_SIGNATURE_SECRET_KEY || '').trim() || serverKey;
  const isProduction = (process.env.MIDTRANS_IS_PRODUCTION || '').toLowerCase() === 'true';

  return {
    serverKey,
    signatureSecret,
    isProduction,
    configured: Boolean(serverKey),
    baseUrl: isProduction
      ? 'https://api.midtrans.com'
      : 'https://api.sandbox.midtrans.com',
  };
}

/** SHA512(order_id + status_code + gross_amount + secret) — format Midtrans. */
export function midtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  secret: string
): string {
  return createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${secret}`)
    .digest('hex');
}

/** Bandingkan signature dari payload dengan yang dihitung sendiri (anti timing attack). */
export function verifyMidtransSignature(payload: {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
}, secret: string): boolean {
  if (!payload.order_id || !payload.status_code || !payload.gross_amount || !payload.signature_key) {
    return false;
  }
  if (!secret) return false;

  const expected = midtransSignature(
    payload.order_id,
    payload.status_code,
    payload.gross_amount,
    secret
  );
  const received = payload.signature_key.toLowerCase();
  if (received.length !== expected.length) return false;

  return timingSafeEqual(Buffer.from(received), Buffer.from(expected));
}

export type ChargeResult = {
  qrUrl: string;
  transactionId: string;
  gatewayOrderId: string;
};

/**
 * Buat transaksi QRIS dinamis di Midtrans.
 * @param params.orderId  id pesanan kita (dipakai buat referensi & webhook)
 * @param params.amount   total dalam Rupiah (dibulatkan)
 */
export async function createQrisCharge(params: {
  orderId: string;
  amount: number;
  customer?: { name?: string; email?: string; phone?: string };
}): Promise<ChargeResult> {
  const config = getGatewayConfig();
  if (!config.configured) {
    throw new Error('Payment gateway belum dikonfigurasi (MIDTRANS_SERVER_KEY kosong).');
  }

  const amount = Math.round(params.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Nominal transaksi tidak valid.');
  }

  const auth = Buffer.from(`${config.serverKey}:`).toString('base64');

  const res = await fetch(`${config.baseUrl}/v2/charge`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({
      payment_type: 'qris',
      transaction_details: {
        order_id: params.orderId,
        gross_amount: amount,
      },
      qris: { acquirer: 'gopay' },
      customer_details: params.customer
        ? {
            first_name: params.customer.name || 'Pelanggan',
            email: params.customer.email || undefined,
            phone: params.customer.phone || undefined,
          }
        : undefined,
    }),
    cache: 'no-store',
  });

  const data = (await res.json().catch(() => null)) as
    | {
        status_code?: string;
        status_message?: string;
        transaction_id?: string;
        actions?: { name: string; url: string }[];
      }
    | null;

  if (!res.ok || !data || !data.transaction_id) {
    const message = data?.status_message || `HTTP ${res.status}`;
    throw new Error(`Gagal membuat QRIS di gateway: ${message}`);
  }

  const action =
    data.actions?.find((a) => a.name === 'generate-qr-code-v2') ||
    data.actions?.find((a) => a.name === 'generate-qr-code');

  if (!action?.url) {
    throw new Error('Gateway tidak mengembalikan URL gambar QRIS.');
  }

  return {
    qrUrl: action.url,
    transactionId: data.transaction_id,
    gatewayOrderId: params.orderId,
  };
}

export type PaymentOutcome = 'paid' | 'expired' | 'failed' | 'pending';

/** Terjemahkan status notifikasi Midtrans jadi aksi di database kita. */
export function mapTransactionStatus(
  transactionStatus: string | undefined,
  fraudStatus: string | undefined
): PaymentOutcome {
  switch ((transactionStatus || '').toLowerCase()) {
    case 'settlement':
    case 'capture':
      return (fraudStatus || '').toLowerCase() === 'challenge' ? 'pending' : 'paid';
    case 'expire':
    case 'cancel':
      return 'expired';
    case 'deny':
    case 'failure':
      return 'failed';
    default:
      return 'pending';
  }
}
