import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { supabaseAdmin } from '@/Lib/supabase-admin';

export const maxDuration = 15;

const MIN_PASSWORD_LENGTH = 6;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// Email tersimpan di app_users apa adanya (bisa huruf campur), jadi baca &
// update akun dilakukan case-insensitive. Wildcard ILIKE di-escape agar aman.
function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function POST(req: NextRequest) {
  try {
    const { email, resetToken, newPassword } = await req.json();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const token = String(resetToken || '').trim();
    const password = String(newPassword || '');

    if (!cleanEmail || !token) {
      return NextResponse.json({ error: 'Data reset tidak lengkap.' }, { status: 400 });
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json(
        { error: `Password baru minimal ${MIN_PASSWORD_LENGTH} karakter.` },
        { status: 400 }
      );
    }

    // Validasi token reset (disimpan sebagai hash, sekali pakai)
    const { data: records, error: fetchError } = await supabaseAdmin
      .from('password_reset_otps')
      .select('id, expires_at')
      .eq('email', cleanEmail)
      .eq('reset_token_hash', sha256(token))
      .order('created_at', { ascending: false })
      .limit(1);

    if (fetchError) throw fetchError;

    const record = records?.[0];
    if (!record) {
      return NextResponse.json(
        { error: 'Token reset tidak valid atau sudah digunakan. Silakan ulangi dari awal.' },
        { status: 400 }
      );
    }
    if (new Date(record.expires_at).getTime() <= Date.now()) {
      return NextResponse.json(
        { error: 'Token reset sudah kedaluwarsa. Silakan ulangi dari awal.' },
        { status: 400 }
      );
    }

    // Ambil data user — sekaligus dipakai client untuk auto-login
    // setelah reset. Password TIDAK pernah dikembalikan ke client.
    const { data: users, error: userError } = await supabaseAdmin
      .from('app_users')
      .select('email, name, phone, address, role')
      .ilike('email', escapeIlike(cleanEmail))
      .limit(1);

    if (userError) throw userError;

    const user = users?.[0];
    if (!user) {
      return NextResponse.json(
        { error: 'Akun tidak ditemukan untuk email ini.' },
        { status: 404 }
      );
    }

    // Simpan password baru di app_users (mengikuti skema penyimpanan
    // password yang sudah dipakai sistem ini sejak registrasi).
    const { error: updateError } = await supabaseAdmin
      .from('app_users')
      .update({ password })
      .ilike('email', escapeIlike(cleanEmail));

    if (updateError) throw updateError;

    // Hanguskan seluruh kode & token untuk email ini.
    await supabaseAdmin
      .from('password_reset_otps')
      .update({ used: true })
      .eq('email', cleanEmail);

    return NextResponse.json({
      success: true,
      message: 'Password baru sudah disimpan.',
      // Data untuk auto-login (tanpa password).
      user: {
        email: user.email,
        name: user.name,
        phone: user.phone,
        address: user.address,
        role: user.role,
      },
    });
  } catch (err: any) {
    console.error('Reset password error:', err);
    return NextResponse.json({ error: 'Terjadi kesalahan server. Coba lagi.' }, { status: 500 });
  }
}
