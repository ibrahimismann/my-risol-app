import { NextRequest, NextResponse } from 'next/server';
import { sendGmail, emailErrorResponse } from '@/Lib/mailer';
import { STORE_ADDRESS, STORE_HOURS, shippingLabel } from '@/Lib/shipping';

// SMTP handshake + Gmail relay can take a while on cold starts.
export const maxDuration = 30;

interface OrderItem {
  name: string;
  quantity: number;
  price: number;
}

export async function POST(req: NextRequest) {
  try {
    const { name, email, orderId, totalPrice, paymentMethod, address, shippingOption, items } = await req.json();

    // 🛒 Rincian item yang dipesan — ditampilkan sebagai tabel di email.
    const itemsList: OrderItem[] = Array.isArray(items) ? items : [];
    const itemsRows = itemsList.length
      ? itemsList
          .map(
            (item) => `
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid #dcfce7;color:#1e293b;font-size:13px;font-weight:600;">
                ${item.name} <span style="color:#94a3b8;font-weight:700;">&times;${item.quantity}</span>
              </td>
              <td style="padding:10px 0;border-bottom:1px solid #dcfce7;color:#475569;font-size:13px;font-weight:700;text-align:right;white-space:nowrap;">
                Rp ${Number(item.price * item.quantity || 0).toLocaleString('id-ID')}
              </td>
            </tr>`
          )
          .join('')
      : '';

    if (!name || !email || !orderId) {
      return NextResponse.json({ error: 'Name, email, and orderId are required' }, { status: 400 });
    }

    const paymentLabel = (paymentMethod || '').toUpperCase().includes('QR') ? 'QR E-Wallet' : 'COD (Bayar di Tempat)';
    // Fallback domain production, supaya link di email valid walau env var belum diset.
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://my-risol-app.vercel.app';

    // 📦 Normalisasi cara pengiriman: 'delivery' | 'pickup' | null
    const isPickup = shippingOption === 'pickup';
    const isDelivery = shippingOption === 'delivery';
    const shippingText = shippingLabel(shippingOption);

    // Judul & highlight header menyesuaikan cara pengiriman
    const headerTitle = isPickup
      ? 'Pesanan Anda Siap Diambil'
      : 'Pesanan Anda Siap Diantarkan';
    const headerSubtitle = isPickup
      ? 'Silakan ambil pesanan Anda di toko kami'
      : 'Pesanan telah selesai disiapkan oleh tim kami';

    // ℹ️ Info box utama — inti permintaan user:
    // delivery -> tunggu kurir & siapkan uang
    // pickup   -> pesanan sudah siap, ambil ke toko (cantumkan alamat toko)
    const infoBox = isPickup
      ? `
                      <!-- Info Box: Ambil di Toko -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
                        <tr>
                          <td style="background-color:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:18px;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                              <tr>
                                <td width="32" valign="top">
                                  <span style="display:inline-block;width:22px;height:22px;background:#16a34a;border-radius:6px;color:#ffffff;font-size:13px;font-weight:900;text-align:center;line-height:22px;">&#10003;</span>
                                </td>
                                <td style="padding-left:10px;">
                                  <p style="margin:0 0 6px;color:#166534;font-size:13px;font-weight:800;">
                                    Pesanan sudah siap — silakan ambil ke toko
                                  </p>
                                  <p style="margin:0 0 10px;color:#166534;font-size:12px;font-weight:600;line-height:1.6;">
                                    Tunjukkan email ini ke kasir saat pengambilan.
                                  </p>
                                  <p style="margin:0;color:#166534;font-size:12px;font-weight:700;line-height:1.7;">
                                    <span style="font-weight:800;">Alamat toko:</span><br>
                                    <span style="font-weight:800;">${STORE_ADDRESS}</span><br>
                                    <span style="font-weight:600;color:#15803d;">Jam operasional: ${STORE_HOURS}</span>
                                  </p>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>`
      : `
                      <!-- Info Box: Diantar ke Lokasi -->
                      <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
                        <tr>
                          <td style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:18px;">
                            <table width="100%" cellpadding="0" cellspacing="0">
                              <tr>
                                <td width="32" valign="top">
                                  <span style="display:inline-block;width:22px;height:22px;background:#f59e0b;border-radius:6px;color:#ffffff;font-size:13px;font-weight:900;text-align:center;line-height:22px;">i</span>
                                </td>
                                <td style="padding-left:10px;">
                                  <p style="margin:0 0 6px;color:#92400e;font-size:13px;font-weight:800;">
                                    Mohon ditunggu, pesanan Anda sedang diantar
                                  </p>
                                  <p style="margin:0 0 8px;color:#92400e;font-size:12px;font-weight:700;line-height:1.7;">
                                    ${paymentMethod && paymentMethod.toUpperCase().includes('QR')
                                      ? 'Pembayaran QR E-Wallet Anda telah terverifikasi (ongkir tidak termasuk di dalamnya).'
                                      : 'Silakan siapkan uang sesuai total pembayaran untuk dibayarkan ke kurir yang mengantarkan pesanan Anda.'
                                    }
                                  </p>
                                  <p style="margin:0;color:#92400e;font-size:12px;font-weight:800;line-height:1.7;">
                                    <span style="font-weight:800;">Mohon siapkan uang ongkir juga untuk kurir</span> — ongkir ditanggung pembeli dan dibayar langsung ke kurir saat pesanan tiba.
                                  </p>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>`;

    // Baris alamat di kartu detail: hanya untuk delivery. Untuk pickup,
    // alamat toko sudah ditampilkan di info box — baris ini dihapus agar
    // tidak membingungkan user.

    await sendGmail({
      to: email,
      subject: `Pesanan #ORD-${orderId} ${isPickup ? 'Siap Diambil di Toko' : 'Siap Diantarkan'}`,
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
                        ${headerTitle}
                      </h1>
                      <p style="margin:8px 0 0;color:rgba(255,255,255,0.85);font-size:14px;font-weight:500;">
                        ${headerSubtitle}
                      </p>
                    </td>
                  </tr>

                  <!-- Body -->
                  <tr>
                    <td style="padding:36px 32px;">
                      <p style="margin:0 0 20px;color:#475569;font-size:14px;line-height:1.7;">
                        Kepada Yth. <strong style="color:#1e293b;">${name}</strong>,
                      </p>
                      <p style="margin:0 0 24px;color:#475569;font-size:14px;line-height:1.7;">
        ${
          isPickup
            ? `Kami informasikan bahwa pesanan Anda telah <strong style="color:#16a34a;">selesai disiapkan</strong> dan <strong style="color:#16a34a;">sudah siap</strong> untuk Anda ambil di toko.`
            : `Kami informasikan bahwa pesanan Anda telah <strong style="color:#16a34a;">selesai disiapkan</strong> dan <strong style="color:#16a34a;">siap diantarkan</strong> ke alamat Anda. Mohon ditunggu di lokasi ya!`
        }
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
                              ${shippingText ? `
                              <tr>
                                <td style="padding-bottom:16px;">
                                  <p style="margin:0;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">Cara Pengiriman</p>
                                  <p style="margin:4px 0 0;color:#1e293b;font-size:13px;font-weight:700;">${isPickup ? 'Ambil di Toko' : 'Diantar ke Lokasi'}</p>
                                </td>
                              </tr>` : ''}
                              ${!isPickup ? `
                              <tr>
                                <td>
                                  <p style="margin:0;color:#64748b;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:1.5px;">Alamat Pengiriman</p>
                                  <p style="margin:4px 0 0;color:#1e293b;font-size:13px;font-weight:600;line-height:1.6;">${address || '-'}</p>
                                </td>
                              </tr>` : ''}                            </table>
                          </td>
                        </tr>
                      </table>

                      ${infoBox}

                      <!-- 🛒 Rincian Item Pesanan -->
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

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return emailErrorResponse(err);
  }
}
