// app/page.tsx
'use client';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/Lib/supabase';

interface Product {
  id: number;
  name: string;
  price: number;
  priceFormatted: string;
  desc: string;
  badge: string;
  image: string;
  category: string;
}

interface CartItem extends Product {
  quantity: number;
}

export default function Home() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [userSession, setUserSession] = useState<any>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const router = useRouter();

  // Ref untuk container slider menu horizontal
  const sliderRef = useRef<HTMLDivElement>(null);

  // 🔑 Kunci localStorage keranjang dibuat unik per akun (berdasarkan email),
  // supaya keranjang tiap user benar-benar terpisah. Kalau tidak ada sesi
  // login, tidak ada kunci yang valid (memang keranjang hanya untuk user login).
  const getCartKey = (session: any) => (session?.email ? `cart_${session.email}` : null);

  useEffect(() => {
    setIsMounted(true);
    const session = localStorage.getItem("user_session");
    let parsedSession: any = null;
    if (session) {
      parsedSession = JSON.parse(session);
      setUserSession(parsedSession);
    } else {
      setUserSession(null);
    }

    // 🛒 Muat keranjang milik user ini saja, dari kunci khusus akunnya.
    const cartKey = getCartKey(parsedSession);
    if (cartKey) {
      const savedCart = localStorage.getItem(cartKey);
      if (savedCart) {
        try {
          setCart(JSON.parse(savedCart));
        } catch (e) {
          setCart([]);
        }
      } else {
        setCart([]);
      }
    } else {
      setCart([]);
    }

    // 👋 Ucapan selamat datang setelah user berhasil login (flag diset dari halaman /auth)
    const justLoggedInName = localStorage.getItem('just_logged_in');
    if (justLoggedInName) {
      showToast(`Hi RisolFriend!, ${justLoggedInName}! 👋`);
      localStorage.removeItem('just_logged_in');
    }
  }, []);

  const handleLogout = () => {
    // Catatan: keranjang milik user ini SENGAJA TIDAK dihapus, supaya kalau
    // dia login lagi nanti, semua barang yang tadinya sudah dimasukkan tetap ada.
    // Karena kuncinya sudah per-akun (cart_<email>), tidak akan tercampur
    // dengan keranjang akun lain sama sekali.
    localStorage.removeItem("user_session");
    setUserSession(null);
    setShowProfileDropdown(false);
    setIsSidebarOpen(false);
    window.location.reload();
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  // 🧯 Data cadangan — dipakai selama produk dari Supabase masih dimuat / tabel kosong
  const FALLBACK_PRODUCTS: Product[] = [
    { 
      id: 1, 
      name: 'Risol Mayo Spesial', 
      price: 3500, 
      priceFormatted: 'Rp 3.500', 
      desc: 'Isi smoked beef premium, telur rebus lembut, dan saus mayo creamy lumer di mulut dengan balutan tepung panir renyah.', 
      badge: 'Best Seller 🔥',
      image: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=800&q=80',
      category: 'Gurih'
    },
    { 
      id: 2, 
      name: 'Risol Pedas Mercon', 
      price: 3000, 
      priceFormatted: 'Rp 3.000', 
      desc: 'Isi ayam suwir melimpah dengan bumbu cabai rawit super pedas nampol khusus pecinta tantangan rasa.', 
      badge: 'Pedas Favorit',
      image: 'https://images.unsplash.com/photo-1541529086526-db283c563270?auto=format&fit=crop&w=800&q=80',
      category: 'Pedas'
    },
    { 
      id: 3, 
      name: 'Risol Vegetables', 
      price: 2500, 
      priceFormatted: 'Rp 2.500', 
      desc: 'Isi wortel dan kentang segar pilihan dengan balutan bumbu rempah tradisional yang kaya gizi dan serat.', 
      badge: 'Sehat & Gurih',
      image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80',
      category: 'Sehat'
    },
    { 
      id: 4, 
      name: 'Risol Keju Mozzarella', 
      price: 4000, 
      priceFormatted: 'Rp 4.000', 
      desc: 'Lelehan keju mozzarella super stretchy di dalam balutan kulit risol garing yang gurih bikin ketagihan.', 
      badge: 'Cheesy',
      image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
      category: 'Gurih'
    },
    { 
      id: 5, 
      name: 'Risol Ragout Ayam', 
      price: 3000, 
      priceFormatted: 'Rp 3.000', 
      desc: 'Klasik otentik dengan isian ragout ayam cincang lembut, wortel, dan susu creamy beraroma pala.', 
      badge: 'Classic',
      image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=800&q=80',
      category: 'Gurih'
    },
    { 
      id: 6, 
      name: 'Risol Sosis Blackpepper', 
      price: 3500, 
      priceFormatted: 'Rp 3.500', 
      desc: 'Potongan sosis sapi premium dipadu saus lada hitam (blackpepper) pekat yang hangat di tenggorokan.', 
      badge: 'New',
      image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=800&q=80',
      category: 'Pedas'
    },
    { 
      id: 7, 
      name: 'Risol Cokelat Lumer (Risco)', 
      price: 2500, 
      priceFormatted: 'Rp 2.500', 
      desc: 'Camilan manis berisi selai cokelat belgian tebal yang langsung meleleh lumer ketika digigit hangat.', 
      badge: 'Sweet',
      image: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?auto=format&fit=crop&w=800&q=80',
      category: 'Manis'
    },
    { 
      id: 8, 
      name: 'Risol Abon Sapi Pedas Manis', 
      price: 3000, 
      priceFormatted: 'Rp 3.000', 
      desc: 'Paduan abon sapi pilihan dengan sentuhan rasa gurih, manis, dan sedikit pedas yang pas di lidah.', 
      badge: 'Favorit',
      image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80',
      category: 'Gurih'
    },
    { 
      id: 9, 
      name: 'Risol Tuna Mayo Spicy', 
      price: 4000, 
      priceFormatted: 'Rp 4.000', 
      desc: 'Daging ikan tuna suwir berkualitas tinggi dicampur saus mayo pedas gurih ala western.', 
      badge: 'Premium',
      image: 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=800&q=80',
      category: 'Pedas'
    },
    { 
      id: 10, 
      name: 'Risol Jamur Creamy', 
      price: 3500, 
      priceFormatted: 'Rp 3.500', 
      desc: 'Tumisan jamur champignon segar dengan saus krim jamur gurih kaya rasa khusus vegetarian.', 
      badge: 'Healthy',
      image: 'https://images.unsplash.com/photo-1543339308-43e59d6b73a6?auto=format&fit=crop&w=800&q=80',
      category: 'Sehat'
    },
  ];


  const [products, setProducts] = useState<Product[]>(FALLBACK_PRODUCTS);
  const [productsLoading, setProductsLoading] = useState(true);

  const fetchProducts = async () => {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('id', { ascending: true });

    if (!error && data && data.length > 0) {
      // 👁️ Hanya tampilkan produk yang aktif (is_active tidak di-set ke false).
      // Ini membuat tombol "Sembunyikan dari beranda" di Dashboard Admin benar-benar
      // berfungsi — produk yang disembunyikan admin tidak akan muncul di sini.
      const mapped: Product[] = data
        .filter((row: any) => row.is_active !== false)
        .map((row: any) => ({
          id: row.id,
          name: row.name,
          price: row.price,
          priceFormatted: `Rp ${Number(row.price).toLocaleString('id-ID')}`,
          desc: row.description || '',
          badge: row.badge || '',
          image: row.image || '',
          category: row.category || 'Gurih',
        }));
      setProducts(mapped);
    }

    setProductsLoading(false);
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const filteredProducts = selectedCategory === 'Semua' 
    ? products 
    : products.filter(p => p.category === selectedCategory);

  const scrollSlider = (direction: 'left' | 'right') => {
    if (sliderRef.current) {
      const { scrollLeft, clientWidth } = sliderRef.current;
      const scrollAmount = clientWidth * 0.75;
      sliderRef.current.scrollTo({
        left: direction === 'left' ? scrollLeft - scrollAmount : scrollLeft + scrollAmount,
        behavior: 'smooth'
      });
    }
  };

  const addToCart = (product: Product) => {
    if (!userSession) {
      showToast('Silakan masuk atau daftar dulu untuk mulai berbelanja 🔒');
      setTimeout(() => {
        router.push('/auth');
      }, 900);
      return;
    }

    setCart((prevCart) => {
      const existingItem = prevCart.find((item) => item.id === product.id);
      let updatedCart;
      if (existingItem) {
        updatedCart = prevCart.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      } else {
        updatedCart = [...prevCart, { ...product, quantity: 1 }];
      }
      const cartKey = getCartKey(userSession);
      if (cartKey) localStorage.setItem(cartKey, JSON.stringify(updatedCart));
      return updatedCart;
    });

    showToast(`Yey! ${product.name} berhasil masuk keranjang! 🛒`);
  };

  const updateQuantity = (id: number, delta: number) => {
    setCart((prevCart) => {
      const updatedCart = prevCart.map((item) => {
        if (item.id === id) {
          const newQty = item.quantity + delta;
          return newQty > 0 ? { ...item, quantity: newQty } : null;
        }
        return item;
      }).filter(Boolean) as CartItem[];

      const cartKey = getCartKey(userSession);
      if (cartKey) localStorage.setItem(cartKey, JSON.stringify(updatedCart));
      return updatedCart;
    });
  };

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalPrice = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const goToCheckout = () => {
    try {
      const cartKey = getCartKey(userSession);
      if (cartKey) localStorage.setItem(cartKey, JSON.stringify(cart));
    } catch (e) {}
    router.push('/checkout');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans selection:bg-orange-500 selection:text-white relative overflow-x-hidden">
      
      {/* 🍞 TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-50 bg-slate-900 text-white pl-4 pr-5 py-3 rounded-2xl shadow-2xl text-xs font-black flex items-center gap-3 border border-white/10 ring-2 ring-orange-500/30 animate-bounce">
          <span className="w-6 h-6 rounded-full bg-orange-500 flex items-center justify-center text-[11px] shrink-0">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 🚀 NAVBAR MODERN */}
      <nav className="flex justify-between items-center px-6 md:px-12 py-3.5 bg-white/95 backdrop-blur-md sticky top-0 z-40 border-b border-slate-200/60 shadow-xs">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setIsSidebarOpen(true)}
            className="w-9 h-9 bg-slate-100 hover:bg-orange-50 hover:text-orange-600 text-slate-700 rounded-xl flex items-center justify-center transition cursor-pointer border border-slate-200 shadow-2xs"
          >
            <span className="text-base font-black">☰</span>
          </button>

          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center text-white font-black shadow-md shadow-orange-500/20">
            RP
          </div>
          <div>
            <h1 className="text-sm md:text-base font-black tracking-tight text-slate-900 leading-none">
              RisolPro <span className="text-orange-600 font-extrabold">&bull; Store</span>
            </h1>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Premium Snacks</span>
          </div>
        </div>
        
        <div className="hidden lg:flex items-center gap-8 text-xs font-bold text-slate-600">
          <a href="#menu" className="relative py-1 hover:text-orange-600 transition-colors after:content-[''] after:absolute after:left-0 after:-bottom-0.5 after:h-0.5 after:w-0 after:bg-orange-600 after:rounded-full hover:after:w-full after:transition-all after:duration-300">Katalog Menu</a>
          <a href="#features" className="relative py-1 hover:text-orange-600 transition-colors after:content-[''] after:absolute after:left-0 after:-bottom-0.5 after:h-0.5 after:w-0 after:bg-orange-600 after:rounded-full hover:after:w-full after:transition-all after:duration-300">Keunggulan</a>
          <a href="#about" className="relative py-1 hover:text-orange-600 transition-colors after:content-[''] after:absolute after:left-0 after:-bottom-0.5 after:h-0.5 after:w-0 after:bg-orange-600 after:rounded-full hover:after:w-full after:transition-all after:duration-300">Tentang Kami</a>
          <a href="#testimonials" className="relative py-1 hover:text-orange-600 transition-colors after:content-[''] after:absolute after:left-0 after:-bottom-0.5 after:h-0.5 after:w-0 after:bg-orange-600 after:rounded-full hover:after:w-full after:transition-all after:duration-300">Ulasan</a>
        </div>

        <div className="flex items-center gap-3">
          {isMounted && (
            userSession ? (
              <div className="relative">
                <button 
                  onClick={() => setShowProfileDropdown(!showProfileDropdown)}
                  className="flex items-center gap-2 bg-slate-100/80 hover:bg-slate-200/80 border border-slate-200 px-3 py-1.5 rounded-xl transition cursor-pointer"
                >
                  <div className="w-6 h-6 bg-orange-600 text-white rounded-lg flex items-center justify-center font-black text-[10px] uppercase">
                    {userSession.name ? userSession.name.charAt(0) : 'U'}
                  </div>
                  <span className="text-xs font-bold text-slate-800 max-w-[80px] md:max-w-[110px] truncate">
                    {userSession.name || 'Profil'}
                  </span>
                  <span className="text-[10px] text-slate-400">▼</span>
                </button>

                {showProfileDropdown && (
                  <div className="absolute right-0 mt-3 w-72 bg-white rounded-3xl shadow-2xl border border-slate-100 p-5 z-50">
                    <div className="border-b border-slate-100 pb-3 mb-3">
                      <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Akun Masuk</p>
                      <p className="text-sm font-black text-slate-900 mt-0.5">{userSession.name}</p>
                      <p className="text-xs text-slate-500 font-medium truncate">{userSession.email}</p>
                    </div>

                    <div className="space-y-2.5 mb-4 text-xs">
                      <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <span className="block text-[9px] font-extrabold uppercase tracking-widest text-slate-400">No. WhatsApp</span>
                        <span className="font-bold text-slate-700">{userSession.phone || '-'}</span>
                      </div>
                      <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <span className="block text-[9px] font-extrabold uppercase tracking-widest text-slate-400">Alamat Pengiriman</span>
                        <span className="font-bold text-slate-700 leading-snug">{userSession.address || '-'}</span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Link 
                        href="/profile"
                        onClick={() => setShowProfileDropdown(false)}
                        className="block text-center w-full py-2.5 bg-orange-50 text-orange-600 rounded-xl font-black text-xs uppercase tracking-wider hover:bg-orange-100 transition border border-orange-100"
                      >
                        Edit Profil Lengkap
                      </Link>
                      <button 
                        onClick={handleLogout}
                        className="w-full py-2.5 bg-red-50 text-red-600 rounded-xl font-black text-xs uppercase tracking-wider hover:bg-red-100 transition border border-red-100 cursor-pointer"
                      >
                        Keluar (Logout)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/auth" className="text-xs font-bold px-4 py-2 rounded-xl bg-orange-600 text-white hover:bg-orange-700 transition shadow-sm">
                Masuk / Daftar
              </Link>
            )
          )}
          
          <button 
            onClick={() => setIsCartOpen(true)}
            className="relative flex items-center gap-1.5 bg-slate-900 text-white px-3.5 py-2 rounded-xl text-xs font-bold hover:bg-slate-800 transition shadow-xs cursor-pointer"
          >
            🛒 <span className="hidden sm:inline">Keranjang</span>
            {totalItems > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-orange-600 text-white text-[10px] font-black w-4.5 h-4.5 rounded-full flex items-center justify-center border-2 border-white shadow-2xs">
                {totalItems}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* 📁 SIDEBAR DRAWER KIRI */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity" onClick={() => setIsSidebarOpen(false)}></div>
          
          <div className="absolute inset-y-0 left-0 max-w-full flex pr-10">
            <div className="w-screen max-w-xs bg-white shadow-2xl flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center text-white font-black text-xs shadow-sm shadow-orange-500/30">
                      RP
                    </div>
                    <span className="font-black text-slate-900 text-sm">Menu Navigasi</span>
                  </div>
                  <button onClick={() => setIsSidebarOpen(false)} className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 font-bold text-sm cursor-pointer transition">✕</button>
                </div>

                <div className="p-6 space-y-1.5 text-xs font-bold text-slate-700">
                  <a href="#menu" onClick={() => setIsSidebarOpen(false)} className="group flex items-center justify-between p-3.5 rounded-2xl hover:bg-orange-50 hover:text-orange-600 transition-colors border border-transparent hover:border-orange-100">
                    <span>Katalog Menu Risol (10 Varian)</span>
                    <span className="text-slate-300 group-hover:text-orange-400 transition-colors">&rarr;</span>
                  </a>
                  <a href="#features" onClick={() => setIsSidebarOpen(false)} className="group flex items-center justify-between p-3.5 rounded-2xl hover:bg-orange-50 hover:text-orange-600 transition-colors border border-transparent hover:border-orange-100">
                    <span>Keunggulan Produk</span>
                    <span className="text-slate-300 group-hover:text-orange-400 transition-colors">&rarr;</span>
                  </a>
                  <a href="#about" onClick={() => setIsSidebarOpen(false)} className="group flex items-center justify-between p-3.5 rounded-2xl hover:bg-orange-50 hover:text-orange-600 transition-colors border border-transparent hover:border-orange-100">
                    <span>Tentang Kami & Visi</span>
                    <span className="text-slate-300 group-hover:text-orange-400 transition-colors">&rarr;</span>
                  </a>
                  <a href="#testimonials" onClick={() => setIsSidebarOpen(false)} className="group flex items-center justify-between p-3.5 rounded-2xl hover:bg-orange-50 hover:text-orange-600 transition-colors border border-transparent hover:border-orange-100">
                    <span>Ulasan & Testimoni</span>
                    <span className="text-slate-300 group-hover:text-orange-400 transition-colors">&rarr;</span>
                  </a>
                </div>
              </div>

              <div className="p-6 border-t border-slate-100 bg-slate-50 space-y-3">
                {isMounted && userSession ? (
                  <div>
                    <div className="bg-white p-3 rounded-2xl border border-slate-200 mb-3 shadow-2xs">
                      <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400">Masuk Sebagai</p>
                      <p className="font-black text-slate-900 text-xs truncate mt-0.5">{userSession.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{userSession.email}</p>
                    </div>
                    <button onClick={handleLogout} className="w-full py-2.5 bg-red-50 text-red-600 rounded-xl font-black text-xs uppercase tracking-wider hover:bg-red-100 transition border border-red-100 cursor-pointer">
                      Keluar (Logout)
                    </button>
                  </div>
                ) : (
                  <Link href="/auth" onClick={() => setIsSidebarOpen(false)} className="block text-center w-full py-3 bg-orange-600 text-white rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition shadow-md shadow-orange-500/20">
                    Masuk / Daftar Akun
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🎉 BANNER MARQUEE */}
      <div className="relative bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 text-slate-900 py-2.5 overflow-hidden whitespace-nowrap shadow-inner flex items-center border-b border-orange-500/20">
        <div className="inline-block animate-marquee font-black text-xs md:text-sm tracking-wide">
          <span> Risol of The Day: Mood lagi kurang bagus? Tenangkan dengan keju lumer Risol Mayo Spesial!</span>
          <span className="mx-16">🔥 Promo Spesial Hari Ini: Beli 3 Pcs Gratis 1 Teh Manis Hangat!</span>
          <span className="mx-16"> Layanan Pesan Antar Cepat & Digoreng Dadakan Setiap Hari!</span>
        </div>
        <div className="inline-block animate-marquee2 font-black text-xs md:text-sm tracking-wide absolute">
          <span>Risol of The Day: Mood lagi kurang bagus? Tenangkan dengan keju lumer Risol Mayo Spesial!</span>
          <span className="mx-16">🔥 Promo Spesial Hari Ini: Beli 3 Pcs Gratis 1 Teh Manis Hangat! </span>
          <span className="mx-16">Layanan Pesan Antar Cepat & Digoreng Dadakan Setiap Hari!</span>
        </div>
      </div>

      {/* 🌟 HERO SECTION */}
      <header className="relative overflow-hidden bg-gradient-to-br from-orange-600 via-orange-500 to-amber-600 text-white py-24 px-6 text-center">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:20px_20px]"></div>
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-white/10 blur-3xl"></div>
        <div className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-amber-300/20 blur-3xl"></div>

        <div className="relative max-w-4xl mx-auto">
          <span className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-md text-white text-xs font-extrabold px-4 py-2 rounded-full uppercase tracking-wider mb-6 border border-white/20 shadow-inner">
             10+ Varian Kuliner Tradisional Modern Kelas Premium
          </span>
          <h2 className="text-4xl md:text-6xl font-black tracking-tight mb-6 leading-[1.15]">
            Risol Renyah, Lembut & <span className="text-amber-200">Lumer di Setiap Gigitan</span>
          </h2>
          <p className="text-orange-100 text-sm md:text-base leading-relaxed max-w-2xl mx-auto mb-10 font-medium">
            Jelajahi 10 pilihan varian rasa terbaik buatan rumah yang diolah secara higienis setiap hari.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4 mb-12">
            <a href="#menu" className="group relative inline-flex items-center justify-center gap-2 bg-white text-orange-600 font-black px-8 py-4 rounded-2xl text-xs uppercase tracking-wider shadow-xl hover:shadow-2xl hover:bg-orange-50 transition-all duration-300 transform hover:-translate-y-0.5 overflow-hidden">
              <span className="relative z-10">Geser Katalog Menu</span>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="relative z-10 w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
          </div>

          {/* Strip Kepercayaan — memakai data yang sama dengan bagian statistik di bawah */}
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-white/90">
            <div className="flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0">
                <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
              </svg>
              <span className="text-xs font-bold">4.9/5 dari 500+ Ulasan</span>
            </div>
            <div className="w-px h-4 bg-white/25 hidden sm:block"></div>
            <div className="flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0">
                <path d="M12 22s8-4.5 8-11.8A8 8 0 0012 2a8 8 0 00-8 8.2C4 17.5 12 22 12 22z" />
                <path d="M9.5 12l1.8 1.8L15 10" />
              </svg>
              <span className="text-xs font-bold">100% Higienis Tanpa Pengawet</span>
            </div>
            <div className="w-px h-4 bg-white/25 hidden sm:block"></div>
            <div className="flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0">
                <path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12L13 2z" />
              </svg>
              <span className="text-xs font-bold">Respon Cepat via WhatsApp</span>
            </div>
          </div>
        </div>
      </header>

      {/* 📋 KATALOG MENU SECTION (HORIZONTAL SCROLLER / KE SAMPING) */}
      <main id="menu" className="max-w-7xl mx-auto px-6 py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-widest text-orange-600 mb-2 block">10 Varian Pilihan</span>
            <h2 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">Katalog Menu Geser Kesamping</h2>
            <p className="text-slate-500 text-sm mt-2 font-medium">Geser slider ke samping untuk melihat seluruh varian rasa kami.</p>
          </div>

          {/* Tombol Panah Geser Kiri / Kanan */}
          <div className="flex items-center gap-2.5 mt-6 md:mt-0 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
            <button 
              onClick={() => scrollSlider('left')}
              className="group w-10 h-10 bg-slate-50 hover:bg-gradient-to-tr hover:from-orange-600 hover:to-amber-500 text-slate-600 hover:text-white rounded-xl flex items-center justify-center transition-all duration-300 shadow-2xs hover:shadow-md hover:shadow-orange-500/25 active:scale-90 cursor-pointer"
              title="Geser Kiri"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5 transition-transform duration-300 group-hover:-translate-x-0.5">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <div className="w-px h-6 bg-slate-200"></div>
            <button 
              onClick={() => scrollSlider('right')}
              className="group w-10 h-10 bg-slate-50 hover:bg-gradient-to-tr hover:from-orange-600 hover:to-amber-500 text-slate-600 hover:text-white rounded-xl flex items-center justify-center transition-all duration-300 shadow-2xs hover:shadow-md hover:shadow-orange-500/25 active:scale-90 cursor-pointer"
              title="Geser Kanan"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5 transition-transform duration-300 group-hover:translate-x-0.5">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>

        {/* 🔍 FILTER KATEGORI */}
        <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-2 scrollbar-none">
          {['Semua', 'Gurih', 'Pedas', 'Sehat', 'Manis'].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-5 py-2.5 rounded-2xl text-xs font-black transition cursor-pointer whitespace-nowrap shadow-xs ${
                selectedCategory === cat 
                  ? 'bg-orange-600 text-white shadow-md shadow-orange-500/20' 
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {cat === 'Semua' ? 'Semua (10)' : cat === 'Gurih' ? 'Gurih' : cat === 'Pedas' ? ' Pedas' : cat === 'Sehat' ? ' Sehat' : ' Manis'}
            </button>
          ))}
        </div>

        {/* 🔒 Notifikasi wajib login sebelum berbelanja */}
        {isMounted && !userSession && (
          <div className="flex items-center justify-between gap-4 bg-amber-50 border border-amber-100 rounded-2xl px-5 py-3.5 mb-8 flex-wrap">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                  <rect x="3" y="11" width="18" height="10" rx="2" />
                  <path d="M7 11V7a5 5 0 0110 0v4" />
                </svg>
              </span>
              <p className="text-xs font-bold text-amber-800">Masuk atau daftar dulu untuk bisa menambahkan risol ke keranjang.</p>
            </div>
            <Link href="/auth" className="text-xs font-black text-white bg-amber-600 hover:bg-amber-700 px-4 py-2 rounded-xl transition shrink-0">
              Masuk / Daftar &rarr;
            </Link>
          </div>
        )}

        {/* ↔️ HORIZONTAL SLIDER CONTAINER */}
        <div 
          ref={sliderRef}
          className="flex gap-6 overflow-x-auto pb-8 pt-2 scrollbar-none snap-x snap-mandatory scroll-smooth"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {filteredProducts.map((p) => (
            <div 
              key={p.id} 
              className="min-w-[280px] sm:min-w-[320px] max-w-[320px] snap-start group bg-white rounded-3xl overflow-hidden shadow-sm border border-slate-100 flex flex-col justify-between hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-1.5 shrink-0"
            >
              <div>
                <div className="h-52 w-full relative overflow-hidden bg-slate-100">
                  <img 
                    src={p.image} 
                    alt={p.name} 
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500" 
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent"></div>
                  <span className="absolute top-4 right-4 bg-white/90 backdrop-blur-xs text-slate-900 text-[10px] font-extrabold px-3 py-1.5 rounded-full shadow-xs">
                    {p.badge}
                  </span>
                  <div className="absolute bottom-4 left-5 text-white font-black text-base drop-shadow-sm pr-4 truncate">
                    {p.name}
                  </div>
                </div>
                
                <div className="p-6">
                  <p className="text-slate-500 text-xs leading-relaxed mb-6 font-medium line-clamp-3">{p.desc}</p>
                </div>
              </div>
              
              <div className="px-6 pb-6 pt-0 flex items-center justify-between border-t border-slate-100/80 mt-auto">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Harga Satuan</span>
                  <span className="font-black text-orange-600 text-base">{p.priceFormatted}</span>
                </div>
                <button 
                  onClick={() => addToCart(p)}
                  className="bg-orange-50 text-orange-600 px-4 py-2.5 rounded-2xl text-xs font-extrabold hover:bg-orange-600 hover:text-white transition shadow-xs cursor-pointer"
                >
                  + Keranjang
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* 🌟 SECTION FITUR & KEUNGGULAN */}
        <section id="features" className="my-28">
          <div className="text-center mb-14 max-w-2xl mx-auto">
            <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-orange-600 bg-orange-50 border border-orange-100 px-4 py-1.5 rounded-full mb-3 shadow-2xs">
              Standar Kualitas Premium
            </span>
            <h3 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">Mengapa RisolPro Selalu Jadi Pilihan Utama?</h3>
            <p className="text-slate-500 text-sm mt-4 font-medium leading-relaxed">
              Dari dapur ke tangan Anda, setiap tahap produksi kami jaga ketat agar risol yang sampai selalu renyah, higienis, dan layak jadi andalan harian.
            </p>
          </div>

          {/* Strip Statistik */}
          <div className="relative bg-slate-900 rounded-3xl mb-14 overflow-hidden shadow-xl shadow-slate-900/10">
            <div className="absolute inset-0 opacity-[0.07] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:18px_18px]"></div>
            <div className="absolute -left-10 -top-10 w-56 h-56 rounded-full bg-orange-600/20 blur-3xl"></div>
            <div className="absolute -right-10 -bottom-10 w-56 h-56 rounded-full bg-amber-500/20 blur-3xl"></div>

            <div className="relative grid grid-cols-2 md:grid-cols-4 divide-y divide-white/10 md:divide-y-0 md:divide-x">
              <div className="flex items-center gap-3 px-6 py-6 md:py-8">
                <div className="w-10 h-10 shrink-0 rounded-xl bg-white/10 text-orange-400 flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                    <path d="M4 19V5a2 2 0 012-2h9l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2z" />
                    <path d="M14 3v5h5" />
                  </svg>
                </div>
                <div>
                  <p className="text-xl md:text-2xl font-black text-white leading-none">10+</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1.5">Varian Rasa</p>
                </div>
              </div>

              <div className="flex items-center gap-3 px-6 py-6 md:py-8">
                <div className="w-10 h-10 shrink-0 rounded-xl bg-white/10 text-amber-400 flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                    <path d="M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2" />
                    <circle cx="10" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
                  </svg>
                </div>
                <div>
                  <p className="text-xl md:text-2xl font-black text-white leading-none">500+</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1.5">Pelanggan Puas</p>
                </div>
              </div>

              <div className="flex items-center gap-3 px-6 py-6 md:py-8">
                <div className="w-10 h-10 shrink-0 rounded-xl bg-white/10 text-emerald-400 flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                    <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
                  </svg>
                </div>
                <div>
                  <p className="text-xl md:text-2xl font-black text-white leading-none">4.9<span className="text-sm text-slate-400">/5</span></p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1.5">Rating Ulasan</p>
                </div>
              </div>

              <div className="flex items-center gap-3 px-6 py-6 md:py-8">
                <div className="w-10 h-10 shrink-0 rounded-xl bg-white/10 text-rose-400 flex items-center justify-center">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                    <path d="M12 22s8-4.5 8-11.8A8 8 0 0012 2a8 8 0 00-8 8.2C4 17.5 12 22 12 22z" />
                    <path d="M9.5 12l1.8 1.8L15 10" />
                  </svg>
                </div>
                <div>
                  <p className="text-xl md:text-2xl font-black text-white leading-none">100%</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1.5">Tanpa Pengawet</p>
                </div>
              </div>
            </div>
          </div>

          {/* Grid Bento */}
          <div className="grid grid-cols-1 lg:grid-cols-6 gap-5 lg:auto-rows-[1fr]">
            
            {/* Kartu 1: Kulit Super Renyah (4 Kolom) */}
            <div className="lg:col-span-4 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-8 md:p-10 border border-slate-200/60 bg-white">
              <div className="absolute inset-0 z-0">
                {/* PASTE URL GAMBAR KARTU 1 DI SINI */}
                <img 
                  src="https://i.pinimg.com/736x/97/a4/3a/97a43abf7dd29b26a29a01953cb2dcb7.jpg" 
                  alt="Kulit Super Renyah" 
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-700 opacity-85"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white/65 via-white/45 to-transparent"></div>
              </div>

              <div className="relative z-10">
                <div className="flex justify-between items-start mb-8">
                  <div className="w-12 h-12 rounded-2xl bg-orange-500 text-white flex items-center justify-center shadow-lg shadow-orange-500/30">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  </div>
                  <span className="text-xs font-black text-white bg-orange-600 px-3 py-1 rounded-full shadow-md">01</span>
                </div>
                <h4 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight mb-3 drop-shadow-[0_2px_10px_rgba(255,255,255,0.9)]">Kulit Super Renyah</h4>
                <p className="text-slate-800 text-sm md:text-base font-bold leading-relaxed max-w-xl drop-shadow-[0_1px_6px_rgba(255,255,255,0.9)]">
                  Diracik dengan formula adonan rahasia agar luarnya renyah tahan lama dan lembut di dalam.
                </p>
              </div>
            </div>

            {/* Kartu 3: Higienis & Tanpa Pengawet (2 Kolom - Tinggi Menyesuaikan) */}
            <div className="lg:col-span-2 lg:row-span-2 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-8 md:p-10 border border-slate-800 text-white bg-slate-950">
              <div className="absolute inset-0 z-0">
                <img 
                  src="https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=800&q=80" 
                  alt="Higienis & Tanpa Pengawet" 
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-700 opacity-85"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent"></div>
              </div>

              <div className="relative z-10">
                <div className="flex justify-between items-start mb-8">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/30 border border-emerald-400 text-emerald-300 flex items-center justify-center shadow-lg">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
                      <path d="M12 22s8-4.5 8-11.8A8 8 0 0012 2a8 8 0 00-8 8.2C4 17.5 12 22 12 22z" />
                      <path d="M9.5 12l1.8 1.8L15 10" />
                    </svg>
                  </div>
                  <span className="text-xs font-black text-white bg-emerald-600 px-3 py-1 rounded-full border border-emerald-400 shadow-md">03</span>
                </div>
                <h4 className="text-2xl md:text-3xl font-black text-white tracking-tight mb-3 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">Higienis & Tanpa Pengawet</h4>
                <p className="text-slate-100 text-sm font-bold leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                  Diproduksi di dapur higienis berstandar tinggi dan 100% aman tanpa bahan pengawet kimia.
                </p>
              </div>

              <div className="relative z-10 mt-12 pt-6 border-t border-white/20 flex items-center gap-3">
                <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse"></div>
                <span className="text-xs font-bold text-white tracking-wider uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">Sertifikasi Dapur Halal & Sehat</span>
              </div>
            </div>

            {/* Kartu 2: Isian Melimpah Premium (3 Kolom) */}
            <div className="lg:col-span-2 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-8 border border-slate-200/60 bg-white">
              <div className="absolute inset-0 z-0">
                {/* PASTE URL GAMBAR KARTU 2 DI SINI */}
                <img 
                  src="https://i.pinimg.com/736x/52/fe/31/52fe3153c42dda279458f33f43e19ba8.jpg" 
                  alt="Isian Melimpah Premium" 
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-700 opacity-85"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white/65 via-white/45 to-transparent"></div>
              </div>

              <div className="relative z-10">
                <div className="flex justify-between items-start mb-6">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-md shadow-amber-500/30">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                  </div>
                  <span className="text-xs font-black text-white bg-amber-600 px-3 py-1 rounded-full shadow-md">02</span>
                </div>
                <h4 className="text-xl font-black text-slate-900 tracking-tight mb-2 drop-shadow-[0_2px_8px_rgba(255,255,255,0.9)]">Isian Melimpah Premium</h4>
                <p className="text-slate-800 text-xs md:text-sm font-bold leading-relaxed drop-shadow-[0_1px_5px_rgba(255,255,255,0.9)]">
                  Setiap gigitan dijamin penuh dengan daging pilihan berkualitas, keju lumer, dan rempah lezat.
                </p>
              </div>
            </div>

            {/* Kartu 4: Digoreng Fresh Setiap Hari (2 Kolom) */}
            <div className="lg:col-span-2 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-8 border border-slate-200/60 bg-white">
              <div className="absolute inset-0 z-0">
                <img 
                  src="https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80" 
                  alt="Digoreng Fresh Setiap Hari" 
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-700 opacity-80"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white/60 via-white/40 to-transparent"></div>
              </div>

              <div className="relative z-10">
                <div className="flex justify-between items-start mb-6">
                  <div className="w-10 h-10 rounded-2xl bg-rose-500 text-white flex items-center justify-center shadow-md shadow-rose-500/30">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M8.5 14.5A2.5 2.5 0 0011 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 11-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 002.5 2.5z" />
                    </svg>
                  </div>
                  <span className="text-xs font-black text-white bg-rose-600 px-3 py-1 rounded-full shadow-md">04</span>
                </div>
                <h4 className="text-xl font-black text-slate-900 tracking-tight mb-2 drop-shadow-[0_2px_8px_rgba(255,255,255,0.9)]">Digoreng Fresh Setiap Hari</h4>
                <p className="text-slate-800 text-xs md:text-sm font-bold leading-relaxed drop-shadow-[0_1px_5px_rgba(255,255,255,0.9)]">
                  Tidak ada stok menginap, setiap risol digoreng dadakan begitu pesanan Anda masuk agar renyahnya maksimal.
                </p>
              </div>
            </div>

            {/* Kartu 5: Harga Bersahabat (3 Kolom) */}
            <div className="lg:col-span-3 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-8 border border-slate-200/60 bg-white">
              <div className="absolute inset-0 z-0">
                <img 
                  src="https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=800&q=80" 
                  alt="Harga Bersahabat" 
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-700 opacity-80"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white/60 via-white/40 to-transparent"></div>
              </div>

              <div className="relative z-10">
                <div className="flex justify-between items-start mb-6">
                  <div className="w-10 h-10 rounded-2xl bg-blue-500 text-white flex items-center justify-center shadow-md shadow-blue-500/30">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <rect x="2" y="5" width="20" height="14" rx="2" />
                      <line x1="2" y1="10" x2="22" y2="10" />
                    </svg>
                  </div>
                  <span className="text-xs font-black text-white bg-blue-600 px-3 py-1 rounded-full shadow-md">05</span>
                </div>
                <h4 className="text-xl font-black text-slate-900 tracking-tight mb-2 drop-shadow-[0_2px_8px_rgba(255,255,255,0.9)]">Harga Bersahabat</h4>
                <p className="text-slate-800 text-xs md:text-sm font-bold leading-relaxed drop-shadow-[0_1px_5px_rgba(255,255,255,0.9)]">
                  Kualitas premium dengan harga mulai Rp 2.500 saja, cocok jadi camilan harian tanpa bikin kantong bolong.
                </p>
              </div>
            </div>

            {/* Kartu 6: Respon Cepat via WhatsApp (3 Kolom) */}
            <div className="lg:col-span-3 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-8 border border-slate-200/60 bg-white">
              <div className="absolute inset-0 z-0">
                <img 
                  src="https://images.unsplash.com/photo-1611746872915-64382b5c76da?auto=format&fit=crop&w=800&q=80" 
                  alt="Respon Cepat via WhatsApp" 
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-700 opacity-80"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white/60 via-white/40 to-transparent"></div>
              </div>

              <div className="relative z-10">
                <div className="flex justify-between items-start mb-6">
                  <div className="w-10 h-10 rounded-2xl bg-violet-500 text-white flex items-center justify-center shadow-md shadow-violet-500/30">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                    </svg>
                  </div>
                  <span className="text-xs font-black text-white bg-violet-600 px-3 py-1 rounded-full shadow-md">06</span>
                </div>
                <h4 className="text-xl font-black text-slate-900 tracking-tight mb-2 drop-shadow-[0_2px_8px_rgba(255,255,255,0.9)]">Respon Cepat via WhatsApp</h4>
                <p className="text-slate-800 text-xs md:text-sm font-bold leading-relaxed drop-shadow-[0_1px_5px_rgba(255,255,255,0.9)]">
                  Pesanan langsung diproses tim kami begitu chat masuk, tanpa perlu menunggu lama untuk konfirmasi.
                </p>
              </div>
            </div>

          </div>
        </section>

        {/* 📖 TENTANG KAMI SECTION */}
        <section id="about" className="bg-white rounded-3xl border border-slate-100 shadow-sm mb-28 overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-5">
            <div className="lg:col-span-3 p-8 md:p-16 space-y-6">
              <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-orange-600 bg-orange-50 px-4 py-1.5 rounded-full">
                Tentang Kami & Visi
              </span>
              <h3 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight leading-snug">
                Menaikkan Kelas Jajanan <span className="text-orange-600">Pasar Tradisional</span> Indonesia
              </h3>
              <p className="text-slate-600 text-sm md:text-base leading-relaxed font-medium">
                RisolPro berawal dari dedikasi mendalam untuk mengangkat kualitas kuliner jajanan tradisional agar memiliki standar penyajian modern, kebersihan terjamin, serta cita rasa luar biasa.
              </p>
              <p className="text-slate-500 text-xs md:text-sm leading-relaxed font-medium">
                Kami percaya jajanan pasar layak duduk sejajar dengan kuliner modern lainnya tanpa kehilangan cita rasa otentik yang sudah dikenal turun-temurun. Setiap resep diracik ulang dan diuji berkali-kali hingga menemukan takaran paling pas sebelum sampai ke meja Anda.
              </p>
              <a href="#menu" className="inline-flex items-center gap-2 text-orange-600 font-black text-xs uppercase tracking-wider hover:gap-3 transition-all duration-300">
                Lihat Semua Varian Menu <span>&rarr;</span>
              </a>
            </div>

            <div className="lg:col-span-2 bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 p-8 md:p-12 flex flex-col justify-center gap-8 text-white relative overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"></div>

              <div className="relative grid grid-cols-2 gap-6">
                <div>
                  <p className="text-2xl font-black">2020</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-orange-100 mt-1">Sejak Berdiri</p>
                </div>
                <div>
                  <p className="text-2xl font-black">100%</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-orange-100 mt-1">Higienis</p>
                </div>
                <div>
                  <p className="text-2xl font-black">500+</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-orange-100 mt-1">Pelanggan Puas</p>
                </div>
                <div>
                  <p className="text-2xl font-black">10+</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-orange-100 mt-1">Varian Rasa</p>
                </div>
              </div>

              <div className="relative border-t border-white/20 pt-6 space-y-3">
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="w-6 h-6 bg-white/15 rounded-lg flex items-center justify-center shrink-0">✓</span>
                  <span>Diolah setiap hari di dapur higienis</span>
                </div>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="w-6 h-6 bg-white/15 rounded-lg flex items-center justify-center shrink-0">✓</span>
                  <span>Bahan baku segar pilihan lokal</span>
                </div>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="w-6 h-6 bg-white/15 rounded-lg flex items-center justify-center shrink-0">✓</span>
                  <span>Pengiriman cepat via WhatsApp</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ⭐ ULASAN PELANGGAN */}
        <section id="testimonials" className="mb-10">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-widest text-orange-600 mb-2 block">Testimoni</span>
              <h3 className="text-2xl md:text-3xl font-black text-slate-900">Apa Kata Mereka yang Sudah Mencobanya?</h3>
            </div>

            <div className="flex items-center gap-4 bg-white border border-slate-100 shadow-sm rounded-2xl px-6 py-4 shrink-0">
              <div className="text-center">
                <p className="text-2xl font-black text-slate-900">4.9</p>
                <p className="text-amber-500 text-xs">⭐⭐⭐⭐⭐</p>
              </div>
              <div className="w-px h-10 bg-slate-100"></div>
              <div>
                <p className="text-xs font-black text-slate-900">500+ Ulasan</p>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Pelanggan Terverifikasi</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <p className="text-amber-500 text-xs mb-3">⭐⭐⭐⭐⭐</p>
                <p className="text-slate-600 text-xs leading-relaxed mb-6 italic">&quot;Risol Mayo Spesialnya bener-bener juara! Saus mayonya creamy banget dan kulitnya renyah tahan lama.&quot;</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-orange-500 text-white font-black rounded-full flex items-center justify-center text-xs">AN</div>
                <div>
                  <h5 className="font-bold text-xs text-slate-900">Amanda Nabila</h5>
                  <p className="text-[10px] text-slate-400 font-semibold">Pegawai Swasta</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <p className="text-amber-500 text-xs mb-3">⭐⭐⭐⭐⭐</p>
                <p className="text-slate-600 text-xs leading-relaxed mb-6 italic">&quot;Buat yang suka pedas, Risol Pedas Mercon wajib dicoba! Pedasnya nampol tapi nagih banget.&quot;</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-amber-500 text-white font-black rounded-full flex items-center justify-center text-xs">RD</div>
                <div>
                  <h5 className="font-bold text-xs text-slate-900">Rizky Darmawan</h5>
                  <p className="text-[10px] text-slate-400 font-semibold">Mahasiswa</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <p className="text-amber-500 text-xs mb-3">⭐⭐⭐⭐⭐</p>
                <p className="text-slate-600 text-xs leading-relaxed mb-6 italic">&quot;Varian rasanya banyak banget sampai 10 jenis! Anak-anak di rumah paling suka varian Cokelat Lumer.&quot;</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-500 text-white font-black rounded-full flex items-center justify-center text-xs">SW</div>
                <div>
                  <h5 className="font-bold text-xs text-slate-900">Siti Wahyuni</h5>
                  <p className="text-[10px] text-slate-400 font-semibold">Ibu Rumah Tangga</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <p className="text-amber-500 text-xs mb-3">⭐⭐⭐⭐⭐</p>
                <p className="text-slate-600 text-xs leading-relaxed mb-6 italic">&quot;Risol Keju Mozzarellanya juara banget, lelehan kejunya masih kerasa sampai suapan terakhir. Pasti order lagi!&quot;</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-rose-500 text-white font-black rounded-full flex items-center justify-center text-xs">DP</div>
                <div>
                  <h5 className="font-bold text-xs text-slate-900">Dian Permata</h5>
                  <p className="text-[10px] text-slate-400 font-semibold">Content Creator</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <p className="text-amber-500 text-xs mb-3">⭐⭐⭐⭐⭐</p>
                <p className="text-slate-600 text-xs leading-relaxed mb-6 italic">&quot;Order lewat WhatsApp gampang banget, admin fast response dan risolnya sampai masih anget!&quot;</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-sky-500 text-white font-black rounded-full flex items-center justify-center text-xs">BF</div>
                <div>
                  <h5 className="font-bold text-xs text-slate-900">Budi Firmansyah</h5>
                  <p className="text-[10px] text-slate-400 font-semibold">Karyawan Kantoran</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <p className="text-amber-500 text-xs mb-3">⭐⭐⭐⭐⭐</p>
                <p className="text-slate-600 text-xs leading-relaxed mb-6 italic">&quot;Risol Tuna Mayo Spicy-nya unik dan enak, cocok buat yang bosan sama rasa risol biasa.&quot;</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-violet-500 text-white font-black rounded-full flex items-center justify-center text-xs">NA</div>
                <div>
                  <h5 className="font-bold text-xs text-slate-900">Nadia Anggraini</h5>
                  <p className="text-[10px] text-slate-400 font-semibold">Mahasiswi</p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 📞 FOOTER */}
      <footer className="relative bg-slate-950 text-white pt-20 pb-10 px-6 overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-orange-500/60 to-transparent"></div>
        <div className="absolute -top-32 left-1/3 w-96 h-96 rounded-full bg-orange-600/10 blur-3xl"></div>

        <div className="relative max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-12 mb-14">
          <div>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center text-white font-black shadow-md shadow-orange-500/20">
                RP
              </div>
              <h4 className="text-lg font-black tracking-tight text-white">RisolPro <span className="text-orange-500">Store</span></h4>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed max-w-xs">Solusi jajanan renyah bernutrisi tinggi untuk menemani waktu santai Anda.</p>
          </div>

          <div>
            <h5 className="flex items-center gap-2 font-extrabold text-sm mb-4 uppercase tracking-wider text-slate-200">
              <span className="w-7 h-7 rounded-lg bg-white/5 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 text-orange-400">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 6v6l4 2" />
                </svg>
              </span>
              Jam Operasional
            </h5>
            <p className="text-slate-400 text-xs">Senin &ndash; Sabtu: 08.00 &ndash; 17.00 WIB</p>
          </div>

          <div>
            <h5 className="flex items-center gap-2 font-extrabold text-sm mb-4 uppercase tracking-wider text-slate-200">
              <span className="w-7 h-7 rounded-lg bg-white/5 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 text-orange-400">
                  <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.362 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0122 16.92z" />
                </svg>
              </span>
              Hubungi Kontak Kami
            </h5>
            <div className="space-y-2">
              <p className="text-slate-400 text-xs">WhatsApp: <span className="text-white font-semibold">0882-1153-3529</span></p>
              <p className="text-slate-400 text-xs">Lokasi: Jl. Raya Jajanan Pasar No. 45, Jakarta</p>
            </div>
          </div>
        </div>

        <div className="relative max-w-7xl mx-auto pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <p className="text-slate-500 text-xs font-medium">&copy; 2026 RisolPro Indonesia. All rights reserved.</p>
        </div>
      </footer>

      {/* 🎈 FLOATING CART BUTTON */}
      <button 
        onClick={() => setIsCartOpen(true)}
        className="fixed bottom-6 right-6 z-40 bg-gradient-to-tr from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white p-4 rounded-full shadow-2xl shadow-orange-600/30 flex items-center gap-2 font-black text-xs transition-all duration-300 transform hover:scale-110 cursor-pointer border-4 border-white"
        title="Buka Keranjang"
      >
        <span className="text-lg">🛒</span>
        {totalItems > 0 && (
          <span className="bg-slate-900 text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center">
            {totalItems}
          </span>
        )}
      </button>

      {/* 🛒 SIDEBAR / DRAWER KERANJANG */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity" onClick={() => setIsCartOpen(false)}></div>
          
          <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col">
              <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center text-sm">🛒</span>
                  <h3 className="font-black text-slate-900 text-base">Keranjang Belanja Kamu</h3>
                </div>
                <button onClick={() => setIsCartOpen(false)} className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 font-bold text-sm cursor-pointer transition">✕</button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-3">
                {cart.length === 0 ? (
                  <div className="text-center py-20 space-y-3">
                    <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-2xl">🛒</div>
                    <p className="text-slate-400 text-xs font-bold">Keranjang masih kosong. Yuk pilih risol favoritmu!</p>
                  </div>
                ) : (
                  cart.map((item) => (
                    <div key={item.id} className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-100 hover:border-orange-100 transition-colors">
                      <div>
                        <h5 className="font-bold text-sm text-slate-900">{item.name}</h5>
                        <p className="text-xs font-extrabold text-orange-600">{item.priceFormatted}</p>
                      </div>
                      <div className="flex items-center gap-3 bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs">
                        <button onClick={() => updateQuantity(item.id, -1)} className="text-slate-500 font-bold hover:text-orange-600 cursor-pointer">-</button>
                        <span className="text-xs font-black w-4 text-center">{item.quantity}</span>
                        <button onClick={() => updateQuantity(item.id, 1)} className="text-slate-500 font-bold hover:text-orange-600 cursor-pointer">+</button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {cart.length > 0 && (
                <div className="p-6 border-t border-slate-100 bg-slate-50 space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-500">Total Harga</span>
                    <span className="text-lg font-black text-orange-600">
                      Rp {totalPrice.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <button
                    onClick={goToCheckout}
                    className="group w-full flex items-center justify-center gap-2 text-center bg-orange-600 text-white py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition shadow-lg shadow-orange-500/20 cursor-pointer"
                  >
                    <span>Lanjutkan ke Checkout Pembayaran</span>
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ⚡ CUSTOM CSS ANIMASI MARQUEE */}
      <style jsx global>{`
        @keyframes marquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-100%); }
        }
        @keyframes marquee2 {
          0% { transform: translateX(100%); }
          100% { transform: translateX(0%); }
        }
        .animate-marquee {
          display: inline-block;
          animation: marquee 25s linear infinite;
        }
        .animate-marquee2 {
          display: inline-block;
          animation: marquee2 25s linear infinite;
        }

        /* 🎬 Keyframes animasi latar untuk kartu "Standar Kualitas Premium" */
        @keyframes sparkleTwinkle {
          0%, 100% { opacity: 0.2; transform: scale(0.75); }
          50% { opacity: 1; transform: scale(1.15); }
        }
        @keyframes floatBubble {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-14px); }
        }
        @keyframes rippleExpand {
          0% { transform: scale(0.6); opacity: 0.5; }
          100% { transform: scale(2); opacity: 0; }
        }
        @keyframes bubbleRise {
          0% { transform: translateY(0) scale(0.6); opacity: 0.6; }
          100% { transform: translateY(-90px) scale(1); opacity: 0; }
        }
        @keyframes driftSide {
          0%, 100% { transform: translateX(0) rotate(-4deg); }
          50% { transform: translateX(10px) rotate(4deg); }
        }
        @keyframes pingSlow {
          0% { transform: scale(0.8); opacity: 0.6; }
          80%, 100% { transform: scale(2.4); opacity: 0; }
        }
      `}</style>

    </div>
  );
}