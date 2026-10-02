// components/BottomNav.tsx
// 🧭 Bottom navigation mobile ala aplikasi e-commerce — dipakai bersama oleh
// halaman Beranda, Pesanan, dan Profil. Ikon berwarna OREN mengikuti halaman
// yang sedang dibuka (via usePathname). Keranjang bukan halaman (hanya membuka
// drawer di beranda) jadi tidak pernah ikut aktif.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCartPop } from '@/Lib/use-cart-pop';

interface BottomNavProps {
  /** Jumlah item keranjang live dari halaman (opsional — kalau kosong, dibaca dari localStorage) */
  cartCount?: number;
  /** Jumlah notifikasi belum dibaca live dari halaman (opsional) */
  unreadCount?: number;
  /** Apakah user sedang login (opsional — kalau kosong, dibaca dari localStorage) */
  isLoggedIn?: boolean;
  /** Handler buka keranjang (beranda punya drawer-nya sendiri); default: menuju beranda lalu buka keranjang */
  onCartClick?: () => void;
}

export default function BottomNav({ cartCount, unreadCount, isLoggedIn, onCartClick }: BottomNavProps) {
  const pathname = usePathname();
  const router = useRouter();

  // 🛒 Pop animasi ikon keranjang saat gambar produk yang terbang (fly-to-cart
  // dari beranda) sampai ke ikon ini.
  const cartPop = useCartPop();

  const [localCartCount, setLocalCartCount] = useState(0);
  const [localUnread, setLocalUnread] = useState(0);
  const [localLoggedIn, setLocalLoggedIn] = useState(false);

  // Baca data sesi/keranjang/notifikasi dari localStorage — untuk halaman yang
  // tidak mengoper prop live (Profil), plus sinkron antar-tab via event storage.
  useEffect(() => {
    const readFromStorage = () => {
      try {
        const session = JSON.parse(localStorage.getItem('user_session') || 'null');
        setLocalLoggedIn(Boolean(session?.email));
        if (session?.email) {
          const saved = localStorage.getItem(`cart_${session.email}`);
          const parsed = saved ? JSON.parse(saved) : [];
          setLocalCartCount(
            Array.isArray(parsed) ? parsed.reduce((s: number, i: any) => s + (i.quantity || 0), 0) : 0
          );
        }
        if (session?.phone) {
          const notifs = JSON.parse(localStorage.getItem(`notifications_${session.phone}`) || '[]');
          setLocalUnread(Array.isArray(notifs) ? notifs.filter((n: any) => !n.read).length : 0);
        }
      } catch {}
    };

    readFromStorage();
    window.addEventListener('storage', readFromStorage);
    window.addEventListener('focus', readFromStorage);
    return () => {
      window.removeEventListener('storage', readFromStorage);
      window.removeEventListener('focus', readFromStorage);
    };
  }, []);

  const totalItems = cartCount ?? localCartCount;
  const unread = unreadCount ?? localUnread;
  const loggedIn = isLoggedIn ?? localLoggedIn;

  // 🎯 Halaman aktif — penentu ikon mana yang berwarna oren.
  const isBerandaActive = pathname === '/';
  const isPesananActive = pathname.startsWith('/orders');
  const isAkunActive = pathname.startsWith('/profile') || pathname.startsWith('/auth');

  const navClass = (active: boolean) =>
    `flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold cursor-pointer transition-colors ${
      active ? 'text-orange-600' : 'text-slate-500 hover:text-orange-600'
    }`;

  // 🛒 Di luar beranda tidak ada drawer keranjang → arahkan ke beranda,
  // beranda akan membuka keranjang otomatis (flag sessionStorage).
  const handleCartClick = () => {
    if (onCartClick) {
      onCartClick();
      return;
    }
    try { sessionStorage.setItem('open_cart_on_load', '1'); } catch {}
    router.push('/');
  };

  return (
    <nav
      style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95 backdrop-blur-md border-t border-slate-200/80 grid grid-cols-4 pt-1.5 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
    >
      <Link href="/" className={navClass(isBerandaActive)}>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
        Beranda
      </Link>

      <Link href="/orders" className={navClass(isPesananActive)}>
        <span className="relative">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>
          {unread > 0 && <span className="absolute -top-1 -right-1.5 w-2 h-2 bg-orange-500 rounded-full ring-2 ring-white"></span>}
        </span>
        Pesanan
      </Link>

      <button onClick={handleCartClick} className={navClass(false)} aria-label="Buka keranjang belanja">
        {/* data-cart-icon = titik pendaratan animasi fly-to-cart dari beranda */}
        <span data-cart-icon className={`relative ${cartPop ? 'animate-cart-pop' : ''}`}>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" /></svg>
          {totalItems > 0 && (
            <span className={`absolute -top-1.5 -right-2 bg-orange-600 text-white text-[9px] font-black min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center ring-2 ring-white ${cartPop ? 'animate-badge-pop' : ''}`}>{totalItems}</span>
          )}
        </span>
        Keranjang
      </button>

      <Link href={loggedIn ? '/profile' : '/auth'} className={navClass(isAkunActive)}>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
        {loggedIn ? 'Akun' : 'Masuk'}
      </Link>
    </nav>
  );
}
