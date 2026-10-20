'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/Lib/supabase';
import { showLocalNotification } from '@/Lib/notification-client';
import { subscribeToOrderRealtime } from '@/Lib/realtime';
import { useSessionGuard } from '@/Lib/session-guard';
import { STORE_ADDRESS } from '@/Lib/shipping';
import BottomNav from '@/components/BottomNav';

interface Order {
  id: number;
  buyer_name: string;
  phone: string;
  address: string;
  payment_method: string;
  total_price: number;
  status: string;
  payment_verified?: boolean;
  shipping_option?: string | null;
  created_at: string;
  products?: Array<{ id: number; name: string; price: number; quantity: number }>;
}

type StatusFilter = 'Semua' | 'Menunggu Konfirmasi' | 'Pending' | 'Diproses' | 'Selesai';

function OrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const publicOrderId = searchParams.get('orderId');
  const isPublicView = !!publicOrderId;

  // ============= AUTH GUARD =============
  const [isChecking, setIsChecking] = useState(true);
  const [userSession, setUserSession] = useState<any>(null);

  // 🛡️ Penjaga sesi — kalau akun ini dihapus admin, user otomatis keluar
  // dan seluruh datanya dibersihkan (lihat Lib/session-guard.ts).
  useSessionGuard();

  useEffect(() => {
    // Public access: skip auth when orderId is in URL
    if (publicOrderId) {
      setIsChecking(false);
      return;
    }
    const session = localStorage.getItem('user_session');
    if (!session) {
      router.replace('/auth');
      return;
    }
    try {
      const parsed = JSON.parse(session);
      if (parsed.role === 'seller') {
        router.replace('/seller/dashboard');
        return;
      }
      setUserSession(parsed);
      setIsChecking(false);
    } catch (e) {
      router.replace('/auth');
    }
  }, [router, publicOrderId]);

  const handleLogout = () => {
    localStorage.removeItem('user_session');
    router.push('/');
  };

  // ============= UI STATE =============
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Semua');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2800);
  };

  // ============= NOTIFICATIONS =============
  interface Notification {
    id: number | string;
    orderId: number;
    message: string;
    status: string;
    read: boolean;
    createdAt: string;
  }
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  const fetchNotifications = () => {
    if (!userSession?.phone) return;
    try {
      const notifKey = `notifications_${userSession.phone}`;
      const data = JSON.parse(localStorage.getItem(notifKey) || '[]');
      // Dedupe id — pengaman untuk data lama yang mengandung duplikat
      setNotifications(Array.isArray(data)
        ? data.filter((n: Notification, i: number, arr: Notification[]) => arr.findIndex((x) => x.id === n.id) === i)
        : []);
    } catch {
      setNotifications([]);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markNotificationsRead = () => {
    if (!userSession?.phone) return;
    const notifKey = `notifications_${userSession.phone}`;
    const updated = notifications.map((n) => ({ ...n, read: true }));
    setNotifications(updated);
    localStorage.setItem(notifKey, JSON.stringify(updated));
  };

  useEffect(() => {
    if (!isChecking && userSession) {
      fetchNotifications();
    }
  }, [isChecking, userSession]);

  // 🔄 Realtime status pesanan — deteksi perubahan status & buat notifikasi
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
            // Dedupe sebelum simpan: race polling 30 detik vs callback
            // realtime yang jalan bersamaan bisa bikin notifikasi ganda.
            const deduped = existing
              .filter((n, i, arr) => arr.findIndex((x) => x.id === n.id) === i)
              .filter((n, i, arr) => arr.findIndex((x) => x.orderId === n.orderId && x.status === n.status) === i);
            localStorage.setItem(notifKey, JSON.stringify(deduped.slice(0, 20)));
            // 🔔 Fallback: notifikasi sistem saat halaman orders terbuka
            showLocalNotification(
              `Pesanan #ORD-${o.id} ${statusText}!`,
              'Buka untuk melihat detail pesanan kamu.',
              `/orders?orderId=${o.id}`
            );
          }
        }
      });

      localStorage.setItem(prevKey, JSON.stringify(currentStatuses));

      if (hasChanges) {
        const updated: any[] = JSON.parse(localStorage.getItem(notifKey) || '[]');
        setNotifications(updated);
        // 🔄 Sinkronkan status terbaru ke state & arsip lokal SEBELUM
        // admin menghapus pesanan — supaya salinan arsip tidak
        // menyimpan status basi "Pending". Pesanan yang sudah dihapus
        // admin tidak ada lagi di currentStatuses → arsipnya utuh.
        setOrders((prev) => prev.map((o) => (currentStatuses[o.id] ? { ...o, status: currentStatuses[o.id] } : o)));
        try {
          const cacheKey = `orders_cache_${userSession.phone}`;
          const cached: Order[] = JSON.parse(localStorage.getItem(cacheKey) || '[]');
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

  // ============= FETCH ORDERS =============
  const fetchOrders = async () => {
    if (!userSession?.phone) return;
    setLoadingOrders(true);
    const cacheKey = `orders_cache_${userSession.phone}`;
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('phone', userSession.phone)
      .order('created_at', { ascending: false });
    if (error) {
      showToast('Gagal memuat data pesanan');
      // 🗄️ Server gagal → tampilkan arsip lokal supaya riwayat tetap terlihat
      try {
        const cached: Order[] = JSON.parse(localStorage.getItem(cacheKey) || '[]');
        if (Array.isArray(cached) && cached.length > 0) setOrders(cached);
      } catch {}
    } else {
      const serverOrders: Order[] = data || [];
      let cached: Order[] = [];
      try { cached = JSON.parse(localStorage.getItem(cacheKey) || '[]'); } catch {}
      // 🗄️ Arsip lokal: pesanan yang sudah tidak ada di server (dihapus
      // admin) tapi masih ada di cache — tetap ditampilkan, karena yang
      // menghapusnya bukan user sendiri. Pesanan yang dihapus USER sendiri
      // sudah dibuang dari cache di confirmDeleteOrder, jadi tidak muncul lagi.
      //
      // 🚫 KECUALI pesanan QR yang statusnya masih "Menunggu Konfirmasi"
      // tapi barisnya sudah hilang dari server = pembayarannya dibatalkan
      // user (cancelQrPayment menghapus baris DB-nya). Sisa arsipnya dibuang
      // di sini biar gak nyangkut selamanya di riwayat user — dan karena
      // hasilnya ditulis balik ke cache di bawah, arsipnya ikut terbersih.
      const serverIds = new Set(serverOrders.map((o) => o.id));
      const archived = (Array.isArray(cached) ? cached : [])
        .filter((o) => !serverIds.has(o.id))
        .filter((o) => o.status !== 'Menunggu Konfirmasi');
      const merged = [...serverOrders, ...archived].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      setOrders(merged);
      try { localStorage.setItem(cacheKey, JSON.stringify(merged)); } catch {}
    }
    setLoadingOrders(false);
  };

  // Public order fetch (from email link)
  const fetchPublicOrder = async () => {
    if (!publicOrderId) return;
    setLoadingOrders(true);
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('id', publicOrderId)
      .single();
    if (error || !data) {
      showToast('Pesanan tidak ditemukan');
    } else {
      setOrders([data]);
      setViewingOrder(data);
    }
    setLoadingOrders(false);
  };

  useEffect(() => {
    if (!isChecking) {
      if (isPublicView && publicOrderId) {
        fetchPublicOrder();
      } else if (userSession) {
        fetchOrders();
        fetchNotifications();
      }
    }
  }, [isChecking, userSession, isPublicView, publicOrderId]);

  // ============= DELETE ORDER =============
  const [deletingOrderId, setDeletingOrderId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);

  const confirmDeleteOrder = async () => {
    if (!deleteTarget) return;
    setDeletingOrderId(deleteTarget.id);
    const { error } = await supabase.from('orders').delete().eq('id', deleteTarget.id);
    if (error) {
      showToast('Gagal menghapus pesanan');
    } else {
      setOrders((prev) => prev.filter((o) => o.id !== deleteTarget.id));

      // 🗑️ Pesanan dihapus USER SENDIRI → buang juga dari arsip lokal,
      // supaya tidak dihidupkan kembali oleh merge di fetchOrders.
      if (userSession?.phone) {
        try {
          const cacheKey = `orders_cache_${userSession.phone}`;
          const cached: Order[] = JSON.parse(localStorage.getItem(cacheKey) || '[]');
          if (Array.isArray(cached)) {
            localStorage.setItem(cacheKey, JSON.stringify(cached.filter((o) => o.id !== deleteTarget.id)));
          }
        } catch {}
      }

      // 🔕 Pesanan dihapus → buang juga notifikasi lonceng untuk pesanan ini,
      // biar gak nyimpen notif "menunggu konfirmasi" dari QR E-Wallet yang
      // sudah dibatalkan / dihapus user.
      if (userSession?.phone) {
        const notifKey = `notifications_${userSession.phone}`;
        const existing: any[] = JSON.parse(localStorage.getItem(notifKey) || '[]');
        const cleaned = existing.filter((n) => n.orderId !== deleteTarget.id);
        if (cleaned.length !== existing.length) {
          localStorage.setItem(notifKey, JSON.stringify(cleaned));
        }
        setNotifications(cleaned);
      }

      setViewingOrder(null);
      showToast('Pesanan berhasil dihapus');
    }
    setDeletingOrderId(null);
    setDeleteTarget(null);
  };

  // ============= FILTERS =============
  const dateFilteredOrders = useMemo(() => {
    if (dateFilter === 'all') return orders;
    const now = new Date();
    return orders.filter((o) => {
      const d = new Date(o.created_at);
      if (dateFilter === 'today') return d.toDateString() === now.toDateString();
      if (dateFilter === 'week') {
        const weekAgo = new Date(now);
        weekAgo.setDate(now.getDate() - 7);
        return d >= weekAgo;
      }
      if (dateFilter === 'month') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      return true;
    });
  }, [orders, dateFilter]);

  const filteredOrders = useMemo(() => {
    return dateFilteredOrders.filter((o) => {
      const matchStatus = statusFilter === 'Semua' || o.status === statusFilter;
      const q = orderSearch.toLowerCase();
      const matchSearch = !q || String(o.id).includes(q) || o.buyer_name?.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [dateFilteredOrders, orderSearch, statusFilter]);

  // ============= STATS =============
  const stats = useMemo(() => {
    const total = orders.length;
    const pending = orders.filter((o) => o.status === 'Pending').length;
    const processing = orders.filter((o) => o.status === 'Diproses').length;
    const done = orders.filter((o) => o.status === 'Selesai').length;
    const totalSpent = orders.reduce((sum, o) => sum + Number(o.total_price || 0), 0);
    return { total, pending, processing, done, totalSpent };
  }, [orders]);

  // ============= HELPERS =============
  const statusBadgeClass = (status: string) => {
    if (status === 'Selesai') return 'bg-emerald-50 text-emerald-600 border border-emerald-100';
    if (status === 'Diproses') return 'bg-blue-50 text-blue-600 border border-blue-100';
    if (status === 'Menunggu Konfirmasi') return 'bg-violet-50 text-violet-600 border border-violet-100';
    return 'bg-amber-50 text-amber-600 border border-amber-100';
  };

  // 💳 Label & badge pembayaran — "QR E-Wallet" untuk metode QR
  const paymentBadgeClass = (method: string) => {
    if ((method || '').toUpperCase().includes('QR')) return 'bg-violet-50 text-violet-600 border border-violet-100';
    return 'bg-sky-50 text-sky-600 border border-sky-100';
  };

  const paymentLabel = (method: string) => ((method || '').toUpperCase().includes('QR') ? 'QR E-Wallet' : 'COD');

  // 🚚 Label & warna cara pengiriman — 'pickup' (ambil di toko) / 'delivery' (diantar)
  const shippingLabel = (opt: string | null | undefined) =>
    opt === 'pickup' ? 'Ambil di Toko' : opt === 'delivery' ? 'Diantar ke Alamat' : null;

  const shippingIconBg = (opt: string | null | undefined) =>
    opt === 'pickup' ? 'bg-emerald-100 text-emerald-600' : 'bg-sky-100 text-sky-600';

  const paymentIcon = (method: string) => {
    const isQr = ((method || '').toUpperCase().includes('QR'));
    return isQr ? (
      <span className="w-4 h-4 rounded bg-orange-500 text-white flex items-center justify-center shrink-0">
        <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z"/>
        </svg>
      </span>
    ) : (
      <span className="w-4 h-4 rounded bg-emerald-600 text-white flex items-center justify-center shrink-0">
        <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/>
        </svg>
      </span>
    );
  };

  if (isChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-400 text-xs font-bold">
          <span className="w-4 h-4 border-2 border-slate-300 border-t-orange-500 rounded-full animate-spin"></span>
          Memeriksa sesi...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      {/* 🍞 TOAST */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white pl-4 pr-5 py-3 rounded-2xl shadow-2xl text-xs font-black flex items-center gap-3 border border-white/10 ring-2 ring-orange-500/30">
          <span className="w-6 h-6 rounded-full bg-orange-500 flex items-center justify-center shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><polyline points="20 6 9 17 4 12" /></svg></span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 🚀 NAVBAR (hidden in public view) */}
      {!isPublicView && (
      <nav className="flex justify-between items-center px-3 sm:px-6 md:px-12 py-2.5 sm:py-3.5 bg-white/95 backdrop-blur-md sticky top-0 z-40 border-b border-slate-200/60 shadow-xs">
        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/" className="sm:hidden w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition">
            <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
          </Link>
          <Link href="/" className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center text-white font-black shadow-md shadow-orange-500/20 text-xs">
              RP
            </div>
            <div className="hidden xs:block">
              <h1 className="text-sm md:text-base font-black tracking-tight text-slate-900 leading-none">
                RisolPro <span className="text-orange-600 font-extrabold">&bull; Store</span>
              </h1>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Premium Snacks</span>
            </div>
          </Link>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-3">
          <Link href="/" className="text-[10px] sm:text-xs font-bold text-slate-600 px-2.5 sm:px-4 py-2 sm:py-2.5 bg-slate-100 hover:bg-slate-200 rounded-xl transition duration-200 hidden sm:inline-flex items-center gap-1.5">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg> Beranda
          </Link>
          <Link href="/checkout" className="text-[10px] sm:text-xs font-bold text-slate-600 px-2.5 sm:px-4 py-2 sm:py-2.5 bg-slate-100 hover:bg-slate-200 rounded-xl transition duration-200 hidden sm:inline-flex items-center gap-1.5">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z" /></svg> Checkout
          </Link>

          {/* Notifikasi */}
          <div className="relative">
            <button
              onClick={() => {
                setShowNotifications((v) => !v);
                if (!showNotifications) markNotificationsRead();
              }}
              className="relative w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition cursor-pointer"
              title="Notifikasi pesanan"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-slate-600">
                <path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[9px] font-black rounded-full flex items-center justify-center ring-2 ring-white">{unreadCount}</span>
              )}
            </button>
            {showNotifications && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShowNotifications(false)}></div>
                <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-72 max-w-[calc(100vw-48px)] bg-white rounded-2xl shadow-xl border border-slate-100 z-40 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                    <p className="text-xs font-black text-slate-900">Notifikasi Pesanan</p>
                    {notifications.length > 0 && (
                      <button onClick={() => { localStorage.removeItem(`notifications_${userSession.phone}`); setNotifications([]); }} className="text-[10px] font-bold text-slate-400 hover:text-red-500 transition cursor-pointer">Hapus Semua</button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-center text-xs text-slate-400 font-medium py-8">Belum ada notifikasi</p>
                    ) : (
                      notifications.map((n) => {
                        const notifColor = n.status === 'Diproses' ? 'bg-blue-50 border-blue-100' : n.status === 'Selesai' ? 'bg-emerald-50 border-emerald-100' : 'bg-amber-50 border-amber-100';
                        const dotColor = n.status === 'Diproses' ? 'bg-blue-500' : n.status === 'Selesai' ? 'bg-emerald-500' : 'bg-amber-500';
                        return (
                          <div key={n.id} className={`flex items-start gap-3 px-4 py-3 border-b border-slate-50 last:border-0 ${notifColor}`}>
                            <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotColor}`}></span>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 leading-relaxed">{n.message}</p>
                              <p className="text-[10px] text-slate-400 font-medium mt-0.5">{new Date(n.createdAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 bg-orange-50 border border-orange-100 px-3 py-1.5 rounded-xl">
            <div className="w-6 h-6 bg-orange-600 text-white rounded-lg flex items-center justify-center font-black text-[10px] uppercase">
              {userSession?.name ? userSession.name.charAt(0) : 'U'}
            </div>
            <span className="text-xs font-bold text-slate-800 max-w-[100px] truncate">
              {userSession?.name || 'Profil'}
            </span>
          </div>
        </div>
      </nav>
      )}

      {/* Public view: simple back link + tombol kembali (mobile) */}
      {isPublicView && (
        <nav className="flex items-center gap-2 sm:gap-3 px-3 sm:px-6 md:px-12 py-2.5 sm:py-3.5 bg-white/95 backdrop-blur-md sticky top-0 z-40 border-b border-slate-200/60 shadow-xs">
          {/* ⬅️ Tombol back — nav public view gak punya BottomNav & link lain,
              jadi kasih panah kembali biar user HP bisa balik ke beranda. */}
          <Link
            href="/"
            aria-label="Kembali ke beranda"
            title="Kembali"
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition shrink-0"
          >
            <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
          </Link>
          <Link href="/" className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center text-white font-black shadow-md shadow-orange-500/20 text-xs">
              RP
            </div>
            <div>
              <h1 className="text-sm md:text-base font-black tracking-tight text-slate-900 leading-none">
                RisolPro <span className="text-orange-600 font-extrabold">&bull; Store</span>
              </h1>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Status Pesanan</span>
            </div>
          </Link>
        </nav>
      )}

      {/* 📋 KONTEN UTAMA */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">

        {/* Header */}
        <div className="bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 rounded-3xl p-5 sm:p-8 text-white relative overflow-hidden">
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:18px_18px]"></div>
          <div className="relative">
            {isPublicView ? (
              <>
                <p className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-orange-100 mb-2">Status Pesanan</p>
                <h3 className="text-xl sm:text-2xl md:text-3xl font-black mb-2">Detail Pesanan Anda</h3>
                <p className="text-orange-100 text-[11px] sm:text-xs md:text-sm font-medium max-w-lg">
                  Berikut status terkini pesanan Anda. Diperbarui secara otomatis.
                </p>
              </>
            ) : (
              <>
                <p className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-orange-100 mb-2">Kelola Pesanan Anda</p>
                <h3 className="text-xl sm:text-2xl md:text-3xl font-black mb-2">Riwayat & Status Pesanan</h3>
                <p className="text-orange-100 text-[11px] sm:text-xs md:text-sm font-medium max-w-lg">
                  Pantau status semua pesanan Anda di sini. Pesanan akan diperbarui secara otomatis oleh admin.
                </p>
              </>
            )}
          </div>
        </div>

        {/* Stats Cards (hidden in public view) */}
        {!isPublicView && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                <path d="M4 19V5a2 2 0 012-2h9l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2z" /><path d="M14 3v5h5" />
              </svg>
            </div>
            <p className="text-2xl font-black text-slate-900">{stats.total}</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Total Pesanan</p>
          </div>
          <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                <circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" />
              </svg>
            </div>
            <p className="text-2xl font-black text-slate-900">{stats.pending}</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Menunggu Diproses</p>
          </div>
          <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
              </svg>
            </div>
            <p className="text-2xl font-black text-slate-900">{stats.processing}</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Sedang Diproses</p>
          </div>
          <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                <path d="M22 11.08V12a10 10 0 11-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </div>
            <p className="text-2xl font-black text-slate-900">{stats.done}</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Selesai</p>
          </div>
        </div>
        )}

        {/* Status Ringkasan (hidden in public view) */}
        {!isPublicView && (
        <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-100 shadow-sm">
          <h4 className="font-black text-slate-900 text-sm mb-6">Ringkasan Status Pesanan</h4>
          <div className="space-y-4">
            <div>              <div className="flex justify-between text-xs font-bold mb-1.5"><span className="text-amber-600">Pending</span><span className="text-slate-900">{stats.pending}</span></div>

              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-amber-500 rounded-full transition-all duration-500" style={{ width: `${stats.total ? (stats.pending / stats.total) * 100 : 0}%` }}></div></div>
            </div>
            <div>
              <div className="flex justify-between text-xs font-bold mb-1.5"><span className="text-blue-600">Diproses</span><span className="text-slate-900">{stats.processing}</span></div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-blue-500 rounded-full transition-all duration-500" style={{ width: `${stats.total ? (stats.processing / stats.total) * 100 : 0}%` }}></div></div>
            </div>
            <div>
              <div className="flex justify-between text-xs font-bold mb-1.5"><span className="text-emerald-600">Selesai</span><span className="text-slate-900">{stats.done}</span></div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${stats.total ? (stats.done / stats.total) * 100 : 0}%` }}></div></div>
            </div>
          </div>
        </div>
        )}

        {/* Filter & Search Bar (hidden in public view) */}
        {!isPublicView && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-sm">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
              <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
            </svg>
            <input type="text" value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder="Cari ID pesanan atau nama..." className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
          </div>
          <button onClick={() => { fetchOrders(); fetchNotifications(); }} title="Muat ulang" className="w-9 h-9 shrink-0 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-orange-600 hover:border-orange-200 transition cursor-pointer">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M23 4v6h-6M1 20v-6h6" /><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" /></svg>
          </button>
        </div>
        )}

        {/* Status Filter (hidden in public view) */}
        {!isPublicView && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(['Semua', 'Menunggu Konfirmasi', 'Pending', 'Diproses', 'Selesai'] as StatusFilter[]).map((s) => (
            <button key={s} onClick={() => setStatusFilter(s)} className={`px-4 py-2 rounded-xl text-xs font-black whitespace-nowrap transition cursor-pointer ${statusFilter === s ? 'bg-slate-900 text-white' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}>{s}</button>
          ))}
        </div>
        )}

        {/* Date Filter (hidden in public view) */}
        {!isPublicView && (
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
          {([{ id: 'all', label: 'Semua Waktu' }, { id: 'today', label: 'Hari Ini' }, { id: 'week', label: '7 Hari' }, { id: 'month', label: 'Bulan Ini' }] as { id: 'all' | 'today' | 'week' | 'month'; label: string }[]).map((f) => (
            <button key={f.id} onClick={() => setDateFilter(f.id)} className={`px-3 py-1.5 rounded-lg text-[10px] font-black whitespace-nowrap transition cursor-pointer ${dateFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{f.label}</button>
          ))}
        </div>
        )}

        {/* 📋 DAFTAR PESANAN — kartu responsif yang sama di mobile & desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
          {loadingOrders ? (
            <div className="lg:col-span-2 bg-white rounded-2xl py-16 text-center text-slate-400 text-xs font-bold border border-slate-100 shadow-sm">Memuat data pesanan...</div>
          ) : filteredOrders.length === 0 ? (
            <div className="lg:col-span-2 bg-white rounded-2xl py-16 text-center text-slate-400 font-medium text-xs border border-slate-100 shadow-sm">
              {orders.length === 0 ? 'Anda belum memiliki pesanan.' : 'Tidak ada pesanan yang cocok.'}
            </div>
          ) : (
            filteredOrders.map((o) => {
              const statusBg = o.status === 'Selesai' ? 'bg-emerald-50 border-emerald-200' : o.status === 'Diproses' ? 'bg-blue-50 border-blue-200' : o.status === 'Menunggu Konfirmasi' ? 'bg-violet-50 border-violet-200' : 'bg-amber-50 border-amber-200';
              const statusText = o.status === 'Selesai' ? 'text-emerald-700' : o.status === 'Diproses' ? 'text-blue-700' : o.status === 'Menunggu Konfirmasi' ? 'text-violet-700' : 'text-amber-700';
              const statusDot = o.status === 'Selesai' ? 'bg-emerald-500' : o.status === 'Diproses' ? 'bg-blue-500 animate-pulse' : o.status === 'Menunggu Konfirmasi' ? 'bg-violet-500 animate-pulse' : 'bg-amber-500 animate-pulse';
              return (
                <div key={o.id} className={`bg-white rounded-3xl border shadow-sm overflow-hidden transition hover:shadow-md ${o.status === 'Selesai' ? 'border-emerald-100' : o.status === 'Diproses' ? 'border-blue-100' : o.status === 'Menunggu Konfirmasi' ? 'border-violet-100' : 'border-amber-100'}`}>
                  {/* Status banner */}
                  <div className={`px-4 py-2.5 flex items-center justify-between ${statusBg}`}>
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${statusDot}`}></span>
                      <span className={`text-[11px] font-black ${statusText}`}>{o.status === 'Menunggu Konfirmasi' ? 'Menunggu Verifikasi Admin' : o.status}</span>
                    </div>
                    <span className="text-[10px] font-bold text-slate-500">#{o.id}</span>
                  </div>
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-black text-slate-900">{o.buyer_name}</p>
                      <p className="text-sm font-black text-orange-600">Rp {Number(o.total_price).toLocaleString('id-ID')}</p>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${paymentBadgeClass(o.payment_method)}`}>
                        {paymentIcon(o.payment_method)} {paymentLabel(o.payment_method)}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400">{new Date(o.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    </div>
                    {/* 💳 Info pesanan QR yang masih nunggu diverifikasi admin */}
                    {o.status === 'Menunggu Konfirmasi' && (
                      <div className="bg-violet-50/60 border border-violet-100 rounded-xl p-2.5">
                        <p className="text-[10px] text-violet-700 font-bold leading-relaxed">
                          <span className="inline-flex items-center gap-1"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3 shrink-0" aria-hidden="true"><rect width="20" height="14" x="2" y="5" rx="2" /><line x1="2" x2="22" y1="10" y2="10" /></svg> Pembayaran QR E-Wallet sedang dicek admin — struk pembelian otomatis muncul setelah dana kamu terverifikasi.</span>
                        </p>
                      </div>
                    )}
                    {!isPublicView && (
                    <div className="flex items-center gap-2 pt-1">
                      <button onClick={() => setViewingOrder(o)} className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-600 text-[11px] font-black hover:bg-slate-200 transition cursor-pointer">
                        Detail
                      </button>
                      <button onClick={() => setDeleteTarget(o)} disabled={deletingOrderId === o.id} className="py-2.5 px-4 rounded-xl bg-red-50 text-red-500 text-[11px] font-black hover:bg-red-100 transition cursor-pointer disabled:opacity-40">
                        Hapus
                      </button>
                    </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>



        {/* CTA Belanja Lagi (hidden in public view) */}
        {!isPublicView && orders.length === 0 && !loadingOrders && (
          <div className="text-center">
            <Link href="/" className="inline-flex items-center gap-2 bg-orange-600 hover:bg-orange-700 text-white px-8 py-4 rounded-2xl text-xs font-black uppercase tracking-wider transition shadow-lg shadow-orange-500/25">
            Mulai Belanja Sekarang
            </Link>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="py-6 pb-24 lg:pb-6 text-center text-slate-400 text-xs font-medium bg-white border-t border-slate-100">
        &copy; 2026 RisolPro Indonesia. All rights reserved.
      </footer>

      {/* 🧭 Bottom nav mobile — ikon Pesanan aktif (oren) di halaman ini */}
      {!isPublicView && <BottomNav />}

      {/* ============= MODAL: DETAIL PESANAN ============= */}
      {viewingOrder && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 sticky top-0 bg-white z-10">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Detail Pesanan</p>
                <h3 className="font-black text-slate-900 text-base">#ORD-{viewingOrder.id}</h3>
              </div>
              <button onClick={() => setViewingOrder(null)} aria-label="Tutup detail" className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></svg></button>
            </div>

            <div className="p-6 space-y-4">
              <span className={`inline-block px-3 py-1.5 rounded-full text-[10px] font-black ${statusBadgeClass(viewingOrder.status)}`}>{viewingOrder.status}</span>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Nama Pemesan</p>
                  <p className="text-xs font-bold text-slate-800">{viewingOrder.buyer_name}</p>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Telepon</p>
                  <p className="text-xs font-bold text-slate-800">{viewingOrder.phone}</p>
                </div>
              </div>

              {/* 📍 Alamat pengiriman — HANYA untuk pesanan diantar.
                  Untuk "Ambil di Toko" tidak ada kolom alamat terpisah:
                  alamat toko ditampilkan langsung di sebelah tulisan
                  "Ambil di Toko" pada bagian "Cara Pengiriman" di bawah.
                  Pesanan lama tanpa shipping_option dianggap diantar. */}
              {viewingOrder.shipping_option !== 'pickup' && (
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Alamat Pengiriman</p>
                  <p className="text-xs font-medium text-slate-700 leading-relaxed">{viewingOrder.address}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Metode Bayar</p>
                  <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-black ${paymentBadgeClass(viewingOrder.payment_method)}`}>
                    {paymentIcon(viewingOrder.payment_method)} {paymentLabel(viewingOrder.payment_method)}
                  </span>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Tanggal Pesan</p>
                  <p className="text-xs font-bold text-slate-800">{new Date(viewingOrder.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                </div>
              </div>

              {/* 🚚 Cara Pengiriman — pickup / delivery (data dari saat checkout) */}
              {shippingLabel(viewingOrder.shipping_option) && (
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Cara Pengiriman</p>
                  <span className="inline-flex items-center gap-1.5 flex-wrap text-[11px] font-black text-slate-700">
                    <span className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${shippingIconBg(viewingOrder.shipping_option)}`}>
                      {viewingOrder.shipping_option === 'pickup' ? (
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>
                      ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><rect x="1" y="3" width="15" height="13" /><polygon points="16 8 20 8 23 11 23 16 16 16 16 8" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></svg>
                      )}
                    </span>
                    {shippingLabel(viewingOrder.shipping_option)}
                    {viewingOrder.shipping_option === 'pickup' && (
                      <span className="text-[10px] font-medium text-slate-500">- {STORE_ADDRESS}</span>
                    )}
                  </span>
                  {viewingOrder.shipping_option === 'delivery' && (
                    <p className="text-[10px] text-slate-400 font-medium mt-1 leading-relaxed">Ongkir dibayar langsung ke kurir saat pesanan tiba.</p>
                  )}
                </div>
              )}

              {/* 🛒 Rincian varian yang dipesan — sama seperti detail di dashboard admin */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-2">Produk Dipesan</p>
                {Array.isArray(viewingOrder.products) && viewingOrder.products.length > 0 ? (
                  <div className="space-y-2">
                    {viewingOrder.products.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 bg-white p-2.5 rounded-xl border border-slate-100">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 truncate">{item.name}</p>
                          <p className="text-[10px] font-medium text-slate-400">
                            {item.quantity} pcs × Rp {Number(item.price || 0).toLocaleString('id-ID')}
                          </p>
                        </div>
                        <p className="text-xs font-black text-slate-700 shrink-0">Rp {Number((item.price || 0) * (item.quantity || 0)).toLocaleString('id-ID')}</p>
                      </div>
                    ))}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                      <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Total Item</p>
                      <p className="text-[10px] font-black text-slate-600">{viewingOrder.products.reduce((s, i) => s + (Number(i.quantity) || 0), 0)} pcs</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs font-medium text-slate-400">Tidak ada data produk pada pesanan ini</p>
                )}
              </div>

              <div className="bg-gradient-to-br from-orange-50 to-amber-50 p-4 rounded-2xl border border-orange-100 flex items-center justify-between">
                <p className="text-xs font-black text-slate-700">Total Pembayaran</p>
                <p className="text-lg font-black text-orange-600">Rp {Number(viewingOrder.total_price).toLocaleString('id-ID')}</p>
              </div>

              {/* Status Tracking — Visual 4-Step Progress */}
              <div>
                <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-4">Status Pesanan</p>
                {(() => {
                  const steps = [
                    { key: 'Pending', label: 'Dipesan', desc: 'Pesanan diterima', icon: 'doc' },
                    { key: 'Diproses', label: 'Diproses', desc: 'Sedang disiapkan', icon: 'chef' },
                    { key: 'Selesai', label: 'Selesai', desc: 'Sudah diterima', icon: 'check' },
                  ];
                  const statusOrder: Record<string, number> = { Pending: 0, Diproses: 1, Selesai: 2 };
                  const currentIdx = statusOrder[viewingOrder.status] ?? 0;

                  return (
                    <div className="relative">
                      {/* Progress bar background */}
                      <div className="absolute top-6 left-0 right-0 h-1 bg-slate-100 rounded-full mx-8"></div>
                      {/* Active progress bar */}
                      <div className="absolute top-6 left-0 h-1 bg-gradient-to-r from-orange-500 to-emerald-500 rounded-full mx-8 transition-all duration-700" style={{ width: `${(currentIdx / (steps.length - 1)) * 100}%`, maxWidth: 'calc(100% - 4rem)' }}></div>
                      
                      <div className="relative flex justify-between">
                        {steps.map((step, idx) => {
                          const isDone = idx < currentIdx;
                          const isActive = idx === currentIdx;
                          const isFuture = idx > currentIdx;
                          return (
                            <div key={step.key} className="flex flex-col items-center text-center w-1/4">
                              {/* Circle */}
                              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-lg shadow-md transition-all duration-300 ${
                                isDone ? 'bg-emerald-500 text-white shadow-emerald-500/30' :
                                isActive ? 'bg-orange-500 text-white shadow-orange-500/30 ring-4 ring-orange-100 animate-pulse' :
                                'bg-slate-100 text-slate-300'
                              }`}>
                                {isDone || step.icon === 'check' ? (
                                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><polyline points="20 6 9 17 4 12" /></svg>
                                ) : step.icon === 'doc' ? (
                                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><path d="M4 19V5a2 2 0 012-2h9l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2z" /><path d="M14 3v5h5M8 13h8M8 17h5" /></svg>
                                ) : step.icon === 'chef' ? (
                                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" /></svg>
                                ) : (
                                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><path d="M1 3h15v13H1zM16 8h4l3 3v5h-7V8z" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></svg>
                                )}
                              </div>
                              {/* Label */}
                              <p className={`text-[10px] font-black mt-2 ${isDone ? 'text-emerald-600' : isActive ? 'text-orange-600' : 'text-slate-300'}`}>{step.label}</p>
                              <p className="text-[9px] font-medium text-slate-400 leading-tight mt-0.5">{step.desc}</p>
                              {isActive && (
                                <span className="mt-1.5 inline-flex items-center gap-1 bg-orange-50 text-orange-600 text-[9px] font-black px-2 py-0.5 rounded-full border border-orange-100">
                                  <span className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-pulse"></span> Saat Ini
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* WhatsApp Admin */}
              <a
                href="https://wa.me/6288211533529"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 text-xs font-black transition"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                  <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.362 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0122 16.92z" />
                </svg>
                Hubungi Admin via WhatsApp
              </a>

              {/* Hapus Pesanan (hidden in public view) */}
              {!isPublicView && (
              <button
                onClick={() => setDeleteTarget(viewingOrder)}
                disabled={deletingOrderId === viewingOrder.id}
                className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-red-50 text-red-500 hover:bg-red-100 text-xs font-black transition cursor-pointer disabled:opacity-40"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                  <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                </svg>
                {deletingOrderId === viewingOrder.id ? 'Menghapus...' : 'Hapus Pesanan Ini'}
              </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============= MODAL: KONFIRMASI HAPUS (hidden in public view) ============= */}
      {!isPublicView && deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl p-6 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-500 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-7 h-7">
                <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            <div>
              <h3 className="font-black text-slate-900 text-base">Hapus Pesanan?</h3>
              <p className="text-xs text-slate-500 font-medium mt-1.5 leading-relaxed">
                Pesanan <span className="font-black text-slate-700">#ORD-{deleteTarget.id}</span> akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-3 rounded-2xl bg-slate-100 text-slate-600 font-black text-xs uppercase tracking-wider hover:bg-slate-200 transition cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={confirmDeleteOrder}
                disabled={deletingOrderId !== null}
                className="flex-1 py-3 rounded-2xl bg-red-500 text-white font-black text-xs uppercase tracking-wider hover:bg-red-600 transition cursor-pointer disabled:opacity-50"
              >
                {deletingOrderId ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-400 text-xs font-bold">
          <span className="w-4 h-4 border-2 border-slate-300 border-t-orange-500 rounded-full animate-spin"></span>
          Memuat...
        </div>
      </div>
    }>
      <OrdersContent />
    </Suspense>
  );
}

