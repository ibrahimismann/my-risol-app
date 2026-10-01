// components/BottomNavBeranda.tsx — khusus beranda: bungkus BottomNav dengan
// aksi buka-drawer-keranjang milik halaman beranda itu sendiri.
'use client';
import BottomNav from './BottomNav';

export default function BottomNavBeranda({ cartCount, unreadCount, isLoggedIn, onCartClick }: {
  cartCount: number;
  unreadCount: number;
  isLoggedIn: boolean;
  onCartClick: () => void;
}) {
  return (
    <BottomNav
      cartCount={cartCount}
      unreadCount={unreadCount}
      isLoggedIn={isLoggedIn}
      onCartClick={onCartClick}
    />
  );
}
