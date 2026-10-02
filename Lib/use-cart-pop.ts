// Lib/use-cart-pop.ts — 🛒 Pop animasi ikon keranjang saat gambar produk yang
// terbang (fly-to-cart) sampai ke ikonnya. Halaman beranda melempar event
// window 'risolpro:cart-fly-arrived' begitu animasi terbang selesai; ikon
// keranjang yang memakai hook ini akan "memantul" + badge-nya berdenyut.
'use client';
import { useEffect, useState } from 'react';

/** Nama event window untuk memberi tahu ikon keranjang bahwa barang sudah tiba. */
export const CART_FLY_ARRIVED_EVENT = 'risolpro:cart-fly-arrived';

export function useCartPop() {
  const [cartPop, setCartPop] = useState(false);

  useEffect(() => {
    const onArrive = () => {
      // Matikan dulu lalu nyalakan lagi lewat dua rAF — supaya animasi CSS
      // bisa di-restart walau event datang saat animasi sebelumnya masih jalan.
      setCartPop(false);
      requestAnimationFrame(() => requestAnimationFrame(() => setCartPop(true)));
    };
    window.addEventListener(CART_FLY_ARRIVED_EVENT, onArrive);
    return () => window.removeEventListener(CART_FLY_ARRIVED_EVENT, onArrive);
  }, []);

  // Matikan sendiri setelah durasi animasi selesai (0.5s + margin).
  useEffect(() => {
    if (!cartPop) return;
    const t = setTimeout(() => setCartPop(false), 600);
    return () => clearTimeout(t);
  }, [cartPop]);

  return cartPop;
}
