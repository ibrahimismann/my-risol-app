// ============================================================
// Formatter notifikasi "PESANAN MASUK" untuk admin.
//
// Dipakai di dua tempat dengan format yang sama:
// 1. Server → /api/push/notify-admin (web push ke Chrome admin,
//    muncul walau dashboard tidak terbuka)
// 2. Client → dashboard admin (notifikasi lokal saat realtime
//    mendeteksi INSERT di tabel orders — fallback kalau web
//    push gagal terkirim)
//
// Satu sumber format supaya tampilan notifikasi dan `tag`
// (untuk dedup antara push & notif lokal di Chrome) selalu konsisten.
// ============================================================

export interface OrderItem {
  name?: string;
  quantity?: number;
  price?: number;
}

export interface OrderLike {
  id: number | string;
  buyer_name?: string;
  phone?: string;
  address?: string;
  payment_method?: string;
  total_price?: number;
  status?: string;
  shipping_option?: string | null; // 'pickup' | 'delivery'
  products?: OrderItem[] | null;
}

// Identitas admin di tabel push_subscriptions.
// Semua perangkat admin (HP/laptop) yang mengaktifkan notifikasi
// di dashboard tersimpan dengan user_key ini — web push dikirim
// ke semuanya sekaligus.
export const ADMIN_PUSH_KEY = 'admin';

export function formatRupiah(value: unknown): string {
  const n = Number(value || 0);
  return `Rp ${n.toLocaleString('id-ID')}`;
}

export function formatShippingLabel(option?: string | null): string {
  if (option === 'delivery') return 'Diantar ke alamat (ongkir dibayar ke kurir)';
  if (option === 'pickup') return 'Ambil sendiri di toko (gratis ongkir)';
  return 'Pengiriman: -';
}

export interface AdminOrderNotification {
  title: string;
  body: string;
  url: string;
  tag: string;
}

// Susun notifikasi detail lengkap: pembeli, kontak, alamat,
// daftar item, total, metode bayar & cara pengiriman.
export function buildAdminOrderNotification(order: OrderLike): AdminOrderNotification {
  const id = order.id;
  const items = Array.isArray(order.products) ? order.products : [];

  const lines: string[] = [];

  lines.push(`Pembeli: ${order.buyer_name || '-'} • ${order.phone || '-'}`);
  if (order.address) lines.push(`Alamat: ${order.address}`);
  lines.push(formatShippingLabel(order.shipping_option));
  if (items.length > 0) {
    lines.push(`Item: ${items.map((it) => `${it.name || 'Produk'} x${it.quantity ?? 1}`).join(', ')}`);
  }
  lines.push(`Total ${formatRupiah(order.total_price)} • ${order.payment_method || '-'}`);

  if (order.status === 'Menunggu Konfirmasi') {
    lines.push('Menunggu verifikasi pembayaran QR — verifikasi di dashboard!');
  } else if (order.status) {
    lines.push(`Status: ${order.status}`);
  }

  return {
    title: `Pesanan Baru #ORD-${id}`,
    body: lines.join('\n'),
    // Deep link: saat admin mengklik notifikasi ini, dia mendarat LANGSUNG
    // di tab "Kelola Pesanan" dengan detail pesanan terkait terbuka.
    // Ini penting untuk pembayaran QR E-Wallet — pesanan berstatus
    // "Menunggu Konfirmasi" harus diverifikasi admin dulu sebelum pembeli
    // bisa menerima struk, jadi admin tidak boleh harus mencari manual.
    url: `/seller/dashboard?tab=orders&orderId=${id}`,
    // Tag sama dipakai web push & notif lokal → Chrome mengganti
    // (bukan menumpuk dua notifikasi) kalau keduanya terkirim.
    tag: `admin-order-${id}`,
  };
}
