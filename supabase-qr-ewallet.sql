-- ============================================================
-- MIGRASI: Alur pembayaran QR E-Wallet (ex-QRIS)
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor → Run
-- ============================================================
-- Alur baru:
--   1. User checkout pilih QR E-Wallet → pesanan LANGSUNG masuk tabel
--      orders dengan status 'Menunggu Konfirmasi' + payment_verified = false
--      (insert dilakukan dari browser pakai anon key, jadi perlu policy RLS)
--   2. Admin cek dana masuk → klik "Verifikasi Bayar" di dashboard →
--      payment_verified = true + status jadi 'Diproses'
--   3. Halaman checkout user otomatis mendeteksi (polling) dan menampilkan struk
-- ============================================================

-- 1) Tambah kolom penanda verifikasi pembayaran
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS payment_verified BOOLEAN NOT NULL DEFAULT FALSE;

-- Pesanan lama: COD & pesanan yang sudah Diproses/Selesai dianggap sudah terverifikasi
UPDATE orders
SET payment_verified = TRUE
WHERE payment_method NOT ILIKE '%QR%'
   OR status IN ('Diproses', 'Selesai');

-- 2) Rate limit sederhana: user anonim hanya boleh insert baris dengan
--    status 'Menunggu Konfirmasi' (pesanan QR yang nunggu verifikasi)
DROP POLICY IF EXISTS "anon_insert_qr_pending_orders" ON orders;
CREATE POLICY "anon_insert_qr_pending_orders"
ON orders FOR INSERT
TO anon
WITH CHECK (status = 'Menunggu Konfirmasi' AND payment_verified = FALSE);

-- 3) Perbolehkan update verifikasi dari server (service role sudah bebas RLS,
--    policy ini untuk berjaga-jaga kalau verifikasi dilakukan via anon key admin)
DROP POLICY IF EXISTS "admin_verify_payment" ON orders;
CREATE POLICY "admin_verify_payment"
ON orders FOR UPDATE
TO anon
USING (TRUE)
WITH CHECK (TRUE);

-- 4) (Opsional tapi disarankan) Realtime juga untuk kolom payment_verified,
--    supaya halaman checkout bisa tahu tanpa polling — polling 3 detik tetap
--    jalan sebagai backup. Lewati jika publication sudah menyertakan tabel orders.
-- alter publication supabase_realtime set (publish_params_via_partition_keys = off); -- tidak diperlukan
