import { NextRequest, NextResponse } from 'next/server';
import { randomInt, createHash } from 'node:crypto';
import { supabaseAdmin } from '@/Lib/supabase-admin';
import { sendGmail, emailErrorResponse } from '@/Lib/mailer';

// SMTP handshake + relay bisa lambat di cold start.
export const maxDuration = 30;

// Kode OTP berlaku 10 menit, jeda kirim ulang 17 detik (anti-spam).
const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 17 * 1000;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// Registrasi menyimpan email apa adanya (bisa huruf besar/kecil campur),
// jadi pencocokan akun harus case-insensitive. Wildcard ILIKE di-escape
// supaya email seperti `john_doe@gmail.com` tidak salah cocok.
function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'Format email tidak valid.' }, { status: 400 });
    }

    // Cek apakah email terdaftar di app_users (case-insensitive)
    const { data: users, error: fetchError } = await supabaseAdmin
      .from('app_users')
      .select('email, name')
      .ilike('email', escapeIlike(cleanEmail))
      .limit(1);

    if (fetchError) throw fetchError;

    // Respons: email belum / tidak terdaftar → jangan lanjut ke step dua.
    // Peringatan ini menunjukkan bahwa alamat tersebut tidak dikenal.
    if (!users || users.length === 0) {
      return NextResponse.json(
        { error: 'Email tidak terdaftar atau tidak dikenal di sistem.' },
        { status: 404 }
      );
    }

    // Rate limit: jeda minimal 17 detik antar pengiriman kode.
    const { data: recent } = await supabaseAdmin
      .from('password_reset_otps')
      .select('last_sent_at')
      .eq('email', cleanEmail)
      .order('created_at', { ascending: false })
      .limit(1);

    const lastSent = recent?.[0]?.last_sent_at ? new Date(recent[0].last_sent_at).getTime() : 0;
    const waitMs = RESEND_COOLDOWN_MS - (Date.now() - lastSent);
    if (waitMs > 0) {
      return NextResponse.json(
        {
          error: `Tunggu ${Math.ceil(waitMs / 1000)} detik sebelum meminta kode lagi.`,
          retryAfter: Math.ceil(waitMs / 1000),
        },
        { status: 429 }
      );
    }

    // Batalkan kode lama yang belum dipakai, terbitkan kode baru.
    // OTP asli hanya dikirim via email — yang tersimpan di DB hanya hash-nya.
    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');

    await supabaseAdmin
      .from('password_reset_otps')
      .update({ used: true })
      .eq('email', cleanEmail)
      .eq('used', false);

    const { error: insertError } = await supabaseAdmin
      .from('password_reset_otps')
      .insert({
        email: cleanEmail,
        otp_hash: sha256(otp),
        expires_at: new Date(Date.now() + OTP_TTL_MS).toISOString(),
        last_sent_at: new Date().toISOString(),
      });

    if (insertError) throw insertError;

    const name = users[0].name || 'Pelanggan';

    await sendGmail({
      to: cleanEmail,
      subject: 'Kode OTP Reset Kata Sandi — RisolPro',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 20px;">
            <tr>
              <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">

                  <!-- Header -->
                  <tr>
                    <td style="background:linear-gradient(135deg,#ea580c,#f59e0b);padding:40px 32px;text-align:center;">
                      <div style="display:inline-block;background:rgba(255,255,255,0.2);border-radius:16px;padding:12px 20px;margin-bottom:16px;">
                        <span style="font-size:20px;font-weight:900;color:#ffffff;letter-spacing:1px;">RP</span>
                      </div>
                      <h1 style="margin:0;color:#ffffff;font-size:24px;font-weight:900;letter-spacing:-0.5px;">
                        Reset Kata Sandi
                      </h1>
                      <p style="margin:8px 0 0;color:rgba(255,255,255,0.85);font-size:14px;font-weight:500;">
                        Kode verifikasi untuk ${name}
                      </p>
                    </td>
                  </tr>

                  <!-- Body -->
                  <tr>
                    <td style="padding:36px 32px;">
                      <p style="margin:0 0 20px;color:#475569;font-size:14px;line-height:1.7;">
                        Halo <strong style="color:#1e293b;">${name}</strong>,
                      </p>
                      <p style="margin:0 0 24px;color:#475569;font-size:14px;line-height:1.7;">
                        Kami menerima permintaan reset kata sandi untuk akun RisolPro Anda.
                        Masukkan kode OTP berikut di halaman reset kata sandi:
                      </p>

                      <!-- Kode OTP -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                        <tr>
                          <td align="center" style="background-color:#fff7ed;border:2px dashed #fdba74;border-radius:16px;padding:24px;">
                            <span style="font-size:32px;font-weight:900;color:#ea580c;letter-spacing:8px;font-family:'Courier New',monospace;">${otp}</span>
                          </td>
                        </tr>
                      </table>

                      <p style="margin:0 0 8px;color:#475569;font-size:13px;line-height:1.7;">
                        &#9200;&#65039; Kode ini hanya berlaku <strong style="color:#1e293b;">10 menit</strong> dan hanya bisa dipakai sekali.
                      </p>
                      <p style="margin:0 0 24px;color:#475569;font-size:13px;line-height:1.7;">
                        Jika Anda tidak meminta reset kata sandi, abaikan email ini — kata sandi akun Anda tetap aman.
                      </p>

                      <!-- CTA -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 0;">
                        <tr>
                          <td align="center">
                            <a href="${process.env.NEXT_PUBLIC_SITE_URL || 'https://my-risol-app.vercel.app'}/auth/lupa-password" style="display:inline-block;background:linear-gradient(135deg,#ea580c,#f59e0b);color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:14px 36px;border-radius:16px;letter-spacing:0.5px;">
                              Buka Halaman Reset &rarr;
                            </a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  <!-- Footer -->
                  <tr>
                    <td style="padding:24px 32px;border-top:1px solid #f1f5f9;text-align:center;">
                      <p style="margin:0 0 6px;color:#94a3b8;font-size:11px;font-weight:600;">
                        RisolPro Store &bull; Sistem Aplikasi Penjualan Makanan
                      </p>
                      <p style="margin:0;color:#cbd5e1;font-size:10px;">
                        Email ini dikirim otomatis. Mohon tidak membalas email ini.
                      </p>
                    </td>
                  </tr>

                </table>
              </td>
            </tr> 
          </table>
        </body>
        </html>
      `,
    });

    return NextResponse.json({
      success: true,
      message: 'Kode OTP sudah dikirim ke email Anda.',
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    });
  } catch (err: any) {
    return emailErrorResponse(err);
  }
}
