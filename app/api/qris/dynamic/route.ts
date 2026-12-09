// app/api/qris/dynamic/route.ts
// ============================================================
// Generate gambar QRIS DINAMIS (nominal sudah tertanam) dari QRIS
// statis milik merchant yang tersimpan di store_settings.qr_payload.
//
//   GET /api/qris/dynamic?amount=10000        → gambar SVG
//   GET /api/qris/dynamic?amount=10000&format=json → { payload, merchant }
//
// Dipakai halaman /checkout sebagai <img src="..."> — jadi total yang
// tampil setelah pembeli scan selalu sama dengan total pesanan.
// ============================================================
import QRCode from 'qrcode';
import { supabase } from '@/Lib/supabase';
import { toDynamicQris, getMerchantInfo, validateQris } from '@/Lib/qris';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const amount = Number(url.searchParams.get('amount'));
  const format = url.searchParams.get('format') || 'svg';

  if (!Number.isFinite(amount) || amount <= 0) {
    return Response.json(
      { error: 'Parameter "amount" wajib diisi dengan nominal lebih dari 0.' },
      { status: 400 }
    );
  }

  // Ambil payload QRIS statis yang diatur admin (lihat supabase-qris-dynamic.sql).
  const { data, error } = await supabase
    .from('store_settings')
    .select('qr_payload')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    console.error('[QRIS] Gagal memuat qr_payload:', error);
    return Response.json({ error: 'Gagal memuat konfigurasi QRIS.' }, { status: 500 });
  }

  const staticPayload = (data as { qr_payload?: string | null } | null)?.qr_payload?.trim();
  if (!staticPayload) {
    return Response.json(
      { error: 'QRIS statis belum diatur admin (kolom qr_payload kosong).' },
      { status: 404 }
    );
  }

  const check = validateQris(staticPayload);
  if (!check.valid) {
    console.error('[QRIS] qr_payload tersimpan tidak valid:', check.error);
    return Response.json(
      { error: `Payload QRIS tersimpan tidak valid: ${check.error}` },
      { status: 500 }
    );
  }

  try {
    const payload = toDynamicQris(staticPayload, amount);

    if (format === 'json') {
      return Response.json(
        { payload, amount: Math.round(amount), merchant: getMerchantInfo(staticPayload) },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const svg = await QRCode.toString(payload, {
      type: 'svg',
      margin: 1,
      width: 320,
      errorCorrectionLevel: 'M',
    });

    return new Response(svg, {
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[QRIS] Gagal membuat QR dinamis:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat QRIS dinamis.' },
      { status: 500 }
    );
  }
}
