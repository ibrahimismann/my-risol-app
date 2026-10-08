import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/Lib/supabase-admin';

// Dipanggil dari dashboard seller saat pelanggan dihapus:
// riwayat OTP reset password ikut dibersihkan supaya akun yang
// sudah dihapus tidak bisa lanjut ke step verifikasi OTP.
// Logic ini HARUS di server — service role key tidak boleh
// sampai ke bundle browser.
export const maxDuration = 15;

export async function POST(req: NextRequest) {
  try {
    const { phones } = await req.json();

    const cleanPhones = Array.isArray(phones)
      ? phones.map((p: unknown) => String(p || '').trim()).filter(Boolean)
      : [];

    if (cleanPhones.length === 0) {
      return NextResponse.json({ error: 'Daftar nomor HP tidak valid.' }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from('password_reset_otps')
      .delete()
      .in('phone', cleanPhones);

    if (error) throw error;

    return NextResponse.json({ success: true, deletedFor: cleanPhones.length });
  } catch (err) {
    console.error('Delete reset OTPs error:', err);
    return NextResponse.json({ error: 'Gagal menghapus riwayat OTP. Coba lagi.' }, { status: 500 });
  }
}
