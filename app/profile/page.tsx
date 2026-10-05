// app/profile/page.tsx
'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  isPushSupported,
  isPushSubscribed,
  subscribeToPush,
  unsubscribeFromPush,
  getNotificationPermission,
} from '@/Lib/notification-client';
import {
  TUTORIALS,
  TUTORIAL_ORDER,
  type BrowserId,
} from '@/Lib/browser-tutorial';
import BottomNav from '@/components/BottomNav';
import { useSessionGuard } from '@/Lib/session-guard';

// ============================================================
// Tutorial interaktif "cara mengizinkan notifikasi".
// - User memilih dulu browser/aplikasi yang dipakai (tidak ada
//   auto-pilih), lalu langkah-langkahnya ditampilkan.
// - Terbuka otomatis saat izin diblokir / gagal / browser tak didukung.
// ============================================================
function renderStepText(text: string) {
  // Kata di antara ** … ** ditampilkan tebal (mis. **Izinkan**).
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-black text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function PermissionTutorial({
  autoOpen,
  onDismiss,
}: {
  autoOpen: boolean;
  onDismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  // Belum ada pilihan di awal — user memilih sendiri versinya dulu.
  const [selected, setSelected] = useState<BrowserId | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoOpen) setOpen(true);
  }, [autoOpen]);

  // Saat terbuka otomatis, scroll supaya tutorial langsung terlihat.
  useEffect(() => {
    if (open && autoOpen) {
      const timer = setTimeout(() => {
        wrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [open, autoOpen]);

  const t = selected ? TUTORIALS[selected] : null;

  return (
    <div ref={wrapRef} className="mt-4">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-2xl transition cursor-pointer"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2.5 text-left">
          <span className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4 text-slate-600"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3" />
              <path d="M12 17h.01" />
            </svg>
          </span>
          <span>
            <span className="block text-[11px] sm:text-xs font-black text-slate-800">
              Cara mengizinkan notifikasi
            </span>
            <span className="block text-[10px] text-slate-500 font-medium">
              Panduan untuk semua browser & perangkat
            </span>
          </span>
        </span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="mt-2 border border-slate-200 rounded-2xl overflow-hidden">
          {/* Pemilih versi browser */}
          <div className="px-4 pt-3 pb-3 bg-white border-b border-slate-100">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">
              1. Pilih dulu aplikasi yang kamu pakai
            </p>
            <div className="flex flex-wrap gap-1.5">
              {TUTORIAL_ORDER.map((id) => (
                <button
                  key={id}
                  onClick={() => setSelected(id)}
                  className={`px-2.5 py-1.5 rounded-full text-[10px] font-bold transition cursor-pointer ${
                    selected === id
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {TUTORIALS[id].chip}
                </button>
              ))}
            </div>
          </div>

          {/* Langkah-langkah — tampil setelah user memilih versi */}
          {!selected || !t ? (
            <div className="px-4 py-6 bg-slate-50 text-center">
              <p className="text-[11px] text-slate-500 font-bold">
                Pilih dulu browser / aplikasi yang kamu pakai di atas, nanti langkah-langkahnya muncul di sini.
              </p>
            </div>
          ) : (
          <div className="px-4 py-4 bg-slate-50">
            <p className="text-xs font-black text-slate-800 mb-3 flex items-center gap-1.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-800 text-white text-[9px] font-black shrink-0">
                2
              </span>
              {t.name}
            </p>
            {t.intro && (
              <p className="text-[11px] text-slate-600 font-medium leading-relaxed mb-3">
                {t.intro}
              </p>
            )}
            <ol className="space-y-2.5">
              {t.steps.map((step, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-orange-600 text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span className="text-[11px] text-slate-700 font-medium leading-relaxed">
                    {renderStepText(step)}
                  </span>
                </li>
              ))}
            </ol>
            {t.note && (
              <div className="mt-3 p-2.5 bg-amber-50 border border-amber-200/60 rounded-xl">
                <p className="text-[10px] text-amber-800 font-bold leading-relaxed flex items-start gap-1.5">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-3.5 h-3.5 shrink-0 mt-0.5"
                  >
                    <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
                    <path d="M9 18h6" />
                    <path d="M10 22h4" />
                  </svg>
                  <span>{renderStepText(t.note)}</span>
                </p>
              </div>
            )}
            <p className="mt-3 text-[10px] text-slate-400 font-medium leading-relaxed">
              Setelah izin diberikan, kembali ke sini dan tekan tombol aktifkan notifikasi lagi.
            </p>
          </div>
          )}
        </div>
      )}

      {autoOpen && open && (
        <button
          onClick={onDismiss}
          className="mt-2 text-[10px] font-bold text-slate-400 hover:text-slate-600 underline underline-offset-2 cursor-pointer"
        >
          Sembunyikan tutorial ini
        </button>
      )}
    </div>
  );}

// ============================================================
// Kartu pengaturan Notifikasi HP (Web Push) di halaman profil.
// User bisa mengaktifkan / mematikan notifikasi pesanan yang
// muncul di layar HP (lock screen), walau aplikasi tidak dibuka.
// ============================================================
function NotificationSettingsCard() {
  const cardRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [supported, setSupported] = useState(true);
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [busy, setBusy] = useState(false);
  const [highlighted, setHighlighted] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Tutorial "cara mengizinkan notifikasi" — muncul otomatis saat izin
  // diblokir / gagal, atau bisa dibuka manual lewat tautan kecil.
  const [showTutorial, setShowTutorial] = useState(false);
  const [tutorialDismissed, setTutorialDismissed] = useState(false);

  useEffect(() => {
    setMounted(true);
    setSupported(isPushSupported());
    setPermission(getNotificationPermission());
    isPushSubscribed().then(setSubscribed);
  }, []);

  // Datang dari banner "Nyalakan" di beranda (/profile#notifikasi)?
  // Scroll otomatis ke kartu ini + kasih highlight sekali biar langsung
  // kelihatan mau di mana user harus menekan tombol nyalakan.
  useEffect(() => {
    if (window.location.hash !== '#notifikasi') return;
    const timer = setTimeout(() => {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlighted(true);
    }, 350);
    // Pulse cukup beberapa detik saja, cukup untuk menarik perhatian.
    const unhighlight = setTimeout(() => setHighlighted(false), 4500);
    return () => {
      clearTimeout(timer);
      clearTimeout(unhighlight);
    };
  }, []);

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const session = localStorage.getItem('user_session');
      const parsed = session ? JSON.parse(session) : null;
      let userKey: string = parsed?.phone || '';

      // Tamu (belum login) punya kunci tamu sendiri — konsisten dengan banner
      // beranda. Nanti saat login, subscription otomatis di-rebind ke nomor HP
      // akunnya oleh halaman /auth.
      if (!userKey) {
        userKey = localStorage.getItem('guest_push_key') || '';
        if (!userKey) {
          userKey = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          try { localStorage.setItem('guest_push_key', userKey); } catch {}
        }
      }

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
          // Gagal (umumnya karena izin tidak diberikan) → tampilkan tutorial
          // cara mengizinkan notifikasi yang cocok dengan browser user.
          setShowTutorial(true);
          setTutorialDismissed(false);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  // Izin diblokir / browser tidak didukung → tutorial langsung terbuka otomatis.
  useEffect(() => {
    if (permission === 'denied' || !supported) {
      setShowTutorial(true);
      setTutorialDismissed(false);
    }
  }, [permission, supported]);

  if (!mounted) return null;

  return (
    <div
      ref={cardRef}
      id="notifikasi"
      className={`bg-white p-5 sm:p-8 rounded-3xl shadow-sm mt-5 sm:mt-6 border-2 transition-all duration-500 ${
        highlighted
          ? 'border-orange-400 ring-4 ring-orange-200 animate-pulse'
          : 'border-slate-100'
      }`}
    >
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
            Izin notifikasi diblokir. Ikuti tutorial di bawah sesuai browser kamu, lalu coba lagi.
          </p>
        </div>
      )}

      {supported && !subscribed && permission !== 'denied' && (
        <p className="mt-3 text-[10px] text-slate-400 font-medium">
          Aktifkan untuk menerima pemberitahuan otomatis saat pesanan dikonfirmasi, diproses, dan diantar.{' '}
          {!showTutorial && (
            <button
              onClick={() => setShowTutorial(true)}
              className="text-orange-600 font-bold underline underline-offset-2 cursor-pointer"
            >
              Lihat cara mengizinkan notifikasi
            </button>
          )}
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
          Browser ini belum mendukung push notification. Ikuti tutorial di bawah ini untuk mengaktifkannya lewat Chrome (Android) atau Safari di iPhone.
        </p>
      )}

      {/* Tutorial cara mengizinkan notifikasi — user pilih sendiri versi
          browser/perangkatnya, langkahnya sesuai dokumentasi resmi. */}
      <PermissionTutorial
        autoOpen={showTutorial && !tutorialDismissed}
        onDismiss={() => {
          setShowTutorial(false);
          setTutorialDismissed(true);
        }}
      />
    </div>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const [name, setName] = useState('Pengguna RisolPro');
  const [phone, setPhone] = useState('08123456789');
  const [address, setAddress] = useState('Jl. Raya Jajanan Pasar No. 45');
  const [successMessage, setSuccessMessage] = useState('');

  // 🛡️ Penjaga sesi — kalau akun ini dihapus admin, user otomatis keluar
  // dan seluruh datanya dibersihkan (lihat Lib/session-guard.ts).
  useSessionGuard();

  // 🛡️ Admin (role='seller') tidak perlu halaman profil: tidak ada edit
  // profil/logout untuk admin. Lempar balik ke dashboard.
  useEffect(() => {
    try {
      const session = JSON.parse(localStorage.getItem('user_session') || 'null');
      if (session?.role === 'seller') {
        router.replace('/seller/dashboard');
      }
    } catch {}
  }, [router]);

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
    // 🔒 Email identitas akun SENGAJA tidak bisa diubah di halaman ini —
    // dipertahankan dari sesi lama supaya kunci keranjang (cart_<email>)
    // dan session guard tetap mengenali akun yang sama.
    let email = '';
    try {
      email = JSON.parse(localStorage.getItem('user_session') || '{}').email || '';
    } catch {}
    const updated = {
      email,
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
        <Link href="/" className="text-xs font-bold text-slate-600 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 rounded-xl transition">
          &larr; Beranda
        </Link>
      </nav>

      {/* Konten Utama */}
      <main className="max-w-xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex-1">
        <div className="bg-white p-5 sm:p-8 rounded-2xl border border-slate-200/70 shadow-sm space-y-5 sm:space-y-6">
          <div className="border-b border-slate-100 pb-4 sm:pb-5">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">Edit Profil</h2>
            <p className="text-xs text-slate-500 mt-1 font-medium">
              Ubah data dirimu di bawah ini — tersimpan otomatis setelah disimpan.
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
                className="w-full bg-slate-50 text-slate-900 font-bold text-sm px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 transition"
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
                className="w-full bg-slate-50 text-slate-900 font-bold text-sm px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 transition"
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
                className="w-full bg-slate-50 text-slate-900 font-bold text-sm px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 transition resize-none"
              />
              <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200/60 rounded-xl">
                <p className="text-[10px] text-amber-700 font-bold leading-relaxed">
                  Isi alamat dengan LENGKAP: nama jalan, nomor rumah, RT/RW, kelurahan, kecamatan, kota/kabupaten, dan provinsi.
                </p>
                <p className="text-[10px] text-amber-600/80 font-medium mt-1 leading-relaxed">
                  Alamat lengkap memudahkan kurir kami mengantar pesanan sampai tepat ke depan pintu tanpa salah alamat.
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

      {/* Pengaturan Notifikasi HP (Web Push) */}
      <NotificationSettingsCard />
      </main>

      <footer className="py-6 pb-24 lg:pb-6 text-center text-slate-400 text-xs bg-white border-t border-slate-100">
        &copy; 2026 RisolPro Indonesia
      </footer>

      {/* 🧭 Bottom nav mobile — ikon Akun aktif (oren) di halaman ini */}
      <BottomNav />
    </div>
  );
}