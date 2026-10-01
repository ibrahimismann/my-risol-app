'use client';

// ============================================================
// 🛡️ SESSION GUARD — penjaga sesi anti "akun sudah dihapus".
//
// Jika admin menghapus data pelanggan (baris di tabel `app_users`,
// dilewatkan dashboard seller), pelanggan yang sedang/buka web itu
// HARUS keluar otomatis: sesi, keranjang, dan notifikasinya di
// perangkat dibersihkan total — tidak ada sisa data tersimpan.
// Dia kembali ke beranda sebagai tamu dan harus daftar akun baru.
//
// Cara kerja: validasi sesi ke database (Supabase) saat halaman
// dibuka, tiap 60 detik, dan setiap tab kembali fokus. Kalau baris
// akunnya tidak ada lagi → bersih-bersih → full reload ke beranda
// dengan pemberitahuan toast (flag `account_deleted_notice` di
// sessionStorage yang dibaca beranda).
// ============================================================

import { useEffect } from 'react';
import { supabase } from './supabase';

// 🧹 Hapus SEMUA data lokal milik satu akun — dipakai saat akunnya
// terbukti sudah dihapus admin. Kunci keranjang & notifikasi memang
// per-akun (cart_<email>, notifications_<phone>), jadi aman dibersihkan.
export function clearAllUserData(session: { email?: string; phone?: string } | null) {
  try {
    localStorage.removeItem('user_session');
    localStorage.removeItem('just_logged_in');        // flag splash sapaan
    localStorage.removeItem('just_registered_pending'); // flag user baru
    localStorage.removeItem('just_registered_notif');  // flag banner push
    localStorage.removeItem('push_banner_dismissed');
    if (session?.email) localStorage.removeItem(`cart_${session.email}`);
    if (session?.phone) localStorage.removeItem(`notifications_${session.phone}`);
  } catch {
    // localStorage bisa gagal (mis. mode privat ketat) — abaikan, sesi
    // utama sudah dicoba dihapus dan page reload akan menangani sisanya.
  }
}

// 🚩 Pasang penanda "akun dihapus" untuk toast pemberitahuan di beranda.
export function markAccountDeletedNotice() {
  try {
    sessionStorage.setItem('account_deleted_notice', '1');
  } catch {}
}

// 🛡️ Hook penjaga sesi — pasang SATU baris di tiap halaman yang butuh login
// (beranda, pesanan, profil, checkout). Seller/admin tidak divalidasi karena
// sesinya hard-coded, bukan baris tabel app_users.
export function useSessionGuard(intervalMs: number = 60_000) {
  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      let session: { email?: string; phone?: string; role?: string } | null = null;
      try {
        const raw = localStorage.getItem('user_session');
        if (!raw) return;
        session = JSON.parse(raw);
      } catch {
        return;
      }
      if (!session || session.role === 'seller') return;

      const phone = typeof session.phone === 'string' ? session.phone : '';
      const email = typeof session.email === 'string' ? session.email : '';

      // Admin menghapus pelanggan lewat kolom phone, jadi phone adalah
      // kunci pengecekan utama. Fallback ke email untuk akun tanpa HP
      // (registrasi bisa menyimpan phone '-').
      let query = supabase.from('app_users').select('email', { count: 'exact', head: true });
      if (phone && phone !== '-') query = query.eq('phone', phone);
      else if (email) query = query.eq('email', email);
      else return;

      const { count, error } = await query;
      if (cancelled || error) return; // DB bermasalah → jangan logout sembarangan
      if ((count ?? 0) === 0) {
        // Akun sudah dihapus admin — bersihkan semua data lokal & keluar.
        clearAllUserData(session);
        markAccountDeletedNotice();
        window.location.href = '/';
      }
    };

    check();
    const timer = setInterval(check, intervalMs);
    window.addEventListener('focus', check);
    const onVisibility = () => {
      if (!document.hidden) check();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs]);
}
