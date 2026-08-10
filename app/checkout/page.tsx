// app/checkout/page.tsx
'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

// Daftar menu cepat untuk ditambahkan langsung dari halaman checkout
// Catatan: id sengaja dibuat di rentang 9001-9004 (bukan 1-10) supaya TIDAK bertabrakan
// dengan id produk asli dari beranda (id 1-10). Kalau id-nya sama, sistem keranjang bisa
// keliru menganggap dua produk berbeda sebagai produk yang sama dan salah menambah quantity.
const QUICK_MENUS = [
  { id: 9001, name: 'Risol Vegetables', price: 2500, priceFormatted: 'Rp 2.500' },
  { id: 9002, name: 'Risol Mayo Spesial', price: 3500, priceFormatted: 'Rp 3.500' },
  { id: 9003, name: 'Risol Ayam Pedas', price: 3000, priceFormatted: 'Rp 3.000' },
  { id: 9004, name: 'Risol Keju Lumer', price: 4000, priceFormatted: 'Rp 4.000' },
];

export default function CheckoutPage() {
  const [cart, setCart] = useState<any[]>([]);
  const [userData, setUserData] = useState({ name: '', phone: '', address: '' });
  const [showAddMenu, setShowAddMenu] = useState(false); // State untuk toggle panel tambah menu

  // Ambil data keranjang dan profil user
  useEffect(() => {
    const loadCartAndUser = () => {
      const savedCart = localStorage.getItem('cart');
      if (savedCart) {
        try {
          setCart(JSON.parse(savedCart));
        } catch (e) {
          setCart([]);
        }
      } else {
        setCart([]);
      }

      const session = localStorage.getItem('user_session');
      if (session) {
        try {
          const parsed = JSON.parse(session);
          setUserData({
            name: parsed.name || '',
            phone: parsed.phone || '',
            address: parsed.address || '',
          });
        } catch (e) {}
      }
    };

    // Muat pertama kali saat halaman checkout dibuka
    loadCartAndUser();

    // 'storage' → sinkron kalau keranjang diubah dari tab lain
    window.addEventListener('storage', loadCartAndUser);
    // 'focus' & 'visibilitychange' → jaga-jaga kalau user balik ke tab ini setelah
    // menambah barang di beranda pada tab yang sama sebelumnya, atau lewat navigasi
    // back/forward browser yang kadang tidak me-remount komponen
    window.addEventListener('focus', loadCartAndUser);
    document.addEventListener('visibilitychange', loadCartAndUser);
    // 'pageshow' → menangani kasus halaman dipulihkan dari bfcache (tombol back browser)
    window.addEventListener('pageshow', loadCartAndUser);

    return () => {
      window.removeEventListener('storage', loadCartAndUser);
      window.removeEventListener('focus', loadCartAndUser);
      document.removeEventListener('visibilitychange', loadCartAndUser);
      window.removeEventListener('pageshow', loadCartAndUser);
    };
  }, []);

  const updateQuantity = (id: number, delta: number) => {
    const updated = cart.map((item) => {
      if (item.id === id) {
        const newQty = item.quantity + delta;
        return newQty > 0 ? { ...item, quantity: newQty } : null;
      }
      return item;
    }).filter(Boolean);

    setCart(updated);
    localStorage.setItem('cart', JSON.stringify(updated));
  };

  const removeItem = (id: number) => {
    const updated = cart.filter((item) => item.id !== id);
    setCart(updated);
    localStorage.setItem('cart', JSON.stringify(updated));
  };

  // Fungsi untuk menambah menu langsung dari halaman checkout
  const addQuickItem = (menu: typeof QUICK_MENUS[0]) => {
    const existing = cart.find((item) => item.id === menu.id);
    let updated;
    if (existing) {
      updated = cart.map((item) =>
        item.id === menu.id ? { ...item, quantity: item.quantity + 1 } : item
      );
    } else {
      updated = [...cart, { ...menu, quantity: 1 }];
    }
    setCart(updated);
    localStorage.setItem('cart', JSON.stringify(updated));
  };

  const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const shippingCost = subtotal > 0 ? 10000 : 0;
  const totalPayment = subtotal + shippingCost;

  // Generator teks pesan WhatsApp
  const generateWhatsAppMessage = () => {
    let message = `*HALO RISOLPRO, SAYA INGIN MEMESAN*%0A%0A`;
    message += `*Data Pemesan:*%0A`;
    message += `- Nama: ${userData.name || '-' }%0A`;
    message += `- No. Telepon: ${userData.phone || '-' }%0A`;
    message += `- Alamat: ${userData.address || '-' }%0A%0A`;
    
    message += `*Daftar Pesanan:*%0A`;
    cart.forEach((item, index) => {
      message += `${index + 1}. ${item.name} (${item.quantity}x) - ${item.priceFormatted || 'Rp ' + (item.price * item.quantity).toLocaleString('id-ID')}%0A`;
    });

    message += `%0A*Rincian Biaya:*%0A`;
    message += `- Subtotal Produk: Rp ${subtotal.toLocaleString('id-ID')}%0A`;
    message += `- Estimasi Ongkir: Rp ${shippingCost.toLocaleString('id-ID')}%0A`;
    message += `- *Total Pembayaran: Rp ${totalPayment.toLocaleString('id-ID')}*%0A%0A`;
    message += `Mohon segera diproses ya kak, terima kasih!`;
    return message;
  };

  const adminPhone = '6288211533529';
  const waMessage = encodeURIComponent(generateWhatsAppMessage());
  const waUrl = `https://wa.me/${adminPhone}?text=${waMessage}`;

  // Deteksi apakah user membuka dari perangkat mobile (Android/iOS) atau desktop
  const isMobileDevice = () => {
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(navigator.userAgent);
  };

  // Deteksi browser desktop versi lama / embedded webview (mis. preview browser di code
  // editor, WebView aplikasi lain, dll). WhatsApp Web menolak browser semacam ini dengan
  // halaman "WhatsApp works with Google Chrome 100+", jadi untuk kasus ini kita harus
  // pakai wa.me sebagai fallback, bukan web.whatsapp.com.
  const isUnsupportedDesktopBrowser = () => {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent;

    // Tandai sebagai embedded/uncommon webview (Electron, CEF, dsb — biasanya dipakai
    // oleh preview browser di code editor atau aplikasi desktop non-browser)
    if (/Electron|CEF|VSCode/i.test(ua)) return true;

    // Cek versi Chrome/Chromium — WhatsApp Web mensyaratkan Chrome 100+
    const chromeMatch = ua.match(/Chrom(?:e|ium)\/(\d+)/);
    if (chromeMatch && parseInt(chromeMatch[1], 10) < 100) return true;

    return false;
  };

  // Bangun URL WhatsApp langsung sesuai perangkat, supaya tidak mampir ke halaman
  // perantara "Open app / Continue to WhatsApp Web" seperti pada screenshot
  const getDirectWhatsAppUrl = () => {
    if (isMobileDevice()) {
      // Di HP, deep link whatsapp:// langsung membuka aplikasi WhatsApp tanpa halaman perantara
      return `whatsapp://send?phone=${adminPhone}&text=${waMessage}`;
    }
    if (isUnsupportedDesktopBrowser()) {
      // Browser desktop tidak didukung web.whatsapp.com (mis. browser lama/embedded) → pakai wa.me
      return waUrl;
    }
    // Di desktop dengan browser modern, web.whatsapp.com langsung membuka chat
    // tanpa halaman perantara
    return `https://web.whatsapp.com/send?phone=${adminPhone}&text=${waMessage}`;
  };

  const handleCheckoutClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (cart.length === 0) {
      e.preventDefault();
      alert('Keranjang belanja Anda masih kosong!');
      return;
    }

    // Cegah perilaku default <a> (yang membuka tab baru ke halaman perantara wa.me)
    // lalu navigasi langsung ke URL WhatsApp sesuai perangkat pada tab yang sama.
    e.preventDefault();

    const directUrl = getDirectWhatsAppUrl();

    if (isMobileDevice()) {
      // Coba buka aplikasi WhatsApp langsung. Jika aplikasi tidak terpasang,
      // fallback otomatis ke wa.me setelah jeda singkat.
      const fallbackTimer = setTimeout(() => {
        window.location.href = waUrl;
      }, 1200);

      window.addEventListener('blur', () => clearTimeout(fallbackTimer), { once: true });
      window.location.href = directUrl;
    } else {
      window.open(directUrl, '_blank', 'noopener,noreferrer');
    }

    // Hapus keranjang setelah tombol diklik dan diarahkan ke WhatsApp
    localStorage.removeItem('cart');
  };


  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col justify-between font-sans">
      {/* Navbar */}
      <nav className="flex justify-between items-center px-6 md:px-16 py-4 bg-white border-b border-slate-100 sticky top-0 z-40 shadow-xs">
        <Link href="/" className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-orange-600 flex items-center justify-center text-white font-black shadow-md shadow-orange-500/20">
            RP
          </div>
          <h1 className="text-xl font-black tracking-tight bg-gradient-to-r from-orange-600 to-amber-600 bg-clip-text text-transparent">
            RisolPro &bull; Checkout
          </h1>
        </Link>
        <Link href="/" className="text-xs font-bold text-slate-600 px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl transition">
          &larr; Halaman Utama
        </Link>
      </nav>

      {/* Konten Utama */}
      <main className="max-w-4xl w-full mx-auto px-6 py-10 flex-1 grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Detail Pengiriman */}
        <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm space-y-6">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-orange-600 bg-orange-50 px-3 py-1 rounded-full">
              Langkah Terakhir
            </span>
            <h2 className="text-xl font-black text-slate-900 mt-2">Detail Pengiriman</h2>
            <p className="text-xs text-slate-500 mt-1 font-medium">
              Pesanan akan dikirimkan sesuai data profil aktif Anda.
            </p>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">Nama Penerima</label>
              <input 
                type="text" 
                value={userData.name} 
                onChange={(e) => setUserData({...userData, name: e.target.value})}
                className="w-full bg-slate-50 font-bold text-slate-900 px-4 py-3 rounded-xl border border-slate-200 focus:outline-orange-600 transition"
                placeholder="Nama lengkap"
              />
            </div>
            <div>
              <label className="block font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">Nomor WhatsApp</label>
              <input 
                type="text" 
                value={userData.phone} 
                onChange={(e) => setUserData({...userData, phone: e.target.value})}
                className="w-full bg-slate-50 font-bold text-slate-900 px-4 py-3 rounded-xl border border-slate-200 focus:outline-orange-600 transition"
                placeholder="Nomor telepon aktif"
              />
            </div>
            <div>
              <label className="block font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">Alamat Lengkap</label>
              <textarea 
                rows={3}
                value={userData.address} 
                onChange={(e) => setUserData({...userData, address: e.target.value})}
                className="w-full bg-slate-50 font-bold text-slate-900 px-4 py-3 rounded-xl border border-slate-200 focus:outline-orange-600 transition resize-none"
                placeholder="Alamat jalan, nomor rumah, patokan"
              />
            </div>
            <div className="pt-1">
              <Link href="/profile" className="text-orange-600 font-extrabold hover:underline">
                ✏️ Edit profil permanen di pengaturan akun &rarr;
              </Link>
            </div>
          </div>
        </div>

        {/* Ringkasan Pesanan & Tambah Menu */}
        <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm space-y-6 flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-black text-slate-900">Ringkasan Pesanan</h2>
              <button 
                onClick={() => setShowAddMenu(!showAddMenu)}
                className="text-xs font-black bg-orange-50 text-orange-600 hover:bg-orange-100 px-3 py-1.5 rounded-xl transition cursor-pointer"
              >
                {showAddMenu ? '✕ Tutup Menu' : '+ Tambahkan Pesanan'}
              </button>
            </div>

            {/* Panel Tambah Pesanan Cepat */}
            {showAddMenu && (
              <div className="mb-4 p-4 bg-orange-50/50 border border-orange-100 rounded-2xl space-y-2 animate-fadeIn">
                <p className="text-[11px] font-black uppercase tracking-wider text-orange-800">Pilih Risol Tambahan:</p>
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_MENUS.map((menu) => (
                    <button
                      key={menu.id}
                      onClick={() => addQuickItem(menu)}
                      className="flex justify-between items-center p-2.5 bg-white hover:bg-orange-600 hover:text-white text-slate-800 rounded-xl border border-orange-200/60 text-xs font-bold transition shadow-xs cursor-pointer group"
                    >
                      <span className="truncate pr-1">{menu.name}</span>
                      <span className="text-[10px] text-orange-600 group-hover:text-white shrink-0">+{menu.priceFormatted}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            
            {cart.length === 0 ? (
              <div className="text-center py-10 space-y-3 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <p className="text-xs text-slate-400 font-bold">Keranjang belanja Anda masih kosong.</p>
                <button 
                  onClick={() => setShowAddMenu(true)}
                  className="px-4 py-2 bg-orange-600 text-white text-xs font-black rounded-xl hover:bg-orange-700 transition shadow-md shadow-orange-500/20 cursor-pointer"
                >
                  + Tambahkan Pesanan Sekarang
                </button>
              </div>
            ) : (
              <div className="space-y-3 max-h-52 overflow-y-auto pr-2">
                {cart.map((item) => (
                  <div key={item.id} className="flex justify-between items-center text-xs border-b border-slate-50 pb-3">
                    <div className="pr-2">
                      <p className="font-black text-slate-900">{item.name}</p>
                      <p className="text-slate-400 font-bold">{item.priceFormatted || 'Rp ' + item.price.toLocaleString('id-ID')}</p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center border border-slate-200 rounded-lg bg-slate-50">
                        <button 
                          onClick={() => updateQuantity(item.id, -1)}
                          className="px-2 py-0.5 font-black text-slate-600 hover:bg-slate-200 rounded-l-lg cursor-pointer"
                        >
                          -
                        </button>
                        <span className="px-2 font-black text-slate-900 text-[11px]">
                          {item.quantity}
                        </span>
                        <button 
                          onClick={() => updateQuantity(item.id, 1)}
                          className="px-2 py-0.5 font-black text-slate-600 hover:bg-slate-200 rounded-r-lg cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      <span className="font-black text-slate-900 w-16 text-right">
                        Rp {(item.price * item.quantity).toLocaleString('id-ID')}
                      </span>

                      <button 
                        onClick={() => removeItem(item.id)}
                        className="text-slate-300 hover:text-red-500 font-bold px-1 transition cursor-pointer"
                        title="Hapus"
                      >
                        &times;
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-100 text-xs">
            <div className="flex justify-between text-slate-500 font-medium">
              <span>Subtotal Produk</span>
              <span className="font-bold text-slate-800">Rp {subtotal.toLocaleString('id-ID')}</span>
            </div>
            <div className="flex justify-between text-slate-500 font-medium">
              <span>Estimasi Ongkir</span>
              <span className="font-bold text-slate-800">Rp {shippingCost.toLocaleString('id-ID')}</span>
            </div>
            <div className="flex justify-between text-sm font-black text-slate-900 pt-2 border-t border-slate-100">
              <span>Total Pembayaran</span>
              <span className="text-orange-600">Rp {totalPayment.toLocaleString('id-ID')}</span>
            </div>

            {/* Tombol WhatsApp Menggunakan Tag <a> Langsung untuk Mem-bypass Cache Redirect */}
            <a 
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleCheckoutClick}
              className={`w-full mt-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider py-4 rounded-xl transition shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 text-center block ${
                cart.length === 0 ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
              }`}
            >
              <span>🚀 Pesan Sekarang via WhatsApp</span>
            </a>
          </div>
        </div>
      </main>

      <footer className="py-6 text-center text-slate-400 text-xs font-medium bg-white border-t border-slate-100">
        &copy; 2026 RisolPro Indonesia. All rights reserved.
      </footer>
    </div>
  );
}