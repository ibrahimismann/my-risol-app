// app/auth/page.tsx
'use client';
import { useState, useEffect, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/Lib/supabase';

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();

  // Kredensial khusus admin — TIDAK ditampilkan di UI mana pun.
  const ADMIN_IDENTIFIER = 'admin@risolpro.com';
  const ADMIN_PASSWORD = 'RisolAdmin#2026';

  // Bersihkan sesi aktif HANYA sekali saat halaman auth pertama kali dibuka.
  // Tidak lagi bergantung pada [isLogin], supaya field nama/email yang baru
  // saja diisi saat registrasi TIDAK ikut terhapus ketika sistem otomatis
  // memindahkan user dari form Daftar ke form Masuk.
  useEffect(() => {
    localStorage.removeItem('user_session');
    // ?login=1 → langsung tampilkan form Masuk (mis. dari halaman
    // lupa kata sandi setelah password berhasil diubah)
    if (new URLSearchParams(window.location.search).get('login') === '1') {
      setIsLogin(true);
    }
  }, []);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      // ⏱️ Tanpa jeda artifisial — login/register langsung diproses begitu
      // tombol ditekan, supaya splash screen tampil tanpa menunggu sedikitpun.

      if (isLogin) {
        // --- PROSES LOGIN ---
        if (!name && !email) {
          throw new Error('Nama atau email harus diisi.');
        }

        const loginIdentifier = name || email;

        // Cek kredensial admin secara diam-diam
        if (loginIdentifier === ADMIN_IDENTIFIER && password === ADMIN_PASSWORD) {
          const adminSession = {
            token: 'session-admin-' + Date.now(),
            email: ADMIN_IDENTIFIER,
            name: 'Admin RisolPro',
            phone: '-',
            address: '-',
            role: 'seller',
          };
          localStorage.setItem('user_session', JSON.stringify(adminSession));
          router.push('/seller/dashboard');
          router.refresh();
          return;
        }

        // Login via Supabase
        const { data: users, error: fetchError } = await supabase
          .from('app_users')
          .select('*')
          .or(`email.eq.${loginIdentifier},name.eq.${loginIdentifier}`)
          .limit(1);
        
        if (fetchError || !users || users.length === 0) {
          throw new Error('Akun tidak ditemukan. Silakan daftar terlebih dahulu.');
        }
        
        const foundUser = users[0];
        if (foundUser.password && foundUser.password !== password) {
          throw new Error('Password salah! Silakan coba lagi.');
        }

        // Buat sesi login aktif
        const sessionData = {
          token: 'session-' + Date.now(),
          email: foundUser.email,
          name: foundUser.name,
          phone: foundUser.phone,
          address: foundUser.address,
          role: 'buyer',
        };
        localStorage.setItem('user_session', JSON.stringify(sessionData));
        // 🎬 Tandai jenis sapaan splash: user yang BARU selesai registrasi
        // mendapat sapaan "Selamat Datang di RisolPro Store", sisanya (login
        // ulang user terdaftar) mendapat "Selamat Datang Kembali". Flag
        // pending diset saat registrasi sukses lalu dikonsumsi di login ini.
        const isNewRegistration = localStorage.getItem('just_registered_pending') === '1';
        localStorage.removeItem('just_registered_pending');
        localStorage.setItem('just_logged_in', JSON.stringify({
          name: foundUser.name || 'Pelanggan',
          isNew: isNewRegistration,
        }));

        // 🔔 Auto-aktifkan push notification biar notif status pesanan selalu
        // muncul di layar HP walau Chrome/browser sudah ditutup. Kalau izin
        // belum pernah diminta, banner "Aktifkan Notifikasi" di beranda yang
        // akan menanganinya (butuh gesture user — requestPermission dari
        // script otomatis sering diblokir browser).
        // Kalau user sebelumnya aktifkan notif sebagai TAMU (kunci guest),
        // subscribe ulang pakai nomor HP akun supaya subscription di-rebind
        // dan notif pesanan akun ini tetap terkirim ke perangkat ini.
        if (foundUser.phone && 'serviceWorker' in navigator && 'PushManager' in window) {
          import('@/Lib/notification-client').then(async ({ subscribeToPush, getNotificationPermission }) => {
            try {
              if (getNotificationPermission() === 'granted') {
                await subscribeToPush(foundUser.phone);
                try { localStorage.removeItem('guest_push_key'); } catch {}
              }
            } catch {
              // push gagal — jangan blokir proses login
            }
          });
        }

        router.push('/');
        router.refresh();
      } else {
        // --- PROSES REGISTER ---
        if (!name || !email || !password) {
          throw new Error('Semua field wajib diisi!');
        }

        // 🔒 Password akun baru minimal 6 karakter (aturan yang sama dengan
        // halaman lupa kata sandi). Berlaku hanya saat registrasi, karena
        // akun lama yang passwordnya lebih pendek tetap harus bisa masuk.
        if (password.length < 6) {
          throw new Error('Password minimal 6 karakter.');
        }

        // Cek apakah email sudah terdaftar di Supabase
        const { data: existingUsers } = await supabase
          .from('app_users')
          .select('id')
          .eq('email', email)
          .limit(1);
        
        if (existingUsers && existingUsers.length > 0) {
          throw new Error('Email sudah terdaftar. Silakan langsung masuk.');
        }

        const { error: insertError } = await supabase.from('app_users').insert({
          email,
          password,
          name,
          phone: phone || '-',
          address: address || '-',
          role: 'buyer',
        });
        
        if (insertError) {
          console.error('Register error:', insertError);
          throw new Error('Gagal mendaftarkan akun: ' + (insertError.message || 'Coba lagi.'));
        }


        fetch('/api/send-welcome', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email }),
        }).catch(() => {});

        setSuccessMsg('Registrasi berhasil! Nama dan email sudah otomatis terisi, tinggal masukkan password Anda untuk masuk.');
        setIsLogin(true);
        // 🔔 Penanda user BARU: banner "Aktifkan Notifikasi" (Nyalakan / Tidak)
        // boleh muncul SEKALI saja setelah login pertama user ini. Flag-nya
        // dihapus di beranda begitu banner sempat ditawari — jadi login ulang
        // berikutnya (user sudah terdaftar) tidak ditawari banner lagi.
        try {
          localStorage.setItem('just_registered_notif', '1');
          // 🎬 Penanda user baru untuk splash screen sapaan di beranda —
          // dikonsumsi (dihapus) saat login pertama user ini berhasil.
          localStorage.setItem('just_registered_pending', '1');
          localStorage.removeItem('push_banner_dismissed');
        } catch {}
        // 🔑 Nama & email SENGAJA TIDAK dikosongkan di sini, supaya otomatis
        // terisi di form login sesuai data yang baru saja diisi user.
        // Hanya password yang dikosongkan karena perlu diketik ulang demi keamanan.
        setPassword('');
      }
    } catch (error: any) {
      setErrorMsg(error.message || 'Terjadi kesalahan sistem.');
    } finally {
      setLoading(false);
    }
  };


  const switchModeManually = () => {
    setIsLogin((prev) => !prev);
    setName('');
    setEmail('');
    setPassword('');
    setPhone('');
    setAddress('');
    setErrorMsg('');
    setSuccessMsg('');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between relative overflow-hidden">
      <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-orange-100/60 blur-3xl pointer-events-none"></div>
      <div className="absolute -bottom-32 -left-32 w-96 h-96 rounded-full bg-amber-100/60 blur-3xl pointer-events-none"></div>



      <nav className="relative flex items-center justify-between px-3 sm:px-6 py-3 sm:py-4 bg-white/90 backdrop-blur-md border-b border-slate-100">
        <div className="flex items-center gap-2 sm:gap-2.5">
          <span className="bg-gradient-to-tr from-orange-600 to-amber-500 text-white font-black w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center text-[10px] sm:text-xs shadow-md shadow-orange-500/20">RP</span>
          <span className="font-black text-slate-800 text-sm sm:text-base">RisolPro &bull; Store</span>
        </div>
        <Link href="/" className="text-[10px] sm:text-xs font-bold text-slate-500 hover:text-orange-600 transition">
          <span className="hidden sm:inline">&larr; Kembali ke Beranda</span>
          <span className="sm:hidden">&larr; Beranda</span>
        </Link>
      </nav>

      {/* Form Card */}
      <div className="relative flex items-center justify-center px-4 py-10">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 p-8">
          <div className="text-center mb-6">
            <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center text-white font-black shadow-md shadow-orange-500/20">
              RP
            </div>
            <h1 className="text-2xl font-black text-slate-900 mb-1">RisolPro <span className="text-orange-600">&bull; App</span></h1>
            <p className="text-xs text-slate-500 font-medium">
              {isLogin ? 'Masuk dengan akun yang telah didaftarkan' : 'Daftar akun baru untuk mulai berbelanja'}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-semibold rounded-2xl">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-600 text-xs font-semibold rounded-2xl">
              {successMsg}
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            {!isLogin ? (
              <>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Nama Lengkap / Username</label>
                  <input 
                    type="text" 
                    required 
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama kamu" 
                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium text-slate-900 bg-slate-50/50" 
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Nomor Telepon / WhatsApp</label>
                  <input 
                    type="text" 
                    required 
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08123456789" 
                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium text-slate-900 bg-slate-50/50" 
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Alamat Pengiriman</label>
                  <textarea 
                    required 
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Contoh: Jl. Sudirman No. 123, RT 01/RW 02, Kelurahan X, Kecamatan Y, Kota Z, Jawa Barat" 
                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium text-slate-900 bg-slate-50/50" 
                  />
                  <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200/60 rounded-xl">
                    <p className="text-[10px] text-amber-700 font-bold leading-relaxed">
                      Isi alamat dengan <span className="font-black">LENGKAP</span>: nama jalan, nomor rumah, RT/RW, kelurahan, kecamatan, <span className="font-black">kota/kabupaten</span>, dan <span className="font-black">provinsi</span>.
                    </p>
                    <p className="text-[10px] text-amber-600/80 font-medium mt-1 leading-relaxed">
                      Jika memilih <span className="font-bold">Diantar ke Lokasi</span>, kurir akan mengantarkan pesanan ke alamat ini. Pastikan alamat benar agar pengiriman lancar. Ongkir dibayar langsung ke kurir saat barang sampai.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Email</label>
                  <input 
                    type="email" 
                    required 
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com" 
                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium text-slate-900 bg-slate-50/50" 
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Nama / Email</label>
                  <input 
                    type="text" 
                    required 
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Masukkan nama atau email terdaftar" 
                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium text-slate-900 bg-slate-50/50" 
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Password{!isLogin && ' (min. 6 karakter)'}</label>
              <div className="relative group">
                <input 
                  type="text"
                  required 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••" 
                  style={!showPassword ? { WebkitTextSecurity: 'disc' } as CSSProperties : undefined}
                  className="w-full px-4 py-3 pr-12 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium text-slate-900 bg-slate-50/50 transition-all duration-300" 
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-xl transition-all duration-300 ease-in-out ${showPassword ? 'bg-orange-50 text-orange-600 scale-110 shadow-sm shadow-orange-200/50' : 'bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-600'}`}
                  tabIndex={-1}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  {showPassword ? (
                    /* Eye open — melek */
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4.5 h-4.5 transition-all duration-300 ease-in-out">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  ) : (
                    /* Eye closed — kedip */
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4.5 h-4.5 transition-all duration-300 ease-in-out">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                    </svg>
                  )}
                </button>
              </div>

              {!isLogin && password.length > 0 && password.length < 6 && (
                <div className="mb-2 p-2.5 bg-red-50 border border-red-200/60 rounded-xl text-red-600 text-xs font-semibold">
                  Password minimal 6 karakter.
                </div>
              )}

              {isLogin && (
                <div className="flex justify-end mt-1.5">
                  <Link href="/auth/lupa-password" className="text-[10px] font-bold text-orange-600 hover:text-orange-700 transition">
                    Lupa kata sandi?
                  </Link>
                </div>
              )}
            </div>

            <button 
              type="submit" 
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 bg-orange-600 text-white py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition shadow-lg shadow-orange-500/20 disabled:opacity-50 mt-2"
            >
              {loading ? 'Memproses...' : (isLogin ? 'Masuk ke Beranda' : 'Daftar Sekarang')}
            </button>
          </form>

          <div className="text-center mt-6">
            <button 
              onClick={switchModeManually} 
              className="text-xs text-slate-500 hover:text-orange-600 font-bold transition"
            >
              {isLogin ? "Belum punya akun? Daftar di sini" : "Sudah punya akun? Masuk"}
            </button>
          </div>
        </div>
      </div>
      
      <div className="relative py-4 text-center text-[10px] text-slate-400 font-medium">
        RisolPro Store &bull; Sistem Aplikasi Penjualan Makanan
      </div>
    </div>
  );
}