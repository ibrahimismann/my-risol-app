-- ============================================================
-- MIGRASI: Verifikasi pembayaran QRIS otomatis via payment gateway
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor → Run
-- ============================================================
-- TUJUAN:
--   Menyimpan referensi transaksi dari payment gateway (Midtrans) supaya
--   webhook bisa mencocokkan notifikasi "lunas" dengan pesanan yang tepat,
--   lalu menandai payment_verified = true tanpa admin klik apa pun.
--
-- ALUR:
--   1) /api/payment/create  → membuat QRIS dinamis di gateway, lalu
--      menyimpan payment_ref (mis. "RISOLPRO-12-1767530000000").
--   2) Pembeli scan & bayar.
--   3) Midtrans POST ke /api/payment/webhook → payment_verified = true,
--      status = 'Diproses', paid_at diisi.
--   4) Halaman checkout yang polling langsung berubah jadi struk.
--
-- CATATAN:
--   - Pembayaran manual (QRIS dinamis lokal / verifikasi admin) tetap jalan
--     kalau MIDTRANS_SERVER_KEY belum diisi.
--   - Index unik mencegah dua pesanan memakai referensi gateway yang sama.
-- ============================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_ref TEXT,
  ADD COLUMN IF NOT EXISTS payment_gateway TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

COMMENT ON COLUMN public.orders.payment_ref IS
  'order_id yang dikirim ke payment gateway (dipakai webhook untuk mencocokkan notifikasi).';
COMMENT ON COLUMN public.orders.payment_gateway IS
  'Nama gateway yang dipakai, mis. "midtrans". NULL = pembayaran manual/QRIS lokal.';
COMMENT ON COLUMN public.orders.paid_at IS
  'Waktu pembayaran dikonfirmasi lunas oleh gateway.';

CREATE UNIQUE INDEX IF NOT EXISTS orders_payment_ref_key
  ON public.orders (payment_ref)
  WHERE payment_ref IS NOT NULL;
