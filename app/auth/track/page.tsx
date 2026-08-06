// app/track/page.tsx
'use client';
import { useState } from 'react';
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

export default function TrackOrderPage() {
  const [orderId, setOrderId] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderId) return;

    setLoading(true);
    setNotFound(false);
    setOrder(null);

    // Bersihkan input jika user mengetik "#ORD-1" atau langsung angkanya "1"
    const cleanId = orderId.replace(/\D/g, '');

    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('id', cleanId)
      .single();

    setLoading(false);

    if (error || !data) {
      setNotFound(true);
    } else {
      setOrder(data);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 py-12 px-4">
      <div className="max-w-xl mx-auto">
        
        {/* Header */}
        <div className="flex justify-between items-center mb-8 bg-white p-6 rounded-3xl shadow-xs border border-slate-100">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-orange-600">Layanan Pelanggan</span>
            <h1 className="text-xl font-black text-slate-900">Lacak Status Pesanan 🔍</h1>
          </div>
          <Link href="/" className="text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 px-4 py-2 rounded-xl transition">
            ← Beranda
          </Link>
        </div>

        {/* Form Pencarian ID Pesanan */}
        <div className="bg-white p-8 rounded-3xl shadow-xs border border-slate-100 mb-6">
          <form onSubmit={handleSearch} className="space-y-4">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-2">
                Masukkan ID Pesanan Kamu
              </label>
              <div className="flex gap-3">
                <input 
                  type="text" 
                  required 
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  placeholder="Contoh: 1 atau #ORD-1" 
                  className="flex-1 px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm font-medium transition" 
                />
                <button 
                  type="submit" 
                  disabled={loading}
                  className="bg-orange-600 text-white px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition shadow-md shadow-orange-500/20 disabled:opacity-50"
                >
                  {loading ? 'Mencari...' : 'Cek Status'}
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Hasil Pencarian */}
        {notFound && (
          <div className="bg-red-50 border border-red-100 text-red-600 p-6 rounded-3xl text-center text-xs font-bold">
            ❌ Pesanan dengan ID tersebut tidak ditemukan. Periksa kembali nomor ID pesanan kamu.
          </div>
        )}

        {order && (
          <div className="bg-white p-8 rounded-3xl shadow-xs border border-slate-100 space-y-6">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Detail Resi</span>
                <h3 className="text-lg font-black text-slate-900">#ORD-{order.id}</h3>
              </div>
              <span className={`px-3 py-1.5 rounded-xl font-black text-xs ${
                order.status === 'Selesai' 
                  ? 'bg-emerald-50 text-emerald-600' 
                  : order.status === 'Diproses'
                  ? 'bg-blue-50 text-blue-600'
                  : 'bg-amber-50 text-amber-600'
              }`}>
                {order.status}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-400 font-bold block mb-1">Nama Pemesan</span>
                <span className="font-extrabold text-slate-900">{order.buyer_name}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-1">Nomor Telepon</span>
                <span className="font-extrabold text-slate-900">{order.phone}</span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-400 font-bold block mb-1">Alamat Tujuan</span>
                <span className="font-medium text-slate-700">{order.address}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-1">Metode Pembayaran</span>
                <span className="font-extrabold text-slate-900">{order.payment_method}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-1">Total Tagihan</span>
                <span className="font-black text-orange-600 text-sm">Rp {Number(order.total_price).toLocaleString('id-ID')}</span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 text-[11px] text-slate-400 text-center font-medium">
              Pesanan dibuat pada: {new Date(order.created_at).toLocaleString('id-ID')}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}