// Lib/supabase-admin.ts
import { createClient } from '@supabase/supabase-js';

// ⚠️ Client Supabase dengan SERVICE ROLE KEY — dipakai HANYA di
// API route (server-side). Service role bypass RLS, sehingga file
// ini JANGAN pernah diimpor di komponen 'use client' atau kode
// yang jalan di browser.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error(
    'Konfigurasi Supabase service role belum lengkap!\n' +
    'Tambahkan SUPABASE_SERVICE_ROLE_KEY ke file .env.local di root project.\n' +
    'Ambil nilainya dari Supabase Dashboard > Project Settings > API.'
  );
}

export const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
