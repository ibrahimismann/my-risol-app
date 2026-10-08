// app/auth/lupa-password/page.tsx
'use client';
import { useState, useEffect, useRef, type CSSProperties, type KeyboardEvent, type ClipboardEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type Step = 'email' | 'otp' | 'password';

const STEP_LABELS = ['Email', 'Kode OTP', 'Password Baru'];
const RESEND_COOLDOWN = 17;

export default function LupaPasswordPage() {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState<string[]>(Array(6).fill(''));
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [redirecting, setRedirecting] = useState(false);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const router = useRouter();

  // Hitung mundur tombol "Kirim Ulang Kode"
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);


  // ---------- LANGKAH 1: kirim OTP ke email ----------
  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Masukkan alamat email yang valid.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        // Anti-spam: mulai hitung mundur di setiap percobaan kirim.
        // Kalau server balas 429, pakai retryAfter dari server supaya
        // hitungan mundur client & server selalu sinkron.
        setResendIn(data.retryAfter || RESEND_COOLDOWN);
        // Email tidak terdaftar / tidak dikenal → jangan lanjut ke step dua.
        if (res.status === 404) {
          setErrorMsg('Email tidak terdaftar atau tidak dikenal di sistem.');
        } else {
          setErrorMsg(data.error || 'Gagal mengirim kode OTP. Coba lagi.');
        }
        return;
      }
      setSuccessMsg(data.message);
      setStep('otp');
      setOtp(Array(6).fill(''));
      setResendIn(RESEND_COOLDOWN);
      setTimeout(() => otpRefs.current[0]?.focus(), 150);
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
    } finally {
      setLoading(false);
    }
  };

  // ---------- LANGKAH 2: verifikasi OTP ----------
  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const code = otp.join('');
    if (code.length < 6) {
      setErrorMsg('Kode OTP harus 6 digit.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-reset-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), otp: code }),
      });
      const data = await res.json();
      if (!res.ok) {
        // Akun dihapus admin / tidak ada lagi → jangan lanjut ke step dua
        if (res.status === 404) {
          setErrorMsg('Akun tidak ditemukan atau telah dihapus admin. Silakan daftar kembali.');
        } else if (data.error === 'Akun tidak ditemukan atau telah dihapus admin. Silakan daftar kembali.') {
          setErrorMsg('Akun tidak ditemukan atau telah dihapus admin. Silakan daftar kembali.');
        } else {
          setErrorMsg(data.error || 'Kode OTP tidak valid.');
        }
        setOtp(Array(6).fill(''));
        setTimeout(() => otpRefs.current[0]?.focus(), 100);
        // Kode kedaluwarsa → kembali ke langkah email
        if (data.expired) {
          setStep('email');
          setSuccessMsg('');
        }
        return;
      }
      setResetToken(data.resetToken);
      setStep('password');
      setTimeout(() => {
        document.getElementById('new-password')?.focus();
      }, 150);
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
    } finally {
      setLoading(false);
    }
  };

  // ---------- LANGKAH 3: simpan password baru ----------
  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (password.length < 6) {
      setErrorMsg('Password baru minimal 6 karakter.');
      return;
    }
    if (password !== confirm) {
      setErrorMsg('Konfirmasi password tidak cocok dengan password baru.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          resetToken,
          newPassword: password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal menyimpan password baru. Coba lagi.');
        return;
      }

      // ---------- AUTO-LOGIN ----------
      // Server sudah mengembalikan data akun yang terverifikasi
      // (OTP email + token reset sekali pakai). Langsung buat
      // sesi lokal — user TIDAK perlu mengisi form login lagi.
      const resetUser = data.user;
      if (!resetUser || !resetUser.email) {
        setErrorMsg('Data akun tidak ditemukan. Silakan masuk secara manual.');
        return;
      }
      const sessionData = {
        token: 'session-' + Date.now(),
        email: resetUser.email,
        name: resetUser.name,
        phone: resetUser.phone,
        address: resetUser.address,
        role: resetUser.role || 'buyer',
      };
      try {
        localStorage.setItem('user_session', JSON.stringify(sessionData));
        // 🎬 Splash sapaan "Selamat Datang Kembali" di beranda.
        // User yang reset password bukan user baru → isNew: false.
        localStorage.setItem('just_logged_in', JSON.stringify({
          name: resetUser.name || 'Pelanggan',
          isNew: false,
        }));
      } catch {
        // localStorage tidak tersedia — sesi gagal disimpan,
        // jangan lanjut redirect (user akan jadi tamu).
        setErrorMsg('Gagal menyimpan sesi di browser. Silakan masuk manual.');
        return;
      }

      // 🔔 Ikat ulang langganan push (jika izin sudah pernah diberikan)
      // supaya notifikasi status pesanan tetap terkirim ke perangkat ini.
      if (resetUser.phone && 'serviceWorker' in navigator && 'PushManager' in window) {
        import('@/Lib/notification-client').then(async ({ subscribeToPush, getNotificationPermission }) => {
          try {
            if (getNotificationPermission() === 'granted') {
              await subscribeToPush(resetUser.phone);
              try { localStorage.removeItem('guest_push_key'); } catch {}
            }
          } catch {
            // push gagal — jangan blokir auto-login
          }
        });
      }

      // Masuk otomatis LANGSUNG — tanpa layar/step perantara,
      // tanpa perlu isi form login lagi.
      setRedirecting(true);
      router.push('/');
      router.refresh();
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
    } finally {
      setLoading(false);
    }
  };

  // ---------- Input OTP: auto-advance, backspace, paste ----------
  const handleOtpChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    if (digit && index < 5) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const digits = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    const next = Array(6).fill('');
    digits.split('').forEach((d, i) => {
      next[i] = d;
    });
    setOtp(next);
    otpRefs.current[Math.min(digits.length, 5)]?.focus();
  };

  const handleResend = async () => {
    if (resendIn > 0 || loading) return;
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = await res.json();
      if (!res.ok) {
        // 429 dari server → hidupkan ulang hitung mundur sesuai retryAfter
        // supaya tombol tidak bisa diklik lagi saat server masih memblokir.
        setResendIn(data.retryAfter || RESEND_COOLDOWN);
        // Email tidak terdaftar / tidak dikenal → jangan lanjut ke step dua.
        if (res.status === 404) {
          setErrorMsg('Email tidak terdaftar atau tidak dikenal di sistem.');
        } else {
          setErrorMsg(data.error || 'Gagal mengirim ulang kode OTP.');
        }
        return;
      }
      setSuccessMsg(data.message);
      setOtp(Array(6).fill(''));
      setResendIn(RESEND_COOLDOWN);
      setTimeout(() => otpRefs.current[0]?.focus(), 150);
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
    } finally {
      setLoading(false);
    }
  };

  const stepIndex = step === 'email' ? 0 : step === 'otp' ? 1 : 2;

  const inputClass =
    'w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium text-slate-900 bg-slate-50/50 transition-all duration-300';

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
            <h1 className="text-2xl font-black text-slate-900 mb-1">
              RisolPro <span className="text-orange-600">&bull; App</span>
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              {step === 'email' && 'Atur ulang kata sandi akun Anda'}
              {step === 'otp' && `Kode OTP dikirim ke ${email}`}
              {step === 'password' && 'Buat kata sandi baru Anda'}
            </p>
          </div>

          {/* Indikator langkah */}
          <div className="flex items-start justify-center gap-1.5 mb-8">
              {STEP_LABELS.map((label, i) => (
                <div key={label} className="flex items-start">
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black transition-all duration-300 ${
                        i < stepIndex
                          ? 'bg-emerald-500 text-white'
                          : i === stepIndex
                            ? 'bg-orange-600 text-white shadow-md shadow-orange-500/30 scale-110'
                            : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {i < stepIndex ? (
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-3.5 h-3.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                        </svg>
                      ) : (
                        i + 1
                      )}
                    </div>
                    <span className={`text-[9px] font-bold mt-1 uppercase tracking-wide ${i === stepIndex ? 'text-orange-600' : 'text-slate-400'}`}>
                      {label}
                    </span>
                  </div>
                  {i < STEP_LABELS.length - 1 && (
                    <div className={`w-8 h-0.5 rounded-full mt-3.5 mx-1 transition-colors duration-300 ${i < stepIndex ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                  )}
                </div>
              ))}
            </div>

          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-semibold rounded-2xl">
              {errorMsg}
            </div>
          )}

          {successMsg && step === 'otp' && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-600 text-xs font-semibold rounded-2xl">
              {successMsg}
            </div>
          )}

          {/* ---------- LANGKAH 1: EMAIL ---------- */}
          {step === 'email' && (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Masukkan email terdaftar"
                  className={inputClass}
                />
                <p className="mt-2 text-[10px] text-slate-400 font-medium leading-relaxed">
                  Kami akan mengirim kode OTP 6 digit ke email akun Anda.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || resendIn > 0}
                className="w-full flex items-center justify-center gap-2 bg-orange-600 text-white py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition shadow-lg shadow-orange-500/20 disabled:opacity-50 mt-2"
              >
                {loading ? 'Mengirim...' : resendIn > 0 ? `Tunggu ${resendIn} detik...` : 'Kirim Kode OTP'}
              </button>

              {/* Bar hitung mundur anti-spam — menyusut tiap detik */}
              {resendIn > 0 && !loading && (
                <div className="mt-3" aria-hidden="true">
                  <div className="h-1.5 w-full bg-orange-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-orange-600 to-amber-500 rounded-full transition-all duration-1000 ease-linear"
                      style={{ width: `${Math.max(0, (resendIn / RESEND_COOLDOWN) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-center text-[10px] text-slate-400 font-bold">
                    Bisa kirim lagi dalam <span className="text-orange-600">{resendIn} detik</span>
                  </p>
                </div>
              )}
            </form>
          )}

          {/* ---------- LANGKAH 2: OTP ---------- */}
          {step === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Kode OTP</label>
                <div className="flex justify-center gap-2" dir="ltr">
                  {otp.map((digit, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        otpRefs.current[i] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      autoComplete={i === 0 ? 'one-time-code' : 'off'}
                      value={digit}
                      onChange={(e) => handleOtpChange(i, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(i, e)}
                      onPaste={handleOtpPaste}
                      className="w-11 h-12 text-center text-lg font-black text-slate-900 bg-slate-50/50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-400 transition-all duration-200"
                      aria-label={`Digit OTP ke-${i + 1}`}
                    />
                  ))}
                </div>
                <p className="mt-2 text-center text-[10px] text-slate-400 font-medium">
                  Kode berlaku 10 menit &bull; hanya bisa dipakai sekali
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || otp.some((d) => !d)}
                className="w-full flex items-center justify-center gap-2 bg-orange-600 text-white py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition shadow-lg shadow-orange-500/20 disabled:opacity-50 mt-2"
              >
                {loading ? 'Memverifikasi...' : 'Verifikasi Kode'}
              </button>

              <div className="text-center pt-1">
                {resendIn > 0 ? (
                  <p className="text-[11px] text-slate-400 font-bold">
                    Kirim ulang dalam <span className="text-orange-600">{resendIn} detik</span>
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={loading}
                    className="text-[11px] text-orange-600 hover:text-orange-700 font-bold transition disabled:opacity-50"
                  >
                    Kirim Ulang Kode
                  </button>
                )}
              </div>
            </form>
          )}

          {/* ---------- LANGKAH 3: PASSWORD BARU ---------- */}
          {step === 'password' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Password Baru</label>
                <div className="relative group">
                  <input
                    id="new-password"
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
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4.5 h-4.5 transition-all duration-300 ease-in-out">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4.5 h-4.5 transition-all duration-300 ease-in-out">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Konfirmasi Password Baru</label>
                <div className="relative group">
                  <input
                    type="text"
                    required
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    style={!showConfirm ? { WebkitTextSecurity: 'disc' } as CSSProperties : undefined}
                    className="w-full px-4 py-3 pr-12 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium text-slate-900 bg-slate-50/50 transition-all duration-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-xl transition-all duration-300 ease-in-out ${showConfirm ? 'bg-orange-50 text-orange-600 scale-110 shadow-sm shadow-orange-200/50' : 'bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-600'}`}
                    tabIndex={-1}
                    aria-label={showConfirm ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showConfirm ? (
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4.5 h-4.5 transition-all duration-300 ease-in-out">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4.5 h-4.5 transition-all duration-300 ease-in-out">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                      </svg>
                    )}
                  </button>
                </div>
                <p className="mt-2 text-[10px] text-slate-400 font-medium">
                  Password minimal 6 karakter.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 bg-orange-600 text-white py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition shadow-lg shadow-orange-500/20 disabled:opacity-50 mt-2"
              >
                {redirecting ? 'Masuk otomatis...' : loading ? 'Menyimpan...' : 'Simpan Password Baru'}
              </button>
              {redirecting && (
                <p className="text-center text-[11px] text-emerald-600 font-bold mt-3">
                  Password tersimpan ✓ — kamu otomatis masuk, tunggu sebentar...
                </p>
              )}
            </form>
          )}

          {/* Kembali ke halaman masuk */}
          <div className="text-center mt-6">
            <Link href="/auth?login=1" className="text-xs text-slate-500 hover:text-orange-600 font-bold transition">
              &larr; Kembali ke halaman masuk
            </Link>
          </div>
        </div>
      </div>

      <div className="relative py-4 text-center text-[10px] text-slate-400 font-medium">
        RisolPro Store &bull; Sistem Aplikasi Penjualan Makanan
      </div>
    </div>
  );
}
