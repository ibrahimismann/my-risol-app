// app/checkout/page.tsx
'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/Lib/supabase';
import { useSessionGuard } from '@/Lib/session-guard';
type ShippingOption = 'pickup' | 'delivery' | null;

// 🛒 Menu tambahan di checkout. ID & gambar mengikuti produk fallback di
// halaman utama — dan saat runtime dioverride data asli dari Supabase
// (lihat useEffect loadQuickMenus) supaya id/gambar selalu sinkron dengan DB.
const QUICK_MENUS = [
  { id: 3, name: 'Risol Vegetables', price: 2500, priceFormatted: 'Rp 2.500', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=200&q=80' },
  { id: 1, name: 'Risol Mayo Spesial', price: 3500, priceFormatted: 'Rp 3.500', image: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=200&q=80' },
  { id: 2, name: 'Risol Pedas Mercon', price: 3000, priceFormatted: 'Rp 3.000', image: 'https://images.unsplash.com/photo-1541529086526-db283c563270?auto=format&fit=crop&w=200&q=80' },
  { id: 4, name: 'Risol Keju Mozzarella', price: 4000, priceFormatted: 'Rp 4.000', image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=200&q=80' },
];

type PaymentMethod = 'COD' | 'QREWALLET' | null;
type CheckoutStage = 'form' | 'qrewallet_waiting' | 'receipt';

export default function CheckoutPage() {
  // Penjaga sesi — kalau akun ini dihapus admin, user otomatis keluar
  // dan seluruh datanya dibersihkan (lihat Lib/session-guard.ts).
  useSessionGuard();
  const router = useRouter();
  const [cart, setCart] = useState<any[]>([]);
  const [userData, setUserData] = useState({ name: '', email: '', phone: '', address: '' });
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(null);
  const [checkoutStage, setCheckoutStage] = useState<CheckoutStage>('form');
  const [lastOrder, setLastOrder] = useState<any>(null);

  const [shippingOption, setShippingOption] = useState<ShippingOption>(null);
  // 🖼️ Menu tambahan pakai data produk asli dari Supabase (id, harga, gambar)
  // supaya item yang ditambahkan punya gambar & id yang sama dengan katalog.
  const [quickMenus, setQuickMenus] = useState(QUICK_MENUS);
  // 💳 Gambar QR E-Wallet yang tampil di halaman ini — dikelola admin lewat
  // Dashboard > Pengaturan (tabel "store_settings", lihat supabase-qr-settings.sql).
  const [qrImageUrl, setQrImageUrl] = useState('');
  // 🔤 Payload QRIS statis milik merchant (kolom qr_payload). Kalau ada, checkout
  // TIDAK memakai gambar QR statis, tapi QRIS dinamis yang nominalnya sudah
  // terisi otomatis sesuai total pesanan (lihat app/api/qris/dynamic).
  const [qrPayload, setQrPayload] = useState('');
  // 💳 QRIS dinamis dari payment gateway (Midtrans) — kalau aktif, pembayaran
  // terverifikasi otomatis lewat webhook, bukan diklik admin.
  const [gatewayQrUrl, setGatewayQrUrl] = useState('');
  // Admin bisa menonaktifkan pembayaran QR sementara (mis. QRIS belum terdaftar).
  const [qrEnabled, setQrEnabled] = useState(true);

  // 🛡️ Admin (role='seller') mode review saja: halaman checkout tidak bisa dibuka.
  // Melihat web boleh, transaksi tidak. Lempar balik ke dashboard.
  useEffect(() => {
    try {
      const session = JSON.parse(localStorage.getItem('user_session') || 'null');
      if (session?.role === 'seller') {
        router.replace('/seller/dashboard');
      }
    } catch {}
  }, [router]);

  useEffect(() => {
    const loadQuickMenus = async () => {
      const { data } = await supabase
        .from('products')
        .select('id, name, price, image')
        .order('id', { ascending: true })
        .limit(4);
      if (data && data.length > 0) {
        setQuickMenus(data.map((row: any) => ({
          id: row.id,
          name: row.name,
          price: Number(row.price),
          priceFormatted: `Rp ${Number(row.price).toLocaleString('id-ID')}`,
          image: row.image || '',
        })));
      }
    };
    loadQuickMenus();
  }, []);

  // Muat gambar + status QR E-Wallet yang diatur admin setiap kali checkout dibuka.
  useEffect(() => {
    const loadQrSettings = async () => {
      // select('*') supaya tetap jalan walau kolom qr_enabled belum ada di database.
      const { data, error } = await supabase
        .from('store_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (error) {
        console.error('[Checkout] Gagal memuat QR E-Wallet:', error);
        return;
      }
      if (data) {
        if (data.qr_image_url) setQrImageUrl(String(data.qr_image_url).trim());
        if (data.qr_payload) setQrPayload(String(data.qr_payload).trim());
        setQrEnabled(data.qr_enabled !== false);
        // Kalau QR dinonaktifkan, batalkan pilihan QR yang mungkin sudah terlanjur aktif.
        if (data.qr_enabled === false) setPaymentMethod(null);
      }
    };
    loadQrSettings();
  }, []);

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



  // 🧹 Bersihkan sisa notifikasi "Menunggu Konfirmasi" untuk pesanan QR yang
  // sudah tidak ada di DB (sisa pembatalan / data test lama) — supaya lonceng
  // gak nyimpen notif pending dari pembayaran yang sudah dibatalkan.
  useEffect(() => {
    if (!userData.phone) return;
    const cleanupStaleQrNotifs = async () => {
      const notifKey = `notifications_${userData.phone}`;
      let existing: any[] = [];
      try {
        existing = JSON.parse(localStorage.getItem(notifKey) || '[]');
      } catch {
        return;
      }
      if (!Array.isArray(existing)) return;

      const pendingNotifs = existing.filter((n: any) => n.status === 'Menunggu Konfirmasi');
      if (pendingNotifs.length === 0) return;

      // Cek mana yang masih ada di DB; yang sudah terhapus berarti dibatalkan
      const numericIds = pendingNotifs.map((n: any) => n.orderId).filter((id: any) => typeof id === 'number');
      const alive = new Set<number>();
      if (numericIds.length > 0) {
        const { data } = await supabase.from('orders').select('id').in('id', numericIds);
        (data || []).forEach((o: any) => alive.add(o.id));
      }
      const cleaned = existing.filter(
        (n: any) => n.status !== 'Menunggu Konfirmasi' || alive.has(n.orderId)
      );
      if (cleaned.length !== existing.length) {
        localStorage.setItem(notifKey, JSON.stringify(cleaned));
      }
    };
    cleanupStaleQrNotifs();
  }, [userData.phone]);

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
  const totalPayment = subtotal;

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
    message += `- Subtotal: Rp ${subtotal.toLocaleString('id-ID')}\n`;
    if (shippingOption === 'delivery') {
      message += `- Pengiriman: *Diantar ke Lokasi (ongkir ditanggung pembeli — dibayar langsung ke kurir)*\n`;
    } else {
      message += `- Pengiriman: *Ambil Sendiri di Toko (GRATIS ONGKIR)*\n`;
    }
    message += `- *Total: Rp ${totalPayment.toLocaleString('id-ID')}*\n\n`;
    message += `Metode Pembayaran: ${paymentMethod === 'COD' ? 'COD (Bayar di Tempat)' : 'QR E-Wallet (Bayar via QR Code)'}\n\n`;
    message += `Mohon segera diproses ya kak, terima kasih!`;
    return message;
  };

  const adminPhone = '6281314527940'; // 0813-1452-7940 (format internasional utk wa.me)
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

  const buildReceiptData = (orderId: number | string, method: 'COD' | 'QREWALLET', status: string) => ({    id: orderId, date: new Date(), name: userData.name || '-', phone: userData.phone || '-',
    address: userData.address || '-', items: cart.map((item) => ({ ...item })),
    subtotal, shippingOption, total: totalPayment,
    paymentMethod: method, status,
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
          // 📦 Simpan cara pengiriman yang dipilih user ('pickup' | 'delivery')
          // supaya admin & email notifikasi tahu pesanan ini diantar / diambil.
          shipping_option: shippingOption || null,
          products: cart.map((item) => ({ id: item.id, name: item.name, quantity: item.quantity, price: item.price })),
        })
        .select()
        .single();

      if (error) {
        console.error('Gagal menyimpan pesanan ke Supabase:', error);
      } else if (data) {
        insertedId = data.id;

        // 🗄️ Arsip lokal sejak pesanan lahir — riwayat tetap bisa dilihat
        // pembeli di /orders walaupun admin menghapusnya dari dashboard.
        if (userData.phone) {
          try {
            const cacheKey = `orders_cache_${userData.phone}`;
            const cached = JSON.parse(localStorage.getItem(cacheKey) || '[]');
            const list = Array.isArray(cached) ? cached : [];
            if (!list.some((c: { id: number | string }) => c.id === data.id)) {
              localStorage.setItem(cacheKey, JSON.stringify([data, ...list]));
            }
          } catch {}
        }

        // 🔔 Push "PESANAN MASUK" ke Chrome admin — isi detail pesanan lengkap
        // (pembeli, alamat, item, total, metode bayar). Server ambil ulang
        // data dari DB berdasarkan id, payload di bawah cuma cadangan.
        fetch('/api/push/notify-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: data.id,
            order: {
              buyer_name: userData.name || '-',
              phone: userData.phone || '-',
              address: userData.address || '-',
              payment_method: 'COD',
              total_price: totalPayment,
              status: 'Pending',
              shipping_option: shippingOption || null,
              products: cart.map((item) => ({ name: item.name, quantity: item.quantity, price: item.price })),
            },
          }),
        }).catch(() => {});
      }
    } catch (err) {
      console.error('Gagal menyimpan pesanan:', err);
    }

    // 🔔 Buat notifikasi pesanan masuk di lonceng user
    if (userData.phone) {
      const notifKey = `notifications_${userData.phone}`;
      const existing = JSON.parse(localStorage.getItem(notifKey) || '[]');
      existing.unshift({
        id: Date.now(),
        orderId: insertedId,
        message: `Pesanan #ORD-${insertedId} berhasil dibuat! Menunggu diproses admin.`,
        status: 'Pending',
        read: false,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem(notifKey, JSON.stringify(existing.slice(0, 20)));
    }

    // 📧 Email konfirmasi "Pesanan Diterima" langsung ke inbox email pembeli
    if (userData.email) {
      fetch('/api/send-order-confirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: userData.name,
          email: userData.email,
          orderId: insertedId,
          totalPrice: totalPayment,
          paymentMethod: 'COD',
          address: userData.address,
          shippingOption: shippingOption || null,
          items: cart.map((item) => ({ name: item.name, quantity: item.quantity, price: item.price })),
        }),
      }).catch(() => {});
    }

    // 🔔 Push notification ke HP pembeli: pesanan berhasil dibuat (COD)
    if (userData.phone) {
      fetch('/api/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userKey: userData.phone,
          title: `Pesanan #ORD-${insertedId} berhasil dibuat!`,
          body: 'Pesanan kamu menunggu konfirmasi admin. Kami kabari lagi begitu diproses ya!',
          url: `/orders?orderId=${insertedId}`,
          tag: `order-${insertedId}-Pending`,
        }),
      }).catch(() => {});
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
  const [qrPollingError, setQrPollingError] = useState(false);

  // 📱 Checkout QR E-Wallet: pesanan LANGSUNG dimasukkan ke database dengan status
  // "Menunggu Konfirmasi" — jadi langsung muncul di dashboard admin buat diverifikasi.
  // Setelah admin verifikasi (payment_verified = true), struk otomatis muncul di sini.
  const startQrEwalletPayment = async () => {
    if (!qrEnabled) {
      alert('Pembayaran QR E-Wallet sedang dinonaktifkan sementara oleh admin. Silakan pilih COD (bayar di tempat).');
      return;
    }
    if (cart.length === 0) {
      alert('Keranjang belanja Anda masih kosong!');
      return;
    }
    if (isSubmittingOrder) return;

    // 🔒 Validasi stok sebelum checkout QR E-Wallet
    const { data: stockCheckQr } = await supabase.from('products').select('id, name, stock');
    if (stockCheckQr) {
      const stockMap = new Map(stockCheckQr.map((s: any) => [s.id, s.stock ?? 999]));
      for (const item of cart) {
        const available = stockMap.get(item.id) ?? 999;
        if (item.quantity > available) {
          alert(`Stok "${item.name}" tidak cukup! Tersedia: ${available}, kamu pesan: ${item.quantity}. Kurangi jumlah pesanan.`);
          return;
        }
      }
    }

    setIsSubmittingOrder(true);
    setQrPollingError(false);
    setGatewayQrUrl('');

    // 🗄️ Masukkan pesanan ke DB sekarang — status "Menunggu Konfirmasi" +
    // payment_verified = false. Admin tinggal klik "Verifikasi" di dashboard.
    let insertedOrderId: number | string = `QREW-${Date.now()}`;
    try {
      const { data, error } = await supabase
        .from('orders')
        .insert({
          buyer_name: userData.name || '-',
          email: userData.email || '',
          phone: userData.phone || '-',
          address: userData.address || '-',
          payment_method: 'QR E-Wallet',
          total_price: totalPayment,
          status: 'Menunggu Konfirmasi',
          payment_verified: false,
          shipping_option: shippingOption || null,
          products: cart.map((item) => ({ id: item.id, name: item.name, quantity: item.quantity, price: item.price })),
        })
        .select()
        .single();
      if (error) {
        console.error('Gagal menyimpan pesanan QR ke Supabase:', error);
      } else if (data) {
        insertedOrderId = data.id;

        // 🗄️ Arsip lokal sejak pesanan lahir — riwayat tetap bisa dilihat
        // pembeli di /orders walaupun admin menghapusnya dari dashboard.
        if (userData.phone) {
          try {
            const cacheKey = `orders_cache_${userData.phone}`;
            const cached = JSON.parse(localStorage.getItem(cacheKey) || '[]');
            const list = Array.isArray(cached) ? cached : [];
            if (!list.some((c: { id: number | string }) => c.id === data.id)) {
              localStorage.setItem(cacheKey, JSON.stringify([data, ...list]));
            }
          } catch {}
        }

        // 🔔 Push "PESANAN MASUK" ke Chrome admin — pesanan QR langsung
        // nongol supaya admin tahu ada pembayaran yang harus diverifikasi.
        // Notifikasi dikirim di sini (saat insert), BUKAN saat pembayaran
        // terverifikasi, karena justru di titik inilah admin perlu bertindak.
        fetch('/api/push/notify-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: data.id,
            order: {
              buyer_name: userData.name || '-',
              phone: userData.phone || '-',
              address: userData.address || '-',
              payment_method: 'QR E-Wallet',
              total_price: totalPayment,
              status: 'Menunggu Konfirmasi',
              shipping_option: shippingOption || null,
              products: cart.map((item) => ({ name: item.name, quantity: item.quantity, price: item.price })),
            },
          }),
        }).catch(() => {});
      }
    } catch (err) {
      console.error('Gagal menyimpan pesanan QR:', err);
    }

    // 💳 Minta QRIS dinamis resmi dari payment gateway (kalau dikonfigurasi).
    // Keuntungannya: pembayaran terverifikasi OTOMATIS lewat webhook
    // (/api/payment/webhook) — admin tidak perlu klik "Verifikasi Bayar".
    // Kalau gateway belum diatur / gagal, checkout tetap jalan pakai QRIS lokal.
    if (typeof insertedOrderId === 'number') {
      try {
        const payRes = await fetch('/api/payment/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: insertedOrderId }),
        });
        const payData = await payRes.json().catch(() => null);
        if (payData?.qrUrl) {
          setGatewayQrUrl(String(payData.qrUrl));
        } else if (payData?.error) {
          console.warn('[Checkout] QRIS gateway tidak aktif:', payData.error);
        }
      } catch (err) {
        console.warn('[Checkout] Gagal menghubungi payment gateway:', err);
      }
    }

    // Simpan id pesanan di localStorage buat jaga-jaga kalau halaman ke-reload
    // saat user masih melihat QR — polling tetap lanjut setelah reload.
    localStorage.setItem('qrewallet_pending_order', JSON.stringify({ orderId: insertedOrderId }));

    // 🔕 SENGAJA TIDAK BIKIN NOTIFIKASI DI SINI. Pesanan QR yang masih
    // menunggu pembayaran/verifikasi tidak memunculkan notif apa pun —
    // kalau user membatalkan, tidak ada notif palsu yang tersisa.
    // Notifikasi baru muncul saat pembayaran terverifikasi admin
    // (lihat useEffect polling di bawah).

    setPendingOrderId(insertedOrderId);
    setCheckoutStage('qrewallet_waiting');
    setIsSubmittingOrder(false);
  };

  useEffect(() => {
    if (checkoutStage !== 'qrewallet_waiting' || !pendingOrderId) return;

    const interval = setInterval(async () => {
      // Cek langsung pesanan ini di DB: apakah admin sudah verifikasi pembayaran?
      const { data, error } = await supabase
        .from('orders')
        .select('id, payment_verified, status')
        .eq('id', pendingOrderId)
        .single();

      if (error) {
        // PGRST116 = baris belum/terjadi kesalahan kecil — biarkan polling lanjut,
        // error lain tampilkan warning kecil di bawah QR.
        if ((error as any)?.code === 'PGRST116') {
          setQrPollingError(false);
        } else {
          setQrPollingError(true);
        }
        return;
      }
      if (!data || !data.payment_verified) {
        // Admin belum verifikasi — terus polling
        setQrPollingError(false);
        return;
      }
      setQrPollingError(false);

      // Admin sudah konfirmasi — pesanan masuk ke DB!
      clearInterval(interval);

      // 🔔 Buat notifikasi pembayaran terverifikasi di lonceng user
      if (userData.phone) {
        const notifKey = `notifications_${userData.phone}`;
        const existing = JSON.parse(localStorage.getItem(notifKey) || '[]');
        existing.unshift({
          id: Date.now(),
          orderId: data.id,
          message: `Pembayaran QR E-Wallet Pesanan #ORD-${data.id} terverifikasi! Pesanan sedang diproses.`,
          status: 'Diproses',
          read: false,
          createdAt: new Date().toISOString(),
        });
        localStorage.setItem(notifKey, JSON.stringify(existing.slice(0, 20)));
      }

      // 📧 Email konfirmasi "Pesanan Diterima" ke inbox email pembeli (QR terverifikasi)
      if (userData.email) {
        fetch('/api/send-order-confirmation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: userData.name,
            email: userData.email,
            orderId: data.id,
            totalPrice: totalPayment,
            paymentMethod: 'QR E-Wallet',
            address: userData.address,
            shippingOption: shippingOption || null,
            items: cart.map((item) => ({ name: item.name, quantity: item.quantity, price: item.price })),
          }),
        }).catch(() => {});
      }

      // 🔔 Push notification ke HP pembeli: pembayaran terverifikasi
      if (userData.phone) {
        fetch('/api/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userKey: userData.phone,
            title: `Pembayaran QR E-Wallet #ORD-${data.id} terverifikasi!`,
            body: 'Pesanan kamu langsung diproses oleh dapur kami. Pantau statusnya di sini ya!',
            url: `/orders?orderId=${data.id}`,
            tag: `order-${data.id}-Diproses`,
          }),
        }).catch(() => {});
      }

      setLastOrder(buildReceiptData(data.id, 'QREWALLET', 'Lunas — Terverifikasi Admin'));
      const cartKey = getCartKey();
      if (cartKey) localStorage.removeItem(cartKey);
      localStorage.removeItem('qrewallet_pending_order');
      setCheckoutStage('receipt');
    }, 3000);

    return () => clearInterval(interval);
  }, [checkoutStage, pendingOrderId]);

  const cancelQrPayment = async () => {
    // 🗑️ Pesanan sudah masuk DB dengan status "Menunggu Konfirmasi" —
    // hapus dari DB biar gak jadi sampah data, lalu kembali ke form.
    if (pendingOrderId && typeof pendingOrderId === 'number') {
      await supabase.from('orders').delete().eq('id', pendingOrderId);
    }

    // 🗄️ Buang juga dari arsip lokal `orders_cache_<phone>` — kalau
    // dibiarkan, riwayat di /orders TETAP menampilkan pesanan ini
    // selamanya, karena fetchOrders sengaja mempertahankan pesanan yang
    // sudah tidak ada di database (arsip untuk pesanan yang dihapus admin).
    // Pesanan yang batal bayar bukan arsip — dia harus hilang total.
    if (userData.phone && pendingOrderId) {
      try {
        const cacheKey = `orders_cache_${userData.phone}`;
        const cached = JSON.parse(localStorage.getItem(cacheKey) || '[]');
        if (Array.isArray(cached)) {
          const cleaned = cached.filter((o: { id: number | string }) => String(o.id) !== String(pendingOrderId));
          if (cleaned.length !== cached.length) {
            localStorage.setItem(cacheKey, JSON.stringify(cleaned));
          }
        }
      } catch {}
    }

    // 🔕 Pembayaran dibatalkan: buang juga notifikasi lonceng
    // "menunggu konfirmasi" yang tadi dibuat, biar gak nyimpen notif
    // pending untuk pesanan yang sudah dibatalkan/dihapus.
    if (userData.phone && pendingOrderId) {
      const notifKey = `notifications_${userData.phone}`;
      const existing: any[] = JSON.parse(localStorage.getItem(notifKey) || '[]');
      const cleaned = existing.filter(
        (n) => !(n.orderId === pendingOrderId && n.status === 'Menunggu Konfirmasi')
      );
      if (cleaned.length !== existing.length) {
        localStorage.setItem(notifKey, JSON.stringify(cleaned));
      }
    }

    localStorage.removeItem('qrewallet_pending_order');
    setPendingOrderId(null);
    setGatewayQrUrl('');
    setCheckoutStage('form');
  };

  const startNewOrder = () => {
    setCheckoutStage('form');
    setPaymentMethod(null);
    setLastOrder(null);
    setPendingOrderId(null);
    setGatewayQrUrl('');
  };

  const qrPlaceholderData = encodeURIComponent(
    `RisolPro Pembayaran | Total: Rp${totalPayment.toLocaleString('id-ID')} | ${userData.name || 'Pelanggan'}`
  );
  // ✅ API QR code ini gratis & tanpa kredensial (api.qrserver.com) — gak perlu API key buat generate QR
  // Urutan prioritas QR yang tampil:
  //   1. qr_payload ada  → QRIS DINAMIS, nominal total pesanan sudah tertanam
  //   2. qr_image_url ada → gambar QR statis dari admin (nominal diketik pembeli)
  //   3. dua-duanya kosong → QR placeholder (bukan pembayaran sungguhan)
  const qrIsGateway = Boolean(gatewayQrUrl);
  const qrIsDynamic = !qrIsGateway && Boolean(qrPayload) && totalPayment > 0;
  const qrImageSrc = qrIsGateway
    ? gatewayQrUrl
    : qrIsDynamic
      ? `/api/qris/dynamic?amount=${totalPayment}`
      : qrImageUrl || `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${qrPlaceholderData}`;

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
        <Link href="/" className="text-xs font-bold text-slate-600 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 rounded-xl transition duration-200">
          &larr; Beranda
        </Link>
      </nav>

      {/* ================= TAHAP: FORM CHECKOUT ================= */}
      {checkoutStage === 'form' && (
        <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-start">
          {/* Detail Pengiriman — di mobile tampil setelah Ringkasan Pesanan */}
          <div className="order-2 md:order-1 bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-xl shadow-slate-100 space-y-5 sm:space-y-6">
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
                  placeholder="Contoh: jl cimpaeun kecamatan tapos kota depok jawa barat"
                />
                <p className="text-[9px] text-slate-400 mt-1 font-medium">Tulis alamat lengkap: nama jalan, RT/RW, kecamatan, kota, provinsi. Untuk mempermudah kurir untuk mengantarkan pesanan ke lokasi Anda.</p>
              </div>

              {/* Opsi Pengiriman */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 block">Cara Pengiriman</label>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setShippingOption('pickup')}
                    className={`flex flex-col items-center gap-1.5 p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                      shippingOption === 'pickup' ? 'border-emerald-500 bg-emerald-50 shadow-md shadow-emerald-500/10' : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}>
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${shippingOption === 'pickup' ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" /></svg>
                    </div>
                    <span className="text-xs font-black text-slate-900">Ambil di Toko</span>
                    <span className="text-[10px] text-emerald-600 font-bold">Gratis Ongkir</span>
                  </button>
                  <button type="button" onClick={() => setShippingOption('delivery')}
                    className={`flex flex-col items-center gap-1.5 p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                      shippingOption === 'delivery' ? 'border-orange-500 bg-orange-50 shadow-md shadow-orange-500/10' : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}>
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${shippingOption === 'delivery' ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H18.75m-7.5-3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>
                    </div>
                    <span className="text-xs font-black text-slate-900">Diantar</span>
                    <span className="text-[10px] text-orange-600 font-bold">Bayar Ongkir ke Kurir</span>
                  </button>
                </div>
                {shippingOption === 'delivery' && (
                  <div className="mt-2.5 p-3 bg-amber-50 border border-amber-200/60 rounded-xl flex items-start gap-2">
                    <svg className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" /></svg>
                    <p className="text-[10px] text-amber-700 font-bold leading-relaxed">Siapkan uang untuk ongkir yang akan dibayar langsung ke kurir saat barang sampai.</p>
                  </div>
                )}

              </div>

            </div>
          </div>

          {/* Ringkasan Pesanan & Tambah Menu — tampil paling atas di mobile */}
          <div className="order-1 md:order-2 bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-xl shadow-slate-100 space-y-5 sm:space-y-6">
            <div>
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl sm:text-2xl font-black text-slate-900">Ringkasan Pesanan</h2>
                <button 
                  onClick={() => setShowAddMenu(!showAddMenu)}
                  className="text-xs font-black bg-orange-50 text-orange-600 hover:bg-orange-100 px-3.5 py-2 rounded-xl transition cursor-pointer"
                >
                  {showAddMenu ? 'Tutup Menu' : '+ Tambahkan Pesanan'}
                </button>
              </div>

              {/* Panel Tambah Pesanan Cepat */}
              {showAddMenu && (
                <div className="mb-4 p-4 bg-orange-50/60 border border-orange-100/80 rounded-2xl space-y-2.5">
                  <p className="text-[11px] font-black uppercase tracking-wider text-orange-800">Pilih Risol Tambahan:</p>
                  <div className="grid grid-cols-2 gap-2">
                    {quickMenus.map((menu) => (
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
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {cart.map((item) => (
                    <div key={item.id} className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50/80 border border-slate-100">
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-orange-100 shrink-0 flex items-center justify-center">
                        {item.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.image} alt={item.name} className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 text-orange-300" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" ry="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></svg>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="font-black text-slate-900 text-xs truncate">{item.name}</p>
                        <p className="text-[10px] text-slate-400 font-bold">{item.priceFormatted || 'Rp ' + item.price.toLocaleString('id-ID')}</p>
                        <div className="flex items-center gap-2 mt-1.5">
                          <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
                            <button
                              onClick={() => updateQuantity(item.id, -1)}
                              className="w-7 h-7 flex items-center justify-center font-black text-slate-500 hover:bg-orange-50 hover:text-orange-600 transition cursor-pointer text-xs"
                              aria-label={`Kurangi ${item.name}`}
                            >
                              −
                            </button>
                            <span className="w-7 h-7 flex items-center justify-center font-black text-slate-900 text-[11px] border-x border-slate-200">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => updateQuantity(item.id, 1)}
                              className="w-7 h-7 flex items-center justify-center font-black text-slate-500 hover:bg-orange-50 hover:text-orange-600 transition cursor-pointer text-xs"
                              aria-label={`Tambah ${item.name}`}
                            >
                              +
                            </button>
                          </div>
                          <button
                            onClick={() => removeItem(item.id)}
                            className="text-slate-300 hover:text-red-500 transition cursor-pointer p-1"
                            title="Hapus"
                            aria-label={`Hapus ${item.name}`}
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /></svg>
                          </button>
                        </div>
                      </div>

                      <span className="font-black text-slate-900 text-xs shrink-0 self-start pt-0.5">
                        Rp {(item.price * item.quantity).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Metode Pembayaran — kartu terpisah paling bawah, setelah cara pengiriman */}
          <div className="order-3 md:col-span-2 bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-xl shadow-slate-100 space-y-3.5 text-xs">

              {shippingOption === 'delivery' && (
                <div className="p-2.5 bg-amber-50 border border-amber-200/60 rounded-xl">
                  <p className="text-[10px] text-amber-700 font-bold">Ongkir dibayar ke kurir saat barang sampai</p>
                </div>
              )}
              <div className="flex justify-between text-sm font-black text-slate-900">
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
                    onClick={() => { if (qrEnabled) setPaymentMethod('QREWALLET'); }}
                    disabled={!qrEnabled}
                    aria-disabled={!qrEnabled}
                    title={qrEnabled ? undefined : 'Pembayaran QR E-Wallet sedang dinonaktifkan sementara'}
                    className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all duration-200 group ${
                      !qrEnabled
                        ? 'border-slate-200/80 bg-slate-100/60 opacity-60 cursor-not-allowed'
                        : paymentMethod === 'QREWALLET'
                          ? 'border-orange-500 bg-orange-50/60 shadow-md shadow-orange-500/10 scale-[1.02] cursor-pointer'
                          : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-100/50 cursor-pointer'
                    }`}
                  >
                    <div className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                      !qrEnabled
                        ? 'bg-slate-200 text-slate-400'
                        : paymentMethod === 'QREWALLET'
                          ? 'bg-orange-500 text-white shadow-md shadow-orange-500/30'
                          : 'bg-slate-200/80 text-slate-600 group-hover:bg-slate-300/80'
                    }`}>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
                    </div>
                    <div className="text-center">
                      <span className={`font-black block leading-tight ${qrEnabled ? 'text-slate-900' : 'text-slate-500'}`}>QR E-Wallet</span>
                      <span className={`text-[10px] font-medium block mt-0.5 ${qrEnabled ? 'text-slate-400' : 'text-amber-600 font-bold'}`}>
                        {qrEnabled ? 'Scan & bayar instan' : 'Nonaktif sementara'}
                      </span>
                    </div>
                  </button>
                </div>

                {/* Penjelasan kenapa QR tidak bisa dipilih */}
                {!qrEnabled && (
                  <div className="mt-3 flex items-start gap-2.5 bg-amber-50 border border-amber-100 rounded-xl p-3.5">
                    <svg className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="text-[10px] text-amber-800 font-medium leading-relaxed">
                      Pembayaran <b>QR E-Wallet</b> sedang dinonaktifkan sementara oleh pemilik usaha karena QRIS/e-wallet untuk menerima pembayaran belum terdaftar. Sementara ini silakan pilih <b>COD (bayar di tempat)</b> atau hubungi admin lewat WhatsApp.
                    </p>
                  </div>
                )}
              </div>

              {paymentMethod === 'COD' && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleCodCheckout}
                  className={`w-full mt-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider py-4 rounded-2xl transition shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2.5 text-center block ${
                    cart.length === 0 || isSubmittingOrder || !shippingOption ? 'opacity-50 pointer-events-none' : 'cursor-pointer hover:scale-[1.01]'
                  }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                  <span>{isSubmittingOrder ? 'Menyimpan Pesanan...' : 'Pesan Sekarang via WhatsApp'}</span>
                </a>
              )}

              {paymentMethod === 'QREWALLET' && qrEnabled && (
                <button
                  type="button"
                  onClick={startQrEwalletPayment}
                  disabled={cart.length === 0 || isSubmittingOrder || !shippingOption}
                  className="w-full mt-3 bg-orange-600 hover:bg-orange-700 text-white font-black text-[10px] min-[360px]:text-[11px] uppercase tracking-wide py-4 rounded-2xl transition shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer hover:scale-[1.01]"
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
                  <span className="whitespace-nowrap">{isSubmittingOrder ? 'Menyiapkan Pembayaran...' : 'Lanjutkan ke Pembayaran QR E-Wallet'}</span>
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
        </main>
      )}

      {/* ================= TAHAP: MENUNGGU PEMBAYARAN QR E-WALLET ================= */}
      {checkoutStage === 'qrewallet_waiting' && (
        <main className="max-w-md w-full mx-auto px-6 py-10 flex-1 flex items-center">
          <div className="w-full bg-white p-8 rounded-3xl border border-slate-100 shadow-xl text-center space-y-6">
            <span className="inline-block text-[10px] font-black uppercase tracking-widest text-orange-600 bg-orange-50 px-3.5 py-1.5 rounded-full">
              Scan Untuk Bayar
            </span>
            <div>
              <h2 className="text-2xl font-black text-slate-900 mt-1">Pembayaran QR E-Wallet</h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Scan kode QR di bawah ini pakai aplikasi e-wallet atau m-banking apa saja (GoPay, OVO, DANA, ShopeePay, dll).
              </p>
            </div>

            <div className="flex justify-center">
              <div className="p-4 bg-white border-2 border-slate-100 rounded-3xl shadow-md">
                <img src={qrImageSrc} alt="QR E-Wallet Payment" className="w-56 h-56 object-contain rounded-xl" />
              </div>
            </div>

            {qrIsGateway ? (
              <p className="text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2">
                Nominal sudah otomatis terisi, dan pembayaran diverifikasi otomatis — struk muncul begitu dana masuk.
              </p>
            ) : qrIsDynamic ? (
              <p className="text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2">
                Nominal pembayaran sudah otomatis terisi saat kamu scan — tidak perlu mengetik jumlahnya.
              </p>
            ) : (
              <p className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                Nominal belum otomatis: ketik <b>Rp {totalPayment.toLocaleString('id-ID')}</b> sesuai total di atas setelah scan.
              </p>
            )}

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
                  {qrIsGateway
                    ? 'Pembayaran dicek otomatis oleh payment gateway — halaman ini langsung menjadi struk begitu dana diterima. Jangan tutup halaman ini setelah selesai membayar.'
                    : 'Halaman ini akan otomatis berubah menjadi struk begitu admin memverifikasi pembayaran Anda diterima. Jangan tutup halaman ini setelah selesai membayar.'}
                </p>
              </div>
            </div>

            {qrPollingError && (
              <div className="flex items-center gap-2 justify-center"><svg className="w-3.5 h-3.5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg><p className="text-[10px] text-red-500 font-bold">Gagal memeriksa status pembayaran. Memeriksa ulang otomatis...</p></div>
            )}

            <div className="bg-amber-50 border border-amber-100 rounded-2xl p-3.5 text-left">
              <div className="flex items-start gap-2"><svg className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg><p className="text-[10px] text-amber-800 font-medium leading-relaxed">
                Kalau sudah membayar tapi status tidak berubah dalam beberapa menit, hubungi admin lewat WhatsApp dan sertakan nomor referensi di atas sebagai bukti.
              </p></div>
            </div>

            <button
              type="button"
              onClick={cancelQrPayment}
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
                {lastOrder.paymentMethod === 'QREWALLET' ? 'Pembayaran Terverifikasi!' : 'Pesanan Berhasil Dibuat!'}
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

            {lastOrder.paymentMethod === 'QREWALLET' ? (
              <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4 flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-orange-500/30">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
                </div>
                <div>
                  <p className="text-xs font-black text-emerald-700">Pembayaran QR E-Wallet sudah dikonfirmasi admin</p>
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
                  {lastOrder.paymentMethod === 'QREWALLET' ? (
                    <>
                      <span className="w-4 h-4 rounded-md bg-orange-500 text-white flex items-center justify-center">
                        <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
                      </span>
                      QR E-Wallet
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
                <span className={`font-black ${lastOrder.paymentMethod === 'QREWALLET' ? 'text-emerald-600' : 'text-amber-600'}`}>{lastOrder.status}</span>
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
              {lastOrder.shippingOption === 'delivery' && (
                <p className="text-[10px] text-amber-600 font-bold">Ongkir dibayar ke kurir</p>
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