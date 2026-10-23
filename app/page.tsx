// app/page.tsx
'use client';
import { useState, useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/Lib/supabase';
import { showLocalNotification, subscribeToPush, isPushSubscribed, getNotificationPermission, isPushSupported, isPushEnabledLocally, rememberPushEnabled } from '@/Lib/notification-client';
import { subscribeToOrderRealtime } from '@/Lib/realtime';
import { useSessionGuard } from '@/Lib/session-guard';
import { useCartPop, CART_FLY_ARRIVED_EVENT } from '@/Lib/use-cart-pop';
import BottomNavBeranda from '@/components/BottomNavBeranda';
import SplashScreen from '@/components/SplashScreen';


interface Product {
  id: number;
  name: string;
  price: number;
  priceFormatted: string;
  desc: string;
  badge: string;
  image: string;
  category: string;
  stock?: number;
}

interface CartItem extends Product {
  quantity: number;
  addedAt?: number; // ⏱️ kapan booking dimulai (ms sejak epoch)
}

// ⏱️ Jatah waktu booking per menu di keranjang: 5 menit.
// Habis waktu → item otomatis keluar dari keranjang dan stok
// dikembalikan ke database (lihat effect "booking expiry").
const CART_BOOKING_MS = 5 * 60 * 1000;

// 📢 Teks berjalan (marquee) di beranda — isinya murni kuliner risol,
// tanpa klaim promo. Satu sumber teks untuk dua track animasi, isinya
// sama persis supaya sambungan scroll-nya tetap mulus.
const MARQUEE_SNIPPETS = [
  'Risol of The Day: Mood Kurang Bagus? Tenangkan Diri dengan Keju Lumer yang Meleleh di Setiap Gigitan!',
  'Kuliner Risol Buatan Rumah: Renyah di Luar, Lumer di Dalam, Digoreng Fresh Setiap Pesanan!',
  'Olahan Sederhana, Rasa Autentik: Digoreng Fresh dengan Bumbu Pilihan di Setiap Pesanan!',
];

// ⏱️ Badge countdown booking untuk satu item keranjang.
// Komponen terpisah supaya hanya badge ini yang re-render tiap detik.
function BookingTimer({ addedAt }: { addedAt?: number }) {
  const calcRemaining = () =>
    Math.max(0, CART_BOOKING_MS - (Date.now() - (addedAt ?? Date.now())));
  const [remaining, setRemaining] = useState(calcRemaining);
  useEffect(() => {
    const t = setInterval(() => setRemaining(calcRemaining()), 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addedAt]);
  const totalSec = Math.ceil(remaining / 1000);
  const mm = Math.floor(totalSec / 60);
  const ss = String(totalSec % 60).padStart(2, '0');
  const urgent = totalSec <= 60;
  return (
    <span
      title="Sisa waktu booking — habis, menu otomatis keluar dari keranjang"
      className={`absolute top-2 right-10 flex items-center gap-1 px-1.5 py-1 rounded-lg text-[9px] font-black tabular-nums border transition-colors ${
        urgent
          ? 'bg-red-50 text-red-500 border-red-100 animate-pulse'
          : 'bg-white text-slate-500 border-slate-200'
      }`}
    >
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-2.5 h-2.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
      {mm}:{ss}
    </span>
  );
}

export default function Home() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [userSession, setUserSession] = useState<any>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [reviewProduct, setReviewProduct] = useState<Product | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [allReviews, setAllReviews] = useState<Record<number, { rating: number; comment: string; name: string; date: string }[]>>({});
  const [lightboxImage, setLightboxImage] = useState<{ src: string; name: string } | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('product_reviews');
    if (saved) { try { setAllReviews(JSON.parse(saved)); } catch {} }
  }, []);

  const submitReview = () => {
    if (!reviewProduct || !reviewComment.trim()) return;
    const newReview = { rating: reviewRating, comment: reviewComment.trim(), name: userSession?.name || 'Anonim', date: new Date().toISOString() };
    const updated = { ...allReviews, [reviewProduct.id]: [...(allReviews[reviewProduct.id] || []), newReview] };
    setAllReviews(updated);
    localStorage.setItem('product_reviews', JSON.stringify(updated));
    setReviewComment('');
    setReviewRating(5);
    setReviewProduct(null);
    showToast('Review berhasil dikirim!');
  };
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // 🛫 Item yang sedang dianimasikan terbang ke ikon keranjang (fly-to-cart).
  // from/to = titik tengah gambar produk & ikon keranjang saat tombol + ditekan.
  const [flyingItem, setFlyingItem] = useState<{
    key: number;
    image: string;
    from: { x: number; y: number };
    to: { x: number; y: number };
  } | null>(null);
  // 🛒 Pop ikon keranjang versi desktop (tombol melayang kanan bawah).
  const desktopCartPop = useCartPop();
  // 🎬 Sapaan splash screen pasca regis/login — null = splash tidak tampil.
  // `isNew` menentukan kalimatnya: user baru regis = "Selamat Datang di
  // RisolPro Store", user terdaftar yang login ulang = "Selamat Datang Kembali".
  const [splashGreeting, setSplashGreeting] = useState<{ name: string; isNew: boolean } | null>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  // 👁️ Notifikasi yang sedang dibuka detailnya — tampil di modal, jadi user
  // gak harus keluar dropdown buat klik "Lihat Semua".
  type OrderNotif = {
    id: string | number;
    orderId: number;
    message: string;
    status: string;
    read: boolean;
    createdAt: string;
  };
  const [notifDetail, setNotifDetail] = useState<OrderNotif | null>(null);
  // 🔔 Banner ajaib aktifkan notifikasi HP — inti dari notif yang MUNCUL DI
  // LAYAR HP walau Chrome ditutup: user harus subscribe push sekali saja.
  const [showPushBanner, setShowPushBanner] = useState(false);
  const [pushBlocked, setPushBlocked] = useState(false);
  const [pushUnsupported, setPushUnsupported] = useState(false);
  const [pushActivating, setPushActivating] = useState(false);
  const router = useRouter();

  // 🛡️ Penjaga sesi — kalau akun ini dihapus admin, user otomatis keluar
  // dan seluruh datanya dibersihkan (lihat Lib/session-guard.ts).
  useSessionGuard();


  // 🔑 Kunci localStorage keranjang dibuat unik per akun (berdasarkan email),
  // supaya keranjang tiap user benar-benar terpisah. Kalau tidak ada sesi
  // login, tidak ada kunci yang valid (memang keranjang hanya untuk user login).
  const getCartKey = (session: any) => (session?.email ? `cart_${session.email}` : null);

  // 🎬 Flag sapaan splash (diset halaman /auth saat regis/login berhasil)
  // dibaca di useLayoutEffect — React menjalankannya SEBELUM browser
  // menggambar layar, jadi splash sudah menutupi beranda pada frame pertama:
  // tidak ada kilasan beranda & tidak ada jeda sedikitpun menuju splash.
  // Flag berformat JSON { name, isNew }. String polos (sisa format lama)
  // diperlakukan sebagai user lama supaya tetap kompatibel.
  useLayoutEffect(() => {
    const rawSplashFlag = localStorage.getItem('just_logged_in');
    if (!rawSplashFlag) return;
    localStorage.removeItem('just_logged_in');
    let splashName = rawSplashFlag;
    let splashIsNew = false;
    try {
      const parsed = JSON.parse(rawSplashFlag);
      if (parsed && typeof parsed.name === 'string' && parsed.name.trim()) {
        splashName = parsed.name;
        splashIsNew = Boolean(parsed.isNew);
      }
    } catch {}
    setSplashGreeting({ name: splashName, isNew: splashIsNew });
  }, []);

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
          const parsed: CartItem[] = JSON.parse(savedCart);
          // Migrasi: item dari versi sebelumnya belum punya timestamp
          // booking — beri jatah 5 menit baru sejak keranjang dimuat.
          setCart(parsed.map((item) => ({ ...item, addedAt: item.addedAt ?? Date.now() })));
        } catch (e) {
          setCart([]);
        }
      } else {
        setCart([]);
      }
    } else {
      setCart([]);
    }

    // 🔔 Muat notifikasi pesanan
    if (parsedSession?.phone) {
      const notifKey = `notifications_${parsedSession.phone}`;
      const saved = localStorage.getItem(notifKey);
      if (saved) {
        try {
          const parsed = JSON.parse(saved) as Array<{ id: number | string }>;
          // Dedupe id — pengaman untuk data lama yang mengandung notifikasi
          // duplikat (dulu bisa terjadi race polling vs realtime).
          setNotifications(parsed.filter((n, i, arr) => arr.findIndex((x) => x.id === n.id) === i));
        } catch {}
      }
    }

    // 🛡️ Pemberitahuan "akun dihapus admin" — flag dipasang session guard di
    // halaman mana pun sebelum memaksa logout (full reload) ke beranda ini.
    if (sessionStorage.getItem('account_deleted_notice') === '1') {
      sessionStorage.removeItem('account_deleted_notice');
      showToast('Akun Anda telah dihapus admin. Silakan daftar kembali.');
    }

    // 🎉 Sapaan setelah user berhasil regis/login diproses di useLayoutEffect
    // di atas — tampil sebagai splash screen full-screen tanpa jeda.

    // 🛒 Tombol keranjang di bottom nav halaman lain mengarah ke sini —
    // begitu beranda terbuka, drawer keranjang langsung ditampilkan.
    if (sessionStorage.getItem('open_cart_on_load') === '1') {
      sessionStorage.removeItem('open_cart_on_load');
      setIsCartOpen(true);
    }
  }, []);

  // 🔔 Cek apakah perlu nampilin banner aktivasi notifikasi.
  // ATURAN: banner TIDAK BOLEH hilang diam-diam. Semua kondisi ditampilkan
  // dengan pesan yang jelas, KECALI user memang sudah subscribe (notif aktif)
  // atau menekan "Tidak" secara sadar.
  useEffect(() => {
    if (!isMounted) return;
    const dismissed = localStorage.getItem('push_banner_dismissed') === '1';
    const supported = isPushSupported();
    const permission = getNotificationPermission();

    // Diagnostik saat testing — buka DevTools console untuk lihat kenapa
    // banner muncul/tidak (mis. permission denied oleh test sebelumnya).
    const justRegistered = localStorage.getItem('just_registered_notif') === '1';
    console.info('[notif-banner]', { loggedIn: Boolean(userSession), justRegistered, dismissed, supported, permission });

    // 🎯 User BARU yang baru selesai registrasi: banner ditawari sekali di
    // percakapan pertama setelah login, walau dia sebelumnya pernah menekan
    // "Tidak" di masa lalu — supaya penawaran aktivasi tidak pernah terlewat.
    if (justRegistered) {
      try { localStorage.removeItem('just_registered_notif'); } catch {}
      if (!userSession) {
        setShowPushBanner(false);
        setPushBlocked(false);
        setPushUnsupported(false);
        return;
      }
      setShowPushBanner(true);
      return;
    }

    // 🚪 Tamu / sudah logout: banner TIDAK ditawari sama sekali. Notifikasi
    // status pesanan relevannya buat akun yang punya nomor HP, jadi
    // penawaran aktivasi cukup dilakukan selagi user login (banner atau
    // halaman profil). Begitu logout, banner langsung hilang.
    if (!userSession) {
      setShowPushBanner(false);
      setPushBlocked(false);
      setPushUnsupported(false);
      return;
    }

    // 🔒 Sudah pernah menyalakan notifikasi di perangkat ini → JANGAN ditawari
    // lagi. Kalau subscription-nya ternyata hilang (browser sempat membuang
    // langganan), daftarkan ulang secara senyap tanpa memunculkan banner.
    // Banner baru muncul lagi setelah user mematikan notifikasi (di halaman
    // profil / izin browser dicabut), karena penanda lokalnya ikut dihapus.
    let pushKey = '';
    try {
      pushKey = (userSession?.phone as string) || localStorage.getItem('guest_push_key') || '';
    } catch {}
    if (pushKey && isPushEnabledLocally(pushKey) && permission === 'granted') {
      setShowPushBanner(false);
      setPushBlocked(false);
      setPushUnsupported(false);
      isPushSubscribed().then(async (subscribed) => {
        if (!subscribed) await subscribeToPush(pushKey);
      });
      return;
    }

    // 👤 User login: banner tetap ditawari selama belum subscribe dan belum
    // pernah menekan "Tidak" — sesuai perilaku lama supaya penawaran tidak
    // hilang diam-diam.
    if (dismissed) return;
    if (!supported || permission === 'unsupported') {
      setPushUnsupported(true);
      setPushBlocked(false);
      setShowPushBanner(true);
      return;
    }
    if (permission === 'denied') {
      setPushBlocked(true);
      setPushUnsupported(false);
      setShowPushBanner(true);
      return;
    }
    if (permission === 'default') {
      setPushBlocked(false);
      setPushUnsupported(false);
      setShowPushBanner(true);
      return;
    }
    // permission === 'granted' → banner cuma muncul kalau belum subscribe.
    isPushSubscribed().then((subscribed) => {
      // User lama yang sudah ter-subscribe: catat penandanya supaya ke depan
      // banner tidak pernah muncul lagi tanpa perlu menyalakan ulang.
      if (subscribed && pushKey) rememberPushEnabled(pushKey);
      setPushBlocked(false);
      setPushUnsupported(false);
      setShowPushBanner(!subscribed);
    });
  }, [isMounted, userSession?.phone]);

  // 🔔 Aktifkan notifikasi dari banner — setelah ini notif status pesanan
  // bakal muncul di lock screen HP walau aplikasi/Chrome sedang ditutup.
  // Tamu (belum login) tetap bisa mengaktifkan: izin browser + subscribe
  // pakai kunci sementara, dan kalau nanti login akun bakal di-rebind
  // otomatis ke nomor HP akunnya oleh halaman /auth.
  const activatePushFromBanner = async () => {
    if (pushActivating) return;
    setPushActivating(true);
    let key = userSession?.phone as string | undefined;
    if (!key) {
      key = localStorage.getItem('guest_push_key') || '';
      if (!key) {
        key = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        try { localStorage.setItem('guest_push_key', key); } catch {}
      }
    }
    const result = await subscribeToPush(key);
    setPushActivating(false);
    if (result.ok) {
      setShowPushBanner(false);
      showToast('Notifikasi HP aktif! Kami kabari langsung saat status pesanan berubah.');
    } else {
      showToast(result.error || 'Gagal mengaktifkan notifikasi');
    }
  };

  // 🧭 Aksi tombol banner: izin masih normal → langsung subscribe sekali klik;
  // izin terblokir → arahkan ke tutorial "cara mengizinkan notifikasi" per
  // browser yang ada di halaman profil (tidak ada cara langsung kalau izin
  // sudah denied oleh browser).
  const handleBannerAction = () => {
    if (pushBlocked) {
      setShowPushBanner(false);
      router.push('/profile#notifikasi');
      return;
    }
    activatePushFromBanner();
  };

  const dismissPushBanner = () => {
    setShowPushBanner(false);
    try { localStorage.setItem('push_banner_dismissed', '1'); } catch {}
  };

  // Tutup dropdown notifikasi & profil kalau klik/tap di luar — harus
  // mendukung sentuhan (mobile). Satu handler untuk semua dropdown navbar.
  useEffect(() => {
    if (!showNotifDropdown && !showProfileDropdown) return;
    const handler = (e: Event) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-notif-dropdown]')) setShowNotifDropdown(false);
      if (!target.closest('[data-profile-dropdown]')) setShowProfileDropdown(false);
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [showNotifDropdown, showProfileDropdown]);

  // ⚡ Realtime status pesanan — deteksi perubahan status & buat notifikasi
  // Event realtime instan + backup polling 30 detik (jaga-jaga koneksi putus).
  useEffect(() => {
    if (!userSession?.phone) return;

    const pollOrderStatus = async () => {
      const { data } = await supabase
        .from('orders')
        .select('id, status')
        .eq('phone', userSession.phone)
        .order('created_at', { ascending: false });
      if (!data || data.length === 0) return;

      const notifKey = `notifications_${userSession.phone}`;
      const prevKey = `order_statuses_${userSession.phone}`;
      const prevStatuses: Record<number, string> = JSON.parse(localStorage.getItem(prevKey) || '{}');
      const currentStatuses: Record<number, string> = {};
      let hasChanges = false;

      data.forEach((o: any) => {
        currentStatuses[o.id] = o.status;
        const prev = prevStatuses[o.id];
        if (prev && prev !== o.status) {
          hasChanges = true;
          const statusText = o.status === 'Diproses' ? 'sedang diproses' : o.status === 'Selesai' ? 'telah selesai' : o.status;
          const existing: any[] = JSON.parse(localStorage.getItem(notifKey) || '[]');
          // Hindari duplikat notifikasi untuk perubahan yang sama
          const alreadyNotified = existing.some((n: any) => n.orderId === o.id && n.status === o.status);
          if (!alreadyNotified) {
            existing.unshift({
              // id unik string — dulu `Date.now() + o.id` (number) bisa
              // kembar kalau polling & realtime menulis di milidetik yang
              // sama, bikin React error "two children with the same key".
              id: `${Date.now()}-${o.id}-${Math.random().toString(36).slice(2, 8)}`,
              orderId: o.id,
              message: `Pesanan #ORD-${o.id} ${statusText}!`,
              status: o.status,
              read: false,
              createdAt: new Date().toISOString(),
            });
            // Dedupe sebelum simpan: pernah terjadi race polling 30 detik vs
            // callback realtime yang jalan bersamaan → notifikasi ganda.
            const deduped = existing
              .filter((n, i, arr) => arr.findIndex((x) => x.id === n.id) === i)
              .filter((n, i, arr) => arr.findIndex((x) => x.orderId === n.orderId && x.status === n.status) === i);
            localStorage.setItem(notifKey, JSON.stringify(deduped.slice(0, 20)));
            // 🔔 Fallback: tampilkan notifikasi sistem via SW saat halaman terbuka
            // (push server utama yang muncul walau app tertutup tetap jalan)
            showLocalNotification(
              `Pesanan #ORD-${o.id} ${statusText}!`,
              'Buka untuk melihat detail pesanan kamu.',
              `/orders?orderId=${o.id}`
            );
          }
        }
      });

      // Simpan status terbaru
      localStorage.setItem(prevKey, JSON.stringify(currentStatuses));

      // Refresh notifikasi di state
      if (hasChanges) {
        const updated: any[] = JSON.parse(localStorage.getItem(notifKey) || '[]');
        setNotifications(updated);
        // 🔄 Sinkron status terbaru ke arsip riwayat pesanan (orders_cache_)
        // walau halaman /orders tidak terbuka — supaya kalau admin
        // menghapus pesanan, arsipnya sudah menyimpan status terakhir
        // (mis. Selesai), bukan status basi lama.
        try {
          const cacheKey = `orders_cache_${userSession.phone}`;
          const cached = JSON.parse(localStorage.getItem(cacheKey) || '[]') as Array<{ id: number; status?: string }>;
          if (Array.isArray(cached)) {
            localStorage.setItem(
              cacheKey,
              JSON.stringify(cached.map((c) => (currentStatuses[c.id] ? { ...c, status: currentStatuses[c.id] } : c)))
            );
          }
        } catch {}
      }
    };

    // Cek segera saat mount, lalu backup polling setiap 30 detik
    pollOrderStatus();
    const interval = setInterval(pollOrderStatus, 30000);

    // 🔴 Instan: langganan event INSERT/UPDATE tabel orders via Supabase Realtime.
    // Begitu admin mengubah status di database, event langsung memicu
    // pengecekan di sini — tanpa menunggu interval.
    const unsubRealtime = subscribeToOrderRealtime(userSession.phone, () => {
      pollOrderStatus();
    });

    return () => {
      clearInterval(interval);
      unsubRealtime();
    };
  }, [userSession?.phone]);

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

  // 🛫 Fly-to-cart — ambil posisi gambar produk yang dipilih + ikon keranjang
  // yang sedang terlihat (bottom nav di HP, tombol melayang di desktop), lalu
  // render klon gambar yang terbang melengkung ke arah keranjang.
  // Menggantikan toast "berhasil masuk keranjang" dengan animasi ala e-commerce.
  const triggerFlyToCart = (product: Product) => {
    if (typeof window === 'undefined') return;
    // Hormati preferensi user yang mematikan animasi di OS-nya.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const imgEl = document.querySelector<HTMLElement>(`[data-product-image="${product.id}"]`);
    const cartEl = Array.from(document.querySelectorAll<HTMLElement>('[data-cart-icon]'))
      .find((el) => el.getBoundingClientRect().width > 0);
    if (!imgEl || !cartEl) return;

    const from = imgEl.getBoundingClientRect();
    const to = cartEl.getBoundingClientRect();
    setFlyingItem({
      key: Date.now(),
      image: product.image,
      from: { x: from.left + from.width / 2, y: from.top + from.height / 2 },
      to: { x: to.left + to.width / 2, y: to.top + to.height / 2 },
    });
  };

  // 🛫 Bersihkan klon terbang setelah animasinya selesai (~0.8s), lalu beri tahu
  // ikon keranjang (navbar bawah & tombol desktop) untuk "memantul".
  useEffect(() => {
    if (!flyingItem) return;
    const t = setTimeout(() => {
      setFlyingItem(null);
      window.dispatchEvent(new CustomEvent(CART_FLY_ARRIVED_EVENT));
    }, 850);
    return () => clearTimeout(t);
  }, [flyingItem]);

  // 🧯 Data cadangan — dipakai selama produk dari Supabase masih dimuat / tabel kosong
  const FALLBACK_PRODUCTS: Product[] = [
    { 
      id: 1, 
      name: 'Risol Mayo Spesial', 
      price: 3500, 
      priceFormatted: 'Rp 3.500', 
      desc: 'Isi smoked beef premium, telur rebus lembut, dan saus mayo creamy lumer di mulut dengan balutan tepung panir renyah.', 
      badge: 'Best Seller',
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
  // Jumlah varian menu mengikuti data produk yang aktif ditampilkan (fallback = hardcode awal)
  const variantCount = products.length;


  const fetchProducts = async () => {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('id', { ascending: true });

    if (!error && data && data.length > 0) {
      // 👁️ Tampilkan SEMUA produk (tanpa filter is_active).
      // Produk dengan stok 0 tetap ditampilkan, dan ditandai "Stok Habis".
      // Produk yang disembunyikan admin (is_active = false) juga tetap muncul,
      // sesuai requirement: stok habis tidak boleh disembunyikan.
      const mapped: Product[] = data
        .map((row: any) => ({
          id: row.id,
          name: row.name,
          price: row.price,
          priceFormatted: `Rp ${Number(row.price).toLocaleString('id-ID')}`,
          desc: row.description || '',
          badge: row.badge || '',
          image: row.image || '',
          category: row.category || 'Gurih',
          stock: row.stock,
        }));
      setProducts(mapped);
    }
  };

  useEffect(() => {
    fetchProducts();

    // 🔄 Deteksi perubahan stok dari tab lain (mis. setelah admin mengubah status pesanan)
    const handleStorageChange = (e: StorageEvent) => {
      // Jika ada perubahan di localStorage yang menandakan stok telah berubah,
      // fetch ulang produk untuk mendapatkan stok terkini.
      if (e.key === 'stock_updated' || e.key?.startsWith('cart_')) {
        fetchProducts();
      }
    };

    // 👁️ Deteksi ketika user kembali ke halaman ini dari tab lain (mis. setelah checkout)
    const handlePageShow = () => {
      // Jika halaman ini ditampilkan kembali (mis. setelah berpindah tab),
      // fetch ulang produk untuk mendapatkan stok terkini.
      fetchProducts();
    };

    // 👁️ Deteksi ketika halaman ini fokus kembali (mis. setelah checkout)
    const handleFocus = () => {
      fetchProducts();
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  const filteredProducts = products.filter(p => {
    const matchCategory = selectedCategory === 'Semua' || p.category === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchSearch = !q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q);
    return matchCategory && matchSearch;
  });

  // 🔧 Helper: update stok produk di Supabase (kurangi atau tambah).
  // Fungsi ini fetch stok terkini dari database, hitung stok baru, dan update ke database.
  // Ini memastikan bahwa stok selalu sinkron dengan database, bukan hanya state lokal.
  const updateProductStock = async (productId: number, delta: number) => {
    // Fetch stok terkini dari database
    const { data: productData } = await supabase
      .from('products')
      .select('id, stock, is_active')
      .eq('id', productId)
      .single();

    if (!productData) {
      console.error(`Produk dengan ID ${productId} tidak ditemukan.`);
      return false;
    }

    const currentStock = Number(productData.stock ?? 0);
    const newStock = Math.max(0, currentStock + delta); // delta bisa negatif (kurangi) atau positif (tambah)

    // Update stok ke database
    const { error } = await supabase
      .from('products')
      .update({
        stock: newStock,
        is_active: newStock === 0 ? false : undefined,
      })
      .eq('id', productId);

    if (error) {
      console.error(`Gagal update stok produk ID ${productId}:`, error);
      return false;
    }

    // Update state lokal halaman utama agar sinkron
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        const next: any = { ...p, stock: newStock };
        if (newStock === 0) next.is_active = false;
        return next;
      })
    );

    return true;
  };

  const addToCart = (product: Product) => {
    if (!userSession) {
      showToast('Silakan masuk atau daftar dulu untuk mulai berbelanja');
      setTimeout(() => {
        router.push('/auth');
      }, 900);
      return;
    }

    // 🛡️ Admin (role='seller') mode review saja: tidak bisa menambah ke keranjang.
    if (userSession.role === 'seller') {
      showToast('Mode admin: melihat saja, tidak bisa melakukan transaksi');
      return;
    }

    // 🔒 Cek stok sebelum tambah ke keranjang
    const stock = product.stock ?? 999;
    const currentInCart = cart.find((item) => item.id === product.id)?.quantity || 0;
    if (stock <= 0) {
      showToast(`Maaf, ${product.name} sudah habis!`);
      return;
    }
    if (currentInCart >= stock) {
      showToast(`Stok ${product.name} tidak cukup! Sisa ${stock}, kamu sudah punya ${currentInCart} di keranjang.`);
      return;
    }

    // Tambah ke keranjang & kurangi stok di state lokal segera (smooth mengikuti klik user)
    setCart((prevCart) => {
      const existingItem = prevCart.find((item) => item.id === product.id);
      let updatedCart;
      if (existingItem) {
        updatedCart = prevCart.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      } else {
        updatedCart = [...prevCart, { ...product, quantity: 1, addedAt: Date.now() }];
      }
      const cartKey = getCartKey(userSession);
      if (cartKey) localStorage.setItem(cartKey, JSON.stringify(updatedCart));
      return updatedCart;
    });

    // 🔽 Kurangi stok di state lokal segera (tanpa menunggu database) agar UI smooth
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== product.id) return p;
        const currentStock = p.stock ?? 0;
        const newStock = Math.max(0, currentStock - 1);
        const next: any = { ...p, stock: newStock };
        if (newStock === 0) next.is_active = false;
        return next;
      })
    );

    // 🔽 Update stok di database secara async (tanpa memblokir UI)
    updateProductStock(product.id, -1).catch(() => {
      // Jika gagal update database, kembalikan stok di state lokal
      // (tapi tidak perlu karena state lokal sudah dikurangi, dan database akan di-refresh saat page di-load ulang)
    });

    // 🛫 Tanpa toast — konfirmasi visualnya berupa animasi gambar produk
    // terbang masuk ke ikon keranjang.
    triggerFlyToCart(product);
  };

  const updateQuantity = (id: number, delta: number) => {
    setCart((prevCart) => {
      // 🔒 Cek stok saat increment
      if (delta > 0) {
        const item = prevCart.find((i) => i.id === id);
        if (item) {
          const stock = item.stock ?? 999;
          if (item.quantity >= stock) {
            showToast(`Stok ${item.name} tidak cukup! Sisa ${stock}.`);
            return prevCart;
          }
        }
      }

      const updatedCart = prevCart.map((item) => {
        if (item.id === id) {
          const newQty = item.quantity + delta;
          return newQty > 0 ? { ...item, quantity: newQty } : null;
        }
        return item;
      }).filter(Boolean) as CartItem[];

      const cartKey = getCartKey(userSession);
      if (cartKey) localStorage.setItem(cartKey, JSON.stringify(updatedCart));

      // 🔁 Update stok di database sesuai perubahan quantity.
      // - Jika delta > 0 (menambah quantity): kurangi stok sebesar delta.
      // - Jika delta < 0 (mengurangi quantity): tambah stok sebesar |delta|.
      const changedItem = prevCart.find((i) => i.id === id);
      if (changedItem) {
        // Konversi delta: -delta karena updateProductStock menggunakan konvensi:
        //   delta negatif = kurangi stok
        //   delta positif = tambah stok
        // Jadi jika user menambah quantity (delta > 0), kita kurangi stok (-delta).
        // Jika user mengurangi quantity (delta < 0), kita tambah stok (-delta).
        const stockDelta = -delta;
        updateProductStock(id, stockDelta).catch(() => {
          showToast(`Gagal update stok. Silakan coba lagi.`);
        });
      }

      return updatedCart;
    });
  };

  const removeFromCart = (id: number) => {
    setCart((prevCart) => {
      // Kembalikan stok ke database sebanyak quantity yang dihapus
      const removedItem = prevCart.find((item) => item.id === id);
      const quantityRemoved = removedItem?.quantity ?? 0;

      const updatedCart = prevCart.filter((item) => item.id !== id);
      const cartKey = getCartKey(userSession);
      if (cartKey) localStorage.setItem(cartKey, JSON.stringify(updatedCart));

      // Kembalikan stok ke database sebanyak quantity yang dihapus
      if (quantityRemoved > 0) {
        updateProductStock(id, quantityRemoved).catch(() => {
          showToast(`Gagal update stok. Silakan coba lagi.`);
        });
      }

      return updatedCart;
    });
  };  // 🧹 Kosongkan seluruh keranjang + kembalikan stok semua item ke database.
  const clearCart = () => {
    setCart((prevCart) => {
      // Kembalikan stok tiap item sebanyak quantity yang dibatalkan
      prevCart.forEach((item) => {
        const qty = item.quantity ?? 0;
        if (qty > 0) {
          updateProductStock(item.id, qty).catch(() => {});
        }
      });
      const cartKey = getCartKey(userSession);
      if (cartKey) localStorage.setItem(cartKey, JSON.stringify([]));
      return [];
    });
    setShowClearCartConfirm(false);
    showToast('Keranjang dikosongkan — stok produk dikembalikan.');
  };

  const [showClearCartConfirm, setShowClearCartConfirm] = useState(false);

  // ⏱️ Booking expiry — cek tiap detik. Item yang habis waktunya
  // (5 menit sejak pertama kali dimasukkan) otomatis dikeluarkan
  // dari keranjang dan stoknya dikembalikan ke database. Pakai ref
  // supaya side effect (toast, update stok) tidak jalan di dalam
  // updater state (React bisa memanggil updater dua kali di dev).
  const cartRef = useRef<CartItem[]>(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      const prev = cartRef.current;
      if (prev.length === 0) return;
      const expired = prev.filter((i) => i.addedAt != null && now - i.addedAt >= CART_BOOKING_MS);
      if (expired.length === 0) return;
      const remaining = prev.filter((i) => i.addedAt == null || now - i.addedAt < CART_BOOKING_MS);
      cartRef.current = remaining;
      setCart(remaining);
      const cartKey = getCartKey(userSession);
      if (cartKey) localStorage.setItem(cartKey, JSON.stringify(remaining));
      expired.forEach((item) => {
        const qty = item.quantity ?? 0;
        if (qty > 0) updateProductStock(item.id, qty).catch(() => {});
      });
      const desc = expired.length === 1 ? expired[0].name : `${expired.length} menu`;
      showToast(`Booking ${desc} habis (5 menit) — dikeluarkan dari keranjang, stok dikembalikan.`);
    }, 1000);
    return () => clearInterval(timer);
    // updateProductStock/getCartKey hanya pakai setter stabil &
    // import supabase; userSession di-refresh tiap sesi berubah.
  }, [userSession]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  // 🎨 Warna badge lonceng mengikuti status notifikasi terbaru yang belum dibaca
  const latestUnreadStatus = notifications.length > 0
    ? notifications.find((n) => !n.read)?.status || null
    : null;
  const notifBadgeColor = latestUnreadStatus === 'Selesai'
    ? 'bg-emerald-500'
    : latestUnreadStatus === 'Diproses'
    ? 'bg-blue-500'
    : 'bg-orange-500'; // Pending atau default

  const markNotificationsRead = () => {
    if (!userSession?.phone) return;
    const updated = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(updated);
    const notifKey = `notifications_${userSession.phone}`;
    localStorage.setItem(notifKey, JSON.stringify(updated));
  };

  // 🗑️ Hapus SATU notifikasi — keluarkan dari state lalu persist sisanya
  // ke localStorage milik akun ini, biar tidak muncul lagi saat reload.
  const deleteNotification = (id: string | number) => {
    const updated = notifications.filter((n) => n.id !== id);
    setNotifications(updated);
    if (userSession?.phone) {
      try { localStorage.setItem(`notifications_${userSession.phone}`, JSON.stringify(updated)); } catch {}
    }
  };

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalPrice = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const goToCheckout = () => {
    // 🛡️ Admin (role='seller') mode review saja: dashboard → lihat-lihat web
    // boleh, tapi TIDAK BISA transaksi. Keranjang admin gak pernah dipakai.
    if (userSession?.role === 'seller') {
      showToast('Mode admin: melihat saja, tidak bisa melakukan transaksi');
      return;
    }
    try {
      const cartKey = getCartKey(userSession);
      if (cartKey) localStorage.setItem(cartKey, JSON.stringify(cart));
    } catch (e) {}
    router.push('/checkout');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans selection:bg-orange-500 selection:text-white relative overflow-x-hidden">
      
      {/* 🎬 SPLASH SCREEN PASCA LOGIN + 🍞 TOAST NOTIFICATION */}
      {splashGreeting && (
        <SplashScreen
          name={splashGreeting.name}
          isNew={splashGreeting.isNew}
          onDone={() => setSplashGreeting(null)}
        />
      )}

      {/* 🍞 TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-50 bg-slate-900 text-white pl-4 pr-5 py-3 rounded-2xl shadow-2xl text-xs font-black flex items-center gap-3 border border-white/10 ring-2 ring-orange-500/30 animate-bounce">
          <span className="w-6 h-6 rounded-full bg-orange-500 flex items-center justify-center shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><polyline points="20 6 9 17 4 12" /></svg></span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 🛫 FLY-TO-CART — klon gambar produk yang "keluar" dari kartu lalu
          terbang melengkung masuk ke ikon keranjang. Tiga lapisan (X, Y, scale)
          dianimasikan bersamaan supaya lintasannya berbentuk busur; posisi awal
          & akhir dikirim lewat CSS var --fx/--fy/--tx/--ty. */}
      {flyingItem && (
        <div
          key={flyingItem.key}
          aria-hidden="true"
          className="fixed left-0 top-0 z-[80] pointer-events-none w-[72px] h-[72px]"
          style={{
            '--fx': `${flyingItem.from.x - 36}px`,
            '--fy': `${flyingItem.from.y - 36}px`,
            '--tx': `${flyingItem.to.x - 36}px`,
            '--ty': `${flyingItem.to.y - 36}px`,
          } as CSSProperties}
        >
          <div className="w-full h-full animate-fly-x">
            <div className="w-full h-full animate-fly-y">
              <div className="w-full h-full animate-fly-item">
                <img
                  src={flyingItem.image}
                  alt=""
                  className="w-full h-full object-cover rounded-full ring-4 ring-white/90 shadow-2xl shadow-slate-900/30"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🚀 NAVBAR MODERN */}
      <nav className="flex justify-between items-center px-3 sm:px-6 md:px-12 py-2.5 sm:py-3.5 bg-white/95 backdrop-blur-md sticky top-0 z-40 border-b border-slate-200/60 shadow-xs">
        <div className="flex items-center gap-2 sm:gap-3">
          <button 
            onClick={() => setIsSidebarOpen(true)}
            className="w-8 h-8 sm:w-9 sm:h-9 bg-slate-100 hover:bg-orange-50 hover:text-orange-600 text-slate-700 rounded-xl flex items-center justify-center transition cursor-pointer border border-slate-200 shadow-2xs"
          >
            <svg className="w-4 h-4 sm:w-4.5 sm:h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 6h16M4 12h16M4 18h16"/></svg>
          </button>

          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center text-white font-black shadow-md shadow-orange-500/20 text-xs">
            RP
          </div>
          <div className="hidden xs:block">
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

        <div className="flex items-center gap-1.5 sm:gap-3">
          {isMounted && (
            userSession ? (
              <div className="relative" data-profile-dropdown>
                <button 
                  onClick={() => setShowProfileDropdown(!showProfileDropdown)}
                  className="flex items-center gap-1.5 sm:gap-2 bg-slate-100/80 hover:bg-slate-200/80 border border-slate-200 px-2 sm:px-3 py-1.5 rounded-xl transition cursor-pointer"
                >
                  <div className="w-7 h-7 sm:w-6 sm:h-6 bg-orange-600 text-white rounded-lg flex items-center justify-center font-black text-[10px] uppercase">
                    {userSession.name ? userSession.name.charAt(0) : 'U'}
                  </div>
                  <span className="text-xs font-bold text-slate-800 max-w-[60px] md:max-w-[110px] truncate hidden sm:inline">
                    {userSession.name || 'Profil'}
                  </span>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3 text-slate-400 hidden sm:inline" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </button>

                {showProfileDropdown && (
                  <div className="fixed inset-x-3 top-16 z-50 bg-white rounded-3xl shadow-2xl border border-slate-100 p-5 max-h-[calc(100dvh-80px)] overflow-y-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-3 sm:w-80 sm:max-w-[calc(100vw-48px)] sm:max-h-none">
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
                      {userSession?.role === 'seller' ? (
                        <Link 
                          href="/seller/dashboard"
                          onClick={() => setShowProfileDropdown(false)}
                          className="flex items-center justify-center gap-2 w-full py-2.5 bg-slate-900 text-white rounded-xl font-black text-xs uppercase tracking-wider hover:bg-slate-800 transition shadow-sm"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></svg>
                          Kembali ke Dashboard
                        </Link>
                      ) : (
                        <>
                          <Link 
                            href="/profile"
                            onClick={() => setShowProfileDropdown(false)}
                            className="block text-center w-full py-2.5 bg-slate-100 text-slate-600 rounded-xl font-black text-xs uppercase tracking-wider hover:bg-slate-200 transition border border-slate-200"
                          >
                          Edit Profil Lengkap
                          </Link>
                          <button 
                            onClick={handleLogout}
                            className="w-full py-2.5 bg-red-50 text-red-600 rounded-xl font-black text-xs uppercase tracking-wider hover:bg-red-100 transition border border-red-100 cursor-pointer"
                          >
                            Keluar (Logout)
                          </button>
                        </>
                      )}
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
          
          {isMounted && userSession && userSession.role !== 'seller' && (
            <div className="relative" data-notif-dropdown>
              <button 
                onClick={() => { setShowNotifDropdown(!showNotifDropdown); if (!showNotifDropdown) markNotificationsRead(); }}
                className={`relative flex items-center gap-1.5 bg-white border text-slate-700 p-2 sm:px-3 sm:py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer ${
                  unreadCount > 0 
                    ? 'border-orange-200 hover:bg-orange-50 hover:border-orange-300' 
                    : 'border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                } ${unreadCount > 0 ? 'animate-bounce-subtle' : ''}`}
                title="Notifikasi Pesanan"
              >
                <div className="relative">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={`w-4 h-4 ${unreadCount > 0 ? notifBadgeColor === 'bg-orange-500' ? 'text-orange-600' : notifBadgeColor === 'bg-blue-500' ? 'text-blue-600' : 'text-emerald-600' : ''}`}>
                    <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" />
                  </svg>
                  {unreadCount > 0 && (
                    <span className={`absolute -top-1 -right-1 w-2 h-2 rounded-full ${notifBadgeColor} ring-1 ring-white`}></span>
                  )}
                </div>
                <span className="hidden md:inline">Pesanan</span>
                {unreadCount > 0 && (
                  <span className={`${notifBadgeColor} text-white text-[9px] font-black min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center border-2 border-white shadow-2xs`}>
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifDropdown && (
                <div className="fixed inset-x-3 top-16 z-50 bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-3 sm:w-80 sm:max-w-[calc(100vw-48px)]">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h4 className="font-black text-slate-900 text-xs">Notifikasi Pesanan</h4>
                    <div className="flex items-center gap-3">
                      {/* 🗑️ Hapus semua notifikasi — bersihkan state & localStorage
                          milik akun ini; badge lonceng ikut reset otomatis karena
                          unreadCount dihitung dari state notifications. */}
                      <button
                        onClick={() => {
                          setNotifications([]);
                          if (userSession?.phone) {
                            try { localStorage.removeItem(`notifications_${userSession.phone}`); } catch {}
                          }
                        }}
                        disabled={notifications.length === 0}
                        className="text-[10px] font-bold text-slate-400 hover:text-red-500 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-slate-400"
                        title="Hapus semua notifikasi"
                      >
                        Hapus Notifikasi
                      </button>
                      <Link href="/orders" onClick={() => setShowNotifDropdown(false)} className="text-[10px] font-bold text-orange-600 hover:text-orange-700 transition">Lihat Semua</Link>
                    </div>
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="px-5 py-10 text-center">
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center mb-3">
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 text-slate-300">
                            <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" />
                          </svg>
                        </div>
                        <p className="text-slate-400 text-[11px] font-medium">Belum ada notifikasi</p>
                      </div>
                    ) : (
                      notifications.slice(0, 10).map((n) => {
                        const dotColor = n.status === 'Selesai' ? 'bg-emerald-500' : n.status === 'Diproses' ? 'bg-blue-500' : 'bg-orange-500';
                        const bgColor = n.status === 'Selesai' ? 'bg-emerald-50/30' : n.status === 'Diproses' ? 'bg-blue-50/30' : 'bg-orange-50/30';
                        return (
                        <div key={n.id} className={`px-5 py-3.5 border-b border-slate-50 hover:bg-slate-50/60 transition ${!n.read ? bgColor : ''}`}>
                          <div className="flex items-start gap-3">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${n.status === 'Selesai' ? 'bg-emerald-100 text-emerald-600' : n.status === 'Diproses' ? 'bg-blue-100 text-blue-600' : 'bg-orange-100 text-orange-600'}`}>
                              {n.status === 'Selesai' ? (
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><polyline points="20 6 9 17 4 12"/></svg>
                              ) : n.status === 'Diproses' ? (
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83"/></svg>
                              ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className={`text-[11px] font-bold leading-snug ${!n.read ? 'text-slate-900' : 'text-slate-600'}`}>{n.message}</p>
                              <p className="text-[10px] text-slate-400 font-medium mt-1">{new Date(n.createdAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                            </div>
                            {!n.read && <div className={`w-2 h-2 rounded-full ${dotColor} shrink-0 mt-1.5`}></div>}
                            {/* 👁️➕🗑️ Aksi baris: mata = lihat detail pesan ini,
                                silang = hapus. Dibungkus flex biar rapat &
                                stopPropagation supaya klik tombol tidak
                                memicu aksi lain di baris notifikasi. */}
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={(e) => { e.stopPropagation(); setNotifDetail(n); }}
                                aria-label="Lihat detail notifikasi"
                                title="Lihat detail"
                                className="w-5 h-5 rounded-md flex items-center justify-center text-slate-300 hover:text-orange-500 hover:bg-orange-50 transition cursor-pointer"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); deleteNotification(n.id); }}
                                aria-label="Hapus notifikasi ini"
                                title="Hapus notifikasi"
                                className="w-5 h-5 rounded-md flex items-center justify-center text-slate-300 hover:text-red-500 hover:bg-red-50 transition cursor-pointer"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></svg>
                              </button>
                            </div>
                          </div>
                        </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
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
                  <button onClick={() => setIsSidebarOpen(false)} aria-label="Tutup menu" className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></svg></button>
                </div>

                <div className="p-6 space-y-1.5 text-xs font-bold text-slate-700">
                  <a href="#menu" onClick={() => setIsSidebarOpen(false)} className="group flex items-center justify-between p-3.5 rounded-2xl hover:bg-orange-50 hover:text-orange-600 transition-colors border border-transparent hover:border-orange-100">
                    <span>Katalog Menu Risol ({variantCount} Varian)</span>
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
                  <Link href="/orders" onClick={() => setIsSidebarOpen(false)} className="group flex items-center justify-between p-3.5 rounded-2xl bg-orange-50 text-orange-600 transition-colors border border-orange-100">
                    <span>Kelola Pesanan Saya</span>
                    <span className="text-orange-400 group-hover:text-orange-600 transition-colors">&rarr;</span>
                  </Link>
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

      {/* 🔔 BANNER AKTIVASI NOTIFIKASI HP — kunci agar notif muncul di layar HP
          walau Chrome ditutup: butuh subscribe push sekali oleh user */}
      {showPushBanner && (
        <div className="mx-3 sm:mx-6 md:px-12 mt-3">
          <div className={`max-w-7xl mx-auto text-white rounded-2xl px-4 sm:px-5 py-3.5 shadow-lg border ${
            pushBlocked
              ? 'bg-gradient-to-r from-amber-600 to-amber-500 border-amber-400/40'
              : pushUnsupported
              ? 'bg-gradient-to-r from-slate-700 to-slate-600 border-white/10'
              : 'bg-gradient-to-r from-slate-900 to-slate-800 border-white/10'
          }`}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-orange-500 flex items-center justify-center shrink-0 shadow-md shadow-orange-500/30">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5">
                  <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-black leading-snug">
                  {pushBlocked
                    ? 'Izin Notifikasi Terblokir'
                    : pushUnsupported
                    ? 'Notifikasi Belum Didukung Browser Ini'
                    : 'Aktifkan Notifikasi Pesanan'}
                </p>
                <p className="text-[10px] text-white/70 font-medium leading-relaxed mt-0.5">
                  {pushBlocked
                    ? 'Notif pesanan tidak bisa aktif karena izinnya diblokir sebelumnya. Ketuk ikon gembok/gear di address bar → Notifikasi → Izinkan, lalu muat ulang halaman.'
                    : pushUnsupported
                    ? 'Browser ini belum mendukung push notification. Pakai Chrome (Android/desktop), atau di iPhone: Safari → Share → Add to Home Screen, lalu buka dari homescreen.'
                    : 'Notif langsung muncul di layar HP & desktop kamu saat status pesanan berubah — walau aplikasi sedang ditutup.'}
                </p>
              </div>
              {/* Tombol inline — desktop */}
              <div className="hidden sm:flex items-center gap-2 shrink-0">
                {!pushUnsupported && (
                  <button
                    onClick={handleBannerAction}
                    disabled={pushActivating}
                    className="bg-orange-600 hover:bg-orange-700 text-white text-[10px] font-black uppercase tracking-wider px-4 py-2.5 rounded-xl transition shadow-md disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {pushActivating ? 'Mengaktifkan...' : pushBlocked ? 'Cara Aktifkan' : 'Nyalakan'}
                  </button>
                )}
                <button
                  onClick={dismissPushBanner}
                  className="bg-white/10 hover:bg-white/20 text-white/80 text-[10px] font-black uppercase tracking-wider px-3.5 py-2.5 rounded-xl transition cursor-pointer"
                >
                  {pushUnsupported || pushBlocked ? 'Tutup' : 'Tidak'}
                </button>
              </div>
            </div>
            {/* Tombol full-width — mobile (mudah dijangkau jempol) */}
            <div className="flex sm:hidden items-center gap-2 mt-3">
              {!pushUnsupported && (
                <button
                  onClick={handleBannerAction}
                  disabled={pushActivating}
                  className="flex-1 bg-orange-600 active:bg-orange-700 text-white text-[11px] font-black uppercase tracking-wider py-3 rounded-xl transition shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {pushActivating ? 'Mengaktifkan...' : pushBlocked ? 'Cara Aktifkan' : 'Nyalakan'}
                </button>
              )}
              <button
                onClick={dismissPushBanner}
                className="flex-1 bg-white/10 active:bg-white/20 text-white/80 text-[11px] font-black uppercase tracking-wider py-3 rounded-xl transition cursor-pointer"
              >
                {pushUnsupported || pushBlocked ? 'Tutup' : 'Tidak'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🎉 BANNER MARQUEE — teks kuliner risol berjalan ke kanan */}
      <div className="relative bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 text-slate-900 py-2 sm:py-2.5 overflow-hidden whitespace-nowrap shadow-inner flex items-center border-b border-orange-500/20">
        <div className="inline-block animate-marquee font-black text-xs md:text-sm tracking-wide">
          {MARQUEE_SNIPPETS.map((text, i) => (
            <span key={i} className={i === 0 ? 'pl-16' : 'mx-16'}>{text}</span>
          ))}
        </div>
        <div className="inline-block animate-marquee2 font-black text-xs md:text-sm tracking-wide absolute">
          {MARQUEE_SNIPPETS.map((text, i) => (
            <span key={i} className={i === 0 ? 'pl-16' : 'mx-16'}>{text}</span>
          ))}
        </div>
      </div>

      {/* 🌟 HERO SECTION — diringkas di mobile (CTA & trust strip tetap ada tapi lebih padat) */}
      <header className="relative overflow-hidden bg-gradient-to-br from-orange-600 via-orange-500 to-amber-600 text-white py-10 sm:py-24 px-4 sm:px-6 text-center">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:20px_20px]"></div>
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-white/10 blur-3xl"></div>
        <div className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-amber-300/20 blur-3xl"></div>

        <div className="relative max-w-4xl mx-auto">            <span className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-md text-white text-[10px] sm:text-xs font-extrabold px-3 sm:px-4 py-1.5 sm:py-2 rounded-full uppercase tracking-wider mb-4 sm:mb-6 border border-white/20 shadow-inner">
             {variantCount}+ Varian Kuliner Tradisional Modern Kelas Premium
          </span>
          <h2 className="text-2xl sm:text-4xl md:text-6xl font-black tracking-tight mb-4 sm:mb-6 leading-[1.15]">
            Risol Renyah, Lembut & <span className="text-amber-200">Lumer di Setiap Gigitan</span>
          </h2>
          <p className="text-orange-100 text-xs sm:text-sm md:text-base leading-relaxed max-w-2xl mx-auto mb-6 sm:mb-10 font-medium px-2">
            Jelajahi {variantCount} pilihan varian rasa terbaik buatan rumah yang diolah secara higienis setiap hari.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3 sm:gap-4 mb-6 sm:mb-12">
            <a href="#menu" className="group relative inline-flex items-center justify-center gap-2 bg-white text-orange-600 font-black px-8 py-4 rounded-2xl text-xs uppercase tracking-wider shadow-xl hover:shadow-2xl active:bg-orange-50 transition-all duration-300 transform active:-translate-y-0.5 overflow-hidden">
              <span className="relative z-10">Lihat Semua Menu</span>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="relative z-10 w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
          </div>

          {/* Strip Kepercayaan — dipadatkan di mobile jadi 1 baris scrollable ringan */}
          <div className="flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-x-4 sm:gap-x-8 gap-y-2 sm:gap-y-3 text-white/90 px-2 overflow-x-auto sm:overflow-visible scrollbar-none">
            <div className="flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0">
                <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
              </svg>
                <span className="text-[10px] sm:text-xs font-bold whitespace-nowrap">4.9/5 dari 500+ Ulasan</span>
            </div>
            <div className="w-px h-4 bg-white/25 hidden sm:block"></div>
            <div className="flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0">
                <path d="M12 22s8-4.5 8-11.8A8 8 0 0012 2a8 8 0 00-8 8.2C4 17.5 12 22 12 22z" />
                <path d="M9.5 12l1.8 1.8L15 10" />
              </svg>
            <span className="text-[10px] sm:text-xs font-bold whitespace-nowrap">100% Higienis Tanpa Pengawet</span>
            </div>
            <div className="w-px h-4 bg-white/25 hidden sm:block"></div>
            <div className="flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0">
                <path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H12L13 2z" />
              </svg>
            <span className="text-[10px] sm:text-xs font-bold whitespace-nowrap">Respon Cepat via WhatsApp</span>
            </div>
          </div>
        </div>
      </header>


      {/* 📋 KATALOG MENU SECTION (HORIZONTAL SCROLLER / KE SAMPING) */}
      <main id="menu" className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-6 sm:mb-10">
          <div>
            <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-widest text-orange-600 mb-2 block">{variantCount} Varian Pilihan</span>
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 tracking-tight">Menu Kami</h2>
            <p className="text-slate-500 text-sm mt-2 font-medium">Pilih varian favoritmu, masukkan keranjang, lalu checkout.</p>
          </div>
        </div>

        {/* 🔍 SEARCH + FILTER — sticky di bawah navbar, gampang dijangkau kapan saja */}
        <div className="sticky top-[56px] sm:top-[64px] z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 bg-slate-50/90 backdrop-blur-md border-b border-slate-200/60 mb-2">
          <div className="relative max-w-md">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
              <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari varian risol..."
              className="w-full pl-11 pr-10 py-3 rounded-2xl border border-slate-200 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500 transition"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} aria-label="Hapus pencarian" className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pt-3 scrollbar-none">
            {['Semua', 'Gurih', 'Pedas', 'Sehat', 'Manis'].map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 sm:px-5 py-2 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {cat === 'Semua' ? 'Semua' : cat}
              </button>
            ))}
            {searchQuery && (
              <span className="ml-auto text-[11px] font-bold text-slate-400 whitespace-nowrap pl-2">
                {filteredProducts.length} hasil
              </span>
            )}
          </div>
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

        {/* 🧱 GRID PRODUK — responsif: 2 kolom di HP, 3 tablet, 4 desktop.
            Struktur kartu rapi: gambar (nama di overlay) → footer berisi harga,
            stok & tombol. Tanpa badge/emoji, tanpa elemen tumpang-tindih. */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3 gap-y-5 sm:gap-x-6 sm:gap-y-7 pt-4">
          {filteredProducts.map((p) => (
            <div
              key={p.id}
              className={`group bg-white rounded-2xl sm:rounded-3xl overflow-hidden border border-slate-200/60 shadow-sm hover:shadow-xl hover:shadow-slate-900/8 hover:border-orange-200 hover:-translate-y-1 transition-all duration-300 flex flex-col ${
                (p.stock ?? 999) === 0 ? 'opacity-75' : ''
              }`}
            >
              {/* Gambar — nama & kategori di overlay gradient bawah */}
              <div
                className="relative w-full aspect-[4/3] overflow-hidden bg-slate-100 cursor-pointer"
                onClick={() => setLightboxImage({ src: p.image, name: p.name })}
              >
                <img
                  src={p.image}
                  alt={p.name}
                  loading="lazy"
                  data-product-image={p.id}
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.06] transition duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />

                {(p.stock ?? 999) === 0 && (
                  <span className="absolute inset-0 z-10 bg-slate-950/55 flex items-center justify-center">
                    <span className="bg-white text-slate-900 text-[10px] sm:text-xs font-black px-3.5 py-1.5 rounded-full shadow-lg">
                      Stok Habis
                    </span>
                  </span>
                )}

                <div className="absolute left-0 right-0 bottom-0 z-10 px-3 pb-2.5 pt-6 sm:px-4 sm:pb-3">
                  <span className="text-[8px] sm:text-[9px] font-extrabold uppercase tracking-[0.15em] text-white/60">
                    {p.category || 'Risoles'}
                  </span>
                  <h3 className="font-black text-white text-[13px] sm:text-base leading-snug mt-0.5 line-clamp-1 sm:line-clamp-2" title={p.name}>
                    {p.name}
                  </h3>
                </div>
              </div>

              {/* Footer kartu — jarak lega: harga kiri, tombol kanan, stok di bawah */}
              <div className="p-3 sm:p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-orange-600 text-base sm:text-lg leading-none truncate">
                    {p.priceFormatted}
                  </span>
                  {(p.stock ?? 999) === 0 ? (
                    <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-slate-100 text-slate-300 flex items-center justify-center shrink-0">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M12 5v14M5 12h14" /></svg>
                    </span>
                  ) : (
                    <button
                      onClick={() => addToCart(p)}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 active:scale-90 text-white shadow-md shadow-orange-500/25 flex items-center justify-center shrink-0 transition-all duration-200 cursor-pointer"
                      aria-label={`Tambah ${p.name} ke keranjang`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M12 5v14M5 12h14" /></svg>
                    </button>
                  )}
                </div>

                {/* ℹ️ Info stok — selalu tampil kalau datanya ada */}
                {p.stock !== undefined && p.stock !== null && (
                  (p.stock ?? 0) === 0 ? (
                    <p className="text-[10px] sm:text-[11px] font-bold text-red-500 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0"></span>
                      Stok habis
                    </p>
                  ) : (p.stock ?? 0) <= 5 ? (
                    <p className="text-[10px] sm:text-[11px] font-bold text-amber-600 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0"></span>
                      Sisa {p.stock} pcs
                    </p>
                  ) : (
                    <p className="text-[10px] sm:text-[11px] font-bold text-emerald-600 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                      Tersedia {Number(p.stock).toLocaleString('id-ID')} pcs
                    </p>
                  )
                )}
              </div>
            </div>
          ))}
          {filteredProducts.length === 0 && (
            <div className="col-span-full bg-white rounded-2xl py-16 text-center text-slate-400 font-medium text-sm border border-slate-100 shadow-sm">
              {searchQuery ? `Tidak ada hasil untuk "${searchQuery}"` : 'Tidak ada produk di kategori ini.'}
            </div>
          )}
        </div>



        {/* 🌟 SECTION FITUR & KEUNGGULAN */}
        <section id="features" className="my-14 sm:my-28">
          <div className="text-center mb-14 max-w-2xl mx-auto">
            <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-orange-600 bg-orange-50 border border-orange-100 px-4 py-1.5 rounded-full mb-3 shadow-2xs">
              Standar Kualitas Premium
            </span>
            <h3 className="text-xl sm:text-3xl md:text-4xl font-black text-slate-900 tracking-tight">Mengapa RisolPro Selalu Jadi Pilihan Utama?</h3>
            <p className="text-slate-500 text-xs sm:text-sm mt-4 font-medium leading-relaxed">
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
                  <p className="text-xl md:text-2xl font-black text-white leading-none">{variantCount}+</p>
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

          {/* Grid Bento — dengan background gambar (desain awal) */}
          <div className="grid grid-cols-1 lg:grid-cols-6 gap-5 lg:auto-rows-[1fr]">

            {/* Kartu 1: Kulit Super Renyah (4 Kolom) */}
            <div className="lg:col-span-4 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-5 sm:p-8 md:p-10 border border-slate-200/60 bg-white">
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
                <h4 className="text-lg sm:text-2xl md:text-3xl font-black text-slate-900 tracking-tight mb-3 drop-shadow-[0_2px_10px_rgba(255,255,255,0.9)]">Kulit Super Renyah</h4>
                <p className="text-slate-800 text-sm md:text-base font-bold leading-relaxed max-w-xl drop-shadow-[0_1px_6px_rgba(255,255,255,0.9)]">
                  Diracik dengan formula adonan rahasia agar luarnya renyah tahan lama dan lembut di dalam.
                </p>
              </div>
            </div>

            {/* Kartu 3: Higienis & Tanpa Pengawet (2 Kolom - Tinggi Menyesuaikan) */}
            <div className="lg:col-span-2 lg:row-span-2 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-5 sm:p-8 md:p-10 border border-slate-800 text-white bg-slate-950">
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
                <h4 className="text-lg sm:text-2xl md:text-3xl font-black text-white tracking-tight mb-3 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">Higienis & Tanpa Pengawet</h4>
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
            <div className="lg:col-span-2 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-5 sm:p-8 border border-slate-200/60 bg-white">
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

            {/* Kartu 4: Frozen Food — Praktis Tinggal Goreng (2 Kolom) */}
            <div className="lg:col-span-2 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-5 sm:p-8 border border-slate-200/60 bg-white">
              <div className="absolute inset-0 z-0">
                <img
                  src="https://i.pinimg.com/736x/3e/68/c4/3e68c445f975467dc54679859c64458d.jpg"
                  alt="Frozen Food — Praktis Tinggal Goreng"
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-700 opacity-80"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white/60 via-white/40 to-transparent"></div>
              </div>

              <div className="relative z-10">
                <div className="flex justify-between items-start mb-6">
                  <div className="w-10 h-10 rounded-2xl bg-sky-500 text-white flex items-center justify-center shadow-md shadow-sky-500/30">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
                    </svg>
                  </div>
                  <span className="text-xs font-black text-white bg-sky-600 px-3 py-1 rounded-full shadow-md">04</span>
                </div>
                <h4 className="text-xl font-black text-slate-900 tracking-tight mb-2 drop-shadow-[0_2px_8px_rgba(255,255,255,0.9)]">Frozen Food — Praktis Tinggal Goreng</h4>
                <p className="text-slate-800 text-xs md:text-sm font-bold leading-relaxed drop-shadow-[0_1px_5px_rgba(255,255,255,0.9)]">
                  Dikemas higienis dalam kondisi beku, tahan lama, dan siap digoreng kapan saja sesuai kebutuhan Anda.
                </p>
              </div>
            </div>

            {/* Kartu 5: Harga Bersahabat (3 Kolom) */}
            <div className="lg:col-span-3 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-5 sm:p-8 border border-slate-200/60 bg-white">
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
            <div className="lg:col-span-3 group relative rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between p-5 sm:p-8 border border-slate-200/60 bg-white">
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
        <section id="about" className="bg-white rounded-3xl border border-slate-100 shadow-sm mb-14 sm:mb-28 overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-5">
            <div className="lg:col-span-3 p-5 sm:p-8 md:p-16 space-y-5 sm:space-y-6">
              <span className="inline-block text-xs font-extrabold uppercase tracking-widest text-orange-600 bg-orange-50 px-4 py-1.5 rounded-full">
                Tentang Kami & Visi
              </span>
              <h3 className="text-xl sm:text-3xl md:text-4xl font-black text-slate-900 tracking-tight leading-snug">
                Menaikkan Kelas Jajanan <span className="text-orange-600">Pasar Tradisional</span> Indonesia
              </h3>
              <p className="text-slate-600 text-xs sm:text-sm md:text-base leading-relaxed font-medium">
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
                  <p className="text-2xl font-black">{variantCount}+</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-orange-100 mt-1">Varian Rasa</p>
                </div>
              </div>

              <div className="relative border-t border-white/20 pt-6 space-y-3">
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="w-6 h-6 bg-white/15 rounded-lg flex items-center justify-center shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polyline points="20 6 9 17 4 12" /></svg></span>
                  <span>Diolah setiap hari di dapur higienis</span>
                </div>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="w-6 h-6 bg-white/15 rounded-lg flex items-center justify-center shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polyline points="20 6 9 17 4 12" /></svg></span>
                  <span>Bahan baku segar pilihan lokal</span>
                </div>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="w-6 h-6 bg-white/15 rounded-lg flex items-center justify-center shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polyline points="20 6 9 17 4 12" /></svg></span>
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
              <h3 className="text-lg sm:text-2xl md:text-3xl font-black text-slate-900">Apa Kata Mereka yang Sudah Mencobanya?</h3>
            </div>

            <div className="flex items-center gap-4 bg-white border border-slate-100 shadow-sm rounded-2xl px-6 py-4 shrink-0">
              <div className="text-center">
                <p className="text-2xl font-black text-slate-900">4.9</p>
                <div className="flex text-amber-400">
                  {[...Array(5)].map((_, i) => (
                    <svg key={i} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" /></svg>
                  ))}
                </div>
              </div>
              <div className="w-px h-10 bg-slate-100"></div>
              <div>
                <p className="text-xs font-black text-slate-900">500+ Ulasan</p>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Pelanggan Terverifikasi</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <div className="flex text-amber-400 mb-3">
                  {[...Array(5)].map((_, i) => (
                    <svg key={i} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" /></svg>
                  ))}
                </div>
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

            <div className="bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <div className="flex text-amber-400 mb-3">
                  {[...Array(5)].map((_, i) => (
                    <svg key={i} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" /></svg>
                  ))}
                </div>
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

            <div className="bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <div className="flex text-amber-400 mb-3">
                  {[...Array(5)].map((_, i) => (
                    <svg key={i} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" /></svg>
                  ))}
                </div>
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

            <div className="bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <div className="flex text-amber-400 mb-3">
                  {[...Array(5)].map((_, i) => (
                    <svg key={i} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" /></svg>
                  ))}
                </div>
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

            <div className="bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <div className="flex text-amber-400 mb-3">
                  {[...Array(5)].map((_, i) => (
                    <svg key={i} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" /></svg>
                  ))}
                </div>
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

            <div className="bg-white p-5 sm:p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
              <div>
                <div className="flex text-amber-400 mb-3">
                  {[...Array(5)].map((_, i) => (
                    <svg key={i} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" /></svg>
                  ))}
                </div>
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
      <footer className="relative bg-slate-950 text-white pt-12 sm:pt-20 pb-8 sm:pb-10 px-4 sm:px-6 overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-orange-500/60 to-transparent"></div>
        <div className="absolute -top-32 left-1/3 w-96 h-96 rounded-full bg-orange-600/10 blur-3xl"></div>

        <div className="relative max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-12 mb-8 sm:mb-14">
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
              <p className="text-slate-400 text-xs">WhatsApp: <span className="text-white font-semibold">0813-1452-7940</span></p>
              <p className="text-slate-400 text-xs">Lokasi: Jl. Raya Jajanan Pasar No. 45, Jakarta</p>
            </div>
          </div>
        </div>

        <div className="relative max-w-7xl mx-auto pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <p className="text-slate-500 text-xs font-medium">&copy; 2026 RisolPro Indonesia. All rights reserved.</p>
        </div>
      </footer>

      {/* 🧭 BOTTOM NAVIGATION MOBILE — ikon oren mengikuti halaman yang sedang
          dibuka; keranjang tidak pernah aktif karena hanya membuka drawer */}
      <BottomNavBeranda
        cartCount={totalItems}
        unreadCount={unreadCount}
        isLoggedIn={Boolean(userSession)}
        onCartClick={() => setIsCartOpen(true)}
      />

      {/* 🛒 TOMBOL KERANJANG MELAYANG — hanya desktop (mobile sudah ada bottom nav) */}
      <button
        onClick={() => setIsCartOpen(true)}
        style={{ bottom: '1.5rem' }}
        className="hidden lg:flex fixed z-40 right-6 bg-gradient-to-tr from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white p-4 rounded-2xl shadow-xl shadow-orange-600/25 flex-col items-center gap-1 font-black text-[10px] uppercase tracking-wider transition-all duration-200 active:scale-95 cursor-pointer"
        title="Buka Keranjang"
        aria-label="Buka keranjang belanja"
      >
        {/* data-cart-icon = titik pendaratan animasi fly-to-cart di desktop */}
        <span data-cart-icon className={`relative ${desktopCartPop ? 'animate-cart-pop' : ''}`}>
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z"/></svg>
          {totalItems > 0 && (
            <span className={`absolute -top-2 -right-2.5 bg-slate-900 text-white text-[9px] font-black w-4.5 h-4.5 rounded-full flex items-center justify-center ring-2 ring-white ${desktopCartPop ? 'animate-badge-pop' : ''}`}>{totalItems}</span>
          )}
        </span>
        Keranjang
      </button>

      {/* 🛒 SIDEBAR / DRAWER KERANJANG */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity" onClick={() => setIsCartOpen(false)}></div>
          
          {/* 📱 Mobile: bottom sheet slide dari bawah | 🖥️ sm ke atas: drawer dari kanan */}
          <div className="absolute inset-x-0 bottom-0 sm:inset-y-0 sm:left-auto sm:right-0 flex sm:pl-10">
            <div className="w-full sm:w-[28rem] max-h-[88vh] sm:max-h-full bg-white shadow-2xl flex flex-col rounded-t-3xl sm:rounded-t-none sm:rounded-l-3xl overflow-hidden animate-slide-up sm:animate-none">
              {/* 📱 Handle sheet (cuma tampil di mobile) — tap area ini buat nutup keranjang */}
              <button onClick={() => setIsCartOpen(false)} aria-label="Tutup keranjang" className="sm:hidden w-full pt-3 pb-1 flex justify-center cursor-pointer shrink-0">
                <span className="w-10 h-1.5 rounded-full bg-slate-200"></span>
              </button>
              {/* Header */}
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shadow-md shadow-orange-500/20">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z"/></svg>
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 text-sm">Keranjang Belanja</h3>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{cart.length} {cart.length === 1 ? 'item' : 'items'}</p>
                  </div>
                </div>
                {/* Tombol kosongkan cuma relevan kalau ada ≥2 varian menu di
                    keranjang — kalau user cuma pilih satu varian (mis. risol
                    mayo ×5), hapus satuan via ikon tempah cukup. */}
                {cart.length > 1 && (
                  <button
                    onClick={() => setShowClearCartConfirm(true)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 text-red-500 hover:bg-red-100 border border-red-100 text-[10px] font-black uppercase tracking-wider transition cursor-pointer"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /><path d="M10 11v6M14 11v6" /></svg>
                    Kosongkan
                  </button>
                )}
                <button onClick={() => setIsCartOpen(false)} className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 font-bold text-sm cursor-pointer transition">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>

              {/* Cart Items */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                {cart.length === 0 ? (
                  <div className="text-center py-24 space-y-4">
                    <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-slate-50 to-slate-100 border border-dashed border-slate-200 flex items-center justify-center">
                      <svg className="w-9 h-9 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z"/></svg>
                    </div>
                    <div>
                      <p className="text-slate-600 text-sm font-black">Keranjang Kosong</p>
                      <p className="text-slate-400 text-xs font-medium mt-1">Yuk pilih risoles favoritmu!</p>
                    </div>
                  </div>
                ) : (
                  cart.map((item) => (
                    <div key={item.id} className="group relative flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50/80 border border-slate-100 hover:border-orange-200 hover:bg-orange-50/30 transition-all duration-200">
                      {/* Gambar Produk — pakai icon placeholder profesional kalau URL gambar kosong/rusak */}
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                        {item.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              // Gambar rusak → tampilkan emoji, bukan icon broken image
                              (e.target as HTMLImageElement).style.display = 'none';
                              (e.target as HTMLImageElement).parentElement?.classList.add('flex', 'items-center', 'justify-center');
                              (e.target as HTMLImageElement).parentElement?.insertAdjacentHTML('beforeend', '<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"w-6 h-6 text-slate-300\" aria-hidden=\"true\"><rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" ry=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21\"/></svg>');
                            }}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 text-slate-300" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" ry="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></svg>
                          </div>
                        )}
                      </div>
                      
                      {/* Info Produk */}
                      <div className="flex-1 min-w-0">
                        <h5 className="font-bold text-xs text-slate-900 truncate">{item.name}</h5>
                        <p className="text-[11px] font-extrabold text-orange-600 mt-0.5">{item.priceFormatted}</p>
                        
                        {/* Quantity Controls */}
                        <div className="flex items-center gap-2 mt-2">
                          <div className="flex items-center bg-white rounded-lg border border-slate-200 shadow-xs">
                            <button onClick={() => updateQuantity(item.id, -1)} className="w-7 h-7 flex items-center justify-center text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-l-lg transition text-xs font-bold cursor-pointer">-</button>
                            <span className="w-7 h-7 flex items-center justify-center text-xs font-black text-slate-900 border-x border-slate-200">{item.quantity}</span>
                            <button onClick={() => updateQuantity(item.id, 1)} className="w-7 h-7 flex items-center justify-center text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-r-lg transition text-xs font-bold cursor-pointer">+</button>
                          </div>
                          <span className="text-[10px] font-bold text-slate-400">
                            Rp {(item.price * item.quantity).toLocaleString('id-ID')}
                          </span>
                        </div>
                      </div>

                      {/* ⏱️ Timer booking 5 menit — di samping ikon sampah */}
                      <BookingTimer addedAt={item.addedAt} />

                      {/* Tombol Hapus — selalu terlihat di mobile (tidak ada hover),
                          di desktop tetap muncul saat hover kartu */}
                      <button 
                        onClick={() => removeFromCart(item.id)} 
                        className="absolute top-2 right-2 w-7 h-7 flex items-center justify-center rounded-full bg-white border border-slate-200 text-slate-400 hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition-all sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                        title="Hapus dari keranjang"
                        aria-label={`Hapus ${item.name} dari keranjang`}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /><path d="M10 11v6M14 11v6" /></svg>
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Footer */}
              {cart.length > 0 && (
                <div className="border-t border-slate-100 bg-white px-5 sm:px-6 pt-4 space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
                  {/* Ringkasan */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-medium text-slate-400">Subtotal ({cart.reduce((s, i) => s + i.quantity, 0)} item)</span>
                      <span className="text-xs font-bold text-slate-600">Rp {totalPrice.toLocaleString('id-ID')}</span>
                    </div>
                    <div className="h-px bg-slate-100"></div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-black text-slate-900">Total</span>
                      <span className="text-lg font-black text-orange-600">Rp {totalPrice.toLocaleString('id-ID')}</span>
                    </div>
                  </div>

                  {/* Tombol Checkout */}
                  <button
                    onClick={goToCheckout}
                    className="group w-full flex items-center justify-center gap-2 bg-gradient-to-r from-orange-600 to-amber-500 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-wider active:from-orange-700 active:to-amber-600 transition-all shadow-lg shadow-orange-500/25 cursor-pointer"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
                    <span>Checkout Sekarang</span>
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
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

        /* 📱 Animasi slide naik buat keranjang mode bottom sheet di mobile */
        @keyframes slideUpSheet {
          0% { transform: translateY(100%); }
          100% { transform: translateY(0); }
        }
        .animate-slide-up {
          animation: slideUpSheet 0.3s cubic-bezier(0.32, 0.72, 0, 1) both;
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
        @keyframes bounceSubtle {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-2px); }
        }
        .animate-bounce-subtle {
          animation: bounceSubtle 1.5s ease-in-out infinite;
        }
      `}</style>

      {/* 📝 REVIEW MODAL */}
      {reviewProduct && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setReviewProduct(null)}>
          <div className="bg-white rounded-3xl w-full max-w-md p-6 space-y-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-orange-600">Tulis Ulasan</p>
                <h3 className="font-black text-slate-900 text-base mt-0.5">{reviewProduct.name}</h3>
              </div>
              <button onClick={() => setReviewProduct(null)} aria-label="Tutup ulasan" className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></svg></button>
            </div>

            {/* Star Rating */}
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button key={star} onClick={() => setReviewRating(star)} className="cursor-pointer">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill={star <= reviewRating ? '#F59E0B' : 'none'} stroke={star <= reviewRating ? '#F59E0B' : '#CBD5E1'} strokeWidth={2} className="w-8 h-8 transition">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                  </svg>
                </button>
              ))}
              <span className="text-xs font-bold text-slate-500 ml-2">{reviewRating}/5</span>
            </div>

            {/* Comment */}
            <textarea
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Tulis pengalaman kamu tentang produk ini..."
              rows={3}
              className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium text-slate-900 bg-slate-50/50 focus:outline-none focus:ring-2 focus:ring-orange-500 resize-none"
            />

            <button
              onClick={submitReview}
              disabled={!reviewComment.trim()}
              className="w-full bg-orange-600 text-white py-3 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition disabled:opacity-40 cursor-pointer"
            >
              Kirim Ulasan
            </button>

            {/* Existing Reviews */}
            {(allReviews[reviewProduct.id] || []).length > 0 && (
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Ulasan Sebelumnya</p>
                {allReviews[reviewProduct.id].slice().reverse().map((r, i) => (
                  <div key={i} className="bg-slate-50 rounded-xl p-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-black text-slate-800">{r.name}</span>
                      <div className="flex text-orange-400">
                        {[...Array(5)].map((_, i) => (
                          <svg key={i} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill={i < r.rating ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.5} className="w-3 h-3"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" /></svg>
                        ))}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 font-medium leading-relaxed">{r.comment}</p>
                    <p className="text-[9px] text-slate-400 mt-1">{new Date(r.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 🖼️ LIGHTBOX */}
      {lightboxImage && (
        <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setLightboxImage(null)}>
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setLightboxImage(null)} aria-label="Tutup gambar" className="absolute -top-12 right-0 w-8 h-8 rounded-full bg-white/20 text-white flex items-center justify-center hover:bg-white/30 transition cursor-pointer"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></svg></button>
            <img src={lightboxImage.src} alt={lightboxImage.name} className="w-full rounded-2xl shadow-2xl object-contain max-h-[80vh]" />
            <p className="text-center text-white font-black text-sm mt-4">{lightboxImage.name}</p>
          </div>
        </div>
      )}

      {/* 🧹 KONFIRMASI KOSONGKAN KERANJANG */}
      {showClearCartConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowClearCartConfirm(false)}>
          <div
            className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl animate-slide-up sm:animate-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden w-10 h-1.5 rounded-full bg-slate-200 mx-auto mb-4"></div>
            <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 border border-red-100 text-red-500 flex items-center justify-center mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /><path d="M10 11v6M14 11v6" /></svg>
            </div>
            <h3 className="text-center font-black text-slate-900 text-sm">Kosongkan Keranjang?</h3>
            <p className="text-center text-xs text-slate-500 font-medium leading-relaxed mt-1.5 mb-5">
              Semua item akan dihapus dan stok produk dikembalikan ke toko. Tindakan ini tidak bisa dibatalkan.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setShowClearCartConfirm(false)}
                className="py-3 rounded-2xl bg-slate-100 text-slate-600 text-xs font-black uppercase tracking-wider active:bg-slate-200 transition cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={clearCart}
                className="py-3 rounded-2xl bg-red-500 text-white text-xs font-black uppercase tracking-wider active:bg-red-600 transition shadow-md shadow-red-500/25 cursor-pointer"
              >
                Ya, Kosongkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 👁️ DETAIL NOTIFIKASI — dibuka dari ikon mata tiap baris notif,
          biar pesannya bisa dibaca lengkap tanpa buka halaman /orders. */}
      {notifDetail && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setNotifDetail(null)}>
          <div
            className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl animate-slide-up sm:animate-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden w-10 h-1.5 rounded-full bg-slate-200 mx-auto mb-4"></div>

            <div className="flex items-start gap-3 mb-4">
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${notifDetail.status === 'Selesai' ? 'bg-emerald-100 text-emerald-600' : notifDetail.status === 'Diproses' ? 'bg-blue-100 text-blue-600' : 'bg-orange-100 text-orange-600'}`}>
                {notifDetail.status === 'Selesai' ? (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><polyline points="20 6 9 17 4 12"/></svg>
                ) : notifDetail.status === 'Diproses' ? (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83"/></svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400">Detail Notifikasi</p>
                <p className="font-black text-slate-900 text-sm leading-snug mt-0.5">{notifDetail.message}</p>
              </div>
              <button
                onClick={() => setNotifDetail(null)}
                aria-label="Tutup detail notifikasi"
                title="Tutup"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 transition cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></svg>
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-2xl divide-y divide-slate-100 mb-5">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-[11px] font-bold text-slate-400">Kode Pesanan</span>
                <span className="text-[11px] font-black text-slate-900">#ORD-{notifDetail.orderId}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-[11px] font-bold text-slate-400">Status</span>
                <span className={`text-[11px] font-black px-2 py-0.5 rounded-full ${notifDetail.status === 'Selesai' ? 'bg-emerald-100 text-emerald-700' : notifDetail.status === 'Diproses' ? 'bg-blue-100 text-blue-700' : 'bg-orange-100 text-orange-700'}`}>{notifDetail.status}</span>
              </div>
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-[11px] font-bold text-slate-400">Waktu</span>
                <span className="text-[11px] font-black text-slate-900">{new Date(notifDetail.createdAt).toLocaleString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setNotifDetail(null)}
                className="py-3 rounded-2xl bg-slate-100 text-slate-600 text-xs font-black uppercase tracking-wider active:bg-slate-200 transition cursor-pointer"
              >
                Tutup
              </button>
              <Link
                href={`/orders?orderId=${notifDetail.orderId}`}
                onClick={() => { setNotifDetail(null); setShowNotifDropdown(false); }}
                className="py-3 rounded-2xl bg-orange-600 text-white text-xs font-black uppercase tracking-wider active:bg-orange-700 transition shadow-md shadow-orange-500/25 cursor-pointer text-center"
              >
                Lihat Pesanan
              </Link>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}