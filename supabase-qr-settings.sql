-- ============================================================
-- MIGRASI: QR Code E-Wallet yang bisa diganti admin dari dashboard
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor → Run
-- ============================================================
-- TUJUAN:
--   Admin (penjual) bisa mengganti QR E-Wallet kapan saja lewat tab
--   "QR Code" di dashboard admin, tanpa perlu edit kode / deploy ulang.
--   Halaman checkout (/checkout) membaca data di sini setiap kali
--   pembeli membuka tahap pembayaran QR.
--
-- CARA PAKAI:
--   1) Jalankan file ini di Supabase > SQL Editor.
--   2) Buka Dashboard Admin > menu "QR Code".
--   3) Upload gambar QR (atau tempel URL gambar QR).
--   4) Klik "Simpan QR Code" — langsung aktif di halaman checkout.
--
-- CATATAN KEAMANAN:
--   Sama seperti tabel lain di project ini (products, orders, app_users),
--   akses memakai anon key dari browser. Karena tabel ini hanya berisi
--   1 baris konfigurasi QR publik, isinya memang tidak rahasia.
--   Admin writes lewat dashboard (cek localStorage role='seller' di sisi UI).
-- ============================================================

-- 1) Tabel pengaturan toko — hanya 1 baris (id = 1)
CREATE TABLE IF NOT EXISTS public.store_settings (
  id            INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  qr_image_url  TEXT,
  -- Saklar pembayaran QR E-Wallet: false = pembeli tidak bisa memilih QR di checkout.
  qr_enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Untuk tabel yang sudah terlanjur dibuat dari versi sebelumnya (menambah kolom saklar QR).
ALTER TABLE public.store_settings
ADD COLUMN IF NOT EXISTS qr_enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- Pastikan baris default selalu ada (id = 1)
INSERT INTO public.store_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- 2) RLS — anon/authenticated boleh baca (checkout butuh)
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_store_settings" ON public.store_settings;
CREATE POLICY "public_read_store_settings"
ON public.store_settings FOR SELECT
TO anon, authenticated
USING (TRUE);

-- 3) Admin menulis lewat dashboard (upsert pada id = 1)
-- Catatan: CREATE POLICY hanya menerima SATU event per perintah, jadi INSERT
-- dan UPDATE harus dipisah ("FOR INSERT, UPDATE" = syntax error 42601).
DROP POLICY IF EXISTS "public_write_store_settings" ON public.store_settings;

DROP POLICY IF EXISTS "public_insert_store_settings" ON public.store_settings;
CREATE POLICY "public_insert_store_settings"
ON public.store_settings FOR INSERT
TO anon, authenticated
WITH CHECK (TRUE);

DROP POLICY IF EXISTS "public_update_store_settings" ON public.store_settings;
CREATE POLICY "public_update_store_settings"
ON public.store_settings FOR UPDATE
TO anon, authenticated
USING (TRUE)
WITH CHECK (TRUE);

-- 4) Jaga supaya kolom updated_at selalu terisi saat baris diubah
CREATE OR REPLACE FUNCTION public.touch_store_settings_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := NOW();
  return new;
end;
$$;

DROP TRIGGER IF EXISTS trg_touch_store_settings_updated_at ON public.store_settings;
CREATE TRIGGER trg_touch_store_settings_updated_at
before update on public.store_settings
for each row
execute function public.touch_store_settings_updated_at();

-- 5) CATATAN: kalau tabel ini terlanjur dibuat dari versi sebelumnya (yang
--    punya kolom qr_payload), kolom itu sekarang tidak dipakai aplikasi.
--    Hapus manual kalau ingin bersih (opsional, tidak wajib):
--    ALTER TABLE public.store_settings DROP COLUMN IF EXISTS qr_payload;
