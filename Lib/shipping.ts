// Lib/shipping.ts
// Sistem perhitungan ongkir berbasis jarak dari toko (Jakarta) ke alamat user.

// Koordinat toko RisolPro (Jakarta)
const STORE_LAT = -6.2088;
const STORE_LNG = 106.8456;

// Haversine formula — menghitung jarak dalam km antara dua koordinat
function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371; // Radius bumi dalam km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(deg: number): number {
  return deg * (Math.PI / 180);
}

// Geocode alamat menjadi koordinat menggunakan Nominatim (OpenStreetMap)
// ✅ API ini gratis & TANPA kredensial/API key — aman dipakai, cuma dibatasi 1 request/detik
export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const query = encodeURIComponent(address);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${query}&limit=1&countrycodes=id`,
      {
        headers: {
          'User-Agent': 'RisolPro/1.0 (risolpro-app)',
        },
      }
    );

    if (!res.ok) return null;

    const data = await res.json();
    if (!data || data.length === 0) return null;

    return {
      lat: parseFloat(data[0].lat),
      lng: parseFloat(data[0].lon),
    };
  } catch {
    return null;
  }
}

// Hitung estimasi ongkir berdasarkan jarak dari toko ke alamat user
export async function calculateShippingCost(address: string): Promise<{
  cost: number;
  distance: number | null;
  estimatedTime: string;
  error?: string;
}> {
  if (!address || address.trim().length < 5) {
    return { cost: 0, distance: null, estimatedTime: '-', error: 'Alamat terlalu pendek' };
  }

  const coords = await geocodeAddress(address);
  if (!coords) {
    return {
      cost: 0,
      distance: null,
      estimatedTime: '-',
      error: 'Alamat tidak ditemukan. Pastikan alamat lengkap (jalan, kota, provinsi).',
    };
  }

  const distanceKm = haversineDistance(STORE_LAT, STORE_LNG, coords.lat, coords.lng);

  // Kalkulasi ongkir berdasarkan jarak (tarif per km)
  const BASE_RATE = 3000; // Tarif dasar untuk jarak dekat (0-5 km)
  const PER_KM_RATE = 1500; // Tarif per km setelah 5 km pertama
  const MINIMUM_FEE = 5000; // Minimum ongkir

  let cost: number;
  let estimatedTime: string;

  if (distanceKm <= 5) {
    cost = BASE_RATE;
    estimatedTime = '15-30 menit';
  } else if (distanceKm <= 15) {
    cost = BASE_RATE + Math.ceil(distanceKm - 5) * PER_KM_RATE;
    estimatedTime = '30-60 menit';
  } else if (distanceKm <= 50) {
    cost = BASE_RATE + Math.ceil(distanceKm - 5) * PER_KM_RATE;
    estimatedTime = '1-3 jam';
  } else if (distanceKm <= 200) {
    cost = BASE_RATE + Math.ceil(distanceKm - 5) * PER_KM_RATE;
    estimatedTime = '1-2 hari';
  } else {
    cost = BASE_RATE + Math.ceil(distanceKm - 5) * PER_KM_RATE;
    estimatedTime = '2-5 hari';
  }

  // Bulatkan ke ribuan terdekat
  cost = Math.max(MINIMUM_FEE, Math.round(cost / 1000) * 1000);

  return {
    cost,
    distance: Math.round(distanceKm * 10) / 10,
    estimatedTime,
  };
}

// Format ongkir ke rupiah
export function formatShippingCost(cost: number): string {
  return `Rp ${cost.toLocaleString('id-ID')}`;
}

// Label untuk opsi pengiriman
export const SHIPPING_OPTIONS = {
  PICKUP: 'pickup',
  DELIVERY: 'delivery',
} as const; 

export type ShippingOption = typeof SHIPPING_OPTIONS[keyof typeof SHIPPING_OPTIONS];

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
