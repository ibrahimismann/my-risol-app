// Lib/shipping.ts
// Identitas toko + label opsi pengiriman.
// (Perhitungan ongkir berbasis jarak sudah dihapus: checkout memakai
// pilihan "Ambil di Toko" / "Diantar").

// 🏪 Identitas toko — dipakai di email/notifikasi "pesanan siap diambil"
// Bisa dioverride lewat env var NEXT_PUBLIC_STORE_ADDRESS.
export const STORE_ADDRESS =
  process.env.NEXT_PUBLIC_STORE_ADDRESS || 'Jl. Raya Jajanan Pasar No. 45, Jakarta';
export const STORE_HOURS = 'Senin – Sabtu: 08.00 – 17.00 WIB';

// Label ramah-user dari nilai opsi pengiriman yang disimpan di database.
export function shippingLabel(opt?: string | null): string | null {
  if (opt === 'delivery') return 'Diantar ke Lokasi';
  if (opt === 'pickup') return 'Ambil di Toko';
  return null;
}