import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/Lib/supabase-admin';

// Dipanggil dari dashboard seller saat pelanggan dihapus:
// riwayat OTP reset password ikut dibersihkan supaya akun yang
// sudah dihapus tidak bisa lanjut ke step verifikasi OTP.
// Logic ini HARUS di server — service role key tidak boleh
// sampai ke bundle browser.
//
// ⚠️ Tabel password_reset_otps dikunci per EMAIL (kolomnya:
// id, email, otp_hash, expires_at, used, ...) — TIDAK ada kolom
// phone. Versi lama route ini nge-delete .in('phone', ...) sehingga
// selalu gagal (Postgres 42703 → HTTP 500). Sebab itulah payload-nya
// sekarang membawa daftar email dari dashboard; nomor HP tetap diterima
// sebagai cadangan dan dipetakan ke email lewat app_users di server.
export const maxDuration = 15;

type Body = { phones?: unknown; emails?: unknown };

const toStringList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : [];

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Body;
    const phones = toStringList(body.phones);
    const emails = toStringList(body.emails);

    if (phones.length === 0 && emails.length === 0) {
      return NextResponse.json({ error: 'Daftar nomor HP/email tidak valid.' }, { status: 400 });
    }

    // Gabungkan email dari payload + hasil pemetaan phone → email.
    // Pemetaan bersifat best-effort: bisa saja baris app_users sudah lebih
    // dulu dihapus oleh dashboard sebelum route ini dipanggil.
    const targets = new Set<string>(emails.map((e) => e.toLowerCase()));
    if (phones.length > 0) {
      const { data, error: lookupError } = await supabaseAdmin
        .from('app_users')
        .select('email')
        .in('phone', phones);
      if (lookupError) throw lookupError;
      (data || []).forEach((row) => {
        if (row.email) targets.add(String(row.email).toLowerCase());
      });
    }

    // Tidak ada email yang bisa dicocokkan → memang tidak ada riwayat OTP
    // untuk baris ini (akun tanpa email / sudah tidak terdaftar). Bukan error.
    if (targets.size === 0) {
      return NextResponse.json({ success: true, deletedFor: 0 });
    }

    const { error } = await supabaseAdmin
      .from('password_reset_otps')
      .delete()
      .in('email', [...targets]);

    if (error) throw error;

    return NextResponse.json({ success: true, deletedFor: targets.size });
  } catch (err) {
    // JSON.stringify supaya pesan PostgrestError (kolom/tabel bermasalah)
    // benar-benar tercetak di log — console.error biasa hanya menampilkan '{}'.
    console.error('Delete reset OTPs error:', JSON.stringify(err));
    return NextResponse.json({ error: 'Gagal menghapus riwayat OTP. Coba lagi.' }, { status: 500 });
  }
}
