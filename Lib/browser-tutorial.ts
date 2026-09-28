// ============================================================
// Kumpulan tutorial "cara mengizinkan notifikasi" per browser.
// Semua langkah ditelusuri dari dokumentasi resmi masing-masing
// browser supaya sesuai dengan menu/settingan yang ASLI ada:
// - Chrome: support.google.com/chrome (Setelan situs → Notifikasi,
//   Info halaman → Izin)
// - Samsung Internet: samsung.com support (Setelan situs → Notifikasi)
// - Safari iOS: webkit.org "Web Push for Web Apps on iOS and iPadOS"
//   (wajib Add to Home Screen, iOS 16.4+)
// - Safari Mac: support.apple.com (Safari → Pengaturan → Situs Web →
//   Notifikasi)
// - Edge: support.microsoft.com (gembok → Izin untuk situs ini, atau
//   Setelan → Privasi, penelusuran, dan layanan → Izin situs)
// - Firefox: support.mozilla.org (gembok → Notifikasi, atau Setelan →
//   Privasi & Keamanan → Izin → Notifikasi)
// ============================================================

export type BrowserId =
  | 'chrome-android'
  | 'chrome-desktop'
  | 'edge'
  | 'firefox-android'
  | 'firefox-desktop'
  | 'safari-ios'
  | 'safari-macos'
  | 'samsung'
  | 'generic';

export interface BrowserTutorial {
  id: BrowserId;
  /** Label singkat untuk chip pemilih versi */
  chip: string;
  /** Judul versi, mis. "Chrome — HP Android" */
  name: string;
  /** Penjelasan singkat sebelum langkah-langkah (opsional) */
  intro?: string;
  steps: string[];
  /** Tips tambahan kalau langkah utama tidak berhasil (opsional) */
  note?: string;
}

export const TUTORIAL_ORDER: BrowserId[] = [
  'chrome-android',
  'chrome-desktop',
  'samsung',
  'safari-ios',
  'safari-macos',
  'edge',
  'firefox-android',
  'firefox-desktop',
  'generic',
];

export const TUTORIALS: Record<BrowserId, BrowserTutorial> = {
  'chrome-android': {
    id: 'chrome-android',
    chip: 'Chrome (HP Android)',
    name: 'Chrome — HP Android',
    steps: [
      'Cara tercepat: saat muncul kotak permintaan di bagian bawah layar, ketuk **Izinkan**.',
      'Kalau terlanjur ditolak: ketuk ikon **gembok / Info halaman** di sebelah kiri alamat situs → **Izin** → **Notifikasi** → pilih **Izinkan**.',
      'Atau lewat menu: ketuk **tiga titik** di kanan atas → **Setelan** → **Setelan situs** → **Notifikasi** → aktifkan, lalu kelola situs yang diizinkan di sana.',
      'Muat ulang halaman ini, lalu tekan tombol aktifkan notifikasi sekali lagi.',
    ],
    note: 'Notifikasi tetap tidak muncul? Cek juga notifikasi Chrome tidak dimatikan di HP: **Setelan** HP → **Aplikasi** → **Chrome** → **Notifikasi** → aktifkan.',
  },

  'chrome-desktop': {
    id: 'chrome-desktop',
    chip: 'Chrome (Laptop/PC)',
    name: 'Chrome — Laptop / PC',
    steps: [
      'Klik ikon **gembok / Info halaman** di sisi kiri alamat situs (address bar).',
      'Pilih **Notifikasi** → ubah menjadi **Izinkan**.',
      'Kalau tidak ada di daftar: klik **tiga titik** di kanan atas → **Setelan** → **Privasi dan keamanan** → **Setelan situs** → **Notifikasi**, lalu tambahkan situs ini ke daftar **Diizinkan**.',
      'Muat ulang halaman (tekan **F5**), lalu tekan tombol aktifkan lagi.',
    ],
    note: 'Saat mengizinkan, pilih **Izinkan saat mengunjungi situs** supaya izin tidak hilang setelah tab ditutup.',
  },

  samsung: {
    id: 'samsung',
    chip: 'Samsung Internet',
    name: 'Samsung Internet — HP Samsung',
    steps: [
      'Ketuk **menu tiga garis** di pojok kanan bawah → **Setelan**.',
      'Ketuk **Setelan situs** (Site permissions) → **Notifikasi**.',
      'Pastikan saklar Notifikasi **aktif**, lalu cek daftar situs — pastikan situs ini tidak masuk daftar diblokir.',
      'Kembali ke halaman ini, lalu tekan tombol aktifkan notifikasi lagi.',
    ],
    note: 'Untuk mengelola notifikasi situs lewat HP: tarik panel notifikasi → tahan notifikasi dari situs → **Setelan** → atur izin situsnya di sana (panduan resmi Samsung).',
  },

  'safari-ios': {
    id: 'safari-ios',
    chip: 'iPhone / iPad',
    name: 'Safari — iPhone / iPad',
    intro:
      'Di iPhone/iPad, notifikasi web hanya aktif untuk web app yang sudah ditambahkan ke **Layar Utama**, dan butuh **iOS/iPadOS 16.4 atau lebih baru**.',
    steps: [
      'Cek versi iOS: buka **Setelan** → **Umum** → **Tentang** → pastikan **Versi Sistem 16.4** atau lebih baru.',
      'Buka situs ini memakai **Safari**, ketuk tombol **Bagikan** (kotak dengan panah ke atas).',
      'Gulir ke bawah, pilih **Tambah ke Layar Utama** → ketuk **Tambah**.',
      'Buka aplikasi **RisolPro** dari **Layar Utama** (jangan lewat Safari).',
      'Tekan tombol aktifkan notifikasi di dalam aplikasi → ketuk **Izinkan** saat diminta.',
    ],
    note: 'Kalau dulu pernah menolak: buka **Setelan** iPhone → **Notifikasi** → cari **RisolPro** → aktifkan **Izinkan Notifikasi**.',
  },

  'safari-macos': {
    id: 'safari-macos',
    chip: 'Safari (Mac)',
    name: 'Safari — Mac',
    steps: [
      'Cara tercepat: saat Safari menampilkan permintaan izin di address bar, klik **Izinkan**.',
      'Kalau tidak muncul: klik menu **Safari** di pojok kiri layar → **Pengaturan…**',
      'Buka tab **Situs Web** → **Notifikasi** di kolom kiri.',
      'Cari situs ini di daftar → ubah menjadi **Izinkan**. Kalau belum ada di daftar, pastikan opsi **"Izinkan situs meminta izin…"** tercentang lalu buka situsnya dulu.',
      'Muat ulang halaman, lalu tekan tombol aktifkan lagi.',
    ],
    note: 'Web push di Safari Mac butuh **macOS Ventura (13)** ke atas dengan Safari 16.1+.',
  },

  edge: {
    id: 'edge',
    chip: 'Microsoft Edge',
    name: 'Microsoft Edge',
    steps: [
      'Klik/ketuk ikon **gembok** di sisi kiri alamat situs → **Izin untuk situs ini**.',
      'Pilih **Notifikasi** → ubah menjadi **Izinkan**.',
      'Lewat menu: **titik tiga** → **Setelan** → **Privasi, penelusuran, dan layanan** → **Izin situs** → **Semua situs** → pilih situs ini → **Notifikasi** → **Izinkan**.',
      'Muat ulang halaman, lalu tekan tombol aktifkan lagi.',
    ],
    note: 'Di HP Android: ketuk **menu titik tiga** di tengah bawah → **Setelan** → **Izin situs** → **Notifikasi** → aktifkan dan kelola situsnya di sana.',
  },

  'firefox-android': {
    id: 'firefox-android',
    chip: 'Firefox (HP Android)',
    name: 'Firefox — HP Android',
    steps: [
      'Ketuk ikon **gembok** di samping alamat situs.',
      'Ketuk **Notifikasi** → ubah menjadi **Diizinkan**.',
      'Kalau izin tidak muncul: ketuk **menu tiga titik** → **Setelan** → **Izin situs** → **Notifikasi** → pastikan tidak diblokir total.',
      'Kembali ke halaman ini, lalu tekan tombol aktifkan lagi.',
    ],
  },

  'firefox-desktop': {
    id: 'firefox-desktop',
    chip: 'Firefox (Laptop/PC)',
    name: 'Firefox — Laptop / PC',
    steps: [
      'Klik ikon **gembok** di sisi kiri alamat situs.',
      'Kalau izinnya pernah ditolak: klik **Hapus izin** → muat ulang halaman → pilih **Izinkan** saat Firefox bertanya.',
      'Lewat menu: **tiga garis** → **Setelan** → **Privasi & Keamanan** → gulir ke bagian **Izin** → tombol **Notifikasi…** → cari situs ini → pilih **Izinkan**.',
      'Muat ulang halaman (tekan **F5**), lalu tekan tombol aktifkan lagi.',
    ],
  },

  generic: {
    id: 'generic',
    chip: 'Browser lainnya',
    name: 'Browser lain',
    steps: [
      'Ketuk/klik ikon **gembok** di samping alamat situs (address bar).',
      'Cari pengaturan **Notifikasi** untuk situs ini.',
      'Ubah menjadi **Izinkan**, lalu muat ulang halaman.',
      'Tekan tombol aktifkan notifikasi sekali lagi.',
    ],
  },
};
