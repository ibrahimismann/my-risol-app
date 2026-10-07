-- ============================================================
-- MIGRASI: Fitur Lupa Kata Sandi (reset password via OTP email)
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor → Run
-- ============================================================
-- Alur:
--   1. User klik "Lupa kata sandi?" → masukkan email terdaftar
--   2. Server generate OTP 6 digit, menyimpan HASH-nya di tabel
--      ini (OTP asli hanya dikirim via email, tidak disimpan)
--   3. User masukkan OTP di web → diverifikasi, lalu diterbitkan
--      token reset sekali pakai
--   4. User set password baru → token hangus otomatis
-- ============================================================

-- Tabel penyimpanan OTP & token reset (hanya diakses server
-- lewat service role, tanpa policy RLS untuk anon)
CREATE TABLE IF NOT EXISTS password_reset_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  reset_token_hash TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  attempts INT NOT NULL DEFAULT 0,
  last_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Percepat pencarian kode terbaru per email
CREATE INDEX IF NOT EXISTS idx_password_reset_otps_email
  ON password_reset_otps (email, created_at DESC);

-- Bersihkan otomatis baris yang sudah dipakai & lebih dari 7 hari
-- (jaga-jaga kalau ada token yang lolos dari pembersihan aplikasi)
CREATE OR REPLACE FUNCTION cleanup_expired_password_resets()
RETURNS void AS $$
BEGIN
  DELETE FROM password_reset_otps
  WHERE expires_at < now() - INTERVAL '7 days';
END;
$$ LANGUAGE plpgsql;
