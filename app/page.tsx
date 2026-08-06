// app/page.tsx
'use client';
import { useState } from 'react';
import Link from 'next/link';

interface Product {
  id: number;
  name: string;
  price: number;
  priceFormatted: string;
  desc: string;
  badge: string;
  gradient: string;
}

interface CartItem extends Product {
  quantity: number;
}

export default function Home() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  const products: Product[] = [
    { 
      id: 1, 
      name: 'Risol Mayo Spesial', 
      price: 3500, 
      priceFormatted: 'Rp 3.500', 
      desc: 'Isi smoked beef premium, telur rebus lembut, dan saus mayo creamy lumer di mulut.', 
      badge: 'Best Seller 🔥',
      gradient: 'from-amber-500 to-orange-600'
    },
    { 
      id: 2, 
      name: 'Risol Pedas Mercon', 
      price: 3000, 
      priceFormatted: 'Rp 3.000', 
      desc: 'Isi ayam suwir melimpah dengan bumbu cabai rawit super pedas nampol.', 
      badge: 'Pedas Favorit 🌶️',
      gradient: 'from-red-500 to-rose-600'
    },
    { 
      id: 3, 
      name: 'Risol Vegetables', 
      price: 2500, 
      priceFormatted: 'Rp 2.500', 
      desc: 'Isi wortel dan kentang segar pilihan dengan balutan bumbu rempah tradisional.', 
      badge: 'Sehat & Gurih 🌱',
      gradient: 'from-emerald-500 to-teal-600'
    },
  ];

  // Logic Tambah ke Keranjang
  const addToCart = (product: Product) => {
    setCart((prevCart) => {
      const existingItem = prevCart.find((item) => item.id === product.id);
      if (existingItem) {
        return prevCart.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prevCart, { ...product, quantity: 1 }];
    });
    setIsCartOpen(true);
  };

  // Logic Kurang / Hapus Item di Keranjang
  const updateQuantity = (id: number, delta: number) => {
    setCart((prevCart) => {
      return prevCart.map((item) => {
        if (item.id === id) {
          const newQty = item.quantity + delta;
          return newQty > 0 ? { ...item, quantity: newQty } : null;
        }
        return item;
      }).filter(Boolean) as CartItem[];
    });
  };

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalPrice = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans selection:bg-orange-500 selection:text-white">
      
      {/* 🚀 NAVBAR MODERN & STICKY */}
      <nav className="flex justify-between items-center px-6 md:px-12 py-4 bg-white/80 backdrop-blur-md shadow-xs sticky top-0 z-40 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 bg-orange-600 rounded-full animate-pulse"></span>
          <h1 className="text-xl font-black tracking-tight bg-gradient-to-r from-orange-600 to-amber-600 bg-clip-text text-transparent">
            RisolPro $\bullet$ Store
          </h1>
        </div>
        
        <div className="flex items-center gap-3">
          <Link href="/auth" className="text-xs font-semibold px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition">
            Masuk / Daftar
          </Link>
          
          {/* Tombol Keranjang Interaktif */}
          <button 
            onClick={() => setIsCartOpen(true)}
            className="relative flex items-center gap-2 bg-orange-600 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-orange-700 transition shadow-sm shadow-orange-500/20"
          >
            🛒 Keranjang
            {totalItems > 0 && (
              <span className="absolute -top-2 -right-2 bg-amber-400 text-slate-900 text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center border-2 border-white shadow-xs">
                {totalItems}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* 🌟 HERO SECTION DINAMIS */}
      <header className="relative overflow-hidden bg-gradient-to-b from-orange-600 to-amber-600 text-white py-20 px-6 text-center">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"></div>
        <div className="relative max-w-3xl mx-auto">
          <span className="inline-block bg-white/20 backdrop-blur-md text-white text-xs font-bold px-4 py-1.5 rounded-full uppercase tracking-widest mb-4">
            ✨ Sensasi Kuliner Tradisional Modern
          </span>
          <h2 className="text-4xl md:text-5xl font-black tracking-tight mb-4 leading-tight">
            Risol Renyah, Lembut & Lumer di Mulut
          </h2>
          <p className="text-orange-100 text-sm md:text-base leading-relaxed max-w-xl mx-auto mb-8 font-medium">
            Nikmati kelezatan jajanan pasar premium buatan rumah yang diolah higienis setiap hari dengan resep rahasia keluarga.
          </p>
          <a href="#menu" className="inline-block bg-white text-orange-600 font-extrabold px-8 py-3.5 rounded-2xl text-sm shadow-xl hover:bg-orange-50 transition transform hover:-translate-y-0.5">
            Jelajahi Menu Risol 🥟
          </a>
        </div>
      </header>

      {/* 📋 KATALOG MENU SECTION (TIDAK MONOTON & ELEGAN) */}
      <main id="menu" className="max-w-6xl mx-auto px-6 py-16">
        <div className="text-center mb-12">
          <h3 className="text-xs font-bold uppercase tracking-widest text-orange-600 mb-2">Pilihan Vavorit</h3>
          <h2 className="text-3xl font-black text-slate-900">Menu Risol Paling Dicari</h2>
          <p className="text-slate-500 text-xs md:text-sm mt-1">Pilih varian rasa kesukaanmu dan langsung masukkan ke keranjang!</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-20">
          {products.map((p) => (
            <div key={p.id} className="group bg-white rounded-3xl p-6 shadow-xs border border-slate-100 flex flex-col justify-between hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1">
              <div>
                <div className={`h-48 rounded-2xl mb-6 bg-gradient-to-tr ${p.gradient} flex items-center justify-center text-white font-black text-lg shadow-inner relative overflow-hidden group-hover:scale-[1.02] transition duration-300`}>
                  <div className="absolute inset-0 bg-black/10"></div>
                  <span className="relative z-10 drop-shadow-md">🥟 {p.name}</span>
                  <span className="absolute top-3 right-3 bg-white/90 backdrop-blur-xs text-slate-900 text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-xs">
                    {p.badge}
                  </span>
                </div>
                <h4 className="font-extrabold text-lg text-slate-900 mb-2 group-hover:text-orange-600 transition">{p.name}</h4>
                <p className="text-slate-500 text-xs leading-relaxed mb-6">{p.desc}</p>
              </div>
              
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Harga</span>
                  <span className="font-black text-orange-600 text-lg">{p.priceFormatted}</span>
                </div>
                <button 
                  onClick={() => addToCart(p)}
                  className="bg-orange-50 text-orange-600 px-4 py-2.5 rounded-xl text-xs font-extrabold hover:bg-orange-600 hover:text-white transition shadow-xs"
                >
                  + Keranjang
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* 📖 TENTANG KAMI SECTION */}
        <section id="about" className="bg-gradient-to-br from-white to-slate-50 rounded-3xl p-8 md:p-12 border border-slate-100 shadow-sm mb-20">
          <div className="max-w-3xl">
            <span className="text-xs font-bold uppercase tracking-widest text-orange-600 mb-2 block">Cerita Kami</span>
            <h3 className="text-2xl font-black text-slate-900 mb-4">Mengapa Memilih RisolPro?</h3>
            <p className="text-slate-600 text-sm md:text-base leading-relaxed mb-6 font-medium">
              RisolPro berawal dari dedikasi untuk mengangkat kualitas jajanan pasar tradisional agar memiliki standar kebersihan, kerenyahan kulit yang sempurna, serta cita rasa modern yang disukai semua kalangan usia.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 pt-4 border-t border-slate-200/60">
              <div>
                <h5 className="font-extrabold text-slate-900 text-sm">100% Halal</h5>
                <p className="text-slate-500 text-xs">Bahan baku pilihan berkualitas.</p>
              </div>
              <div>
                <h5 className="font-extrabold text-slate-900 text-sm">Selalu Segar</h5>
                <p className="text-slate-500 text-xs">Dimasak dadakan setiap hari.</p>
              </div>
              <div>
                <h5 className="font-extrabold text-slate-900 text-sm">Higienis</h5>
                <p className="text-slate-500 text-xs">Standar produksi steril.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 📞 FOOTER / KONTAK SECTION (TIDAK MONOTON) */}
      <footer className="bg-slate-900 text-white pt-16 pb-12 px-6 border-t border-slate-800">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-10 mb-12">
          <div>
            <h4 className="text-lg font-black tracking-tight text-orange-500 mb-3">RisolPro Store</h4>
            <p className="text-slate-400 text-xs leading-relaxed">
              Solusi jajanan renyah bernutrisi tinggi untuk menemani waktu santai, acara keluarga, dan kumpul bareng teman.
            </p>
          </div>
          <div>
            <h5 className="font-extrabold text-sm mb-3 uppercase tracking-wider text-slate-300">Jam Operasional</h5>
            <p className="text-slate-400 text-xs mb-1">Senin – Sabtu: 08.00 – 17.00 WIB</p>
            <p className="text-slate-400 text-xs">Minggu: Libur / Pre-Order Khusus</p>
          </div>
          <div>
            <h5 className="font-extrabold text-sm mb-3 uppercase tracking-wider text-slate-300">Hubungi Kontak Kami</h5>
            <p className="text-slate-400 text-xs mb-1">📱 WhatsApp: <span className="text-white font-semibold">0812-3456-7890</span></p>
            <p className="text-slate-400 text-xs mb-1">📧 Email: <span className="text-white font-semibold">support@risolpro.com</span></p>
            <p className="text-slate-400 text-xs">📍 Lokasi: Jl. Raya Jajanan Pasar No. 45, Jakarta</p>
          </div>
        </div>
        <div className="max-w-6xl mx-auto pt-8 border-t border-slate-800 text-center text-slate-500 text-xs font-medium">
          &copy; 2026 RisolPro Indonesia. All rights reserved. Built with Next.js & Tailwind CSS.
        </div>
      </footer>

      {/* 🛒 SIDEBAR / DRAWER KERANJANG MODERN */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity" onClick={() => setIsCartOpen(false)}></div>
          
          <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col">
              
              {/* Header Drawer */}
              <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-slate-50">
                <h3 className="font-black text-slate-900 text-base">Keranjang Belanja Kamu 🛒</h3>
                <button onClick={() => setIsCartOpen(false)} className="text-slate-400 hover:text-slate-700 font-bold text-sm">✕</button>
              </div>

              {/* List Item Keranjang */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {cart.length === 0 ? (
                  <div className="text-center py-20 text-slate-400 text-xs font-medium">
                    Keranjang masih kosong. Yuk pilih risol favoritmu!
                  </div>
                ) : (
                  cart.map((item) => (
                    <div key={item.id} className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-100">
                      <div>
                        <h5 className="font-bold text-sm text-slate-900">{item.name}</h5>
                        <p className="text-xs font-extrabold text-orange-600">{item.priceFormatted}</p>
                      </div>
                      <div className="flex items-center gap-3 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
                        <button onClick={() => updateQuantity(item.id, -1)} className="text-slate-500 font-bold hover:text-orange-600">-</button>
                        <span className="text-xs font-black w-4 text-center">{item.quantity}</span>
                        <button onClick={() => updateQuantity(item.id, 1)} className="text-slate-500 font-bold hover:text-orange-600">+</button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Footer Drawer & Checkout Button */}
              {cart.length > 0 && (
                <div className="p-6 border-t border-slate-100 bg-slate-50 space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-500">Total Harga</span>
                    <span className="text-lg font-black text-orange-600">
                      Rp {totalPrice.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <Link 
                    href="/checkout" 
                    className="w-full block text-center bg-orange-600 text-white py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition shadow-lg shadow-orange-500/20"
                  >
                    Lanjutkan ke Checkout Pembayaran →
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}