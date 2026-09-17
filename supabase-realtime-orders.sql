-- ============================================================
-- Supabase Realtime untuk tabel `orders`
-- ============================================================
-- Jalankan SQL ini SEKALI di Supabase Dashboard > SQL Editor.
--
-- Tanpa langkah ini, event realtime (INSERT/UPDATE pada tabel orders)
-- TIDAK akan dikirim ke browser user, dan halaman pembeli hanya
-- bergantung pada backup polling 30 detik.
--
-- Cara alternatif via Dashboard:
--   Database > Replication > Supabase Realtime >
--   Add table > pilih "orders" (aktifkan Insert & Update)
-- ============================================================

-- 1) Kirim event INSERT & UPDATE tabel orders ke Realtime.
alter publication supabase_realtime add table public.orders;

-- 2) RLS tabel orders tetap berlaku untuk realtime (tidak diubah di sini).
--    Client hanya menerima event baris yang lolos policy RLS-nya.
