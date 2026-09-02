-- Jalankan SQL ini di Supabase Dashboard > SQL Editor
-- Buat tabel baru app_users (terpisah dari users lama)

CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY DEFAULT ('user-' || gen_random_uuid()::text),
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '-',
  address TEXT DEFAULT '-',
  role TEXT DEFAULT 'buyer',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index untuk pencarian cepat berdasarkan email
CREATE INDEX IF NOT EXISTS idx_app_users_email ON app_users(email);

-- Index untuk pencarian berdasarkan nama
CREATE INDEX IF NOT EXISTS idx_app_users_name ON app_users(name);

-- Index untuk pencarian berdasarkan phone
CREATE INDEX IF NOT EXISTS idx_app_users_phone ON app_users(phone);

-- Disable RLS supaya bisa diakses dari client (untuk app kecil)
ALTER TABLE app_users DISABLE ROW LEVEL SECURITY;
