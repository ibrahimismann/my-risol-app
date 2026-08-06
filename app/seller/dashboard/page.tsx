// app/seller/dashboard/page.tsx
'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/Lib/supabase';
import Link from 'next/link';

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

interface Product {
  id: number;
  name: string;
  price: number;
  desc: string;
  badge: string;
}

export default function SellerDashboard() {
  const [activeTab, setActiveTab] = useState<'orders' | 'products'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Form state untuk produk baru
  const [newProductName, setNewProductName] = useState('');
  const [newProductPrice, setNewProductPrice] = useState('');
  const [newProductDesc, setNewProductDesc] = useState('');
  const [newProductBadge, setNewProductBadge] = useState('Terlaris 🔥');

  const fetchData = async () => {
    setLoading(true);
    // Ambil Pesanan
    const { data: orderData } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });

    // Ambil Produk
    const { data: productData } = await supabase
      .from('products')
      .select('*')
      .order('id', { ascending: true });

    setOrders(orderData || []);
    setProducts(productData || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const updateOrderStatus = async (id: number, newStatus: string) => {
    const { error } = await supabase
      .from('orders')
      .update({ status: newStatus })
      .eq('id', id);

    if (!error) fetchData();
    else alert('Gagal update status: ' + error.message);
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('products').insert([
      {
        name: newProductName,
        price: Number(newProductPrice),
        desc: newProductDesc,
        badge: newProductBadge,
        gradient: 'from-orange-500 to-amber-500',
        priceFormatted: `Rp ${Number(newProductPrice).toLocaleString('id-ID')}`
      }
    ]);

    if (!error) {
      alert('Produk berhasil ditambahkan! 🎉');
      setNewProductName('');
      setNewProductPrice('');
      setNewProductDesc('');
      fetchData();
    } else {
      alert('Gagal menambah produk: ' + error.message);
    }
  };

  const handleDeleteProduct = async (id: number) => {
    if (!confirm('Yakin ingin menghapus menu ini?')) return;
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (!error) fetchData();
    else alert('Gagal menghapus produk: ' + error.message);
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 p-6 md:p-10">
      <div className="max-w-6xl mx-auto">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 bg-white p-6 rounded-3xl shadow-xs border border-slate-100 gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-orange-600">Panel Admin Penjual</span>
            <h1 className="text-2xl font-black text-slate-900">Dashboard Toko Risol 🚀</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex bg-slate-100 p-1 rounded-2xl">
              <button 
                onClick={() => setActiveTab('orders')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition ${activeTab === 'orders' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
              >
                📦 Kelola Pesanan
              </button>
              <button 
                onClick={() => setActiveTab('products')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition ${activeTab === 'products' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
              >
                🍔 Kelola Menu
              </button>
            </div>
            <Link href="/" className="text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 px-4 py-2.5 rounded-2xl transition">
              ← Store
            </Link>
          </div>
        </div>

        {/* TAB 1: KELOLA PESANAN */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-3xl shadow-xs border border-slate-100">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Pesanan</span>
                <h3 className="text-3xl font-black text-slate-900 mt-1">{orders.length}</h3>
              </div>
              <div className="bg-white p-6 rounded-3xl shadow-xs border border-slate-100">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Status Menunggu</span>
                <h3 className="text-3xl font-black text-amber-500 mt-1">
                  {orders.filter(o => o.status === 'Menunggu Pembayaran').length}
                </h3>
              </div>
              <div className="bg-white p-6 rounded-3xl shadow-xs border border-slate-100">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Pendapatan</span>
                <h3 className="text-3xl font-black text-orange-600 mt-1">
                  Rp {orders.reduce((sum, o) => sum + Number(o.total_price), 0).toLocaleString('id-ID')}
                </h3>
              </div>
            </div>

            <div className="bg-white rounded-3xl shadow-xs border border-slate-100 overflow-hidden">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                <h3 className="font-black text-slate-900 text-base">Daftar Transaksi Pelanggan</h3>
                <button onClick={fetchData} className="text-xs font-bold text-orange-600 hover:bg-orange-50 px-3 py-1.5 rounded-xl transition">
                  🔄 Refresh
                </button>
              </div>

              {loading ? (
                <div className="text-center py-16 text-slate-400 text-xs font-bold">Memuat data pesanan...</div>
              ) : orders.length === 0 ? (
                <div className="text-center py-16 text-slate-400 text-xs font-bold">Belum ada pesanan masuk.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-black uppercase tracking-wider text-slate-400">
                        <th className="py-4 px-6">ID & Waktu</th>
                        <th className="py-4 px-6">Pelanggan</th>
                        <th className="py-4 px-6">Alamat & Telp</th>
                        <th className="py-4 px-6">Pembayaran</th>
                        <th className="py-4 px-6">Total</th>
                        <th className="py-4 px-6">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs font-medium">
                      {orders.map((order) => (
                        <tr key={order.id} className="hover:bg-slate-50/50 transition">
                          <td className="py-4 px-6">
                            <span className="font-bold text-slate-900 block">#ORD-{order.id}</span>
                            <span className="text-[10px] text-slate-400">{new Date(order.created_at).toLocaleString('id-ID')}</span>
                          </td>
                          <td className="py-4 px-6 font-black text-slate-900">{order.buyer_name}</td>
                          <td className="py-4 px-6 max-w-xs">
                            <span className="text-slate-700 block truncate">{order.address}</span>
                            <span className="text-[10px] font-bold text-orange-600">📱 {order.phone}</span>
                          </td>
                          <td className="py-4 px-6">
                            <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg font-bold text-[10px]">{order.payment_method}</span>
                          </td>
                          <td className="py-4 px-6 font-black text-slate-900">Rp {Number(order.total_price).toLocaleString('id-ID')}</td>
                          <td className="py-4 px-6">
                            <select
                              value={order.status}
                              onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                              className={`px-3 py-1.5 rounded-xl font-bold text-[11px] border focus:outline-none transition ${
                                order.status === 'Selesai' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' :
                                order.status === 'Diproses' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-amber-50 text-amber-600 border-amber-200'
                              }`}
                            >
                              <option value="Menunggu Pembayaran">Menunggu Pembayaran</option>
                              <option value="Diproses">Diproses</option>
                              <option value="Selesai">Selesai</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: KELOLA MENU PRODUK */}
        {activeTab === 'products' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Form Tambah Menu */}
            <div className="bg-white p-6 rounded-3xl shadow-xs border border-slate-100 h-fit">
              <h3 className="font-black text-slate-900 text-base mb-4">Tambah Menu Risol Baru 📝</h3>
              <form onSubmit={handleAddProduct} className="space-y-4">
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">Nama Menu</label>
                  <input 
                    type="text" 
                    required 
                    value={newProductName}
                    onChange={(e) => setNewProductName(e.target.value)}
                    placeholder="Contoh: Risol Mayo Extra Mozzarella" 
                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">Harga (Rp)</label>
                  <input 
                    type="number" 
                    required 
                    value={newProductPrice}
                    onChange={(e) => setNewProductPrice(e.target.value)}
                    placeholder="5000" 
                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">Deskripsi Singkat</label>
                  <textarea 
                    rows={2} 
                    required 
                    value={newProductDesc}
                    onChange={(e) => setNewProductDesc(e.target.value)}
                    placeholder="Isian keju lumer dan daging asap..." 
                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium resize-none"
                  ></textarea>
                </div>
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">Label / Badge</label>
                  <input 
                    type="text" 
                    value={newProductBadge}
                    onChange={(e) => setNewProductBadge(e.target.value)}
                    placeholder="Terlaris 🔥" 
                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-xs font-medium" 
                  />
                </div>
                <button 
                  type="submit" 
                  className="w-full bg-orange-600 text-white py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition shadow-md shadow-orange-500/20"
                >
                  Simpan Menu Baru 🚀
                </button>
              </form>
            </div>

            {/* List Menu Aktif */}
            <div className="md:col-span-2 bg-white p-6 rounded-3xl shadow-xs border border-slate-100">
              <h3 className="font-black text-slate-900 text-base mb-4">Daftar Menu Risol di Katalog ({products.length})</h3>
              {products.length === 0 ? (
                <div className="text-center py-16 text-slate-400 text-xs font-bold">Belum ada menu produk di database.</div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {products.map((item) => (
                    <div key={item.id} className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50 flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-start mb-2">
                          <span className="text-[10px] font-extrabold bg-orange-100 text-orange-600 px-2 py-0.5 rounded-md">{item.badge}</span>
                          <button 
                            onClick={() => handleDeleteProduct(item.id)}
                            className="text-red-500 hover:bg-red-50 p-1.5 rounded-xl text-xs font-bold transition"
                          >
                            🗑️ Hapus
                          </button>
                        </div>
                        <h4 className="font-black text-slate-900 text-sm">{item.name}</h4>
                        <p className="text-slate-500 text-xs mt-1 line-clamp-2">{item.desc}</p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-200/60 flex justify-between items-center">
                        <span className="font-black text-orange-600 text-xs">Rp {Number(item.price).toLocaleString('id-ID')}</span>
                        <span className="text-[10px] text-slate-400 font-bold">ID: #{item.id}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}