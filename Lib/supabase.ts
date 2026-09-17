// lib/supabase.ts
import { createClient } from '@supabase/supabase-js';

// ⚠️ PENTING: ini kredensial Supabase gua (URL database + anon key)
// ambilnya dari Supabase Dashboard > Project Settings > Data API, taruh di .env.local
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Konfigurasi Supabase belum lengkap!\n' +
    'Tambahkan 2 baris ini ke file .env.local di root project:\n\n' +
    'NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co\n' +
    'NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key-kamu>\n\n' +
    'Ambil nilainya dari Supabase Dashboard > Project Settings > Data API, lalu restart dev server.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);