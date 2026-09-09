import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(req: NextRequest) {
  try {
    const { name, email } = await req.json();

    if (!name || !email) {
      return NextResponse.json({ error: 'Name and email are required' }, { status: 400 });
    }

    const { data, error } = await resend.emails.send({
      from: `RisolPro Store <${process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev'}>`,
      to: [email],
      subject: `Selamat Datang di RisolPro, ${name}!`,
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
                        Selamat Datang, ${name}!
                      </h1>
                      <p style="margin:8px 0 0;color:rgba(255,255,255,0.85);font-size:14px;font-weight:500;">
                        Kamu resmi jadi bagian dari keluarga RisolPro
                      </p>
                    </td>
                  </tr>

                  <!-- Body -->
                  <tr>
                    <td style="padding:36px 32px;">
                      <p style="margin:0 0 20px;color:#475569;font-size:14px;line-height:1.7;">
                        Halo <strong style="color:#1e293b;">${name}</strong>,
                      </p>
                      <p style="margin:0 0 20px;color:#475569;font-size:14px;line-height:1.7;">
                        Terima kasih telah bergabung dengan <strong style="color:#ea580c;">RisolPro Store</strong>! Akun kamu sudah aktif dan siap digunakan.
                      </p>

                      <!-- Feature Cards -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
                        <tr>
                          <td style="background-color:#fff7ed;border:1px solid #fed7aa;border-radius:16px;padding:20px;margin-bottom:12px;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                              <tr>
                                <td width="44" valign="top">
                                  <div style="width:40px;height:40px;background:#ea580c;border-radius:12px;text-align:center;line-height:40px;">
                                    <span style="font-size:16px;font-weight:900;color:#ffffff;">1</span>
                                  </div>
                                </td>
                                <td style="padding-left:14px;">
                                  <p style="margin:0;color:#1e293b;font-size:13px;font-weight:800;">Mulai Berbelanja</p>
                                  <p style="margin:4px 0 0;color:#64748b;font-size:12px;line-height:1.5;">Jelajahi 10+ varian risoles premium kami dan tambahkan ke keranjang.</p>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                        <tr><td height="10"></td></tr>
                        <tr>
                          <td style="background-color:#f0fdf4;border:1px solid #bbf7d0;border-radius:16px;padding:20px;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                              <tr>
                                <td width="44" valign="top">
                                  <div style="width:40px;height:40px;background:#16a34a;border-radius:12px;text-align:center;line-height:40px;">
                                    <span style="font-size:16px;font-weight:900;color:#ffffff;">2</span>
                                  </div>
                                </td>
                                <td style="padding-left:14px;">
                                  <p style="margin:0;color:#1e293b;font-size:13px;font-weight:800;">Pesan & Lacak</p>
                                  <p style="margin:4px 0 0;color:#64748b;font-size:12px;line-height:1.5;">Pilih metode bayar COD atau QRIS, lalu pantau status pesananmu.</p>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                        <tr><td height="10"></td></tr>
                        <tr>
                          <td style="background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:16px;padding:20px;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                              <tr>
                                <td width="44" valign="top">
                                  <div style="width:40px;height:40px;background:#2563eb;border-radius:12px;text-align:center;line-height:40px;">
                                    <span style="font-size:16px;font-weight:900;color:#ffffff;">3</span>
                                  </div>
                                </td>
                                <td style="padding-left:14px;">
                                  <p style="margin:0;color:#1e293b;font-size:13px;font-weight:800;">Frozen Food Premium</p>
                                  <p style="margin:4px 0 0;color:#64748b;font-size:12px;line-height:1.5;">Semua produk dikemas higienis dalam kondisi beku, tahan lama, siap goreng kapan saja.</p>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>

                      <!-- CTA Button -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0;">
                        <tr>
                          <td align="center">
                            <a href="${process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'}" style="display:inline-block;background:linear-gradient(135deg,#ea580c,#f59e0b);color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:14px 36px;border-radius:16px;letter-spacing:0.5px;">
                              Belanja Sekarang &rarr;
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

    if (error) {
      console.error('Resend error:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    console.error('Send welcome email error:', err);
    return NextResponse.json({ error: err.message || 'Failed to send email' }, { status: 500 });
  }
}
