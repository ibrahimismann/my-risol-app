-- ============================================================
-- MIGRASI: Tambah kolom shipping_option di tabel orders
-- ============================================================
-- Menyimpan cara pengiriman yang dipilih user saat checkout:
--   'delivery' = Diantar ke lokasi (kurir)
--   'pickup'   = Ambil di toko
-- NULL = pesanan lama (sebelum fitur ini ada)
--
-- Cara pakai:
--   1. Buka Supabase Dashboard -> SQL Editor
--   2. Paste seluruh isi file ini -> Run
-- ============================================================

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS shipping_option TEXT;

-- (Opsional) Batasi nilai yang valid — 'NULL' tetap diizinkan
-- supaya pesanan lama & entri manual admin tidak error.
ALTER TABLE orders
  DROP CONSTRAINT IF EXISTS orders_shipping_option_check;
ALTER TABLE orders
  ADD CONSTRAINT orders_shipping_option_check
  CHECK (shipping_option IN ('delivery', 'pickup'));

-- Pesanan lama yang masih "Pending/Diproses" kemungkinan besar diantar;
-- biarkan NULL agar admin yang menentukan manual di dashboard.
