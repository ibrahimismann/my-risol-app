import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(req: NextRequest) {
  try {
    const { name, email, orderId, totalPrice, paymentMethod, address } = await req.json();

    if (!name || !email || !orderId) {
      return NextResponse.json({ error: 'Name, email, and orderId are required' }, { status: 400 });
    }

    const paymentLabel = (paymentMethod || '').toUpperCase().includes('QRIS') ? 'QRIS' : 'COD (Bayar di Tempat)';
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

    const { data, error } = await resend.emails.send({
      from: `RisolPro Store <${process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev'}>`,
      to: [email],
      subject: `Pesanan #ORD-${orderId} Siap Di Antar!`,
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
                    <td style="background:linear-gradient(135deg,#16a34a,#22c55e);padding:40px 32px;text-align:center;">
                      <div style="display:inline-block;background:rgba(255,255,255,0.2);border-radius:16px;padding:12px 20px;margin-bottom:16px;">
                        <span style="font-size:20px;font-weight:900;color:#ffffff;letter-spacing:1px;">RP</span>
                      </div>
                      <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:900;letter-spacing:-0.5px;">
                        Pesanan Siap Di Antar!
                      </h1>
                      <p style="margin:8px 0 0;color:rgba(255,255,255,0.85);font-size:14px;font-weight:500;">
                        Risoles favoritmu sudah selesai disiapkan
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
                        Kabar baik nih! Pesanan kamu sudah <strong style="color:#16a34a;">selesai disiapkan</strong> dan <strong style="color:#16a34a;">siap untuk di antarkan</strong> ke alamat kamu.
                      </p>

                      <!-- Order Info Card -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                        <tr>
                          <td style="background-color:#f0fdf4;border:1px solid #bbf7d0;border-radius:16px;padding:24px;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                              <tr>
                                <td style="padding-bottom:16px;">
                                  <p style="margin:0;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">Nomor Pesanan</p>
                                  <p style="margin:4px 0 0;color:#1e293b;font-size:18px;font-weight:900;">#ORD-${orderId}</p>
                                </td>
                              </tr>
                              <tr>
                                <td style="padding-bottom:16px;">
                                  <p style="margin:0;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">Total Pembayaran</p>
                                  <p style="margin:4px 0 0;color:#ea580c;font-size:16px;font-weight:900;">Rp ${Number(totalPrice || 0).toLocaleString('id-ID')}</p>
                                </td>
                              </tr>
                              <tr>
                                <td style="padding-bottom:16px;">
                                  <p style="margin:0;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">Metode Pembayaran</p>
                                  <p style="margin:4px 0 0;color:#1e293b;font-size:13px;font-weight:700;">${paymentLabel}</p>
                                </td>
                              </tr>
                              <tr>
                                <td>
                                  <p style="margin:0;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">Alamat Pengiriman</p>
                                  <p style="margin:4px 0 0;color:#1e293b;font-size:13px;font-weight:600;line-height:1.6;">${address || '-'}</p>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>

                      <!-- Info Box -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
                        <tr>
                          <td style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:16px;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                              <tr>
                                <td width="32" valign="top">
                                  <span style="display:inline-block;width:22px;height:22px;background:#f59e0b;border-radius:6px;color:#ffffff;font-size:13px;font-weight:900;text-align:center;line-height:22px;">i</span>
                                </td>
                                <td style="padding-left:10px;">
                                  <p style="margin:0;color:#92400e;font-size:12px;font-weight:700;line-height:1.6;">
                                    ${paymentMethod && paymentMethod.toUpperCase().includes('QRIS')
                                      ? 'Pembayaran QRIS kamu sudah terverifikasi. Silakan siapkan uang pas untuk ongkir jika ada.'
                                      : 'Siapkan uang sesuai total pembayaran untuk COD (bayar di tempat) saat pesanan tiba.'
                                    }
                                  </p>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>

                      <!-- CTA Button -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:0;">
                        <tr>
                          <td align="center">
                            <a href="${siteUrl}/orders?orderId=${orderId}" style="display:inline-block;background:linear-gradient(135deg,#16a34a,#22c55e);color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:14px 36px;border-radius:16px;letter-spacing:0.5px;">
                              Lihat Status Pesanan &rarr;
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
    console.error('Send order-ready email error:', err);
    return NextResponse.json({ error: err.message || 'Failed to send email' }, { status: 500 });
  }
}
