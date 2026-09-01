// app/checkout/page.tsx
'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { supabase } from '@/Lib/supabase';
import { calculateShippingCost, type ShippingOption } from '@/Lib/shipping';

const QUICK_MENUS = [
  { id: 9001, name: 'Risol Vegetables', price: 2500, priceFormatted: 'Rp 2.500' },
  { id: 9002, name: 'Risol Mayo Spesial', price: 3500, priceFormatted: 'Rp 3.500' },
  { id: 9003, name: 'Risol Ayam Pedas', price: 3000, priceFormatted: 'Rp 3.000' },
  { id: 9004, name: 'Risol Keju Lumer', price: 4000, priceFormatted: 'Rp 4.000' },
];

type PaymentMethod = 'COD' | 'QRIS' | null;
type CheckoutStage = 'form' | 'qris_waiting' | 'receipt';

export default function CheckoutPage() {
  const [cart, setCart] = useState<any[]>([]);
  const [userData, setUserData] = useState({ name: '', email: '', phone: '', address: '' });
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(null);
  const [checkoutStage, setCheckoutStage] = useState<CheckoutStage>('form');
  const [lastOrder, setLastOrder] = useState<any>(null);

  // Shipping state
  const [shippingOption, setShippingOption] = useState<ShippingOption>('pickup');
  const [shippingData, setShippingData] = useState<{
    cost: number;
    distance: number | null;
    estimatedTime: string;
    error?: string;
    loading: boolean;
  }>({ cost: 0, distance: null, estimatedTime: '-', loading: false });

  useEffect(() => {
    const loadCartAndUser = () => {
      const session = localStorage.getItem('user_session');
      let cartKey: string | null = null;

      if (session) {
        try {
          const parsed = JSON.parse(session);
          setUserData({
            name: parsed.name || '',
            email: parsed.email || '',
            phone: parsed.phone || '',
            address: parsed.address || '',
          });
          if (parsed.email) cartKey = `cart_${parsed.email}`;
        } catch (e) {}
      }

      const savedCart = cartKey ? localStorage.getItem(cartKey) : null;
      if (savedCart) {
        try {
          setCart(JSON.parse(savedCart));
        } catch (e) {
          setCart([]);
        }
      } else {
        setCart([]);
      }
    };

    loadCartAndUser();

    window.addEventListener('storage', loadCartAndUser);
    window.addEventListener('focus', loadCartAndUser);
    document.addEventListener('visibilitychange', loadCartAndUser);
    window.addEventListener('pageshow', loadCartAndUser);

    return () => {
      window.removeEventListener('storage', loadCartAndUser);
      window.removeEventListener('focus', loadCartAndUser);
      document.removeEventListener('visibilitychange', loadCartAndUser);
      window.removeEventListener('pageshow', loadCartAndUser);
    };
  }, []);

  // Hitung ongkir otomatis ketika alamat berubah (debounce 800ms)
  useEffect(() => {
    if (shippingOption !== 'delivery') return;
    if (!userData.address || userData.address.trim().length < 5) {
      setShippingData({ cost: 0, distance: null, estimatedTime: '-', error: 'Alamat terlalu pendek', loading: false });
      return;
    }

    setShippingData((prev) => ({ ...prev, loading: true, error: undefined }));

    const timer = setTimeout(async () => {
      try {
        const result = await calculateShippingCost(userData.address);
        setShippingData({ ...result, loading: false });
      } catch {
        setShippingData({ cost: 0, distance: null, estimatedTime: '-', error: 'Gagal menghitung ongkir', loading: false });
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [userData.address, shippingOption]);

  const getCartKey = () => {
    const session = localStorage.getItem('user_session');
    if (!session) return null;
    try {
      const parsed = JSON.parse(session);
      return parsed.email ? `cart_${parsed.email}` : null;
    } catch (e) {
      return null;
    }
  };

  const updateQuantity = (id: number, delta: number) => {
    const updated = cart.map((item) => {
      if (item.id === id) {
        const newQty = item.quantity + delta;
        return newQty > 0 ? { ...item, quantity: newQty } : null;
      }
      return item;
    }).filter(Boolean);

    setCart(updated);
    const cartKey = getCartKey();
    if (cartKey) localStorage.setItem(cartKey, JSON.stringify(updated));
  };

  const removeItem = (id: number) => {
    const updated = cart.filter((item) => item.id !== id);
    setCart(updated);
    const cartKey = getCartKey();
    if (cartKey) localStorage.setItem(cartKey, JSON.stringify(updated));
  };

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
    const cartKey = getCartKey();
    if (cartKey) localStorage.setItem(cartKey, JSON.stringify(updated));
  };

  const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const shippingCost = shippingOption === 'delivery' ? (subtotal > 0 ? shippingData.cost : 0) : 0;
  const totalPayment = subtotal + shippingCost;

  const generateWhatsAppMessage = () => {
    let message = `*HALO RISOLPRO, SAYA INGIN MEMESAN*\n\n`;
    message += `*Data Pemesan:*\n`;
    message += `- Nama: ${userData.name || '-'}\n`;
    message += `- No. Telepon: ${userData.phone || '-'}\n`;
    message += `- Alamat: ${userData.address || '-'}\n\n`;
    
    message += `*Daftar Pesanan:*\n`;
    cart.forEach((item, index) => {
      message += `${index + 1}. ${item.name} (${item.quantity}x) - ${item.priceFormatted || 'Rp ' + (item.price * item.quantity).toLocaleString('id-ID')}\n`;
    });

    message += `\n*Rincian Biaya:*\n`;
    message += `- Subtotal Produk: Rp ${subtotal.toLocaleString('id-ID')}\n`;
    if (shippingOption === 'pickup') {
      message += `- Pengiriman: *Ambil Sendiri di Toko (GRATIS)*\n`;
    } else {
      message += `- Pengiriman: *Diantar ke Lokasi*\n`;
      message += `- Estimasi Ongkir: Rp ${shippingCost.toLocaleString('id-ID')}\n`;
      if (shippingData.distance) {
        message += `- Jarak: ${shippingData.distance} km dari toko\n`;
      }
    }
    message += `- *Total Pembayaran: Rp ${totalPayment.toLocaleString('id-ID')}*\n\n`;
    message += `Metode Pembayaran: ${paymentMethod === 'COD' ? 'COD (Bayar di Tempat)' : 'QRIS (Bayar via QR Code)'}\n\n`;
    message += `Mohon segera diproses ya kak, terima kasih!`;
    return message;
  };

  const adminPhone = '6288211533529';
  const waMessage = encodeURIComponent(generateWhatsAppMessage());
  const waUrl = `https://wa.me/${adminPhone}?text=${waMessage}`;

  const isMobileDevice = () => {
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(navigator.userAgent);
  };

  const isUnsupportedDesktopBrowser = () => {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent;
    if (/Electron|CEF|VSCode/i.test(ua)) return true;
    const chromeMatch = ua.match(/Chrom(?:e|ium)\/(\d+)/);
    if (chromeMatch && parseInt(chromeMatch[1], 10) < 100) return true;
    return false;
  };

  const getDirectWhatsAppUrl = () => {
    if (isMobileDevice()) {
      return `whatsapp://send?phone=${adminPhone}&text=${waMessage}`;
    }
    if (isUnsupportedDesktopBrowser()) {
      return waUrl;
    }
    return `https://web.whatsapp.com/send?phone=${adminPhone}&text=${waMessage}`;
  };

  const buildReceiptData = (orderId: number | string, method: 'COD' | 'QRIS', status: string) => ({
    id: orderId,
    date: new Date(),
    name: userData.name || '-',
    phone: userData.phone || '-',
    address: userData.address || '-',
    items: cart.map((item) => ({ ...item })),
    subtotal,
    shippingCost,
    shippingOption,
    shippingDistance: shippingData.distance,
    shippingEstimatedTime: shippingData.estimatedTime,
    total: totalPayment,
    paymentMethod: method,
    status,
  });

  const handleCodCheckout = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (cart.length === 0) {
      e.preventDefault();
      alert('Keranjang belanja Anda masih kosong!');
      return;
    }

    e.preventDefault();
    if (isSubmittingOrder) return;
    setIsSubmittingOrder(true);

    let insertedId: number | string = Date.now();
    try {
      const { data, error } = await supabase
        .from('orders')
        .insert({
          buyer_name: userData.name || '-',
          email: userData.email || '',
          phone: userData.phone || '-',
          address: userData.address || '-',
          payment_method: 'COD',
          total_price: totalPayment,
          status: 'Pending',
        })
        .select()
        .single();

      if (error) {
        console.error('Gagal menyimpan pesanan ke Supabase:', error);
      } else if (data) {
        insertedId = data.id;
      }
    } catch (err) {
      console.error('Gagal menyimpan pesanan:', err);
    }

    const directUrl = getDirectWhatsAppUrl();

    if (isMobileDevice()) {
      const fallbackTimer = setTimeout(() => {
        window.location.href = waUrl;
      }, 1200);

      window.addEventListener('blur', () => clearTimeout(fallbackTimer), { once: true });
      window.location.href = directUrl;
    } else {
      window.open(directUrl, '_blank', 'noopener,noreferrer');
    }

    setLastOrder(buildReceiptData(insertedId, 'COD', 'Pending — Bayar di Tempat'));
    const cartKey = getCartKey();
    if (cartKey) localStorage.removeItem(cartKey);

    setCheckoutStage('receipt');
    setIsSubmittingOrder(false);
  };

  const [pendingOrderId, setPendingOrderId] = useState<number | string | null>(null);
  const [qrisPollingError, setQrisPollingError] = useState(false);

  const startQrisPayment = async () => {
    if (cart.length === 0) {
      alert('Keranjang belanja Anda masih kosong!');
      return;
    }
    if (isSubmittingOrder) return;
    setIsSubmittingOrder(true);
    setQrisPollingError(false);

    // Simpan data pesanan di localStorage — belum masuk DB.
    // Data baru akan dimasukkan ke DB oleh admin setelah pembayaran terverifikasi.
    const tempOrderId = `QRIS-${Date.now()}`;
    const pendingData = {
      tempOrderId,
      buyer_name: userData.name || '-',
      phone: userData.phone || '-',
      address: userData.address || '-',
      payment_method: 'QRIS',
      total_price: totalPayment,
      items: cart.map((item) => ({ ...item })),
      subtotal,
      shippingCost,
      shippingOption,
      created_at: new Date().toISOString(),
    };
    localStorage.setItem('qris_pending_order', JSON.stringify(pendingData));

    setPendingOrderId(tempOrderId);
    setCheckoutStage('qris_waiting');
    setIsSubmittingOrder(false);
  };

  useEffect(() => {
    if (checkoutStage !== 'qris_waiting' || !pendingOrderId) return;

    // Ambil data pending dari localStorage
    const stored = localStorage.getItem('qris_pending_order');
    if (!stored) return;
    const pendingData = JSON.parse(stored);

    const interval = setInterval(async () => {
      // Cek apakah admin sudah membuat pesanan di DB dengan nomor HP yang sama & payment_verified = true
      const { data, error } = await supabase
        .from('orders')
        .select('id, payment_verified, status')
        .eq('phone', pendingData.phone)
        .eq('payment_verified', true)
        .eq('total_price', pendingData.total_price)
        .gte('created_at', new Date(Date.now() - 60 * 60 * 1000).toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error || !data) {
        // Belum ada konfirmasi dari admin — terus polling
        setQrisPollingError(false);
        return;
      }
      setQrisPollingError(false);

      // Admin sudah konfirmasi — pesanan masuk ke DB!
      clearInterval(interval);
      setLastOrder(buildReceiptData(data.id, 'QRIS', 'Lunas — Terverifikasi Admin'));
      const cartKey = getCartKey();
      if (cartKey) localStorage.removeItem(cartKey);
      localStorage.removeItem('qris_pending_order');
      setCheckoutStage('receipt');
    }, 3000);

    return () => clearInterval(interval);
  }, [checkoutStage, pendingOrderId]);

  const cancelQrisPayment = async () => {
    // Hapus data pending dari localStorage (belum ada di DB)
    localStorage.removeItem('qris_pending_order');
    setPendingOrderId(null);
    setCheckoutStage('form');
  };

  const startNewOrder = () => {
    setCheckoutStage('form');
    setPaymentMethod(null);
    setLastOrder(null);
    setPendingOrderId(null);
  };

  const REAL_QRIS_IMAGE_URL = ''; 
  const qrisPlaceholderData = encodeURIComponent(
    `RisolPro Pembayaran | Total: Rp${totalPayment.toLocaleString('id-ID')} | ${userData.name || 'Pelanggan'}`
  );
  const qrisImageSrc = REAL_QRIS_IMAGE_URL || `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${qrisPlaceholderData}`;

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-800 flex flex-col justify-between font-sans selection:bg-orange-500 selection:text-white">
      {/* Navbar */}
      <nav className="flex justify-between items-center px-3 sm:px-6 md:px-16 py-3 sm:py-4 bg-white/80 backdrop-blur-md border-b border-slate-100 sticky top-0 z-40 shadow-xs print:hidden">
        <Link href="/" className="flex items-center gap-2 sm:gap-3 group">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white font-black shadow-lg shadow-orange-500/25 group-hover:scale-105 transition duration-300 text-xs">
            RP
          </div>
          <h1 className="text-base sm:text-xl font-black tracking-tight bg-gradient-to-r from-orange-600 to-amber-600 bg-clip-text text-transparent">
            <span className="hidden sm:inline">RisolPro &bull; Checkout</span>
            <span className="sm:hidden">Checkout</span>
          </h1>
        </Link>
        <Link href="/" className="text-[10px] sm:text-xs font-bold text-slate-600 px-3 sm:px-4 py-2 sm:py-2.5 bg-slate-100 hover:bg-slate-200 rounded-xl transition duration-200">
          <span className="hidden sm:inline">&larr; Halaman Utama</span>
          <span className="sm:hidden">&larr; Beranda</span>
        </Link>
      </nav>

      {/* ================= TAHAP: FORM CHECKOUT ================= */}
      {checkoutStage === 'form' && (
        <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-start">
          {/* Detail Pengiriman */}
          <div className="bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-xl shadow-slate-100 space-y-5 sm:space-y-6">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-orange-600 bg-orange-50 px-3.5 py-1.5 rounded-full">
                Langkah Terakhir
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-3">Detail Pengiriman</h2>
              <p className="text-xs text-slate-500 mt-1 font-medium">
                Pilih cara pengiriman dan pastikan alamat Anda sudah lengkap.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="block font-extrabold uppercase tracking-wider text-slate-700 mb-2">Nama Penerima</label>
                <input 
                  type="text" 
                  value={userData.name} 
                  onChange={(e) => setUserData({...userData, name: e.target.value})}
                  className="w-full bg-slate-50/80 font-bold text-slate-900 px-4 py-3.5 rounded-2xl border border-slate-200/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition duration-200"
                  placeholder="Nama lengkap"
                />
              </div>
              <div>
                <label className="block font-extrabold uppercase tracking-wider text-slate-700 mb-2">Nomor WhatsApp</label>
                <input 
                  type="text" 
                  value={userData.phone} 
                  onChange={(e) => setUserData({...userData, phone: e.target.value})}
                  className="w-full bg-slate-50/80 font-bold text-slate-900 px-4 py-3.5 rounded-2xl border border-slate-200/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition duration-200"
                  placeholder="Nomor telepon aktif"
                />
              </div>
              <div>
                <label className="block font-extrabold uppercase tracking-wider text-slate-700 mb-2">Alamat Lengkap</label>
                <textarea 
                  rows={3}
                  value={userData.address} 
                  onChange={(e) => setUserData({...userData, address: e.target.value})}
                  className="w-full bg-slate-50/80 font-bold text-slate-900 px-4 py-3.5 rounded-2xl border border-slate-200/80 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition duration-200 resize-none"
                  placeholder="Alamat jalan, nomor rumah, patokan"
                />
              </div>
              <div>
                <label className="block font-extrabold uppercase tracking-wider text-slate-700 mb-2">Opsi Pengiriman</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setShippingOption('pickup')}
                    className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all duration-200 cursor-pointer group ${
                      shippingOption === 'pickup'
                        ? 'border-emerald-500 bg-emerald-50/60 shadow-md shadow-emerald-500/10 scale-[1.02]'
                        : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-100/50'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                      shippingOption === 'pickup' ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30' : 'bg-slate-200/80 text-slate-600 group-hover:bg-slate-300/80'
                    }`}>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                    </div>
                    <div className="text-center">
                      <span className="font-black text-slate-900 block leading-tight">Ambil di Toko</span>
                      <span className="text-[10px] text-emerald-600 font-bold block mt-0.5">GRATIS</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShippingOption('delivery')}
                    className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all duration-200 cursor-pointer group ${
                      shippingOption === 'delivery'
                        ? 'border-orange-500 bg-orange-50/60 shadow-md shadow-orange-500/10 scale-[1.02]'
                        : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-100/50'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                      shippingOption === 'delivery' ? 'bg-orange-500 text-white shadow-md shadow-orange-500/30' : 'bg-slate-200/80 text-slate-600 group-hover:bg-slate-300/80'
                    }`}>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 17l4 4 4-4m-4-5v9" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.893 13.393l-1.135-1.135a2.252 2.252 0 01-.421-.585l-1.08-2.16a.414.414 0 00-.663-.107.827.827 0 01-.812.21l-1.273-.363a.89.89 0 00-.738.135l-2.38 1.78a.768.768 0 01-1.134-.276l-.428-.717a.768.768 0 01.19-1.108l1.823-1.016a.75.75 0 00.28-.966l-.445-1.168a.768.768 0 01.255-1.014l2.062-.867a.75.75 0 00.314-.614l.126-2.387a.768.768 0 01.583-.674l2.154-.37a.75.75 0 00.627-.457l.558-2.044a.768.768 0 01.72-.531h2.298a.768.768 0 01.72.531l.558 2.044a.75.75 0 00.627.457l2.154.37a.768.768 0 01.583.674l.126 2.387a.75.75 0 00.314.614l2.062.867a.768.768 0 01.255 1.014l-.445 1.168a.768.768 0 01.19.1108z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12" /></svg>
                    </div>
                    <div className="text-center">
                      <span className="font-black text-slate-900 block leading-tight">Diantar ke Lokasi</span>
                      <span className="text-[10px] text-orange-600 font-bold block mt-0.5">Bayar Ongkir</span>
                    </div>
                  </button>
                </div>

                {shippingOption === 'delivery' && (
                  <div className="mt-3 p-3 bg-blue-50 border border-blue-200/60 rounded-xl">
                    {shippingData.loading ? (
                      <div className="flex items-center gap-2">
                        <span className="w-4 h-4 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin"></span>
                        <span className="text-[10px] text-blue-700 font-bold">Menghitung estimasi ongkir...</span>
                      </div>
                    ) : shippingData.error ? (
                      <div className="flex items-start gap-2">
                        <svg className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
                        <div>
                          <p className="text-[10px] text-red-600 font-bold">{shippingData.error}</p>
                          <p className="text-[10px] text-slate-500 font-medium mt-1">Pastikan alamat sudah lengkap: jalan, nomor, kota, provinsi.</p>
                        </div>
                      </div>
                    ) : shippingData.distance !== null ? (
                      <div className="space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] text-blue-700 font-bold inline-flex items-center gap-1.5"><svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg> Jarak dari Toko</span>
                          <span className="text-[10px] text-blue-900 font-black">{shippingData.distance} km</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] text-blue-700 font-bold inline-flex items-center gap-1.5"><svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> Estimasi Waktu</span>
                          <span className="text-[10px] text-blue-900 font-black">{shippingData.estimatedTime}</span>
                        </div>
                        <div className="flex justify-between items-center pt-1 border-t border-blue-200/60">
                          <span className="text-[10px] text-blue-700 font-bold inline-flex items-center gap-1.5"><svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> Estimasi Ongkir</span>
                          <span className="text-xs text-orange-600 font-black">Rp {shippingData.cost.toLocaleString('id-ID')}</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[10px] text-blue-600 font-medium">
                        Isi alamat lengkap di atas untuk melihat estimasi ongkir.
                      </p>
                    )}
                  </div>
                )}

                {shippingOption === 'pickup' && (
                  <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200/60 rounded-xl">
                    <div className="flex items-start gap-2">
                      <div className="w-6 h-6 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0 mt-0.5">
                        <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" /></svg>
                      </div>
                      <div>
                        <p className="text-[10px] text-emerald-700 font-bold">Ambil sendiri di toko — GRATIS!</p>
                        <p className="text-[10px] text-emerald-600/80 font-medium mt-0.5">Datang langsung ke toko kami di Jakarta untuk mengambil pesanan.</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2">
                <Link href="/profile" className="text-orange-600 font-extrabold hover:text-orange-700 hover:underline inline-flex items-center gap-1 transition">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg> Edit profil permanen di pengaturan akun &rarr;
                </Link>
              </div>
            </div>
          </div>

          {/* Ringkasan Pesanan & Tambah Menu */}
          <div className="bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-xl shadow-slate-100 space-y-5 sm:space-y-6 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900">Ringkasan Pesanan</h2>
                <button 
                  onClick={() => setShowAddMenu(!showAddMenu)}
                  className="text-xs font-black bg-orange-50 text-orange-600 hover:bg-orange-100 px-3.5 py-2 rounded-xl transition cursor-pointer"
                >
                  {showAddMenu ? '✕ Tutup Menu' : '+ Tambahkan Pesanan'}
                </button>
              </div>

              {/* Panel Tambah Pesanan Cepat */}
              {showAddMenu && (
                <div className="mb-4 p-4 bg-orange-50/60 border border-orange-100/80 rounded-2xl space-y-2.5">
                  <p className="text-[11px] font-black uppercase tracking-wider text-orange-800">Pilih Risol Tambahan:</p>
                  <div className="grid grid-cols-2 gap-2">
                    {QUICK_MENUS.map((menu) => (
                      <button
                        key={menu.id}
                        onClick={() => addQuickItem(menu)}
                        className="flex justify-between items-center p-3 bg-white hover:bg-orange-600 hover:text-white text-slate-800 rounded-xl border border-orange-200/60 text-xs font-bold transition shadow-2xs cursor-pointer group"
                      >
                        <span className="truncate pr-1">{menu.name}</span>
                        <span className="text-[10px] text-orange-600 group-hover:text-white shrink-0 font-extrabold">+{menu.priceFormatted}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              
              {cart.length === 0 ? (
                <div className="text-center py-10 space-y-3 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                  <p className="text-xs text-slate-400 font-bold">Keranjang belanja Anda masih kosong.</p>
                  <button 
                    onClick={() => setShowAddMenu(true)}
                    className="px-4.5 py-2.5 bg-orange-600 text-white text-xs font-black rounded-xl hover:bg-orange-700 transition shadow-md shadow-orange-500/20 cursor-pointer"
                  >
                    + Tambahkan Pesanan Sekarang
                  </button>
                </div>
              ) : (
                <div className="space-y-3 max-h-52 overflow-y-auto pr-2">
                  {cart.map((item) => (
                    <div key={item.id} className="flex justify-between items-center text-xs border-b border-slate-100/80 pb-3">
                      <div className="pr-2">
                        <p className="font-black text-slate-900">{item.name}</p>
                        <p className="text-slate-400 font-bold">{item.priceFormatted || 'Rp ' + item.price.toLocaleString('id-ID')}</p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center border border-slate-200 rounded-xl bg-slate-50 overflow-hidden shadow-2xs">
                          <button 
                            onClick={() => updateQuantity(item.id, -1)}
                            className="px-2.5 py-1 font-black text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                          >
                            -
                          </button>
                          <span className="px-2.5 font-black text-slate-900 text-[11px]">
                            {item.quantity}
                          </span>
                          <button 
                            onClick={() => updateQuantity(item.id, 1)}
                            className="px-2.5 py-1 font-black text-slate-600 hover:bg-slate-200 transition cursor-pointer"
                          >
                            +
                          </button>
                        </div>

                        <span className="font-black text-slate-900 w-16 text-right">
                          Rp {(item.price * item.quantity).toLocaleString('id-ID')}
                        </span>

                        <button 
                          onClick={() => removeItem(item.id)}
                          className="text-slate-300 hover:text-red-500 font-bold p-1 transition cursor-pointer"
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

            <div className="space-y-3.5 pt-5 border-t border-slate-100 text-xs">
              <div className="flex justify-between text-slate-500 font-medium">
                <span>Subtotal Produk</span>
                <span className="font-bold text-slate-800">Rp {subtotal.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between text-slate-500 font-medium">
                <span>{shippingOption === 'pickup' ? 'Ongkir (Ambil di Toko)' : 'Estimasi Ongkir'}</span>
                <span className={`font-bold ${shippingOption === 'pickup' ? 'text-emerald-600' : 'text-slate-800'}`}>
                  {shippingOption === 'pickup' ? 'GRATIS' : `Rp ${shippingCost.toLocaleString('id-ID')}`}
                </span>
              </div>
              {shippingOption === 'delivery' && shippingData.distance !== null && (
                <div className="flex justify-between text-slate-400 text-[10px] font-medium">
                  <span>Jarak dari toko</span>
                  <span>{shippingData.distance} km · ~{shippingData.estimatedTime}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black text-slate-900 pt-3 border-t border-slate-100">
                <span>Total Pembayaran</span>
                <span className="text-orange-600 text-base">Rp {totalPayment.toLocaleString('id-ID')}</span>
              </div>

              <div className="pt-2">
                <label className="block font-extrabold uppercase tracking-wider text-slate-700 mb-2.5">Metode Pembayaran</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('COD')}
                    className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all duration-200 cursor-pointer group ${
                      paymentMethod === 'COD'
                        ? 'border-emerald-500 bg-emerald-50/60 shadow-md shadow-emerald-500/10 scale-[1.02]'
                        : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-100/50'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                      paymentMethod === 'COD' ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30' : 'bg-slate-200/80 text-slate-600 group-hover:bg-slate-300/80'
                    }`}>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                    </div>
                    <div className="text-center">
                      <span className="font-black text-slate-900 block leading-tight">COD</span>
                      <span className="text-[10px] text-slate-400 font-medium block mt-0.5">Bayar di tempat</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('QRIS')}
                    className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all duration-200 cursor-pointer group ${
                      paymentMethod === 'QRIS'
                        ? 'border-orange-500 bg-orange-50/60 shadow-md shadow-orange-500/10 scale-[1.02]'
                        : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-100/50'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                      paymentMethod === 'QRIS' ? 'bg-orange-500 text-white shadow-md shadow-orange-500/30' : 'bg-slate-200/80 text-slate-600 group-hover:bg-slate-300/80'
                    }`}>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
                    </div>
                    <div className="text-center">
                      <span className="font-black text-slate-900 block leading-tight">QRIS</span>
                      <span className="text-[10px] text-slate-400 font-medium block mt-0.5">Scan & bayar instan</span>
                    </div>
                  </button>
                </div>
              </div>

              {paymentMethod === 'COD' && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCodCheckout}
                  className={`w-full mt-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider py-4 rounded-2xl transition shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2.5 text-center block ${
                    cart.length === 0 || isSubmittingOrder || (shippingOption === 'delivery' && (shippingData.loading || shippingData.error)) ? 'opacity-50 pointer-events-none' : 'cursor-pointer hover:scale-[1.01]'
                  }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                  <span>{isSubmittingOrder ? 'Menyimpan Pesanan...' : 'Pesan Sekarang via WhatsApp'}</span>
                </a>
              )}

              {paymentMethod === 'QRIS' && (
                <button
                  type="button"
                  onClick={startQrisPayment}
                  disabled={cart.length === 0 || isSubmittingOrder || (shippingOption === 'delivery' && (shippingData.loading || !!shippingData.error))}
                  className="w-full mt-3 bg-orange-600 hover:bg-orange-700 text-white font-black text-xs uppercase tracking-wider py-4 rounded-2xl transition shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2.5 disabled:opacity-50 cursor-pointer hover:scale-[1.01]"
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
                  <span>{isSubmittingOrder ? 'Menyiapkan Pembayaran...' : 'Lanjutkan ke Pembayaran QRIS'}</span>
                </button>
              )}

              {!paymentMethod && (
                <button
                  type="button"
                  disabled
                  className="w-full mt-3 bg-slate-100 text-slate-400 font-black text-xs uppercase tracking-wider py-4 rounded-2xl cursor-not-allowed border border-slate-200/60"
                >
                  Pilih metode pembayaran dulu
                </button>
              )}
            </div>
          </div>
        </main>
      )}

      {/* ================= TAHAP: MENUNGGU PEMBAYARAN QRIS ================= */}
      {checkoutStage === 'qris_waiting' && (
        <main className="max-w-md w-full mx-auto px-6 py-10 flex-1 flex items-center">
          <div className="w-full bg-white p-8 rounded-3xl border border-slate-100 shadow-xl text-center space-y-6">
            <span className="inline-block text-[10px] font-black uppercase tracking-widest text-orange-600 bg-orange-50 px-3.5 py-1.5 rounded-full">
              Scan Untuk Bayar
            </span>
            <div>
              <h2 className="text-2xl font-black text-slate-900 mt-1">Pembayaran QRIS</h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Scan kode QR di bawah ini pakai aplikasi e-wallet atau m-banking apa saja yang mendukung QRIS.
              </p>
            </div>

            <div className="flex justify-center">
              <div className="p-4 bg-white border-2 border-slate-100 rounded-3xl shadow-md">
                <img src={qrisImageSrc} alt="QRIS Payment" className="w-56 h-56 object-contain rounded-xl" />
              </div>
            </div>

            <div className="bg-orange-50/70 border border-orange-100 rounded-2xl p-4">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-orange-600 mb-1">Total yang Harus Dibayar</p>
              <p className="text-2xl font-black text-slate-900">Rp {totalPayment.toLocaleString('id-ID')}</p>
              <p className="text-[10px] text-slate-400 font-medium mt-1">No. Referensi: #ORD-{pendingOrderId}</p>
            </div>

            <div className="bg-slate-50 border border-slate-200/60 rounded-2xl p-5 flex flex-col items-center gap-3">
              <span className="w-8 h-8 border-[3px] border-slate-200 border-t-orange-500 rounded-full animate-spin"></span>
              <div>
                <p className="text-xs font-black text-slate-700">Menunggu Konfirmasi Pembayaran</p>
                <p className="text-[10px] text-slate-400 font-medium mt-1 leading-relaxed">
                  Halaman ini akan otomatis berubah menjadi struk begitu admin memverifikasi pembayaran Anda diterima. Jangan tutup halaman ini setelah selesai membayar.
                </p>
              </div>
            </div>

            {qrisPollingError && (
              <div className="flex items-center gap-2 justify-center"><svg className="w-3.5 h-3.5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg><p className="text-[10px] text-red-500 font-bold">Gagal memeriksa status pembayaran. Memeriksa ulang otomatis...</p></div>
            )}

            <div className="bg-amber-50 border border-amber-100 rounded-2xl p-3.5 text-left">
              <div className="flex items-start gap-2"><svg className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg><p className="text-[10px] text-amber-800 font-medium leading-relaxed">
                Kalau sudah membayar tapi status tidak berubah dalam beberapa menit, hubungi admin lewat WhatsApp dan sertakan nomor referensi di atas sebagai bukti.
              </p></div>
            </div>

            <button
              type="button"
              onClick={cancelQrisPayment}
              className="w-full bg-white border border-slate-200 text-slate-500 hover:bg-slate-50 font-black text-xs uppercase tracking-wider py-3.5 rounded-xl transition cursor-pointer"
            >
              Batalkan Pesanan
            </button>
          </div>
        </main>
      )}

      {/* ================= TAHAP: STRUK PEMBELIAN ================= */}
      {checkoutStage === 'receipt' && lastOrder && (
        <main className="max-w-md w-full mx-auto px-6 py-10 flex-1">
          <div id="receipt-print-area" className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm space-y-5">
            <div className="text-center space-y-1">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-2xl mb-2">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7"></path>
                </svg>
              </div>
              <h2 className="text-lg font-black text-slate-900">
                {lastOrder.paymentMethod === 'QRIS' ? 'Pembayaran Terverifikasi!' : 'Pesanan Berhasil Dibuat!'}
              </h2>
              <p className="text-xs text-slate-500 font-medium">Simpan atau screenshot struk ini sebagai bukti pemesanan.</p>
            </div>

            {/* Notifikasi Kelola Pesanan */}
            <Link
              href="/orders"
              className="block bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-2xl p-4 transition-all duration-200 shadow-lg shadow-orange-500/20 hover:shadow-xl hover:shadow-orange-500/30 hover:scale-[1.01] cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path>
                  </svg>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-black">Kelola Pesanan Anda</p>
                  <p className="text-[10px] text-white/80 font-medium mt-0.5">Klik di sini untuk melihat status, memperbarui, atau membatalkan pesanan Anda.</p>
                </div>
                <svg className="w-4 h-4 text-white/70 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
                </svg>
              </div>
            </Link>

            {lastOrder.paymentMethod === 'QRIS' ? (
              <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4 flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-orange-500/30">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
                </div>
                <div>
                  <p className="text-xs font-black text-emerald-700">Pembayaran QRIS sudah dikonfirmasi admin</p>
                  <p className="text-[10px] text-emerald-700/80 font-medium leading-relaxed mt-0.5">
                    Admin RisolPro telah mengecek dan memastikan dana Anda diterima. Pesanan sekarang akan segera diproses.
                  </p>
                </div>
              </div>
            ) : (
              <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4 flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-600/30">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                </div>
                <div>
                  <p className="text-xs font-black text-amber-700">Pembayaran dilakukan saat barang tiba (COD)</p>
                  <p className="text-[10px] text-amber-700/80 font-medium leading-relaxed mt-0.5">
                    Siapkan uang pas sejumlah total pembayaran untuk diserahkan ke kurir/admin saat pesanan diantar.
                  </p>
                </div>
              </div>
            )}

            <div className="border-t border-b border-dashed border-slate-200 py-4 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400 font-medium">No. Pesanan</span>
                <span className="font-black text-slate-900">#ORD-{lastOrder.id}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400 font-medium">Tanggal</span>
                <span className="font-bold text-slate-700">{lastOrder.date.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between text-xs items-center">
                <span className="text-slate-400 font-medium">Metode Bayar</span>
                <span className="font-bold text-slate-700 inline-flex items-center gap-1.5">
                  {lastOrder.paymentMethod === 'QRIS' ? (
                    <>
                      <span className="w-4 h-4 rounded-md bg-orange-500 text-white flex items-center justify-center">
                        <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
                      </span>
                      QRIS
                    </>
                  ) : (
                    <>
                      <span className="w-4 h-4 rounded-md bg-emerald-600 text-white flex items-center justify-center">
                        <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                      </span>
                      COD
                    </>
                  )}
                </span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400 font-medium">Status Pembayaran</span>
                <span className={`font-black ${lastOrder.paymentMethod === 'QRIS' ? 'text-emerald-600' : 'text-amber-600'}`}>{lastOrder.status}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400 font-medium">Status Pesanan</span>
                <span className="font-bold text-blue-600">Menunggu Diproses Admin</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Detail Pemesan</p>
              <p className="text-xs font-bold text-slate-800">{lastOrder.name}</p>
              <p className="text-xs text-slate-500">{lastOrder.phone}</p>
              <p className="text-xs text-slate-500">{lastOrder.address}</p>
            </div>

            <div className="border-t border-dashed border-slate-200 pt-4 space-y-2.5">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Rincian Pesanan</p>
              {lastOrder.items.map((item: any, idx: number) => (
                <div key={idx} className="flex justify-between text-xs">
                  <span className="text-slate-600 font-medium">{item.name} <span className="text-slate-400">x{item.quantity}</span></span>
                  <span className="font-bold text-slate-800">Rp {(item.price * item.quantity).toLocaleString('id-ID')}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-slate-200 pt-4 space-y-2">
              <div className="flex justify-between text-xs text-slate-500 font-medium">
                <span>Subtotal</span>
                <span>Rp {lastOrder.subtotal.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-500 font-medium">
                <span>{lastOrder.shippingOption === 'pickup' ? 'Ongkir (Ambil di Toko)' : 'Ongkir'}</span>
                <span className={lastOrder.shippingOption === 'pickup' ? 'text-emerald-600 font-bold' : ''}>
                  {lastOrder.shippingOption === 'pickup' ? 'GRATIS' : `Rp ${lastOrder.shippingCost.toLocaleString('id-ID')}`}
                </span>
              </div>
              {lastOrder.shippingOption === 'delivery' && lastOrder.shippingDistance && (
                <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                  <span>Jarak dari toko</span>
                  <span>{lastOrder.shippingDistance} km · ~{lastOrder.shippingEstimatedTime}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black text-slate-900 pt-2 border-t border-slate-100">
                <span>Total</span>
                <span className="text-orange-600">Rp {lastOrder.total.toLocaleString('id-ID')}</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase tracking-wider py-3.5 rounded-xl transition cursor-pointer flex items-center justify-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path>
                </svg>
                <span>Cetak / Simpan Struk</span>
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={startNewOrder}
                  className="bg-orange-50 text-orange-600 hover:bg-orange-100 font-black text-xs uppercase tracking-wider py-3.5 rounded-xl transition cursor-pointer"
                >
                  Pesan Lagi
                </button>
                <Link
                  href="/"
                  className="bg-slate-100 text-slate-600 hover:bg-slate-200 font-black text-xs uppercase tracking-wider py-3.5 rounded-xl transition text-center flex items-center justify-center"
                >
                  Ke Beranda
                </Link>
              </div>
            </div>
          </div>
        </main>
      )}

      <footer className="py-6 text-center text-slate-400 text-xs font-medium bg-white border-t border-slate-100 print:hidden">
        &copy; 2026 RisolPro Indonesia. All rights reserved.
      </footer>
    </div>
  );
}