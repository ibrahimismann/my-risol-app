import { NextRequest, NextResponse } from 'next/server';
import { randomBytes, createHash } from 'node:crypto';
import { supabaseAdmin } from '@/Lib/supabase-admin';

// Verifikasi OTP harus cepat — tidak ada panggilan SMTP di sini.
export const maxDuration = 15;

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// Email tersimpan di app_users apa adanya (bisa huruf campur), jadi cek
// akun dilakukan case-insensitive. Wildcard ILIKE di-escape agar aman.
function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function POST(req: NextRequest) {
  try {
    const { email, otp } = await req.json();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').replace(/\D/g, '');

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Format email tidak valid.' }, { status: 400 });
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      return NextResponse.json({ error: 'Kode OTP harus 6 digit angka.' }, { status: 400 });
    }

    // Ambil kode OTP terbaru yang belum dipakai untuk email ini
    const { data: records, error: fetchError } = await supabaseAdmin
      .from('password_reset_otps')
      .select('id, otp_hash, expires_at, attempts')
      .eq('email', cleanEmail)
      .eq('used', false)
      .order('created_at', { ascending: false })
      .limit(1);

    if (fetchError) throw fetchError;

    const record = records?.[0];
    if (!record) {
      return NextResponse.json(
        { error: 'Kode OTP tidak ditemukan, sudah dipakai, atau sudah kadaluarsa. Silakan minta kode baru.' },
        { status: 400 }
      );
    }

    // Akun sudah dihapus admin / tidak ada lagi → tolak OTP
    // (jangan sampai user yang akunnya sudah dihapus tetap bisa lanjut ke step dua)
    const { data: users } = await supabaseAdmin
      .from('app_users')
      .select('id')
      .ilike('email', escapeIlike(cleanEmail))
      .limit(1);
    if (!users || users.length === 0) {
      await supabaseAdmin.from('password_reset_otps').update({ used: true }).eq('id', record.id);
      return NextResponse.json(
        { error: 'Akun tidak ditemukan atau telah dihapus admin. Silakan daftar kembali.' },
        { status: 404 }
      );
    }

    // Kadaluarsa → hanguskan kode, suruh minta baru
    if (new Date(record.expires_at).getTime() <= Date.now()) {
      await supabaseAdmin.from('password_reset_otps').update({ used: true }).eq('id', record.id);
      return NextResponse.json(
        { error: 'Kode OTP sudah kedaluwarsa. Silakan minta kode baru.', expired: true },
        { status: 400 }
      );
    }

    // Terlalu banyak salah tebak → hanguskan kode
    if ((record.attempts || 0) >= MAX_ATTEMPTS) {
      await supabaseAdmin.from('password_reset_otps').update({ used: true }).eq('id', record.id);
      return NextResponse.json(
        { error: 'Terlalu banyak kesalahan. Silakan minta kode OTP baru.' },
        { status: 429 }
      );
    }

    // Bandingkan hash — OTP asli tidak pernah disimpan di DB
    if (record.otp_hash !== sha256(cleanOtp)) {
      await supabaseAdmin
        .from('password_reset_otps')
        .update({ attempts: (record.attempts || 0) + 1 })
        .eq('id', record.id);
      const remaining = MAX_ATTEMPTS - (record.attempts || 0) - 1;
      return NextResponse.json(
        { error: `Kode OTP salah. ${remaining} kesempatan tersisa.` },
        { status: 400 }
      );
    }

    // OTP benar: terbitkan token reset sekali pakai & tandai OTP terpakai.
    const resetToken = randomBytes(32).toString('hex');
    await supabaseAdmin
      .from('password_reset_otps')
      .update({
        used: true,
        reset_token_hash: sha256(resetToken),
        expires_at: new Date(Date.now() + RESET_TOKEN_TTL_MS).toISOString(),
      })
      .eq('id', record.id);

    return NextResponse.json({ success: true, resetToken });
  } catch (err: any) {
    console.error('Verify OTP error:', err);
    return NextResponse.json({ error: 'Terjadi kesalahan server. Coba lagi.' }, { status: 500 });
  }
}
