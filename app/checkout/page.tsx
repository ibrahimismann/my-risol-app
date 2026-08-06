// app/checkout/page.tsx
'use client';
import { useState } from 'react';
import { supabase } from '@/Lib/supabase';
import Link from 'next/link';

export default function CheckoutPage() {
  const [buyerName, setBuyerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'QRIS' | 'CASH'>('QRIS');
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  // Contoh total harga simulasi keranjang (bisa disesuaikan nanti)
  const totalPrice = 10500;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const { error } = await supabase.from('orders').insert([
      {
        buyer_name: buyerName,
        phone: phone,
        address: address,
        payment_method: paymentMethod,
        total_price: totalPrice,
        status: 'Menunggu Pembayaran'
      }
    ]);

    setLoading(false);
    if (!error) {
      setIsSuccess(true);
    } else {
      alert('Gagal memproses pesanan: ' + error.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4 font-sans text-slate-800">
      <div className="max-w-xl mx-auto bg-white p-8 rounded-3xl shadow-xs border border-slate-100">
        <div className="flex justify-between items-center mb-8 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-xl font-black text-slate-900">Checkout Pesanan 🚀</h2>
            <p className="text-xs text-slate-500 mt-0.5">Lengkapi data pengiriman pesanan risol kamu</p>
          </div>
          <Link href="/" className="text-xs font-bold text-orange-600 hover:bg-orange-50 px-3 py-1.5 rounded-xl transition">
            ← Kembali
          </Link>
        </div>

        {!isSuccess ? (
          <form onSubmit={handleSubmitOrder} className="space-y-5">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">Nama Lengkap Penerima</label>
              <input 
                type="text" 
                required 
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Contoh: Budi Santoso" 
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm font-medium transition" 
              />
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">Nomor WhatsApp / Telepon</label>
              <input 
                type="tel" 
                required 
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08xxxxxxxxxx" 
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm font-medium transition" 
              />
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">Alamat Lengkap Pengiriman</label>
              <textarea 
                rows={3} 
                required 
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Nama jalan, nomor rumah, RT/RW, kecamatan, patokan..." 
                className="w-full px-4 py-3 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm font-medium transition resize-none"
              ></textarea>
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-2">Pilih Metode Pembayaran</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('QRIS')}
                  className={`py-3.5 px-4 rounded-2xl border text-xs font-black transition ${paymentMethod === 'QRIS' ? 'border-orange-500 bg-orange-50 text-orange-600 shadow-xs' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                >
                  ⚡ QRIS Instant
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('CASH')}
                  className={`py-3.5 px-4 rounded-2xl border text-xs font-black transition ${paymentMethod === 'CASH' ? 'border-orange-500 bg-orange-50 text-orange-600 shadow-xs' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                >
                  💵 Cash / COD
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-between items-center bg-slate-50 p-4 rounded-2xl">
              <span className="text-xs font-bold text-slate-500">Total Tagihan Pesanan</span>
              <span className="text-lg font-black text-orange-600">Rp {totalPrice.toLocaleString('id-ID')}</span>
            </div>

            <button 
              type="submit" 
              disabled={loading}
              className="w-full bg-orange-600 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-wider hover:bg-orange-700 transition shadow-lg shadow-orange-500/20 disabled:opacity-50"
            >
              {loading ? 'Sedang Memproses Pesanan...' : 'Konfirmasi & Kirim Pesanan 🚀'}
            </button>
          </form>
        ) : (
          <div className="text-center py-8">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-black shadow-xs">✓</div>
            <h3 className="text-xl font-black text-slate-900 mb-2">Pesanan Berhasil Dibuat!</h3>
            <p className="text-slate-500 text-xs mb-8 leading-relaxed max-w-sm mx-auto">
              Data pesanan kamu telah otomatis tersimpan di database Supabase. Penjual akan segera memproses pesananmu.
            </p>
            
            {paymentMethod === 'QRIS' && (
              <div className="mb-8 p-6 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50 text-center">
                <div className="h-44 bg-slate-200 rounded-xl flex items-center justify-center text-slate-400 text-xs font-bold mb-3 shadow-inner">
                  [ 📱 Simulasi Barcode QRIS ]
                </div>
                <p className="text-[11px] font-bold text-slate-600">Scan QR Code ini menggunakan aplikasi M-Banking atau E-Wallet kamu.</p>
              </div>
            )}

            <Link href="/" className="inline-block bg-slate-900 text-white px-8 py-3.5 rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-slate-800 transition shadow-md">
              Kembali ke Beranda Store
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}