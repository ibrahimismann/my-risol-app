// components/SplashScreen.tsx
// 🎬 Splash screen sapaan pasca regis/login — tampilan & animasi ala
// aplikasi mobile profesional: logo pop dengan ring pulse, teks muncul
// bertahap (staggered), progress bar, lalu keluar dengan efek zoom.
// Kalimat sapaannya logis per jenis user:
//   - isNew  → "Selamat Datang di RisolPro Store" (baru selesai registrasi)
//   - lama   → "Selamat Datang Kembali" (user terdaftar yang login ulang)
// Muncul SEKALI saja (dipicu flag `just_logged_in` di beranda), tidak
// bisa diklik/dismiss manual — hilang sendiri setelah sekuens selesai.
'use client';

import { useEffect, useRef, useState } from 'react';

// ⏱️ Timeline durasi (ms) — sinkron dengan keyframes di globals.css
const EXIT_AT = 2300;  // mulai animasi keluar (zoom + fade)
const DONE_AT = 2850;  // unmount komponen

export default function SplashScreen({ name, isNew, onDone }: { name: string; isNew: boolean; onDone: () => void }) {
  const [closing, setClosing] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    // 🔒 Kunci scroll halaman selama splash tampil, pulihkan saat unmount
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const exitTimer = setTimeout(() => setClosing(true), EXIT_AT);
    const doneTimer = setTimeout(() => onDoneRef.current(), DONE_AT);

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-label="Selamat datang di RisolPro Store"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-orange-600 via-orange-500 to-amber-600 ${closing ? 'animate-splash-exit' : ''}`}
    >
      {/* 🌫️ Blob dekoratif — gerak lembut biar terasa hidup, bukan gradasi statis */}
      <div className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-white/15 blur-3xl animate-splash-blob" />
      <div
        className="pointer-events-none absolute -bottom-36 -right-24 h-96 w-96 rounded-full bg-amber-200/25 blur-3xl animate-splash-blob"
        style={{ animationDelay: '1.4s', animationDuration: '9s' }}
      />
      <div
        className="pointer-events-none absolute top-1/3 -right-16 h-56 w-56 rounded-full bg-orange-300/20 blur-3xl animate-splash-blob"
        style={{ animationDelay: '2.6s', animationDuration: '8s' }}
      />

      {/* 🏷️ Logo dengan ring pulse — fokus visual utama splash */}
      <div className="relative mb-8 animate-splash-fade-up" style={{ animationDelay: '0.05s' }}>
        <span className="absolute inset-0 rounded-[1.75rem] border-2 border-white/60 animate-splash-ring" />
        <span className="absolute inset-0 rounded-[1.75rem] border-2 border-white/40 animate-splash-ring animate-splash-ring-delayed" />
        <div className="relative flex h-20 w-20 items-center justify-center rounded-[1.75rem] bg-white shadow-2xl shadow-orange-950/30 animate-splash-logo">
          <span className="bg-gradient-to-tr from-orange-600 to-amber-500 bg-clip-text text-3xl font-black text-transparent">
            RP
          </span>
        </div>
      </div>

      {/* 🏙️ Identitas brand — muncul bertahap setelah logo */}
      <h1 className="animate-splash-fade-up text-2xl font-black tracking-tight text-white" style={{ animationDelay: '0.3s' }}>
        RisolPro <span className="font-extrabold text-orange-100">&bull; Store</span>
      </h1>
      <p className="animate-splash-fade-up mt-1.5 text-[10px] font-extrabold uppercase tracking-[0.35em] text-orange-100/90" style={{ animationDelay: '0.45s' }}>
        Premium Snacks
      </p>

      {/* 👋 Kartu sapaan — glassmorphism, sapaan personal ke user */}
      <div
        className="animate-splash-fade-up mt-8 rounded-2xl border border-white/25 bg-white/10 px-6 py-4 text-center backdrop-blur-md"
        style={{ animationDelay: '0.65s' }}
      >
        <p className="text-[9px] font-extrabold uppercase tracking-[0.25em] text-orange-100">
          {isNew ? 'Selamat Datang di RisolPro Store' : 'Selamat Datang Kembali'}
        </p>
        <p className="mt-1 max-w-[70vw] truncate text-xl font-black text-white">{name}</p>
        <p className="mt-1 text-[11px] font-medium text-orange-50/90">
          {isNew ? 'Terima kasih sudah bergabung, risol renyah menantimu' : 'Risol renyah sudah siap menemani harimu'}
        </p>
      </div>

      {/* ⏳ Progress bar di bawah — sinyal halaman sedang disiapkan */}
      <div className="animate-splash-fade-up absolute bottom-16 flex flex-col items-center gap-3" style={{ animationDelay: '0.85s' }}>
        <div className="h-1.5 w-44 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-white animate-splash-progress" />
        </div>
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-orange-100/80">
          Menyiapkan sesi belanjamu
        </p>
      </div>
    </div>
  );
}
