// app/profile/page.tsx
'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  isPushSupported,
  isPushSubscribed,
  subscribeToPush,
  unsubscribeFromPush,
  getNotificationPermission,
} from '@/Lib/notification-client';

// ============================================================
// Kartu pengaturan Notifikasi HP (Web Push) di halaman profil.
// User bisa mengaktifkan / mematikan notifikasi pesanan yang
// muncul di layar HP (lock screen), walau aplikasi tidak dibuka.
// ============================================================
function NotificationSettingsCard() {
  const [mounted, setMounted] = useState(false);
  const [supported, setSupported] = useState(true);
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setMounted(true);
    setSupported(isPushSupported());
    setPermission(getNotificationPermission());
    isPushSubscribed().then(setSubscribed);
  }, []);

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const session = localStorage.getItem('user_session');
      const parsed = session ? JSON.parse(session) : null;
      const userKey = parsed?.phone || '';

      if (subscribed) {
        const ok = await unsubscribeFromPush(userKey);
        setSubscribed(false);
        setFeedback(
          ok
            ? { type: 'ok', text: 'Notifikasi HP dimatikan.' }
            : { type: 'err', text: 'Gagal mematikan notifikasi, coba lagi.' }
        );
      } else {
        if (!userKey) {
          setFeedback({ type: 'err', text: 'Data sesi tidak ditemukan — coba keluar dan masuk kembali.' });
          return;
        }
        const result = await subscribeToPush(userKey);
        if (result.ok) {
          setSubscribed(true);
          setPermission(getNotificationPermission());
          setFeedback({ type: 'ok', text: 'Notifikasi HP aktif! Coba cek layar HP kamu nanti.' });
        } else {
          setFeedback({ type: 'err', text: result.error || 'Gagal mengaktifkan notifikasi.' });
        }
      }
    } finally {
      setBusy(false);
    }
  };

  if (!mounted) return null;

  return (
    <div className="bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-sm mt-5 sm:mt-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-orange-50 flex items-center justify-center shrink-0">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 text-orange-600">
              <path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 01-3.46 0" />
            </svg>
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900">Notifikasi HP</h3>
            <p className="text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
              Muncul langsung di layar HP saat status pesanan berubah — walau aplikasi sedang tidak dibuka.
            </p>
          </div>
        </div>

        {supported ? (
          <button
            onClick={handleToggle}
            disabled={busy}
            className={`relative shrink-0 w-12 h-7 rounded-full transition cursor-pointer disabled:opacity-50 ${
              subscribed ? 'bg-orange-600' : 'bg-slate-300'
            }`}
            aria-label={subscribed ? 'Matikan notifikasi' : 'Aktifkan notifikasi'}
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                subscribed ? 'translate-x-5' : ''
              }`}
            />
          </button>
        ) : (
          <span className="text-[10px] font-bold text-slate-400 shrink-0">Tidak didukung</span>
        )}
      </div>

      {supported && !subscribed && permission === 'denied' && (
        <div className="mt-4 p-3 bg-red-50 border border-red-100 rounded-xl">
          <p className="text-[11px] text-red-700 font-bold leading-relaxed">
            Izin notifikasi diblokir. Buka pengaturan situs di browser HP (ikon gembok di address bar) → Notifikasi → Izinkan, lalu coba lagi.
          </p>
        </div>
      )}

      {supported && !subscribed && permission !== 'denied' && (
        <p className="mt-3 text-[10px] text-slate-400 font-medium">
          Aktifkan untuk menerima pemberitahuan otomatis saat pesanan dikonfirmasi, diproses, dan diantar.
        </p>
      )}

      {feedback && (
        <div
          className={`mt-3 text-[11px] font-bold rounded-xl px-3 py-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {!supported && (
        <p className="mt-3 text-[10px] text-slate-400 font-medium leading-relaxed">
          Browser ini belum mendukung push notification. Gunakan Chrome (Android) atau tambahkan aplikasi ini ke Home Screen via Safari di iPhone (Share → Add to Home Screen), lalu buka lagi.
        </p>
      )}
    </div>
  );
}

export default function ProfilePage() {
  const [name, setName] = useState('Pengguna RisolPro');
  const [phone, setPhone] = useState('08123456789');
  const [address, setAddress] = useState('Jl. Raya Jajanan Pasar No. 45');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    // Ambil data dari localStorage jika ada
    const session = localStorage.getItem('user_session');
    if (session) {
      const parsed = JSON.parse(session);
      if (parsed.name) setName(parsed.name);
      if (parsed.phone) setPhone(parsed.phone);
      if (parsed.address) setAddress(parsed.address);
    }
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = {
      email: 'ki@gmail.com',
      name,
      phone,
      address,
    };
    localStorage.setItem('user_session', JSON.stringify(updated));
    setSuccessMessage('Profil berhasil disimpan!');
    setTimeout(() => setSuccessMessage(''), 3000);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col justify-between font-sans">
      {/* Navbar */}
      <nav className="flex justify-between items-center px-3 sm:px-6 md:px-16 py-3 sm:py-4 bg-white border-b border-slate-100 sticky top-0 z-40">
        <Link href="/" className="flex items-center gap-2 sm:gap-3">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-orange-600 flex items-center justify-center text-white font-black shadow-md text-xs">
            RP
          </div>
          <h1 className="text-base sm:text-xl font-black text-orange-600">
            <span className="hidden sm:inline">RisolPro &bull; Store</span>
            <span className="sm:hidden">Profil</span>
          </h1>
        </Link>
        <Link href="/" className="text-[10px] sm:text-xs font-bold text-slate-600 px-3 sm:px-4 py-1.5 sm:py-2 bg-slate-100 hover:bg-slate-200 rounded-xl">
          <span className="hidden sm:inline">&larr; Kembali ke Beranda</span>
          <span className="sm:hidden">&larr; Beranda</span>
        </Link>
      </nav>

      {/* Konten Utama */}
      <main className="max-w-xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex-1">
        <div className="bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-sm space-y-5 sm:space-y-6">
          <div className="border-b border-slate-100 pb-4 sm:pb-5">
            <span className="text-[10px] font-black uppercase tracking-widest text-orange-600 bg-orange-50 px-3 py-1 rounded-full">
              Halaman Profil
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-2">Edit Data Profil</h2>
            <p className="text-xs text-slate-500 mt-1 font-medium">
              Ubah data diri Anda di bawah ini secara langsung.
            </p>
          </div>

          {successMessage && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold p-4 rounded-2xl flex items-start gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0 mt-0.5"><path d="M22 11.08V12a10 10 0 11-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>
              <span>{successMessage}</span>
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                Nama Lengkap
              </label>
              <input 
                type="text" 
                value={name} 
                onChange={(e) => setName(e.target.value)} 
                required
                className="w-full bg-slate-50 text-slate-900 font-bold text-xs px-4 py-3 rounded-xl border border-slate-200 focus:outline-orange-600"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                Nomor WhatsApp / Telepon
              </label>
              <input 
                type="text" 
                value={phone} 
                onChange={(e) => setPhone(e.target.value)} 
                className="w-full bg-slate-50 text-slate-900 font-bold text-xs px-4 py-3 rounded-xl border border-slate-200 focus:outline-orange-600"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
                Alamat Pengiriman
              </label>
              <textarea 
                rows={3}
                value={address} 
                onChange={(e) => setAddress(e.target.value)} 
                placeholder="Contoh: Jl. Sudirman No. 123, RT 01/RW 02, Kelurahan X, Kecamatan Y, Kota Z, Jawa Barat"
                className="w-full bg-slate-50 text-slate-900 font-bold text-xs px-4 py-3 rounded-xl border border-slate-200 focus:outline-orange-600 resize-none"
              />
              <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200/60 rounded-xl">
                <p className="text-[10px] text-amber-700 font-bold leading-relaxed">
                  Isi alamat dengan LENGKAP: nama jalan, nomor rumah, RT/RW, kelurahan, kecamatan, kota/kabupaten, dan provinsi.
                </p>
                <p className="text-[10px] text-amber-600/80 font-medium mt-1 leading-relaxed">
                  Alamat lengkap diperlukan untuk menghitung estimasi ongkir secara akurat berdasarkan jarak dari toko kami di Jakarta.
                </p>
              </div>
            </div>

            <div className="pt-4 flex gap-3">
              <button 
                type="submit"
                className="flex-1 bg-orange-600 hover:bg-orange-700 text-white font-black text-xs uppercase tracking-wider py-3.5 rounded-xl transition"
              >
                Simpan Perubahan
              </button>
              <Link 
                href="/"
                className="px-5 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-xs uppercase tracking-wider rounded-xl text-center"
              >
                Batal
              </Link>
            </div>
          </form>
        </div>

      {/* 🔔 Pengaturan Notifikasi HP (Web Push) */}
      <NotificationSettingsCard />
      </main>

      <footer className="py-6 text-center text-slate-400 text-xs bg-white border-t border-slate-100">
        &copy; 2026 RisolPro Indonesia
      </footer>
    </div>
  );
}