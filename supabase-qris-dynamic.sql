-- ============================================================
-- MIGRASI: QRIS dinamis (nominal otomatis) di halaman checkout
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor → Run
-- ============================================================
-- TUJUAN:
--   Menyimpan payload QRIS STATIS milik merchant (string yang didapat
--   dari hasil scan gambar QRIS, bukan URL gambar). Aplikasi mengubahnya
--   jadi QRIS DINAMIS: tag 01 "11" → "12" + tag 54 berisi nominal,
--   lalu CRC (tag 63) dihitung ulang.
--
--   Hasilnya: pembeli scan QR di halaman checkout, nominal total pesanan
--   LANGSUNG muncul di aplikasi e-wallet-nya — tidak perlu ketik manual.
--
-- CARA PAKAI:
--   1) Jalankan file ini di Supabase > SQL Editor.
--   2) Buka Dashboard Admin > Pengaturan > "QR Code E-Wallet".
--   3) Upload gambar QRIS statis (nanti otomatis dibaca jadi payload)
--      atau tempel payload-nya langsung.
--   4) Klik "Simpan QR Code" — checkout langsung pakai QRIS dinamis.
--
-- CATATAN:
--   - Dana tetap masuk ke rekening merchant yang sama (NMID tidak diubah).
--   - Pembayaran TIDAK terverifikasi otomatis; admin tetap klik
--     "Verifikasi Bayar" seperti alur payment_verified sebelumnya.
-- ============================================================

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS qr_payload TEXT;

COMMENT ON COLUMN public.store_settings.qr_payload IS
  'Payload QRIS statis merchant (EMVCo TLV). Diubah jadi QRIS dinamis (nominal otomatis) oleh aplikasi.';
