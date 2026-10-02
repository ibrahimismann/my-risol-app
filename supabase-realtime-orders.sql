-- ============================================================
-- Supabase Realtime untuk tabel `orders`, `products`, `app_users`
-- ============================================================
-- Jalankan SQL ini di Supabase Dashboard > SQL Editor.
--
-- Versi IDEMPOTENT: aman dijalankan berkali-kali. Kalau tabel sudah
-- terdaftar di publication, barisnya di-skip tanpa error
-- (error 42710 "already member of publication" tidak akan muncul).
--
-- Tanpa langkah ini, event realtime (INSERT/UPDATE/DELETE) TIDAK
-- akan dikirim ke browser, dan dashboard admin hanya bergantung
-- pada polling cadangan 30 detik.
--
-- Cara alternatif via Dashboard:
--   Database > Replication > Supabase Realtime >
--   Add table > pilih tabel (aktifkan Insert, Update, Delete)
-- ============================================================

-- 1) Pesanan: INSERT, UPDATE, DELETE
do $$ begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null; end $$;

-- 2) Produk: agar perubahan stok/produk langsung tampil di dashboard
do $$ begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null; end $$;

-- 3) Akun pelanggan: agar pendaftar baru langsung muncul di tab Pelanggan
do $$ begin
  alter publication supabase_realtime add table public.app_users;
exception when duplicate_object then null; end $$;

-- 4) Verifikasi (opsional) — hapus komentar baris di bawah lalu Run:
--    Harus muncul 3 baris: orders, products, app_users.
-- select * from pg_publication_tables where pubname = 'supabase_realtime';
--
-- CATATAN: RLS masing-masing tabel tetap berlaku untuk realtime
-- (tidak diubah di sini). Client hanya menerima event baris yang
-- lolos policy RLS-nya. Untuk dashboard admin yang membaca semua
-- baris via anon key, pastikan policy SELECT tabel-tabel ini
-- memang mengizinkan (sama seperti saat fetch biasa).
