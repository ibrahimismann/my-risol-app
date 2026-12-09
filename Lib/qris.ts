// Lib/qris.ts
// ============================================================
// Utilitas QRIS (standar EMVCo Merchant Presented Mode).
//
// Fungsi utama: mengubah QRIS STATIS milik merchant (yang kalau di-scan
// aplikasi e-wallet minta pembeli mengetik nominal sendiri) menjadi
// QRIS DINAMIS yang nominalnya sudah tertanam, sehingga saat pembeli
// scan, nominal total pesanan langsung muncul di HP-nya.
//
// Yang diubah pada payload (3 langkah, sesuai EMVCo MPM):
//   1. Tag 01: "11" (statis) → "12" (dinamis)
//   2. Sisipkan Tag 54 (transaction amount) berisi nominal bulat Rupiah
//   3. Hitung ulang Tag 63 (CRC16-CCITT, poly 0x1021, init 0xFFFF)
//
// CATATAN PENTING:
//   - NMID/identitas merchant TIDAK diubah — dana tetap masuk ke rekening
//     merchant yang sama.
//   - Ini tidak memverifikasi pembayaran otomatis; status lunas tetap
//     dicek admin (lihat alur payment_verified di dashboard).
//   - File ini murni TypeScript tanpa dependency, aman dipakai di
//     server maupun browser (client component).
// ============================================================

export type QrisTlv = { tag: string; value: string };

export class QrisError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QrisError';
  }
}

// Tag yang isinya bergantung pada nominal transaksi / checksum, jadi
// dibuang dulu setiap kali payload ditulis ulang.
const VOLATILE_TAGS = ['54', '55', '56', '57', '63'];

/** Pecah payload QRIS menjadi daftar TLV berurutan. */
export function parseTlv(payload: string): QrisTlv[] {
  const raw = (payload || '').replace(/\s+/g, '');
  if (!raw) throw new QrisError('Payload QRIS kosong.');

  const items: QrisTlv[] = [];
  let pos = 0;

  while (pos < raw.length) {
    if (pos + 4 > raw.length) {
      throw new QrisError(`Payload QRIS terpotong di posisi ${pos}.`);
    }
    const tag = raw.slice(pos, pos + 2);
    const lengthField = raw.slice(pos + 2, pos + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lengthField)) {
      throw new QrisError(`Format TLV tidak valid di posisi ${pos} (tag "${tag}").`);
    }
    const length = Number(lengthField);
    const value = raw.slice(pos + 4, pos + 4 + length);
    if (value.length !== length) {
      throw new QrisError(`Panjang nilai tag ${tag} tidak sesuai (butuh ${length} karakter).`);
    }
    items.push({ tag, value });
    pos += 4 + length;
  }

  return items;
}

/** Susun ulang daftar TLV menjadi satu string payload. */
export function buildTlv(items: QrisTlv[]): string {
  return items
    .map(({ tag, value }) => `${tag}${String(value.length).padStart(2, '0')}${value}`)
    .join('');
}

/** CRC16-CCITT (FALSE) — 4 karakter hex kapital. */
export function crc16(data: string): string {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= (data.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Cek apakah payload QRIS valid: struktur TLV benar dan CRC (tag 63) cocok.
 * Dipakai dashboard admin supaya salah tempel payload langsung ketahuan.
 */
export function validateQris(payload: string): { valid: boolean; error?: string } {
  try {
    const items = parseTlv(payload);
    const crcItem = items[items.length - 1];
    if (!crcItem || crcItem.tag !== '63' || crcItem.value.length !== 4) {
      return { valid: false, error: 'Tag 63 (CRC) tidak ada di akhir payload.' };
    }
    const body = buildTlv(items.slice(0, -1)) + '63' + '04';
    const expected = crc16(body);
    if (expected !== crcItem.value.toUpperCase()) {
      return { valid: false, error: `CRC tidak cocok (seharusnya ${expected}).` };
    }
    return { valid: true };
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : 'Payload tidak valid.' };
  }
}

/** Ambil nilai satu tag (top-level). */
export function getTag(payload: string, tag: string): string | null {
  try {
    const found = parseTlv(payload).find((item) => item.tag === tag);
    return found ? found.value : null;
  } catch {
    return null;
  }
}

/** Nama merchant (tag 59) + kota (tag 60) — buat mastiin QR-nya punya toko sendiri. */
export function getMerchantInfo(payload: string): { name: string; city: string } {
  return {
    name: getTag(payload, '59') || '',
    city: getTag(payload, '60') || '',
  };
}

/**
 * QRIS statis → QRIS dinamis dengan nominal tertentu.
 * @param staticPayload payload mentah hasil scan gambar QRIS merchant
 * @param amount nominal dalam Rupiah (dibulatkan ke bilangan bulat)
 */
export function toDynamicQris(staticPayload: string, amount: number): string {
  const check = validateQris(staticPayload);
  if (!check.valid) {
    throw new QrisError(`Payload QRIS tidak valid: ${check.error}`);
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new QrisError('Nominal pembayaran harus lebih besar dari 0.');
  }

  const nominal = String(Math.round(amount));

  // Buang tag nominal/fee/CRC lama, lalu pastikan tag 01 = "12".
  let items = parseTlv(staticPayload).filter((item) => !VOLATILE_TAGS.includes(item.tag));

  const hasInitiation = items.some((item) => item.tag === '01');
  if (hasInitiation) {
    items = items.map((item) => (item.tag === '01' ? { tag: '01', value: '12' } : item));
  } else {
    // Payload tanpa tag 01 dianggap statis — tambahkan penanda dinamis
    // tepat setelah tag 00 (Payload Format Indicator).
    const insertAt = items.findIndex((item) => item.tag === '00') + 1;
    items.splice(insertAt, 0, { tag: '01', value: '12' });
  }

  // Sisipkan tag 54 sebelum tag 58 (country code); kalau tidak ada, taruh
  // sebelum tag 59 (merchant name), kalau tidak ada juga taruh di akhir.
  const amountItem: QrisTlv = { tag: '54', value: nominal };
  const anchor =
    items.findIndex((item) => item.tag === '58') >= 0
      ? items.findIndex((item) => item.tag === '58')
      : items.findIndex((item) => item.tag === '59') >= 0
        ? items.findIndex((item) => item.tag === '59')
        : items.length;
  items.splice(anchor, 0, amountItem);

  const body = buildTlv(items) + '6304';
  return body + crc16(body);
}
