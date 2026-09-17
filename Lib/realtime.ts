'use client';

// ============================================================
// Helper Supabase Realtime untuk notifikasi status pesanan INSTAN.
//
// Sebelumnya halaman pembeli polling tiap 20 detik — status baru
// bisa telat sampai 20 detik setelah admin mengubah status. Sekarang
// kita pakai Supabase Realtime: begitu baris `orders` berubah di
// database (admin update status), event langsung dikirim via WebSocket
// ke semua halaman yang terbuka — delay ~0 detik.
//
// CATATAN: di HP saat Chrome sudah ditutup, jalur notifikasi utama
// tetap Web Push (server → FCM → service worker), yang sudah berjalan
// di /api/push/send. Realtime ini melengkapi agar SAAT aplikasi terbuka
// status di layar & lonceng notifikasi juga update instan.
// ============================================================

import { supabase } from './supabase';

// Langganan event realtime untuk semua pesanan milik satu user
// (diidentifikasi lewat kolom `phone`). Return fungsi unsubscribe.
export function subscribeToOrderRealtime(
  userKey: string,
  onOrderChange: (orderId: number, newStatus: string) => void
): () => void {
  if (!userKey) return () => {};

  const channel = supabase
    .channel(`orders-user-${userKey}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'orders',
        filter: `phone=eq.${userKey}`,
      },
      (payload) => {
        const id = (payload.new as { id?: number })?.id;
        const status = (payload.new as { status?: string })?.status || '';
        if (typeof id === 'number') {
          onOrderChange(id, status);
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'orders',
        filter: `phone=eq.${userKey}`,
      },
      (payload) => {
        const id = (payload.new as { id?: number })?.id;
        if (typeof id === 'number') {
          onOrderChange(id, '');
        }
      }
    );

  channel.subscribe();

  // Bersihkan channel saat component unmount / effect re-run.
  return () => {
    supabase.removeChannel(channel);
  };
}
