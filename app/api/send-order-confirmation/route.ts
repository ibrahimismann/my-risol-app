import { NextRequest, NextResponse } from 'next/server';
import { sendGmail, emailErrorResponse } from '@/Lib/mailer';
import { STORE_ADDRESS, shippingLabel } from '@/Lib/shipping';

// SMTP handshake + Gmail relay can take a while on cold starts.
export const maxDuration = 30;

// Email konfirmasi "Pesanan Diterima" — dikirim otomatis ke email pembeli
// setiap kali pesanan baru berhasil dibuat (COD) atau pembayaran QR E-Wallet terverifikasi.

interface OrderItem {
  name: string;
  quantity: number;
  price: number;
}

export async function POST(req: NextRequest) {
  try {
    const { name, email, orderId, totalPrice, paymentMethod, address, items, shippingOption } = await req.json();

    if (!email || !orderId) {
      return NextResponse.json({ error: 'Email and orderId are required' }, { status: 400 });
    }

    const paymentLabel = (paymentMethod || '').toUpperCase().includes('QR') ? 'QR E-Wallet (Sudah Dibayar)' : 'COD (Bayar di Tempat)';
    // Fallback domain production, supaya link di email valid walau env var belum diset.
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://my-risol-app.vercel.app';

    // 📦 Konten menyesuaikan cara pengiriman yang dipilih user di checkout
    const isPickup = shippingOption === 'pickup';
    const isDelivery = shippingOption === 'delivery';
    const isQris = paymentMethod && paymentMethod.toUpperCase().includes('QR');
    const shippingText = shippingLabel(shippingOption);

    const itemsList: OrderItem[] = Array.isArray(items) ? items : [];
    const itemsRows = itemsList.length
      ? itemsList
          .map(
            (item) => `
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;color:#1e293b;font-size:13px;font-weight:600;">
                ${item.name} <span style="color:#94a3b8;font-weight:700;">&times;${item.quantity}</span>
              </td>
              <td style="padding:10px 0;border-bottom:1px solid #f1f5f9;color:#475569;font-size:13px;font-weight:700;text-align:right;white-space:nowrap;">
                Rp ${Number(item.price * item.quantity || 0).toLocaleString('id-ID')}
              </td>
            </tr>`
          )
          .join('')
      : '';

    await sendGmail({
      to: email,
      subject: `Konfirmasi Pesanan #ORD-${orderId} — Sedang Diproses`,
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
                      <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:900;letter-spacing:-0.5px;">
                        Pesanan Anda Telah Diterima
                      </h1>
                      <p style="margin:8px 0 0;color:rgba(255,255,255,0.85);font-size:14px;font-weight:500;">
                        Terima kasih telah berbelanja di RisolPro Store
                      </p>
                    </td>
                  </tr>

                  <!-- Body -->
                  <tr>
                    <td style="padding:36px 32px;">
                      <p style="margin:0 0 20px;color:#475569;font-size:14px;line-height:1.7;">
                        Kepada Yth. <strong style="color:#1e293b;">${name || 'Pelanggan'}</strong>,
                      </p>
                      <p style="margin:0 0 24px;color:#475569;font-size:14px;line-height:1.7;">
                        Pesanan Anda <strong style="color:#ea580c;">telah kami terima</strong> dan saat ini <strong style="color:#ea580c;">sedang menunggu proses</strong> oleh tim kami. Kami akan menginformasikan kembali segera setelah pesanan siap ${isPickup ? 'diambil di toko' : 'diantarkan'}.
                      </p>

                      <!-- Order Info Card -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                        <tr>
                          <td style="background-color:#fff7ed;border:1px solid #fed7aa;border-radius:16px;padding:24px;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                              <tr>
                                <td style="padding-bottom:16px;">
                                  <p style="margin:0;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">Nomor Pesanan</p>
                                  <p style="margin:4px 0 0;color:#1e293b;font-size:18px;font-weight:900;">#ORD-${orderId}</p>
                                </td>
                              </tr>
                              <tr>
                                <td style="padding-bottom:16px;">
                                  <p style="margin:0;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">Metode Pembayaran</p>
                                  <p style="margin:4px 0 0;color:#1e293b;font-size:13px;font-weight:700;">${paymentLabel}</p>
                                </td>
                              </tr>
                              ${shippingText ? `
                              <tr>
                                <td style="padding-bottom:16px;">
                                  <p style="margin:0;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">Cara Pengiriman</p>
                                  <p style="margin:4px 0 0;color:#1e293b;font-size:13px;font-weight:700;">${isPickup ? 'Ambil di Toko (Gratis Ongkir)' : 'Diantar ke Lokasi (ongkir ditanggung pembeli)'}</p>
                                </td>
                              </tr>` : ''}
                              <tr>
                                <td>
                                  <p style="margin:0;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">${isPickup ? 'Lokasi Pengambilan (Alamat Toko)' : 'Alamat Pengiriman'}</p>
                                  <p style="margin:4px 0 0;color:#1e293b;font-size:13px;font-weight:600;line-height:1.6;">${isPickup ? STORE_ADDRESS : (address || '-')}</p>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>

                      <!-- Items -->
                      ${
                        itemsRows
                          ? `
                      <p style="margin:0 0 8px;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">Rincian Pesanan</p>
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 8px;">
                        ${itemsRows}
                        <tr>
                          <td style="padding:14px 0 0;color:#1e293b;font-size:14px;font-weight:900;">Total</td>
                          <td style="padding:14px 0 0;color:#ea580c;font-size:16px;font-weight:900;text-align:right;white-space:nowrap;">
                            Rp ${Number(totalPrice || 0).toLocaleString('id-ID')}
                          </td>
                        </tr>
                      </table>
                      <div style="height:24px;"></div>`
                          : ''
                      }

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
                                    ${
                                      isPickup
                                        ? (isQris
                                            ? 'Pembayaran QR E-Wallet Anda telah terverifikasi. Pesanan akan diproses setelah konfirmasi admin — kami kabari lagi begitu pesanan siap diambil di toko (gratis ongkir).'
                                            : 'Pesanan Anda akan diproses setelah konfirmasi admin. Karena Anda memilih Ambil di Toko, tidak ada biaya ongkir — pembayaran COD dibayarkan saat Anda mengambil pesanan di toko.')
                                        : (isQris
                                            ? 'Pembayaran QR E-Wallet Anda telah terverifikasi. Pesanan langsung diteruskan ke dapur untuk diproses. Mohon siapkan uang ongkir untuk kurir, karena ongkir ditanggung pembeli.'
                                            : 'Pesanan Anda akan diproses setelah konfirmasi admin. Mohon menyiapkan uang pas untuk pembayaran COD + ongkir ke kurir saat pesanan tiba — ongkir ditanggung pembeli.')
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
                            <a href="${siteUrl}/orders?orderId=${orderId}" style="display:inline-block;background:linear-gradient(135deg,#ea580c,#f59e0b);color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;padding:14px 36px;border-radius:16px;letter-spacing:0.5px;">
                              Lacak Pesanan &rarr;                            </a>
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

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return emailErrorResponse(err);
  }
}
