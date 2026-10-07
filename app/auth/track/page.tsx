// app/seller/dashboard/page.tsx
'use client';
import { useState, useEffect, useMemo, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/Lib/supabase';

interface DbProduct {
  id: number;
  name: string;
  price: number;
  description: string;
  badge: string;
  image: string;
  category: string;
  created_at?: string;
}

interface Order {
  id: number;
  buyer_name: string;
  phone: string;
  address: string;
  payment_method: string;
  total_price: number;
  status: string;
  created_at: string;
}

type Tab = 'overview' | 'products' | 'orders' | 'customers' | 'settings';
type StatusFilter = 'Semua' | 'Pending' | 'Diproses' | 'Selesai';

const EMPTY_PRODUCT_FORM = {
  name: '',
  price: '',
  description: '',
  badge: '',
  image: '',
  category: 'Gurih',
};

export default function SellerDashboardPage() {
  const router = useRouter();

  // ============= AUTH GUARD =============
  const [isChecking, setIsChecking] = useState(true);
  const [adminSession, setAdminSession] = useState<any>(null);

  useEffect(() => {
    const session = localStorage.getItem('user_session');
    if (!session) {
      router.replace('/auth');
      return;
    }
    try {
      const parsed = JSON.parse(session);
      if (parsed.role !== 'seller') {
        router.replace('/');
        return;
      }
      setAdminSession(parsed);
      setIsChecking(false);
    } catch (e) {
      router.replace('/auth');
    }
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem('user_session');
    router.push('/');
  };

  
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2800);
  };

  // ============= PRODUCTS (Supabase — konten utama yang dikelola admin) =============
  const [products, setProducts] = useState<DbProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productSearch, setProductSearch] = useState('');
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<DbProduct | null>(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [savingProduct, setSavingProduct] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DbProduct | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  const fetchProducts = async () => {
    setLoadingProducts(true);
    const { data, error } = await supabase.from('products').select('*').order('id', { ascending: true });
    if (!error) setProducts(data || []);
    setLoadingProducts(false);
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setProductForm(EMPTY_PRODUCT_FORM);
    setShowProductModal(true);
  };

  const openEditProduct = (p: DbProduct) => {
    setEditingProduct(p);
    setProductForm({
      name: p.name || '',
      price: String(p.price ?? ''),
      description: p.description || '',
      badge: p.badge || '',
      image: p.image || '',
      category: p.category || 'Gurih',
    });
    setShowProductModal(true);
  };

  const saveProduct = async () => {
    if (!productForm.name.trim() || !productForm.price) {
      showToast('Nama produk dan harga wajib diisi');
      return;
    }
    setSavingProduct(true);

    const payload = {
      name: productForm.name.trim(),
      price: Number(productForm.price),
      description: productForm.description.trim(),
      badge: productForm.badge.trim(),
      image: productForm.image.trim(),
      category: productForm.category,
    };

    if (editingProduct) {
      const { error } = await supabase.from('products').update(payload).eq('id', editingProduct.id);
      if (error) {
        showToast('Gagal menyimpan perubahan produk');
      } else {
        setProducts((prev) => prev.map((p) => (p.id === editingProduct.id ? { ...p, ...payload } : p)));
        showToast(`Produk "${payload.name}" berhasil diperbarui`);
        setShowProductModal(false);
      }
    } else {
      const { data, error } = await supabase.from('products').insert(payload).select();
      if (error) {
        showToast('Gagal menambahkan produk baru');
      } else {
        if (data && data[0]) setProducts((prev) => [...prev, data[0]]);
        showToast(`Produk "${payload.name}" berhasil ditambahkan ke menu`);
        setShowProductModal(false);
      }
    }
    setSavingProduct(false);
  };

  const confirmDeleteProduct = async () => {
    if (!deleteTarget) return;
    setDeletingProduct(true);
    const { error } = await supabase.from('products').delete().eq('id', deleteTarget.id);
    if (error) {
      showToast('Gagal menghapus produk');
    } else {
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      showToast(`Produk "${deleteTarget.name}" dihapus dari menu`);
      setDeleteTarget(null);
    }
    setDeletingProduct(false);
  };

  const filteredProducts = useMemo(() => {
    const q = productSearch.toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q) || p.category?.toLowerCase().includes(q));
  }, [products, productSearch]);

  // ============= ORDERS (Supabase) =============
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Semua');
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  const fetchOrders = async () => {
    setLoadingOrders(true);
    const { data, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false });
    if (!error) setOrders(data || []);
    setLoadingOrders(false);
  };

  // 🔒 Status "Selesai" bersifat FINAL: tidak bisa diubah lagi oleh admin.
  const isOrderLocked = (status?: string | null) => status === 'Selesai';

  const updateOrderStatus = async (id: number, newStatus: string) => {
    // Tolak lebih awal pakai status yang tampil di UI.
    if (isOrderLocked(orders.find((o) => o.id === id)?.status)) {
      showToast(`Pesanan #ORD-${id} sudah selesai dan tidak bisa diubah lagi.`);
      return;
    }

    setUpdatingOrderId(id);
    const { error } = await supabase.from('orders').update({ status: newStatus }).eq('id', id);
    if (error) {
      showToast('Gagal memperbarui status pesanan');
    } else {
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: newStatus } : o)));
      showToast(`Status pesanan #ORD-${id} diperbarui menjadi "${newStatus}"`);
    }
    setUpdatingOrderId(null);
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchStatus = statusFilter === 'Semua' || o.status === statusFilter;
      const q = orderSearch.toLowerCase();
      const matchSearch = !q || o.buyer_name?.toLowerCase().includes(q) || o.phone?.toLowerCase().includes(q) || String(o.id).includes(q);
      return matchStatus && matchSearch;
    });
  }, [orders, orderSearch, statusFilter]);


  useEffect(() => {
    if (!isChecking) {
      fetchProducts();
      fetchOrders();
    }
  }, [isChecking]);

  
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, o) => sum + Number(o.total_price || 0), 0);
    const pending = orders.filter((o) => o.status === 'Pending').length;
    const processing = orders.filter((o) => o.status === 'Diproses').length;
    const done = orders.filter((o) => o.status === 'Selesai').length;
    const avgOrder = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;

    const today = new Date();
    const last7Days = Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() - (6 - i));
      return d;
    });
    const revenueByDay = last7Days.map((d) => {
      const key = d.toDateString();
      const total = orders.filter((o) => new Date(o.created_at).toDateString() === key).reduce((sum, o) => sum + Number(o.total_price || 0), 0);
      return { label: d.toLocaleDateString('id-ID', { weekday: 'short' }), total };
    });
    const maxRevenue = Math.max(...revenueByDay.map((r) => r.total), 1);

    return { totalOrders, totalRevenue, pending, processing, done, avgOrder, revenueByDay, maxRevenue };
  }, [orders]);

  // ============= CUSTOMERS (derived from orders) =============
  const customers = useMemo(() => {
    const map = new Map<string, { name: string; phone: string; address: string; totalOrders: number; totalSpent: number; lastOrder: string }>();
    orders.forEach((o) => {
      const key = o.phone || o.buyer_name;
      const existing = map.get(key);
      if (existing) {
        existing.totalOrders += 1;
        existing.totalSpent += Number(o.total_price || 0);
        if (new Date(o.created_at) > new Date(existing.lastOrder)) existing.lastOrder = o.created_at;
      } else {
        map.set(key, { name: o.buyer_name, phone: o.phone, address: o.address, totalOrders: 1, totalSpent: Number(o.total_price || 0), lastOrder: o.created_at });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [orders]);

  const statusBadgeClass = (status: string) => {
    if (status === 'Selesai') return 'bg-emerald-50 text-emerald-600 border border-emerald-100';
    if (status === 'Diproses') return 'bg-blue-50 text-blue-600 border border-blue-100';
    return 'bg-amber-50 text-amber-600 border border-amber-100';
  };

  const navItems: { id: Tab; label: string; icon: ReactNode }[] = [
    {
      id: 'overview', label: 'Ringkasan', icon: (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5">
          <rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      )
    },
    {
      id: 'products', label: 'Kelola Produk', icon: (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5">
          <path d="M20 7L12 3 4 7m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
      )
    },
    {
      id: 'orders', label: 'Kelola Pesanan', icon: (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5">
          <path d="M4 19V5a2 2 0 012-2h9l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2z" /><path d="M14 3v5h5M8 13h8M8 17h5" />
        </svg>
      )
    },
    {
      id: 'customers', label: 'Pelanggan', icon: (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5">
          <path d="M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
        </svg>
      )
    },
    {
      id: 'settings', label: 'Pengaturan', icon: (
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5">
          <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 4.6a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
      )
    },
  ];

  if (isChecking) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex items-center gap-3 text-white/60 text-xs font-bold">
          <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></span>
          Memeriksa sesi admin...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex text-slate-800">
      {/* 🍞 TOAST */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white pl-4 pr-5 py-3 rounded-2xl shadow-2xl text-xs font-black flex items-center gap-3 border border-white/10 ring-2 ring-orange-500/30">
          <span className="w-6 h-6 rounded-full bg-orange-500 flex items-center justify-center shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><polyline points="20 6 9 17 4 12" /></svg></span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Overlay sidebar mobile */}
      {isSidebarOpen && <div className="fixed inset-0 bg-slate-900/50 z-30 lg:hidden" onClick={() => setIsSidebarOpen(false)}></div>}

      {/* 🧭 SIDEBAR */}
      <aside className={`fixed lg:sticky top-0 h-screen w-72 bg-slate-950 text-white flex flex-col z-40 transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="px-6 py-6 border-b border-white/10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center font-black shadow-md shadow-orange-500/20">RP</div>
          <div>
            <p className="font-black text-sm leading-none">RisolPro</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Admin Panel</p>
          </div>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1.5">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => { setActiveTab(item.id); setIsSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold transition cursor-pointer ${activeTab === item.id ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-md shadow-orange-500/20' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}
            >
              {item.icon}
              {item.label}
              {item.id === 'products' && products.length > 0 && (
                <span className={`ml-auto text-[10px] font-black px-1.5 py-0.5 rounded-full ${activeTab === item.id ? 'bg-white/20' : 'bg-white/10'}`}>{products.length}</span>
              )}
              {item.id === 'orders' && stats.pending > 0 && (
                <span className={`ml-auto text-[10px] font-black px-1.5 py-0.5 rounded-full ${activeTab === item.id ? 'bg-white/20' : 'bg-amber-500 text-slate-900'}`}>{stats.pending}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <Link href="/" className="flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold text-slate-400 hover:bg-white/5 hover:text-white transition">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5">
              <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" /><path d="M9 22V12h6v10" />
            </svg>
            Lihat Toko
          </Link>
          <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold text-red-400 hover:bg-red-500/10 transition cursor-pointer">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5">
              <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><path d="M16 17l5-5-5-5M21 12H9" />
            </svg>
            Keluar
          </button>
        </div>
      </aside>

      {/* 🖥️ KONTEN UTAMA */}
      <div className="flex-1 min-w-0">
        <div className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => setIsSidebarOpen(true)} className="lg:hidden w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className="w-4.5 h-4.5 text-slate-700"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
            </button>
            <div>
              <h2 className="font-black text-slate-900 text-sm md:text-base">{navItems.find((n) => n.id === activeTab)?.label}</h2>
              <p className="text-[11px] text-slate-400 font-medium">{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center font-black text-xs">{adminSession?.name ? adminSession.name.charAt(0) : 'A'}</div>
            <div className="hidden sm:block">
              <p className="text-xs font-black text-slate-900 leading-none">{adminSession?.name || 'Admin'}</p>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5">Administrator</p>
            </div>
          </div>
        </div>

        <main className="p-6 md:p-8 max-w-7xl mx-auto">
          {/* ================= TAB: RINGKASAN ================= */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div className="bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 rounded-3xl p-8 text-white relative overflow-hidden">
                <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:18px_18px]"></div>
                <div className="relative">
                  <p className="text-xs font-bold uppercase tracking-widest text-orange-100 mb-2">Selamat Datang Kembali</p>
                  <h3 className="text-2xl md:text-3xl font-black mb-2">{adminSession?.name || 'Admin RisolPro'}</h3>
                  <p className="text-orange-100 text-xs md:text-sm font-medium max-w-lg">Berikut ringkasan performa toko RisolPro hari ini. Pantau pesanan, produk, dan pelanggan secara real-time.</p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm">
                  <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M20 7L12 3 4 7m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                  </div>
                  <p className="text-2xl font-black text-slate-900">{products.length}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Produk Aktif</p>
                </div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M4 19V5a2 2 0 012-2h9l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2z" /><path d="M14 3v5h5" />
                    </svg>
                  </div>
                  <p className="text-2xl font-black text-slate-900">{stats.totalOrders}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Total Pesanan</p>
                </div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
                    </svg>
                  </div>
                  <p className="text-xl font-black text-slate-900">Rp {stats.totalRevenue.toLocaleString('id-ID')}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Total Pendapatan</p>
                </div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" />
                    </svg>
                  </div>
                  <p className="text-2xl font-black text-slate-900">{stats.pending}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Menunggu Diproses</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white rounded-3xl p-6 md:p-8 border border-slate-100 shadow-sm">
                  <div className="mb-6">
                    <h4 className="font-black text-slate-900 text-sm">Pendapatan 7 Hari Terakhir</h4>
                    <p className="text-[11px] text-slate-400 font-medium">Berdasarkan tanggal pesanan masuk</p>
                  </div>
                  <div className="flex items-end justify-between gap-3 h-48">
                    {stats.revenueByDay.map((d, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                        <span className="text-[9px] font-black text-slate-400">{d.total > 0 ? `${Math.round(d.total / 1000)}rb` : ''}</span>
                        <div className="w-full rounded-t-lg bg-gradient-to-t from-orange-600 to-amber-400 transition-all duration-500 min-h-[6px]" style={{ height: `${Math.max((d.total / stats.maxRevenue) * 100, 3)}%` }}></div>
                        <span className="text-[10px] font-bold text-slate-500 uppercase">{d.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-100 shadow-sm">
                  <h4 className="font-black text-slate-900 text-sm mb-6">Status Pesanan</h4>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between text-xs font-bold mb-1.5"><span className="text-amber-600">Pending</span><span className="text-slate-900">{stats.pending}</span></div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-amber-500 rounded-full" style={{ width: `${stats.totalOrders ? (stats.pending / stats.totalOrders) * 100 : 0}%` }}></div></div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-bold mb-1.5"><span className="text-blue-600">Diproses</span><span className="text-slate-900">{stats.processing}</span></div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-blue-500 rounded-full" style={{ width: `${stats.totalOrders ? (stats.processing / stats.totalOrders) * 100 : 0}%` }}></div></div>
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-bold mb-1.5"><span className="text-emerald-600">Selesai</span><span className="text-slate-900">{stats.done}</span></div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-emerald-500 rounded-full" style={{ width: `${stats.totalOrders ? (stats.done / stats.totalOrders) * 100 : 0}%` }}></div></div>
                    </div>
                  </div>
                  <button onClick={() => setActiveTab('orders')} className="w-full mt-6 text-xs font-black text-orange-600 bg-orange-50 hover:bg-orange-100 py-3 rounded-2xl transition cursor-pointer">Kelola Semua Pesanan &rarr;</button>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="flex items-center justify-between px-6 md:px-8 py-5 border-b border-slate-100">
                  <h4 className="font-black text-slate-900 text-sm">Pesanan Terbaru</h4>
                  <button onClick={() => setActiveTab('orders')} className="text-xs font-bold text-orange-600 hover:underline cursor-pointer">Lihat Semua</button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="text-left text-slate-400 uppercase text-[10px] font-black tracking-wider bg-slate-50"><th className="px-6 py-3">ID</th><th className="px-6 py-3">Pemesan</th><th className="px-6 py-3">Total</th><th className="px-6 py-3">Status</th></tr></thead>
                    <tbody>
                      {orders.slice(0, 5).map((o) => (
                        <tr key={o.id} className="border-t border-slate-50">
                          <td className="px-6 py-3.5 font-black text-slate-900">#{o.id}</td>
                          <td className="px-6 py-3.5 font-bold text-slate-700">{o.buyer_name}</td>
                          <td className="px-6 py-3.5 font-bold text-orange-600">Rp {Number(o.total_price).toLocaleString('id-ID')}</td>
                          <td className="px-6 py-3.5"><span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${statusBadgeClass(o.status)}`}>{o.status}</span></td>
                        </tr>
                      ))}
                      {orders.length === 0 && !loadingOrders && (<tr><td colSpan={4} className="px-6 py-10 text-center text-slate-400 font-medium">Belum ada pesanan masuk.</td></tr>)}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB: KELOLA PRODUK ================= */}
          {activeTab === 'products' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-sm">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                    <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
                  </svg>
                  <input type="text" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Cari nama produk atau kategori..." className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
                </div>
                <button onClick={openAddProduct} className="flex items-center justify-center gap-2 bg-orange-600 hover:bg-orange-700 text-white px-5 py-3 rounded-2xl text-xs font-black transition shadow-md shadow-orange-500/20 cursor-pointer shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M12 5v14M5 12h14" /></svg>
                  Tambah Produk Baru
                </button>
              </div>

              {loadingProducts ? (
                <div className="py-20 text-center text-slate-400 text-xs font-bold">Memuat data produk...</div>
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-200 py-16 text-center space-y-3">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-50 flex items-center justify-center">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-slate-300"><path d="M20 7L12 3 4 7m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
                  </div>
                  <p className="text-slate-400 text-xs font-bold">{products.length === 0 ? 'Belum ada produk. Tambahkan menu pertama Anda!' : 'Tidak ada produk yang cocok dengan pencarian.'}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredProducts.map((p) => (
                    <div key={p.id} className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden group">
                      <div className="relative h-36 bg-slate-100 overflow-hidden">
                        {p.image ? (
                          <img src={p.image} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-300">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-10 h-10"><path d="M20 7L12 3 4 7m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
                          </div>
                        )}
                        {p.badge && <span className="absolute top-3 left-3 bg-white/95 text-orange-600 text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm">{p.badge}</span>}
                        <div className="absolute top-3 right-3 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => openEditProduct(p)} className="w-8 h-8 rounded-lg bg-white/95 text-slate-700 hover:text-orange-600 flex items-center justify-center shadow-sm cursor-pointer">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M17 3a2.85 2.83 0 114 4L7.5 20.5 2 22l1.5-5.5L17 3z" /></svg>
                          </button>
                          <button onClick={() => setDeleteTarget(p)} className="w-8 h-8 rounded-lg bg-white/95 text-slate-700 hover:text-red-600 flex items-center justify-center shadow-sm cursor-pointer">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0l-1 14a2 2 0 01-2 2H7a2 2 0 01-2-2L4 6h16z" /></svg>
                          </button>
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">{p.category}</span>
                        </div>
                        <h4 className="font-black text-slate-900 text-sm mb-1 truncate">{p.name}</h4>
                        <p className="text-xs text-slate-400 font-medium line-clamp-2 mb-3 h-8">{p.description}</p>
                        <p className="font-black text-orange-600 text-sm">Rp {Number(p.price).toLocaleString('id-ID')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= TAB: KELOLA PESANAN ================= */}
          {activeTab === 'orders' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-sm">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                    <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
                  </svg>
                  <input type="text" value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder="Cari nama, telepon, atau ID pesanan..." className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {(['Semua', 'Pending', 'Diproses', 'Selesai'] as StatusFilter[]).map((s) => (
                    <button key={s} onClick={() => setStatusFilter(s)} className={`px-4 py-2 rounded-xl text-xs font-black whitespace-nowrap transition cursor-pointer ${statusFilter === s ? 'bg-slate-900 text-white' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}>{s}</button>
                  ))}
                  <button onClick={fetchOrders} title="Muat ulang" className="w-9 h-9 shrink-0 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-orange-600 hover:border-orange-200 transition cursor-pointer">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M23 4v6h-6M1 20v-6h6" /><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" /></svg>
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                {loadingOrders ? (
                  <div className="py-20 text-center text-slate-400 text-xs font-bold">Memuat data pesanan...</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-slate-400 uppercase text-[10px] font-black tracking-wider bg-slate-50">
                          <th className="px-6 py-3.5">ID</th><th className="px-6 py-3.5">Pemesan</th><th className="px-6 py-3.5">Kontak</th><th className="px-6 py-3.5">Alamat</th><th className="px-6 py-3.5">Total</th><th className="px-6 py-3.5">Tanggal</th><th className="px-6 py-3.5">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredOrders.map((o) => (
                          <tr key={o.id} className="border-t border-slate-50 hover:bg-slate-50/60 transition">
                            <td className="px-6 py-4 font-black text-slate-900">#{o.id}</td>
                            <td className="px-6 py-4 font-bold text-slate-700">{o.buyer_name}</td>
                            <td className="px-6 py-4 text-slate-500 font-medium">{o.phone}</td>
                            <td className="px-6 py-4 text-slate-500 font-medium max-w-[220px] truncate" title={o.address}>{o.address}</td>
                            <td className="px-6 py-4 font-bold text-orange-600 whitespace-nowrap">Rp {Number(o.total_price).toLocaleString('id-ID')}</td>
                            <td className="px-6 py-4 text-slate-400 font-medium whitespace-nowrap">{new Date(o.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</td>
                            <td className="px-6 py-4">
                              <select value={o.status} disabled={updatingOrderId === o.id || isOrderLocked(o.status)} title={isOrderLocked(o.status) ? 'Pesanan sudah selesai — status dikunci' : undefined} onChange={(e) => updateOrderStatus(o.id, e.target.value)} className={`text-[10px] font-black px-2.5 py-1.5 rounded-full border cursor-pointer focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${statusBadgeClass(o.status)}`}>
                                <option value="Pending">Pending</option><option value="Diproses">Diproses</option><option value="Selesai">Selesai</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                        {filteredOrders.length === 0 && (<tr><td colSpan={7} className="px-6 py-16 text-center text-slate-400 font-medium">Tidak ada pesanan yang cocok.</td></tr>)}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB: PELANGGAN ================= */}
          {activeTab === 'customers' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm"><p className="text-2xl font-black text-slate-900">{customers.length}</p><p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Total Pelanggan Unik</p></div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm"><p className="text-2xl font-black text-slate-900">{customers[0]?.name || '-'}</p><p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Pelanggan Teratas</p></div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm"><p className="text-2xl font-black text-slate-900">{customers.length ? Math.round((stats.totalOrders / customers.length) * 10) / 10 : 0}</p><p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Rata-rata Order/Pelanggan</p></div>
              </div>

              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="text-left text-slate-400 uppercase text-[10px] font-black tracking-wider bg-slate-50"><th className="px-6 py-3.5">Pelanggan</th><th className="px-6 py-3.5">Kontak</th><th className="px-6 py-3.5">Alamat</th><th className="px-6 py-3.5">Jumlah Order</th><th className="px-6 py-3.5">Total Belanja</th><th className="px-6 py-3.5">Order Terakhir</th></tr></thead>
                    <tbody>
                      {customers.map((c, i) => (
                        <tr key={i} className="border-t border-slate-50 hover:bg-slate-50/60 transition">
                          <td className="px-6 py-4 flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 font-black flex items-center justify-center text-[10px] shrink-0">{c.name ? c.name.charAt(0).toUpperCase() : '?'}</div>
                            <span className="font-bold text-slate-800">{c.name}</span>
                          </td>
                          <td className="px-6 py-4 text-slate-500 font-medium">{c.phone}</td>
                          <td className="px-6 py-4 text-slate-500 font-medium max-w-[220px] truncate" title={c.address}>{c.address}</td>
                          <td className="px-6 py-4 font-black text-slate-900">{c.totalOrders}</td>
                          <td className="px-6 py-4 font-bold text-orange-600 whitespace-nowrap">Rp {c.totalSpent.toLocaleString('id-ID')}</td>
                          <td className="px-6 py-4 text-slate-400 font-medium whitespace-nowrap">{new Date(c.lastOrder).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                        </tr>
                      ))}
                      {customers.length === 0 && (<tr><td colSpan={6} className="px-6 py-16 text-center text-slate-400 font-medium">Belum ada data pelanggan.</td></tr>)}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB: PENGATURAN ================= */}
          {activeTab === 'settings' && (
            <div className="max-w-xl space-y-6">
              <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm">
                <h4 className="font-black text-slate-900 text-sm mb-6">Profil Administrator</h4>
                <div className="space-y-4">
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100"><span className="block text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Nama</span><span className="font-bold text-slate-800 text-sm">{adminSession?.name}</span></div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100"><span className="block text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Email</span><span className="font-bold text-slate-800 text-sm">{adminSession?.email}</span></div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100"><span className="block text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Peran</span><span className="font-bold text-slate-800 text-sm">Administrator Toko</span></div>
                </div>
              </div>
              <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm">
                <h4 className="font-black text-slate-900 text-sm mb-2">Keluar dari Dashboard</h4>
                <p className="text-xs text-slate-400 font-medium mb-5">Anda akan diarahkan kembali ke halaman utama toko.</p>
                <button onClick={handleLogout} className="w-full bg-red-50 text-red-600 hover:bg-red-100 py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider transition border border-red-100 cursor-pointer">Keluar (Logout)</button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ============= MODAL: TAMBAH / EDIT PRODUK ============= */}
      {showProductModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 sticky top-0 bg-white z-10">
              <h3 className="font-black text-slate-900 text-sm">{editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}</h3>
              <button onClick={() => setShowProductModal(false)} aria-label="Tutup" className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></svg></button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Nama Produk</label>
                <input type="text" value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} placeholder="Contoh: Risol Mayo Spesial" className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Harga (Rp)</label>
                  <input type="number" value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} placeholder="3500" className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Kategori</label>
                  <select value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })} className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-orange-500">
                    <option value="Gurih">Gurih</option><option value="Pedas">Pedas</option><option value="Sehat">Sehat</option><option value="Manis">Manis</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Label Badge (opsional)</label>
                <input type="text" value={productForm.badge} onChange={(e) => setProductForm({ ...productForm, badge: e.target.value })} placeholder="Contoh: Best Seller" className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">URL Gambar Produk</label>
                <input type="text" value={productForm.image} onChange={(e) => setProductForm({ ...productForm, image: e.target.value })} placeholder="https://..." className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
                {productForm.image && (
                  <img src={productForm.image} alt="Preview" className="mt-3 w-full h-32 object-cover rounded-2xl border border-slate-100" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                )}
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Deskripsi Produk</label>
                <textarea rows={3} value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} placeholder="Deskripsikan cita rasa dan keunikan produk ini..." className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 resize-none" />
              </div>
            </div>

            <div className="p-6 pt-2 flex gap-3 sticky bottom-0 bg-white border-t border-slate-100">
              <button onClick={() => setShowProductModal(false)} className="flex-1 py-3.5 rounded-2xl border border-slate-200 text-slate-600 text-xs font-black hover:bg-slate-50 transition cursor-pointer">Batal</button>
              <button onClick={saveProduct} disabled={savingProduct} className="flex-1 py-3.5 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black transition shadow-md shadow-orange-500/20 disabled:opacity-50 cursor-pointer">
                {savingProduct ? 'Menyimpan...' : editingProduct ? 'Simpan Perubahan' : 'Tambahkan Produk'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============= MODAL: KONFIRMASI HAPUS PRODUK ============= */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-500 flex items-center justify-center mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-7 h-7"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14zM10 11v6M14 11v6" /></svg>
            </div>
            <h3 className="font-black text-slate-900 text-sm mb-2">Hapus "{deleteTarget.name}"?</h3>
            <p className="text-xs text-slate-400 font-medium mb-6">Produk ini akan langsung hilang dari menu beranda dan tidak bisa dikembalikan.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteTarget(null)} className="flex-1 py-3 rounded-2xl border border-slate-200 text-slate-600 text-xs font-black hover:bg-slate-50 transition cursor-pointer">Batal</button>
              <button onClick={confirmDeleteProduct} disabled={deletingProduct} className="flex-1 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-xs font-black transition disabled:opacity-50 cursor-pointer">{deletingProduct ? 'Menghapus...' : 'Ya, Hapus'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}