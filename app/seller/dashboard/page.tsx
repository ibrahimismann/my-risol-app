// app/seller/dashboard/page.tsx
'use client';
import { useState, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/Lib/supabase';
import {
  subscribeToPush,
  unsubscribeFromPush,
  isPushSupported,
  getNotificationPermission,
  showLocalNotification,
} from '@/Lib/notification-client';
import {
  buildAdminOrderNotification,
  ADMIN_PUSH_KEY,
} from '@/Lib/order-notification';
import { validateQris, getMerchantInfo } from '@/Lib/qris';

interface DbProduct {
  id: number;
  name: string;
  price: number;
  description: string;
  badge: string;
  image: string;
  category: string;
  is_active?: boolean;
  stock?: number;
  created_at?: string;
}

interface Order {
  id: number;
  buyer_name: string;
  email?: string;
  phone: string;
  address: string;
  payment_method: string;
  total_price: number;
  status: string;
  payment_verified?: boolean;
  created_at: string;
  shipping_option?: string | null; // 'pickup' | 'delivery'
  products?: Array<{
    id: number;
    name: string;
    price: number;
    quantity: number;
  }>;
}

type Tab = 'overview' | 'products' | 'orders' | 'customers' | 'settings';
type StatusFilter = 'Semua' | 'Menunggu Konfirmasi' | 'Pending' | 'Diproses' | 'Selesai';
type PaymentFilter = 'Semua' | 'COD' | 'QREWALLET';

const EMPTY_PRODUCT_FORM = {
  name: '',
  price: '',
  description: '',
  badge: '',
  image: '',
  category: 'Gurih',
  stock: '',
};

// ⏱️ Batas waktu pesanan boleh menggantung di status "Diproses" sebelum
// admin diberi pengingat. Lewat dari ini → notifikasi ke perangkat admin.
const STUCK_PROCESSING_MINUTES = 30;
// Seberapa sering pengingat diulang selama pesanan itu masih menggantung.
const STUCK_REMINDER_REPEAT_MINUTES = 60;
// Kunci localStorage penanda status "Diproses" per pesanan.
const PROCESSING_TRACKER_KEY = 'risolpro_processing_tracker';

// 🕒 Pelacak status "Diproses" per pesanan (disimpan di localStorage):
// since    = kapan pesanan mulai berstatus "Diproses" (ms epoch)
// notified = kapan terakhir admin diberi pengingat soal pesanan itu
interface ProcessingTracker {
  since: Record<string, number>;
  notified: Record<string, number>;
}

function loadProcessingTracker(): ProcessingTracker {
  if (typeof window === 'undefined') return { since: {}, notified: {} };
  try {
    const parsed = JSON.parse(localStorage.getItem(PROCESSING_TRACKER_KEY) || '{}');
    return {
      since: parsed?.since && typeof parsed.since === 'object' ? parsed.since : {},
      notified: parsed?.notified && typeof parsed.notified === 'object' ? parsed.notified : {},
    };
  } catch {
    return { since: {}, notified: {} };
  }
}

function saveProcessingTracker(tracker: ProcessingTracker) {
  try {
    localStorage.setItem(PROCESSING_TRACKER_KEY, JSON.stringify(tracker));
  } catch {
    // localStorage tidak tersedia — pengingat hanya jadi andalan push
  }
}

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

  // ============= UI STATE =============
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2800);
  };

 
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
    if (error) {
      showToast('Gagal memuat data produk dari database');
    } else {
      setProducts(data || []);
    }
    setLoadingProducts(false);
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setProductForm(EMPTY_PRODUCT_FORM);
    setShowProductModal(true);
  };

  const saveProduct = async () => {
    if (!productForm.name.trim() || !productForm.price) {
      showToast('Nama produk dan harga wajib diisi');
      return;
    }
    setSavingProduct(true);

    // Tentukan status aktif berdasarkan stok:
    // - Stok > 0 → produk aktif (ditampilkan)
    // - Stok = 0 → produk tidak aktif (disembunyikan)
    const stockValue = productForm.stock ? Number(productForm.stock) : 999;
    const payload = {
      name: productForm.name.trim(),
      price: Number(productForm.price),
      description: productForm.description.trim(),
      badge: productForm.badge.trim(),
      image: productForm.image.trim(),
      category: productForm.category,
      stock: stockValue,
      is_active: stockValue > 0,
    };

    if (editingProduct) {
      const { error } = await supabase.from('products').update(payload).eq('id', editingProduct.id);
      if (error) {
        showToast('Gagal menyimpan perubahan produk');
      } else {
        setProducts((prev) => prev.map((p) => (p.id === editingProduct.id ? { ...p, ...payload } : p)));
        showToast(stockValue > 0
          ? `Produk "${payload.name}" berhasil diperbarui dan ditampilkan`
          : `Produk "${payload.name}" berhasil diperbarui dan disembunyikan (stok ${stockValue})`
        );
        setShowProductModal(false);
      }
    } else {
      const { data, error } = await supabase.from('products').insert(payload).select();
      if (error) {
        showToast('Gagal menambahkan produk baru');
      } else {
        if (data && data[0]) {
          const newProduct = data[0];
          setProducts((prev) => [...prev, newProduct]);
          showToast(stockValue > 0
            ? `Produk "${payload.name}" berhasil ditambahkan ke menu`
            : `Produk "${payload.name}" berhasil ditambahkan tapi disembunyikan (stok ${stockValue})`
          );
        }
        setShowProductModal(false);
      }
    }
    setSavingProduct(false);
  };

  // ⚡ Quick stock update — inline dari kartu produk
  const [editingStockId, setEditingStockId] = useState<number | null>(null);
  const [editingStockValue, setEditingStockValue] = useState('');

  const [editingPriceId, setEditingPriceId] = useState<number | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState('');

  const saveQuickStock = async (p: DbProduct) => {
    const newStock = Number(editingStockValue);
    if (isNaN(newStock) || newStock < 0) {
      showToast('Stok harus berupa angka positif');
      return;
    }

    // Tentukan status aktif berdasarkan stok baru:
    // - Stok > 0 → produk aktif (ditampilkan)
    // - Stok = 0 → produk tidak aktif (disembunyikan)
    const newIsActive = newStock > 0;

    const { error } = await supabase
      .from('products')
      .update({ stock: newStock, is_active: newIsActive })
      .eq('id', p.id);
    if (error) {
      showToast('Gagal mengubah stok — Pastikan kolom "stock" sudah ada di tabel products Supabase');
    } else {
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, stock: newStock, is_active: newIsActive } : x)));
      showToast(
        newIsActive
          ? `Stok "${p.name}" diperbarui ke ${newStock} dan produk kembali ditampilkan`
          : `Stok "${p.name}" diatur ke ${newStock} dan produk disembunyikan dari beranda`
      );
    }
    setEditingStockId(null);
  };

  const saveQuickPrice = async (p: DbProduct) => {
    const newPrice = Number(editingPriceValue);
    if (isNaN(newPrice) || newPrice < 0) {
      showToast('Harga harus berupa angka positif');
      return;
    }

    const { error } = await supabase
      .from('products')
      .update({ price: newPrice })
      .eq('id', p.id);
    if (error) {
      showToast('Gagal mengubah harga');
    } else {
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, price: newPrice } : x)));
      showToast(`Harga "${p.name}" diperbarui ke Rp ${newPrice.toLocaleString('id-ID')}`);
    }
    setEditingPriceId(null);
  };

  // ⚡ Quick name & description update — inline dari kartu produk
  const [editingNameId, setEditingNameId] = useState<number | null>(null);
  const [editingNameValue, setEditingNameValue] = useState('');
  const [editingDescId, setEditingDescId] = useState<number | null>(null);
  const [editingDescValue, setEditingDescValue] = useState('');

  const saveQuickName = async (p: DbProduct) => {
    const newName = editingNameValue.trim();
    if (!newName) {
      showToast('Nama produk tidak boleh kosong');
      return;
    }
    if (newName === p.name) {
      setEditingNameId(null);
      return;
    }
    const { error } = await supabase.from('products').update({ name: newName }).eq('id', p.id);
    if (error) {
      showToast('Gagal mengubah nama produk');
    } else {
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, name: newName } : x)));
      showToast(`Nama menu berhasil diubah menjadi "${newName}"`);
    }
    setEditingNameId(null);
  };

  const saveQuickDesc = async (p: DbProduct) => {
    const newDesc = editingDescValue.trim();
    if (newDesc === (p.description || '')) {
      setEditingDescId(null);
      return;
    }
    const { error } = await supabase.from('products').update({ description: newDesc }).eq('id', p.id);
    if (error) {
      showToast('Gagal mengubah deskripsi produk');
    } else {
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, description: newDesc } : x)));
      showToast(`Deskripsi "${p.name}" berhasil diperbarui`);
    }
    setEditingDescId(null);
  };

  // ============= UPLOAD GAMBAR PRODUK ke Supabase Storage (dipakai modal Ganti Gambar & form Tambah/Edit Produk) =============
  const IMAGE_BUCKET = 'product-images';

  const uploadImageToBucket = async (file: File, pathId: number | string): Promise<string | null> => {
    if (!file.type.startsWith('image/')) {
      showToast('File harus berupa gambar (JPG/PNG/WebP)');
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran gambar maksimal 5MB');
      return null;
    }
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const filePath = `products/product-${pathId}-${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from(IMAGE_BUCKET)
      .upload(filePath, file, { upsert: true, contentType: file.type });
    if (uploadError) {
      console.error('[Upload gambar] Error dari Supabase Storage:', uploadError);
      // Tampilkan pesan error asli supaya penyebabnya jelas (bucket belum ada / RLS diblokir / dll)
      showToast(`Gagal upload gambar ${uploadError.message}`);
      return null;
    }
    const { data: publicData } = supabase.storage.from(IMAGE_BUCKET).getPublicUrl(filePath);
    if (!publicData?.publicUrl) {
      showToast('Gagal mendapatkan URL gambar');
      return null;
    }
    return publicData.publicUrl;
  };

  // ---- Modal "Ganti Gambar" dari kartu produk ----
  const [imageTarget, setImageTarget] = useState<DbProduct | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const openImageModal = (p: DbProduct) => {
    setImageTarget(p);
    setImageUrlInput(p.image || '');
  };

  const uploadProductImage = async (file: File) => {
    if (!imageTarget) return;
    setUploadingImage(true);
    const publicUrl = await uploadImageToBucket(file, imageTarget.id);
    setUploadingImage(false);
    if (publicUrl) {
      setImageUrlInput(publicUrl);
      showToast('Gambar terupload — klik Simpan untuk menerapkan');
    }
  };

  // ---- Upload gambar di form Tambah/Edit Produk ----
  const [uploadingFormImage, setUploadingFormImage] = useState(false);

  const uploadFormProductImage = async (file: File) => {
    setUploadingFormImage(true);
    // Produk baru belum punya ID — pakai timestamp sebagai penanda path.
    const pathId = editingProduct ? editingProduct.id : `new-${Date.now()}`;
    const publicUrl = await uploadImageToBucket(file, pathId);
    setUploadingFormImage(false);
    if (publicUrl) {
      setProductForm((prev) => ({ ...prev, image: publicUrl }));
      showToast('Gambar terupload');
    }
  };

  const saveProductImage = async () => {
    if (!imageTarget) return;
    const newImage = imageUrlInput.trim();
    if (!newImage) {
      showToast('Pilih gambar atau masukkan URL terlebih dulu');
      return;
    }
    const { error } = await supabase.from('products').update({ image: newImage }).eq('id', imageTarget.id);
    if (error) {
      showToast('Gagal menyimpan gambar produk');
    } else {
      setProducts((prev) => prev.map((x) => (x.id === imageTarget.id ? { ...x, image: newImage } : x)));
      showToast(`Gambar "${imageTarget.name}" berhasil diperbarui`);
      setImageTarget(null);
    }
  };

  // ============= QR CODE E-WALLET (dikelola admin dari tab Pengaturan) =============
  // Data disimpan di tabel "store_settings" baris id = 1 — lihat supabase-qr-settings.sql.
  // Halaman /checkout membaca baris ini setiap kali dibuka, jadi perubahan
  // langsung berlaku tanpa deploy ulang.
  const QR_SETTINGS_ROW_ID = 1;
  const [qrImageUrl, setQrImageUrl] = useState('');
  // URL yang benar-benar tersimpan di database — dipakai sebagai pembanding supaya
  // file QR lama bisa dihapus dari storage saat diganti/dikosongkan.
  const [qrSavedImageUrl, setQrSavedImageUrl] = useState('');
  // 🔤 Payload QRIS statis (kolom qr_payload). Kalau terisi, checkout memakai
  // QRIS DINAMIS: nominal total pesanan otomatis muncul di HP pembeli.
  const [qrPayload, setQrPayload] = useState('');
  const [qrSavedPayload, setQrSavedPayload] = useState('');
  const [decodingQr, setDecodingQr] = useState(false);
  const [qrSavedAt, setQrSavedAt] = useState<string | null>(null);
  // Saklar pembayaran QR: kalau false, pilihan QR E-Wallet disembunyikan di checkout.
  const [qrEnabled, setQrEnabled] = useState(true);
  const [togglingQr, setTogglingQr] = useState(false);
  // Upload yang belum disimpan — dibersihkan kalau akhirnya tidak dipakai
  // (mis. admin mengganti isi kolom URL dengan gambar lain sebelum Simpan).
  const pendingQrUploadRef = useRef('');
  const [loadingQr, setLoadingQr] = useState(true);
  const [savingQr, setSavingQr] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);

  const fetchQrSettings = async () => {
    setLoadingQr(true);
    try {
      const { data, error } = await supabase
        .from('store_settings')
        .select('*')
        .eq('id', QR_SETTINGS_ROW_ID)
        .maybeSingle();
      if (error) {
        console.error('[QR] Gagal memuat pengaturan QR:', error);
      } else if (data) {
        setQrImageUrl(data.qr_image_url || '');
        setQrSavedImageUrl(data.qr_image_url || '');
        setQrPayload(data.qr_payload || '');
        setQrSavedPayload(data.qr_payload || '');
        setQrSavedAt(data.updated_at || null);
        // Kolom qr_enabled bisa belum ada (migrasi belum dijalankan) → anggap aktif.
        setQrEnabled(data.qr_enabled !== false);
      }
    } catch (e) {
      console.error('[QR] Error memuat pengaturan QR:', e);
    }
    setLoadingQr(false);
  };

  // Ambil path file di bucket dari public URL, mis.
  //   https://xxx.supabase.co/storage/v1/object/public/product-images/qr/qr-ewallet-1.png
  //   → "qr/qr-ewallet-1.png"
  // URL eksternal (bukan bucket project ini) → null, jadi tidak ikut dihapus.
  const getQrStoragePath = (url: string): string | null => {
    if (!url) return null;
    const marker = `/storage/v1/object/public/${IMAGE_BUCKET}/`;
    const idx = url.indexOf(marker);
    if (idx === -1) return null;
    const path = url.slice(idx + marker.length).split('?')[0];
    return path ? decodeURIComponent(path) : null;
  };

  // Hapus file QR lama dari storage (best-effort). Return false kalau gagal,
  // supaya admin diberi tahu tanpa membatalkan penyimpanan QR yang baru.
  const deleteQrFile = async (url: string): Promise<boolean> => {
    const path = getQrStoragePath(url);
    if (!path) return true;
    const { error } = await supabase.storage.from(IMAGE_BUCKET).remove([path]);
    if (error) {
      console.warn('[QR] Gagal menghapus file QR lama:', path, error.message);
      return false;
    }
    return true;
  };

  // Upload gambar QR ke Supabase Storage — URL publiknya yang disimpan di store_settings.
  const uploadQrImage = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('File harus berupa gambar (JPG/PNG/WebP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran gambar QR maksimal 5MB');
      return;
    }
    const ext = (file.name.split('.').pop() || 'png').toLowerCase();
    const filePath = `qr/qr-ewallet-${Date.now()}.${ext}`;
    const previousUrl = qrImageUrl;
    setUploadingQr(true);
    const { error: uploadError } = await supabase.storage
      .from(IMAGE_BUCKET)
      .upload(filePath, file, { upsert: true, contentType: file.type });
    if (uploadError) {
      console.error('[QR] Upload gambar gagal:', uploadError);
      showToast(`Gagal upload QR: ${uploadError.message}`);
    } else {
      const { data: publicData } = supabase.storage.from(IMAGE_BUCKET).getPublicUrl(filePath);
      if (publicData?.publicUrl) {
        setQrImageUrl(publicData.publicUrl);
        pendingQrUploadRef.current = publicData.publicUrl;
        // Kalau admin upload berkali-kali sebelum klik Simpan, file yang belum
        // tersimpan itu dibuang supaya storage tidak numpuk file yatim.
        if (previousUrl && previousUrl !== qrSavedImageUrl) {
          await deleteQrFile(previousUrl);
        }
        showToast('Gambar QR terupload — klik Simpan QR Code untuk menerapkan');
      } else {
        showToast('Gagal mendapatkan URL gambar QR');
      }
    }
    setUploadingQr(false);
  };

  // Saklar cepat: aktif/nonaktifkan pembayaran QR tanpa mengubah gambarnya.
  const toggleQrEnabled = async () => {
    const next = !qrEnabled;
    setTogglingQr(true);
    const { error } = await supabase
      .from('store_settings')
      .upsert(
        { id: QR_SETTINGS_ROW_ID, qr_enabled: next, updated_at: new Date().toISOString() },
        { onConflict: 'id' }
      );
    if (error) {
      console.error('[QR] Gagal mengubah status pembayaran QR:', error);
      showToast(`Gagal ${next ? 'mengaktifkan' : 'menonaktifkan'} pembayaran QR: ${error.message}`);
    } else {
      setQrEnabled(next);
      showToast(next
        ? 'Pembayaran QR E-Wallet diaktifkan — pembeli bisa memilihnya lagi'
        : 'Pembayaran QR E-Wallet dinonaktifkan sementara'
      );
    }
    setTogglingQr(false);
  };

  // 🔍 Baca payload QRIS langsung dari gambar QRIS statis (mis. screenshot dari
  // SeaBank/e-wallet lain) — jadi admin tidak perlu scan pakai HP lain lalu
  // menyalin string panjang secara manual.
  const decodeQrisFromImage = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('File harus berupa gambar (JPG/PNG/WebP)');
      return;
    }
    setDecodingQr(true);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak tersedia');
      ctx.drawImage(bitmap, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const { default: jsQR } = await import('jsqr');
      const result = jsQR(imageData.data, canvas.width, canvas.height);
      if (!result?.data) {
        showToast('QR tidak terbaca. Pakai gambar yang lebih jelas & terang.');
        return;
      }
      const raw = result.data.trim();
      const check = validateQris(raw);
      if (!check.valid) {
        showToast(`QR terbaca, tapi bukan QRIS valid: ${check.error}`);
        return;
      }
      setQrPayload(raw);
      showToast('Payload QRIS berhasil dibaca — klik Simpan QR Code untuk menerapkan');
    } catch (e) {
      console.error('[QR] Gagal membaca QR dari gambar:', e);
      showToast('Gagal membaca gambar QR');
    }
    setDecodingQr(false);
  };

  const saveQrSettings = async () => {
    const trimmedPayload = qrPayload.trim();
    if (!qrImageUrl.trim() && !trimmedPayload) {
      showToast('Upload gambar QR atau tempel URL/payload QRIS terlebih dulu');
      return;
    }
    if (trimmedPayload) {
      const check = validateQris(trimmedPayload);
      if (!check.valid) {
        showToast(`Payload QRIS tidak valid: ${check.error}`);
        return;
      }
    }
    setSavingQr(true);
    const payload = {
      id: QR_SETTINGS_ROW_ID,
      qr_image_url: qrImageUrl.trim() || null,
      qr_payload: trimmedPayload || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from('store_settings')
      .upsert(payload, { onConflict: 'id' });
    if (error) {
      console.error('[QR] Gagal menyimpan:', error);
      showToast(`Gagal menyimpan QR Code: ${error.message}`);
    } else {
      // QR baru sudah tersimpan & aktif di checkout → file lama boleh dihapus.
      let oldDeleted = true;
      if (qrSavedImageUrl && qrSavedImageUrl !== payload.qr_image_url) {
        oldDeleted = await deleteQrFile(qrSavedImageUrl);
      }
      // Upload yang tadi dipilih tapi tidak jadi dipakai (mis. URL-nya diganti manual).
      if (pendingQrUploadRef.current && pendingQrUploadRef.current !== payload.qr_image_url) {
        await deleteQrFile(pendingQrUploadRef.current);
      }
      pendingQrUploadRef.current = '';
      setQrSavedImageUrl(payload.qr_image_url || '');
      setQrSavedPayload(payload.qr_payload || '');
      setQrSavedAt(payload.updated_at);
      showToast(oldDeleted
        ? 'QR Code tersimpan — langsung dipakai di halaman checkout'
        : 'QR Code tersimpan, tapi file QR lama gagal dihapus dari storage'
      );
    }
    setSavingQr(false);
  };

  const clearQrSettings = async () => {
    setSavingQr(true);
    const { error } = await supabase
      .from('store_settings')
      .update({ qr_image_url: null, qr_payload: null, updated_at: new Date().toISOString() })
      .eq('id', QR_SETTINGS_ROW_ID);
    if (error) {
      console.error('[QR] Gagal mengosongkan:', error);
      showToast(`Gagal mengosongkan QR Code: ${error.message}`);
    } else {
      // Hapus file yang tersimpan maupun upload yang belum sempat disimpan.
      const urlsToDelete = [qrSavedImageUrl, qrImageUrl].filter(
        (url, i, arr) => url && arr.indexOf(url) === i
      );
      const results = await Promise.all(urlsToDelete.map((url) => deleteQrFile(url)));
      pendingQrUploadRef.current = '';
      setQrSavedImageUrl('');
      setQrImageUrl('');
      setQrPayload('');
      setQrSavedPayload('');
      showToast(results.every(Boolean)
        ? 'QR Code dikosongkan — checkout kembali pakai QR placeholder'
        : 'QR Code dikosongkan, tapi ada file lama yang gagal dihapus dari storage'
      );
    }
    setSavingQr(false);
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


  const [orders, setOrders] = useState<Order[]>([]);
  // Peta pesanan yang menggantung di status "Diproses" → lama menggantung (menit).
  // Diisi oleh syncProcessingTracker() setiap data pesanan dimuat ulang.
  const [stuckProcessingMap, setStuckProcessingMap] = useState<Record<string, number>>({});
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Semua');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('Semua');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);

  // 🗄️ ARSIP LOKAL PEMBELI — jalankan SEBELUM pesanan dihapus dari DB.
  // Pesanan yang diarsipkan ke localStorage milik pembeli (kunci per HP)
  // tetap bisa dilihat dia di /orders walaupun admin menghapusnya dari
  // dashboard. Diarsipkan DI SINI (saat admin menghapus) supaya tetap
  // jalan walau halaman /orders pembeli belum pernah dibuka sekali pun.
  const archiveOrdersForUsers = (rows: Order[]) => {
    const byPhone = new Map<string, Order[]>();
    rows.forEach((o) => {
      if (!o?.phone) return;
      const list = byPhone.get(o.phone) || [];
      list.push(o);
      byPhone.set(o.phone, list);
    });
    byPhone.forEach((list, phone) => {
      try {
        const key = `orders_cache_${phone}`;
        const parsed: unknown = JSON.parse(localStorage.getItem(key) || '[]');
        const base: Order[] = Array.isArray(parsed) ? (parsed as Order[]) : [];
        // UPSERT — jangan cuma nambah baris baru. Kalau pesanan sudah ada
        // di cache, baris dari dashboard (langsung dari DB, status terakhir
        // mis. "Selesai") HARUS menimpa cache. Dulu baris lama dipertahankan
        // → status basi "Pending" yang tersimpan walau admin sudah
        // mengubahnya ke "Selesai" sebelum menghapus.
        const incoming = new Map(list.map((o) => [o.id, o]));
        const existingIds = new Set(base.map((c) => c.id));
        const merged = [
          ...base.map((c) => (incoming.get(c.id) ?? c)),
          ...list.filter((o) => !existingIds.has(o.id)),
        ].sort(
          (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        );
        localStorage.setItem(key, JSON.stringify(merged));
      } catch {
        // localStorage penuh/tidak tersedia — arsip dilewati, hapus tetap jalan
      }
    });
  };

  // ============= DELETE ORDER =============
  const [deletingOrderId, setDeletingOrderId] = useState<number | null>(null);
  const [deleteOrderTarget, setDeleteOrderTarget] = useState<Order | null>(null);

  const confirmDeleteOrder = async () => {
    if (!deleteOrderTarget) return;
    // 🗄️ Arsipkan SEBELUM hapus — pakai baris TERBARU dari DB, bukan
    // salinan modal detail yang bisa basi, supaya status final
    // (mis. "Selesai") yang ikut tersimpan di arsip pembeli.
    try {
      const { data: fresh } = await supabase
        .from('orders')
        .select('*')
        .eq('id', deleteOrderTarget.id)
        .maybeSingle();
      archiveOrdersForUsers([fresh ? (fresh as Order) : deleteOrderTarget]);
    } catch {
      archiveOrdersForUsers([deleteOrderTarget]);
    }
    setDeletingOrderId(deleteOrderTarget.id);
    const { error } = await supabase.from('orders').delete().eq('id', deleteOrderTarget.id);
    if (error) {
      showToast('Gagal menghapus pesanan');
    } else {
      setOrders((prev) => prev.filter((o) => o.id !== deleteOrderTarget.id));
      setViewingOrder(null);
      showToast('Pesanan berhasil dihapus');
    }
    setDeletingOrderId(null);
    setDeleteOrderTarget(null);
  };

  // ============= DELETE CUSTOMER =============
  const [deletingCustomerPhone, setDeletingCustomerPhone] = useState<string | null>(null);
  const [deleteCustomerTarget, setDeleteCustomerTarget] = useState<{ name: string; phone: string } | null>(null);

  // 📧 Petakan nomor HP → email pelanggan. Tabel password_reset_otps (riwayat
  // OTP reset password) dikunci per EMAIL dan tidak punya kolom phone, jadi
  // API penghapusannya butuh daftar email — bukan nomor HP.
  const emailsForPhones = (phones: string[]): string[] => {
    const fromUsers = registeredUsers
      .filter((u: { phone?: string }) => !!u.phone && phones.includes(u.phone))
      .map((u: { email?: string }) => u.email);
    const fromOrders = orders
      .filter((o) => !!o.phone && phones.includes(o.phone))
      .map((o) => o.email);
    return Array.from(new Set([...fromUsers, ...fromOrders].filter(Boolean) as string[]));
  };

  const confirmDeleteCustomer = async () => {
    if (!deleteCustomerTarget) return;
    setDeletingCustomerPhone(deleteCustomerTarget.phone);
    // 🗄️ Arsipkan riwayat pesanannya ke localStorage pembeli SEBELUM dihapus
    archiveOrdersForUsers(orders.filter((o) => o.phone === deleteCustomerTarget.phone));
    // Hapus semua pesanan milik pelanggan ini dari Supabase
    const { error: ordersError } = await supabase.from('orders').delete().eq('phone', deleteCustomerTarget.phone);

    // Hapus dari Supabase juga
    const { error: usersError } = await supabase.from('app_users').delete().eq('phone', deleteCustomerTarget.phone);

    // ⚠️ Hapus juga riwayat OTP yang sudah di-generate sebelumnya.
    // Kalau tidak, akun yang dihapus tetap bisa lanjut ke step kedua
    // (verifikasi OTP) karena kode lama masih ada di password_reset_otps.
    // Dijalankan lewat API route — service role key tidak boleh sampai ke browser.
    let otpError: unknown = null;
    try {
      const otpRes = await fetch('/api/seller/delete-reset-otps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phones: [deleteCustomerTarget.phone], emails: emailsForPhones([deleteCustomerTarget.phone]) }),
      });
      if (!otpRes.ok) otpError = new Error('Gagal menghapus riwayat OTP (HTTP ' + otpRes.status + ')');
    } catch (err) {
      otpError = err;
    }

    try {
      setRegisteredUsers((prev) => prev.filter((u: any) => u.phone !== deleteCustomerTarget.phone));
    } catch {}

    if (ordersError || usersError || otpError) {
      console.error('Gagal hapus data pelanggan:', ordersError, usersError, otpError);
    }

    if (ordersError || usersError) {
      showToast('Gagal menghapus data pelanggan. Silakan coba lagi.');
    } else {
      setOrders((prev) => prev.filter((o) => o.phone !== deleteCustomerTarget.phone));
      setViewingCustomer(null);
      showToast(`Data pelanggan "${deleteCustomerTarget.name}" berhasil dihapus`);
    }
    setDeletingCustomerPhone(null);
    setDeleteCustomerTarget(null);
  };

  // ============= SELECT & BULK DELETE CUSTOMERS =============
  const [selectedCustomerPhones, setSelectedCustomerPhones] = useState<string[]>([]);
  const [bulkDeletingCustomers, setBulkDeletingCustomers] = useState(false);
  const [showBulkDeleteCustomersConfirm, setShowBulkDeleteCustomersConfirm] = useState(false);

  const toggleSelectCustomer = (phone: string) => {
    setSelectedCustomerPhones((prev) => (prev.includes(phone) ? prev.filter((p) => p !== phone) : [...prev, phone]));
  };

  const bulkDeleteCustomers = async () => {
    if (selectedCustomerPhones.length === 0) return;
    setBulkDeletingCustomers(true);
    // 🗄️ Arsipkan riwayat pesanan mereka ke localStorage masing-masing
    archiveOrdersForUsers(orders.filter((o) => selectedCustomerPhones.includes(o.phone)));
    const { error: ordersError } = await supabase.from('orders').delete().in('phone', selectedCustomerPhones);
    // Hapus dari Supabase juga
    const { error: usersError } = await supabase.from('app_users').delete().in('phone', selectedCustomerPhones);
    // ⚠️ Hapus juga riwayat OTP yang sudah terbitkan.
    // Lewat API route — service role key tidak boleh sampai ke browser.
    let otpError: unknown = null;
    try {
      const otpRes = await fetch('/api/seller/delete-reset-otps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phones: selectedCustomerPhones, emails: emailsForPhones(selectedCustomerPhones) }),
      });
      if (!otpRes.ok) otpError = new Error('Gagal menghapus riwayat OTP (HTTP ' + otpRes.status + ')');
    } catch (err) {
      otpError = err;
    }

    try {
      setRegisteredUsers((prev) => prev.filter((u: any) => !selectedCustomerPhones.includes(u.phone)));
    } catch {}

    if (ordersError || usersError || otpError) {
      console.error('Gagal hapus pelanggan terpilih:', ordersError, usersError, otpError);
    }

    if (ordersError || usersError) {
      showToast('Gagal menghapus pelanggan terpilih. Silakan coba lagi.');
    } else {
      setOrders((prev) => prev.filter((o) => !selectedCustomerPhones.includes(o.phone)));
      showToast(`${selectedCustomerPhones.length} pelanggan berhasil dihapus`);
      setSelectedCustomerPhones([]);
    }
    setBulkDeletingCustomers(false);
    setShowBulkDeleteCustomersConfirm(false);
  };

  const fetchOrders = async () => {
    setLoadingOrders(true);
    // Explicitly select field products (jsonb) agar tersedia saat admin membuka modal detail.
    const { data, error } = await supabase
      .from('orders')
      .select('id, buyer_name, email, phone, address, payment_method, total_price, status, payment_verified, created_at, products, shipping_option')
      .order('created_at', { ascending: false });
    if (error) {
      showToast('Gagal memuat data pesanan dari database');
    } else {
      setOrders(data || []);
      // 🕒 Cek pesanan yang menggantung di status "Diproses" & kirim pengingat
      // ke admin kalau sudah terlalu lama (lihat syncProcessingTracker).
      syncProcessingTracker(data || []);
    }
    setLoadingOrders(false);
  };

  // 🕒 Sinkronkan pelacak status "Diproses" + kirim pengingat kalau ada
  // pesanan yang menggantung terlalu lama. Dipanggil setiap data pesanan
  // dimuat ulang (polling 30 detik, realtime, atau saat tab difokuskan).
  //
  // Pelacaknya disimpan di localStorage supaya waktu menggantung tetap
  // terhitung Even kalau admin menutup lalu membuka dashboard lagi.
  function syncProcessingTracker(nextOrders: Order[]) {
    const tracker = loadProcessingTracker();
    const now = Date.now();
    const processingIds = new Set(
      nextOrders.filter((o) => o.status === 'Diproses').map((o) => String(o.id))
    );
    let changed = false;

    // Pesanan yang sudah tidak "Diproses" → hapus penandanya (siap dihitung ulang).
    Object.keys(tracker.since).forEach((id) => {
      if (!processingIds.has(id)) {
        delete tracker.since[id];
        delete tracker.notified[id];
        changed = true;
      }
    });
    // Pesanan yang baru masuk status "Diproses" → mulai dihitung dari sekarang.
    processingIds.forEach((id) => {
      if (!tracker.since[id]) {
        tracker.since[id] = now;
        changed = true;
      }
    });

    // Hitung pesanan yang sudah melewati batas waktu menggantung.
    const threshold = STUCK_PROCESSING_MINUTES * 60 * 1000;
    const stuck: Record<string, number> = {};
    processingIds.forEach((id) => {
      const since = tracker.since[id];
      if (since && now - since >= threshold) {
        stuck[id] = Math.floor((now - since) / 60000);
      }
    });
    setStuckProcessingMap(stuck);

    // Pesanan yang belum diberi tahu (atau sudah lewat jeda pengulangan)
    // → kirim pengingat supaya admin tidak lupa menyelesaikan pesanan.
    const repeat = STUCK_REMINDER_REPEAT_MINUTES * 60 * 1000;
    const fresh = Object.keys(stuck).filter((id) => {
      const last = tracker.notified[id];
      return !last || now - last >= repeat;
    });
    if (fresh.length > 0) {
      fresh.forEach((id) => {
        tracker.notified[id] = now;
      });
      changed = true;

      const stuckOrders = nextOrders.filter((o) => fresh.includes(String(o.id)));
      const first = stuckOrders[0];
      if (first) {
        const extra = stuckOrders.length - 1;
        const minutes = stuck[String(first.id)];
        // Tanpa emoji — notifikasi harus terbaca jelas di semua perangkat.
        const title = 'Peringatan: Pesanan Menunggu Diproses Terlalu Lama';
        const body =
          `Pesanan #ORD-${first.id} sudah berstatus "${first.status}" selama ${minutes} menit. ` +
          (extra > 0 ? `Ada ${extra} pesanan lain yang menggantung. ` : '') +
          'Segera selesaikan ya!';
        const url = `/seller/dashboard?tab=orders&orderId=${first.id}`;

        // 📲 Web push ke SEMUA perangkat admin (HP & laptop).
        fetch('/api/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userKey: ADMIN_PUSH_KEY,
            title,
            body,
            url,
            tag: 'admin-stuck-processing',
          }),
        }).catch(() => {});

        // 🔔 Notifikasi lokal di perangkat yang sedang membuka dashboard.
        showLocalNotification(title, body, url, 'admin-stuck-processing');
      }
    }

    if (changed) saveProcessingTracker(tracker);
  }

  // Helper: kirim email notifikasi pesanan siap antar (fire & forget).
  // Isi email otomatis menyesuaikan cara pengiriman yang dipilih user:
  // delivery = siapkan uang untuk kurir, pickup = ambil sendiri ke toko.
  const sendOrderReadyEmail = (order: Order) => {
    if (!order.email) return; // ga ada email di data order, skip
    fetch('/api/send-order-ready', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: order.buyer_name,
        email: order.email,
        orderId: order.id,
        totalPrice: order.total_price,
        paymentMethod: order.payment_method,
        address: order.address,
        shippingOption: order.shipping_option || null,
        items: order.products || [],
      }),
    }).catch(() => {});
  };

  // Helper: kirim PUSH notification ke layar HP pembeli (fire & forget).
  // Muncul walau aplikasi tidak sedang dibuka (lock screen Android,
  // iPhone via Add to Home Screen). userKey = nomor HP pembeli.
  const sendOrderPush = (order: { phone?: string; id: number }, newStatus: string) => {
    if (!order.phone) return;
    const statusText =
      newStatus === 'Diproses'
        ? 'sedang diproses'
        : newStatus === 'Selesai'
        ? 'telah selesai dan siap dinikmati'
        : newStatus;
    fetch('/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userKey: order.phone,
        title: `Pesanan #ORD-${order.id} ${statusText}!`,
        body:
          newStatus === 'Selesai'
            ? 'Pesanan kamu telah selesai. Terima kasih sudah memesan di RisolPro Store!'
            : 'Buka aplikasi untuk melihat detail pesanan kamu.',
        url: `/orders?orderId=${order.id}`,
        tag: `order-${order.id}-${newStatus}`,
      }),
    }).catch(() => {});
  };

  // 💳 VERIFIKASI PEMBAYARAN QR E-WALLET — dipanggil admin setelah cek dana masuk.
  // Tandai payment_verified = true + status jadi "Diproses", lalu kirim email
  // konfirmasi & push notification ke HP pembeli (muncul walau Chrome ditutup).
  const verifyQrPayment = async (order: Order) => {
    const numericId = Number(order.id);
    if (isNaN(numericId)) return;

    setUpdatingOrderId(numericId);
    const { error } = await supabase
      .from('orders')
      .update({ payment_verified: true, status: 'Diproses' })
      .eq('id', numericId);

    if (error) {
      showToast('Gagal memverifikasi pembayaran');
    } else {
      setOrders((prev) => prev.map((o) => (o.id === numericId ? { ...o, payment_verified: true, status: 'Diproses' } : o)));
      showToast(`Pembayaran QR #ORD-${numericId} terverifikasi! Pesanan langsung diproses.`);

      // 🔔 Notifikasi lonceng user (localStorage perangkat admin tidak relevan,
      // yang penting push & email di bawah sampai ke pembeli)

      // 📧 Email konfirmasi "Pesanan Diterima" — pembayaran sudah terverifikasi
      if (order.email) {
        fetch('/api/send-order-confirmation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: order.buyer_name,
            email: order.email,
            orderId: numericId,
            totalPrice: order.total_price,
            paymentMethod: 'QR E-Wallet',
            address: order.address,
            shippingOption: order.shipping_option || null,
            items: order.products || [],
          }),
        }).catch(() => {});
      }

      // 🔔 Push notification ke layar HP pembeli (lock screen, walau browser ditutup)
      if (order.phone) {
        fetch('/api/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userKey: order.phone,
            title: `Pembayaran QR E-Wallet #ORD-${numericId} terverifikasi!`,
            body: 'Pesanan kamu langsung diproses oleh dapur kami. Pantau statusnya di sini ya!',
            url: `/orders?orderId=${numericId}`,
            tag: `order-${numericId}-Diproses`,
          }),
        }).catch(() => {});
      }
    }
    setUpdatingOrderId(null);
  };

  // 🔒 Status "Selesai" bersifat FINAL: begitu pesanan selesai, admin tidak
  // boleh mengubah statusnya lagi (mis. dibalik jadi "Diproses"/"Pending").
  const isOrderLocked = (status?: string | null) => status === 'Selesai';

  const updateOrderStatus = async (id: number | string, newStatus: string) => {
    const numericId = typeof id === 'string' ? Number(id) : id;
    if (isNaN(numericId)) {
      showToast('ID pesanan tidak valid');
      return;
    }

    // Tolak lebih awal pakai status yang tampil di UI.
    if (isOrderLocked(orders.find((o) => o.id === numericId)?.status)) {
      showToast(`Pesanan #ORD-${numericId} sudah selesai dan tidak bisa diubah lagi.`);
      return;
    }

    setUpdatingOrderId(numericId);

    // Ambil data pesanan lengkap beserta field products (jsonb) agar stok bisa dikurangin.
    // Kita select secara eksplisit agar Supabase mengembalikan field jsonb ini.
    const { data: orderData } = await supabase
      .from('orders')
      .select('id, buyer_name, email, phone, address, payment_method, total_price, status, created_at, products')
      .eq('id', numericId)
      .single();
    const targetOrder = orderData || orders.find((o) => o.id === numericId);

    // Backstop: pakai status terbaru dari DB (bisa saja baru diubah di
    // perangkat lain) sebelum benar-benar menulis ke database.
    if (isOrderLocked(targetOrder?.status)) {
      setUpdatingOrderId(null);
      showToast(`Pesanan #ORD-${numericId} sudah selesai dan tidak bisa diubah lagi.`);
      return;
    }

    const { error } = await supabase.from('orders').update({ status: newStatus }).eq('id', numericId);

    if (error) {
      showToast('Gagal memperbarui status pesanan');
    } else {
      setOrders((prev) => prev.map((o) => (o.id === numericId ? { ...o, status: newStatus } : o)));
      showToast(`Status pesanan #ORD-${numericId} diperbarui menjadi "${newStatus}"`);

      // Simpan notifikasi ke localStorage untuk user yang punya pesanan
      const updatedOrder = orders.find((o) => o.id === numericId) || targetOrder;
      if (updatedOrder?.phone) {
        const notifKey = `notifications_${updatedOrder.phone}`;
        const existing = JSON.parse(localStorage.getItem(notifKey) || '[]');
        const statusText = newStatus === 'Diproses' ? 'sedang diproses' : newStatus === 'Selesai' ? 'telah selesai' : newStatus;
        existing.unshift({
          id: Date.now(),
          orderId: numericId,
          message: `Pesanan #ORD-${numericId} ${statusText}!`,
          status: newStatus,
          read: false,
          createdAt: new Date().toISOString(),
        });
        localStorage.setItem(notifKey, JSON.stringify(existing.slice(0, 20)));
      }

      // Catatan: stok di halaman utama sudah berkurang saat user menambahkan item ke keranjang.
      // Jadi kita tidak perlu mengurangi stok lagi saat admin menyelesaikan pesanan.
      // Namun, kita tetap perlu me-refresh data produk dari database untuk sinkronisasi.
      // (Tidak ada pengurangan stok di sini karena stok sudah dikurangkan saat add to cart)

      // Refresh ulang data produk dari Supabase supaya UI selalu sinkron
      // dengan nilai stok terkini di database (post-decrement).
      const { data: refreshedProducts } = await supabase
        .from('products')
        .select('*')
        .order('id', { ascending: true });
      if (refreshedProducts) {
        setProducts(refreshedProducts);
      } else {
        // Fallback: jika refresh gagal, setengah state lokal tetap dipakai.
        fetchProducts();
      }

      // Kirim email notifikasi jika status = Selesai
      if (newStatus === 'Selesai' && updatedOrder) {
        sendOrderReadyEmail(updatedOrder);
      }

      // 🔔 Kirim push notification ke HP pembeli untuk SEMUA perubahan status
      if (updatedOrder) {
        sendOrderPush(updatedOrder, newStatus);
      }
    }

    setUpdatingOrderId(null);
  };

  const bulkUpdateStatus = async (newStatus: string) => {
    if (selectedOrderIds.length === 0) return;

    // 🔒 Lewati pesanan yang sudah "Selesai" — statusnya final, tidak boleh
    // ikut terubah oleh aksi massal.
    const lockedIds = selectedOrderIds.filter((id) =>
      isOrderLocked(orders.find((o) => o.id === id)?.status)
    );
    const targetIds = selectedOrderIds.filter((id) => !lockedIds.includes(id));

    if (targetIds.length === 0) {
      showToast('Pesanan yang dipilih sudah berstatus "Selesai" dan tidak bisa diubah lagi.');
      return;
    }

    setBulkUpdating(true);
    const { error } = await supabase.from('orders').update({ status: newStatus }).in('id', targetIds);
    if (error) {
      showToast('Gagal memperbarui pesanan terpilih');
    } else {
      setOrders((prev) => prev.map((o) => (targetIds.includes(o.id) ? { ...o, status: newStatus } : o)));
      showToast(
        lockedIds.length > 0
          ? `${targetIds.length} pesanan diperbarui menjadi "${newStatus}" • ${lockedIds.length} dilewati (sudah selesai)`
          : `${targetIds.length} pesanan diperbarui menjadi "${newStatus}"`
      );
      // Simpan notifikasi untuk setiap pesanan yang di-update
      const statusText = newStatus === 'Diproses' ? 'sedang diproses' : newStatus === 'Selesai' ? 'telah selesai' : newStatus;
      targetIds.forEach((orderId) => {
        const order = orders.find((o) => o.id === orderId);
        if (order?.phone) {
          const notifKey = `notifications_${order.phone}`;
          const existing = JSON.parse(localStorage.getItem(notifKey) || '[]');
          existing.unshift({
            id: Date.now() + orderId,
            orderId,
            message: `Pesanan #ORD-${orderId} ${statusText}!`,
            status: newStatus,
            read: false,
            createdAt: new Date().toISOString(),
          });
          localStorage.setItem(notifKey, JSON.stringify(existing.slice(0, 20)));
        }
      });
      // Kirim email notifikasi untuk setiap pesanan yang diselesaikan
      if (newStatus === 'Selesai') {
        targetIds.forEach((orderId) => {
          const order = orders.find((o) => o.id === orderId);
          if (order) sendOrderReadyEmail(order);
        });
      }
      // 🔔 Push notification ke HP pembeli untuk setiap pesanan terpilih
      targetIds.forEach((orderId) => {
        const order = orders.find((o) => o.id === orderId);
        if (order) sendOrderPush(order, newStatus);
      });
      setSelectedOrderIds([]);
    }
    setBulkUpdating(false);
  };

  const toggleSelectOrder = (id: number) => {
    setSelectedOrderIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // ============= BULK DELETE ORDERS =============
  const [bulkDeletingOrders, setBulkDeletingOrders] = useState(false);
  const [showBulkDeleteOrdersConfirm, setShowBulkDeleteOrdersConfirm] = useState(false);

  const bulkDeleteOrders = async () => {
    if (selectedOrderIds.length === 0) return;
    setBulkDeletingOrders(true);
    // 🗄️ Arsipkan SEBELUM hapus — pakai baris TERBARU dari DB supaya
    // status final ikut tersimpan, bukan salinan state yang bisa basi.
    try {
      const { data: fresh } = await supabase
        .from('orders')
        .select('*')
        .in('id', selectedOrderIds);
      archiveOrdersForUsers(
        fresh && fresh.length > 0
          ? (fresh as Order[])
          : orders.filter((o) => selectedOrderIds.includes(o.id))
      );
    } catch {
      archiveOrdersForUsers(orders.filter((o) => selectedOrderIds.includes(o.id)));
    }
    const { error } = await supabase.from('orders').delete().in('id', selectedOrderIds);
    if (error) {
      showToast('Gagal menghapus pesanan terpilih');
    } else {
      setOrders((prev) => prev.filter((o) => !selectedOrderIds.includes(o.id)));
      showToast(`${selectedOrderIds.length} pesanan berhasil dihapus`);
      setSelectedOrderIds([]);
    }
    setBulkDeletingOrders(false);
    setShowBulkDeleteOrdersConfirm(false);
  };


  // ============= EKSPOR DATA ke EXCEL (.xlsx) =============
  // File .xlsx asli: header berwarna, lebar kolom otomatis, filter, angka rapi —
  // lebih profesional daripada CSV yang di Excel Indonesia berantakan.
  const exportToExcel = async (
    sheetName: string,
    headers: string[],
    dataRows: (string | number)[][],
    filename: string,
    summaryRow?: (string | number)[],
    numberColIndexes: number[] = []
  ) => {
    if (dataRows.length === 0) {
      showToast('Tidak ada data untuk diekspor');
      return;
    }
    try {
      // Dynamic import — exceljs cuma dimuat saat tombol ekspor diklik, biar bundle tetap ringan.
      const ExcelJS = await import('exceljs');

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'RisolPro Admin Panel';
      workbook.created = new Date();
      const sheet = workbook.addWorksheet(sheetName);

      // Baris 1 = header, baris 2+ = data, baris terakhir (opsional) = total
      sheet.addRow(headers);
      sheet.addRows(dataRows);
      if (summaryRow) sheet.addRow(summaryRow);

      // Freeze baris header biar tetap terlihat saat scroll
      sheet.views = [{ state: 'frozen', ySplit: 1 }];

      // Filter otomatis di header
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1 + dataRows.length, column: headers.length },
      };

      // Lebar kolom otomatis mengikuti isi terpanjang
      const allRows: (string | number)[][] = [headers, ...dataRows, ...(summaryRow ? [summaryRow] : [])];
      headers.forEach((_, i) => {
        let maxLen = 8;
        allRows.forEach((r) => {
          const v = r[i];
          if (v !== undefined && v !== null) maxLen = Math.max(maxLen, String(v).length);
        });
        sheet.getColumn(i + 1).width = Math.min(Math.max(maxLen + 4, 12), 45);
      });

      // Style header: teks putih bold di atas blok orange brand
      const headerRow = sheet.getRow(1);
      headerRow.height = 24;
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEA580C' } };
        cell.alignment = { vertical: 'middle' };
      });

      // Border tipis + zebra stripe tiap baris genap + format ribuan utk kolom angka
      const thinEdge = { style: 'thin' as const, color: { argb: 'FFE2E8F0' } };
      dataRows.forEach((_, idx) => {
        const row = sheet.getRow(idx + 2);
        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          cell.border = { top: thinEdge, left: thinEdge, bottom: thinEdge, right: thinEdge };
          if (idx % 2 === 1) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          }
          if (numberColIndexes.includes(colNumber - 1)) {
            cell.numFmt = '#,##0';
            cell.alignment = { horizontal: 'right' };
          }
        });
      });

      // Baris TOTAL: bold, latar orange muda, garis dobel di atas
      if (summaryRow) {
        const totalRow = sheet.getRow(dataRows.length + 2);
        totalRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          cell.font = { bold: true, size: 11, color: { argb: 'FF334155' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEDD5' } };
          cell.border = { top: { style: 'double', color: { argb: 'FFEA580C' } } };
          if (numberColIndexes.includes(colNumber - 1)) {
            cell.numFmt = '#,##0';
            cell.alignment = { horizontal: 'right' };
          }
        });
      }

      // Generate & unduh file
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast(`File "${filename}" berhasil diunduh`);
    } catch (e) {
      console.error('[Ekspor Excel] Error:', e);
      showToast('Gagal membuat file ekspor — coba lagi');
    }
  };

  const exportOrdersExcel = () => {
    exportToExcel(
      'Data Pesanan',
      ['ID Pesanan', 'Nama Pembeli', 'Telepon', 'Alamat', 'Metode Bayar', 'Total (Rp)', 'Status', 'Tanggal Pesanan'],
      filteredOrders.map((o) => [
        `ORD-${o.id}`,
        o.buyer_name || '-',
        o.phone || '-',
        o.address || '-',
        o.payment_method || '-',
        Number(o.total_price || 0),
        o.status || '-',
        new Date(o.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      ]),
      `pesanan-risolpro-${new Date().toISOString().slice(0, 10)}.xlsx`,
      ['', '', '', '', 'TOTAL', filteredOrders.reduce((s, o) => s + Number(o.total_price || 0), 0), '', ''],
      [5]
    );
  };

  const exportCustomersExcel = () => {
    exportToExcel(
      'Data Pelanggan',
      ['Nama', 'Email', 'Telepon', 'Alamat', 'Status Akun', 'Jumlah Order', 'Total Belanja (Rp)', 'Order Terakhir'],
      customers.map((c) => [
        c.name || '-',
        c.email || '-',
        c.phone || '-',
        c.address || '-',
        c.registered ? 'Akun Terdaftar' : 'Tamu (Belum Daftar)',
        c.totalOrders,
        c.totalSpent,
        c.lastOrder ? new Date(c.lastOrder).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Belum pernah order',
      ]),
      `pelanggan-risolpro-${new Date().toISOString().slice(0, 10)}.xlsx`,
      ['', '', '', '', 'TOTAL', customers.reduce((s, c) => s + c.totalOrders, 0), customers.reduce((s, c) => s + c.totalSpent, 0), ''],
      [5, 6]
    );
  };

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
      const matchPayment = paymentFilter === 'Semua' || (paymentFilter === 'QREWALLET' ? (o.payment_method || '').toUpperCase().includes('QR') : (o.payment_method || '').toUpperCase().includes(paymentFilter));
      const q = orderSearch.toLowerCase();
      const matchSearch = !q || o.buyer_name?.toLowerCase().includes(q) || o.phone?.toLowerCase().includes(q) || String(o.id).includes(q);
      return matchStatus && matchPayment && matchSearch;
    });
  }, [dateFilteredOrders, orderSearch, statusFilter, paymentFilter]);

  // ============= AKUN PENGGUNA TERDAFTAR (dari localStorage app_users_db) =============
  // Sumber data pelanggan yang sesungguhnya — semua akun yang pernah daftar lewat /auth,
  // digabung dengan histori pesanan supaya tab "Pelanggan" benar-benar menunjukkan
  // siapa saja user asli di sistem, bukan cuma yang kebetulan pernah checkout.
  const [registeredUsers, setRegisteredUsers] = useState<any[]>([]);

  const fetchRegisteredUsers = async () => {
    try {
      const { data, error } = await supabase
        .from('app_users')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) {
        setRegisteredUsers([]);
      } else {
        setRegisteredUsers(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      setRegisteredUsers([]);
    }
  };

  // ============= LOAD DATA AFTER AUTH PASSES =============
  useEffect(() => {
    if (!isChecking) {
      fetchProducts();
      fetchOrders();
      fetchRegisteredUsers();
      fetchQrSettings();
    }
  }, [isChecking]);

  // ============= DEEP LINK DARI NOTIFIKASI "PESANAN MASUK" =============
  // Notifikasi admin (web push & notif lokal) membuka
  // /seller/dashboard?tab=orders&orderId=123 supaya admin mendarat
  // LANGSUNG di tab "Kelola Pesanan" dengan detail pesanan terkait
  // terbuka — penting untuk pembayaran QR E-Wallet yang harus diverifikasi
  // admin dulu sebelum pembeli menerima struk pembelian.
  //
  // Sengaja membaca window.location.search di dalam effect (bukan
  // useSearchParams) supaya halaman ini tetap bisa dirender statis tanpa
  // wajib dibungkus Suspense boundary.
  const deepLinkHandled = useRef(false);
  const [highlightOrderId, setHighlightOrderId] = useState<number | null>(null);

  useEffect(() => {
    if (isChecking || loadingOrders || deepLinkHandled.current) return;
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const orderIdRaw = params.get('orderId');
    if (!tabParam && !orderIdRaw) return;

    const validTabs: Tab[] = ['overview', 'products', 'orders', 'customers', 'settings'];
    // Deep link tanpa tab (mis. hanya ?orderId=) selalu menuju Kelola Pesanan.
    setActiveTab(tabParam && validTabs.includes(tabParam as Tab) ? (tabParam as Tab) : 'orders');
    deepLinkHandled.current = true;

    const orderIdNum = orderIdRaw ? Number(orderIdRaw) : NaN;
    if (!orderIdRaw || Number.isNaN(orderIdNum)) return;

    // Pastikan pesanan yang dituju tidak tersaring keluar dari tabel.
    setStatusFilter('Semua');
    setPaymentFilter('Semua');
    setOrderSearch('');
    setDateFilter('all');
    setHighlightOrderId(orderIdNum);

    const target = orders.find((o) => o.id === orderIdNum);
    if (target) {
      setViewingOrder(target);
    } else {
      showToast(`Pesanan #ORD-${orderIdNum} tidak ditemukan`);
    }
    // Dijalankan sekali setelah data pesanan selesai dimuat.
  }, [isChecking, loadingOrders, orders]);

  // ============= REALTIME + AUTO-REFRESH =============
  // Dashboard admin harus selalu menampilkan data TERKINI tanpa refresh manual:
  // 1) Supabase Realtime — begitu ada INSERT/UPDATE/DELETE di tabel orders,
  //    products, atau app_users, event WebSocket masuk dalam hitungan ms dan
  //    data langsung di-fetch ulang (list pelanggan & pesanan otomatis masuk).
  // 2) Polling cadangan tiap 30 detik — menjaga data tetap segar kalau event
  //    realtime gagal/ketinggalan (mis. koneksi WebSocket putus di HP).
  // 3) Refetch saat tab kembali fokus — admin sering pindah-pindah aplikasi.
  //
  // CATATAN: event realtime hanya terkirim untuk tabel yang sudah ditambahkan
  // ke publication supabase_realtime (lihat supabase-realtime-orders.sql).
  // Jalankan juga versi terbaru SQL itu untuk tabel products & app_users.
  useEffect(() => {
    if (isChecking) return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    // Debounce: bisa saja satu aksi memicu beberapa event sekaligus —
    // cukup satu kali fetch ulang dalam jendela 800ms.
    const refetchSoon = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchOrders();
        fetchRegisteredUsers();
        fetchProducts();
      }, 800);
    };

    const channel = supabase
      .channel('dashboard-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders' },
        (payload) => {
          // 🔔 Notifikasi Chrome "PESANAN MASUK" untuk admin (pendamping web push).
          // Kalau web push gagal/delay, realtime di sini tetap memunculkan
          // notifikasi detail lengkap yang sama. Tag sama → Chrome mengganti
          // notifikasinya, bukan menumpuk dua buah.
          const row = payload.new as unknown as Parameters<typeof buildAdminOrderNotification>[0] | null;
          if (row && row.id !== undefined) {
            const notif = buildAdminOrderNotification(row);
            showLocalNotification(notif.title, notif.body, notif.url, notif.tag);
          }
          refetchSoon();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        refetchSoon
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        refetchSoon
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_users' },
        refetchSoon
      )
      .subscribe();

    // Polling cadangan tiap 30 detik.
    const pollTimer = setInterval(() => {
      fetchOrders();
      fetchRegisteredUsers();
      fetchProducts();
    }, 30_000);

    // Refetch saat tab kembali fokus / terlihat lagi.
    const onFocus = () => refetchSoon();
    window.addEventListener('focus', onFocus);
    const onVisibility = () => {
      if (!document.hidden) refetchSoon();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(pollTimer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      if (debounceTimer) clearTimeout(debounceTimer);
    };
    // fetch* dibuat pakai useCallback tidak praktis di file ini (banyak deps),
    // jadi effect sengaja hanya bergantung pada isChecking — fungsi fetch selalu
    // versi terbaru karena direferensikan lewat closure render saat ini.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChecking]);

  // ============= NOTIFIKASI PESANAN MASUK (CHROME) =============
  // Admin mengaktifkan web push per perangkat (tab Settings): setiap ada
  // pesanan baru, Chrome menampilkan notifikasi detail pesanan lengkap
  // walau dashboard sedang tidak terbuka.
  // Kunci localStorage untuk mengingat pilihan admin di perangkat ini.
  const ADMIN_PUSH_PREF_KEY = 'admin_push_pref';
  const [adminPushEnabled, setAdminPushEnabled] = useState(false);
  // Preferensi admin tersimpan di localStorage: sekali diaktifkan,
  // langganan dipulihkan otomatis (browser kehilangan subscription /
  // baris server dihapus) tanpa perlu dinyalakan ulang manual.
  const [adminPushLoading, setAdminPushLoading] = useState(false);
  const [adminPushSupported, setAdminPushSupported] = useState(true);

  // Cek + pulihkan langganan perangkat ini setelah auth lolos.
  // Preferensi disimpan di localStorage (ADMIN_PUSH_PREF_KEY):
  // - Browser punya subscription tapi server belum tahu sebagai admin
  //   (baris dihapus/timpa) → daftarkan ulang ke server.
  // - Browser kehilangan subscription (clear data, expired) tapi izin
  //   notifikasi masih aktif → re-subscribe otomatis tanpa perlu
  //   admin menekan tombol lagi.
  useEffect(() => {
    if (isChecking) return;
    setAdminPushSupported(isPushSupported());
    if (!isPushSupported()) return;

    (async () => {
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        const sub = await registration?.pushManager.getSubscription();

        if (sub) {
          const res = await fetch(`/api/push/subscribe?endpoint=${encodeURIComponent(sub.endpoint)}`);
          if (res.ok) {
            const data = await res.json();
            if (data.userKey === ADMIN_PUSH_KEY) {
              setAdminPushEnabled(true);
              return;
            }
          }
          if (localStorage.getItem(ADMIN_PUSH_PREF_KEY) === '1') {
            const save = await fetch('/api/push/subscribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userKey: ADMIN_PUSH_KEY, subscription: sub }),
            });
            if (save.ok) setAdminPushEnabled(true);
          }
          return;
        }

        if (
          localStorage.getItem(ADMIN_PUSH_PREF_KEY) === '1' &&
          getNotificationPermission() === 'granted'
        ) {
          const result = await subscribeToPush(ADMIN_PUSH_KEY);
          if (result.ok) {
            setAdminPushEnabled(true);
          } else {
            localStorage.removeItem(ADMIN_PUSH_PREF_KEY);
          }
        }
      } catch {
        // tidak kritis — toggle tetap bisa dipakai manual
      }
    })();
  }, [isChecking]);

  const toggleAdminPush = async () => {
    setAdminPushLoading(true);
    if (adminPushEnabled) {
      const ok = await unsubscribeFromPush(ADMIN_PUSH_KEY);
      localStorage.removeItem(ADMIN_PUSH_PREF_KEY);
      if (ok) {
        setAdminPushEnabled(false);
        showToast('Notifikasi pesanan masuk dimatikan di perangkat ini');
      } else {
        showToast('Gagal mematikan notifikasi — coba lagi');
      }
    } else {
      const result = await subscribeToPush(ADMIN_PUSH_KEY);
      if (result.ok) {
        localStorage.setItem(ADMIN_PUSH_PREF_KEY, '1');
        setAdminPushEnabled(true);
        showToast('Notifikasi pesanan masuk aktif untuk perangkat ini');
      } else {
        showToast(result.error || 'Gagal mengaktifkan notifikasi');
      }
    }
    setAdminPushLoading(false);
  };

  // ============= STATS (Overview) =============
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const allTimeRevenue = orders.reduce((sum, o) => sum + Number(o.total_price || 0), 0);
    const pending = orders.filter((o) => o.status === 'Pending').length;
    const processing = orders.filter((o) => o.status === 'Diproses').length;
    const done = orders.filter((o) => o.status === 'Selesai').length;
    // 🟣 Pesanan QR E-Wallet yang masih nunggu admin verifikasi pembayaran
    const awaitingVerification = orders.filter((o) => o.status === 'Menunggu Konfirmasi' && !o.payment_verified).length;
    const avgOrder = totalOrders > 0 ? Math.round(allTimeRevenue / totalOrders) : 0;

    // 💳 Rincian berdasarkan metode pembayaran (QR E-Wallet = metode QR)
    const codOrders = orders.filter((o) => !(o.payment_method || '').toUpperCase().includes('QR'));
    const qrOrders = orders.filter((o) => (o.payment_method || '').toUpperCase().includes('QR'));
    const codCount = codOrders.length;
    const qrCount = qrOrders.length;
    const codRevenue = codOrders.reduce((sum, o) => sum + Number(o.total_price || 0), 0);
    const qrRevenue = qrOrders.reduce((sum, o) => sum + Number(o.total_price || 0), 0);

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
    // 💰 Total Pendapatan mengikuti jendela yang SAMA dengan grafik di atas:
    // hari ini + 6 hari sebelumnya (rolling), jadi "reset" sendiri tiap hari.
    // Pesanan yang lebih dari 7 hari tidak ikut dihitung (all-time tetap ada
    // di allTimeRevenue kalau sewaktu-waktu dibutuhkan).
    const weekKeys = new Set(last7Days.map((d) => d.toDateString()));
    const totalRevenue = orders
      .filter((o) => weekKeys.has(new Date(o.created_at).toDateString()))
      .reduce((sum, o) => sum + Number(o.total_price || 0), 0);
    const maxRevenue = Math.max(...revenueByDay.map((r) => r.total), 1);

    // 📊 Top products by order count — hanya produk yang MASIH ADA di menu.
    // Produk yang sudah dihapus admin tidak ikut dihitung, meskipun datanya masih tersimpan di pesanan lama.
    const activeProductNames = new Set(products.map((p) => p.name));
    const productCount: Record<string, { name: string; count: number; revenue: number }> = {};
    orders.forEach((o: any) => {
      if (!o.products || !Array.isArray(o.products)) return;
      o.products.forEach((item: any) => {
        const key = item.name;
        if (!key || !activeProductNames.has(key)) return; // skip produk yang sudah dihapus
        if (!productCount[key]) productCount[key] = { name: key, count: 0, revenue: 0 };
        productCount[key].count += item.quantity || 1;
        productCount[key].revenue += (item.price || 0) * (item.quantity || 1);
      });
    });
    const topProducts = Object.values(productCount).sort((a, b) => b.count - a.count).slice(0, 5);

    // 📦 Low stock products
    const lowStockProducts = products.filter((p) => (p.stock ?? 999) > 0 && (p.stock ?? 999) <= 5);
    // 🚫 Out of stock products
    const outOfStockProducts = products.filter((p) => (p.stock ?? 999) === 0);

    return { totalOrders, totalRevenue, pending, processing, done, awaitingVerification, avgOrder, revenueByDay, maxRevenue, codCount, qrCount, codRevenue, qrRevenue, topProducts, lowStockProducts, outOfStockProducts };
  }, [orders, products]);

  // ============= CUSTOMERS (derived from orders) =============
  const customers = useMemo(() => {
    const map = new Map<string, {
      name: string; email: string; phone: string; address: string;
      totalOrders: number; totalSpent: number; lastOrder: string | null; registered: boolean;
    }>();

    // 1) Mulai dari akun yang BENAR-BENAR terdaftar (sumber utama data pelanggan asli)
    registeredUsers.forEach((u: any) => {
      const key = (u.phone && u.phone !== '-') ? u.phone : u.email;
      if (!key) return;
      map.set(key, {
        name: u.name || '-',
        email: u.email || '-',
        phone: u.phone || '-',
        address: u.address || '-',
        totalOrders: 0,
        totalSpent: 0,
        lastOrder: null,
        registered: true,
      });
    });

    // 2) Gabungkan dengan histori pesanan (dicocokkan lewat nomor telepon).
    // Kalau nomornya belum pernah terdaftar (mis. tamu/checkout manual),
    // tetap dimasukkan sebagai entri terpisah supaya datanya tidak hilang.
    orders.forEach((o) => {
      const key = (o.phone && o.phone !== '-') ? o.phone : o.buyer_name;
      const existing = map.get(key);
      if (existing) {
        existing.totalOrders += 1;
        existing.totalSpent += Number(o.total_price || 0);
        if (!existing.lastOrder || new Date(o.created_at) > new Date(existing.lastOrder)) existing.lastOrder = o.created_at;
        if (!existing.address || existing.address === '-') existing.address = o.address;
      } else {
        map.set(key, {
          name: o.buyer_name,
          email: '-',
          phone: o.phone,
          address: o.address,
          totalOrders: 1,
          totalSpent: Number(o.total_price || 0),
          lastOrder: o.created_at,
          registered: false,
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [orders, registeredUsers]);

  // Riwayat pesanan milik satu pelanggan tertentu (dipakai di modal detail pelanggan)
  const getCustomerOrders = (phone: string) => {
    if (!phone || phone === '-') return [];
    return orders
      .filter((o) => o.phone === phone)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  };

  const [viewingCustomer, setViewingCustomer] = useState<{ name: string; email: string; phone: string; address: string; totalOrders: number; totalSpent: number; lastOrder: string | null; registered: boolean } | null>(null);

  const statusBadgeClass = (status: string) => {
    if (status === 'Selesai') return 'bg-emerald-50 text-emerald-600 border border-emerald-100';
    if (status === 'Diproses') return 'bg-blue-50 text-blue-600 border border-blue-100';
    if (status === 'Menunggu Konfirmasi') return 'bg-violet-50 text-violet-600 border border-violet-100';
    return 'bg-amber-50 text-amber-600 border border-amber-100';
  };

  // 💳 Badge pembayaran — label "QR E-Wallet" untuk metode QR
  const paymentBadgeClass = (method: string) => {
    if ((method || '').toUpperCase().includes('QR')) return 'bg-violet-50 text-violet-600 border border-violet-100';
    return 'bg-sky-50 text-sky-600 border border-sky-100';
  };

  const paymentLabel = (method: string) => ((method || '').toUpperCase().includes('QR') ? 'QR E-Wallet' : 'COD');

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

  // ============= PENCARIAN GLOBAL (produk + pesanan + pelanggan) =============
  const [globalSearch, setGlobalSearch] = useState('');
  const [showGlobalResults, setShowGlobalResults] = useState(false);

  const globalSearchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return { products: [], orders: [], customers: [] };
    return {
      products: products.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 4),
      orders: orders.filter((o) => o.buyer_name?.toLowerCase().includes(q) || String(o.id).includes(q)).slice(0, 4),
      customers: customers.filter((c) => c.name?.toLowerCase().includes(q) || c.phone?.toLowerCase().includes(q)).slice(0, 4),
    };
  }, [globalSearch, products, orders, customers]);

  // ============= NOTIFIKASI PESANAN BARU =============
  const [showNotifications, setShowNotifications] = useState(false);
  // Lonceng tidak hanya untuk COD ("Pending") — pembayaran QR E-Wallet
  // berstatus "Menunggu Konfirmasi" juga WAJIB muncul, justru di titik itu
  // admin perlu bertindak (verifikasi pembayaran QR).
  const pendingOrdersList = useMemo(
    () => orders.filter((o) => o.status === 'Pending' || o.status === 'Menunggu Konfirmasi').slice(0, 8),
    [orders]
  );
  // 🔵 Pesanan yang MASIH berstatus "Diproses" — dikelompokkan terpisah dari
  // pesanan pending supaya admin punya pengingat bahwa masih ada pesanan
  // yang belum diselesaikan (tidak boleh terlupakan sampai "Selesai").
  const processingOrdersList = useMemo(
    () => orders.filter((o) => o.status === 'Diproses').slice(0, 8),
    [orders]
  );

  // ⏱️ Jumlah pesanan yang sudah menggantung di status "Diproses" lebih dari
  // STUCK_PROCESSING_MINUTES menit (isi dari syncProcessingTracker).
  const stuckCount = Object.keys(stuckProcessingMap).length;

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
      <aside className={`fixed lg:sticky top-0 h-screen w-72 bg-slate-950 text-white flex flex-col z-40 transition-transform duration-300 border-r border-white/5 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="absolute top-0 left-0 right-0 h-40 bg-gradient-to-b from-orange-600/10 to-transparent pointer-events-none"></div>

        <div className="relative px-6 py-6 border-b border-white/10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center font-black shadow-lg shadow-orange-500/30 ring-1 ring-white/10">RP</div>
          <div>
            <p className="font-black text-sm leading-none">RisolPro</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Admin Panel</p>
          </div>
        </div>

        <nav className="relative flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            // Badge per item
            const badge = (() => {
              if (item.id === 'products') return products.length > 0 ? products.length : null;
              if (item.id === 'orders') return stats.pending > 0 ? stats.pending : null;
              if (item.id === 'customers') return customers.length > 0 ? customers.length : null;
              if (item.id === 'settings') return (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 4.6a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
                </svg>
              );
              return null;
            })();
            return (
            <button
              key={item.id}
              onClick={() => { setActiveTab(item.id); setIsSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold transition-all duration-200 cursor-pointer ${activeTab === item.id ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-lg shadow-orange-500/25' : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'}`}
            >
              {item.icon}
              {item.label}
              {badge && (
                <span className={`ml-auto text-[10px] font-black px-1.5 py-0.5 rounded-full ${activeTab === item.id ? 'bg-white/20' : item.id === 'settings' ? 'bg-orange-500/20 text-orange-300' : 'bg-amber-500 text-slate-900'}`}>
                  {badge}
                </span>
              )}
            </button>
          );})}

        </nav>

        {/* Kartu profil admin — memperjelas siapa yang sedang login */}
        <div className="relative px-4 pb-4">
          <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center font-black text-xs shrink-0 ring-1 ring-white/10">
              {adminSession?.name ? adminSession.name.charAt(0) : 'A'}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black text-white truncate">{adminSession?.name || 'Admin'}</p>
              <p className="text-[10px] text-slate-400 font-medium truncate">{adminSession?.email}</p>
            </div>
          </div>
        </div>

        <div className="relative p-4 pt-0 space-y-1.5 border-t border-white/10 pt-4">
          <Link href="/" className="flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold text-slate-400 hover:bg-white/[0.06] hover:text-white transition-all duration-200">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5">
              <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" /><path d="M9 22V12h6v10" />
            </svg>
            Lihat Toko
          </Link>
          <button
            onClick={() => setShowLogoutConfirm(true)}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-bold text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-all duration-200 cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5">
              <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><path d="M16 17l5-5-5-5M21 12H9" />
            </svg>
            <span className="flex flex-col items-start leading-tight">
              <span>Keluar</span>
              <span className="text-[9px] font-medium text-red-400/60 normal-case">Akhiri sesi admin ini</span>
            </span>
          </button>
        </div>
      </aside>

      {/* 🖥️ KONTEN UTAMA */}
      <div className="flex-1 min-w-0">
        <div className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3 shrink-0">
            <button onClick={() => setIsSidebarOpen(true)} className="lg:hidden w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className="w-4.5 h-4.5 text-slate-700"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
            </button>
            <div className="hidden md:block">
              <h2 className="font-black text-slate-900 text-sm md:text-base">{navItems.find((n) => n.id === activeTab)?.label}</h2>
              <p className="text-[11px] text-slate-400 font-medium">{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </div>
          </div>

          {/* 🔍 Pencarian Global — cari produk, pesanan, atau pelanggan sekaligus */}
          <div className="relative flex-1 max-w-md">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
              <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
            </svg>
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => { setGlobalSearch(e.target.value); setShowGlobalResults(true); }}
              onFocus={() => setShowGlobalResults(true)}
              placeholder="Cari produk, pesanan, atau pelanggan..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white transition"
            />
            {showGlobalResults && globalSearch.trim() && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShowGlobalResults(false)}></div>
                <div className="absolute left-0 top-full mt-2 w-full bg-white rounded-2xl shadow-xl border border-slate-100 z-40 overflow-hidden max-h-96 overflow-y-auto">
                  {globalSearchResults.products.length === 0 && globalSearchResults.orders.length === 0 && globalSearchResults.customers.length === 0 ? (
                    <p className="text-center text-xs text-slate-400 font-medium py-8">Tidak ada hasil untuk "{globalSearch}"</p>
                  ) : (
                    <>
                      {globalSearchResults.products.length > 0 && (
                        <div className="p-2">
                          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 px-3 py-1.5">Produk</p>
                          {globalSearchResults.products.map((p) => (
                            <button key={p.id} onClick={() => { setActiveTab('products'); setProductSearch(p.name); setShowGlobalResults(false); setGlobalSearch(''); }} className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-50 transition text-left cursor-pointer">
                              <span className="w-7 h-7 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M20 7L12 3 4 7m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
                              </span>
                              <span className="text-xs font-bold text-slate-700 truncate">{p.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {globalSearchResults.orders.length > 0 && (
                        <div className="p-2 border-t border-slate-50">
                          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 px-3 py-1.5">Pesanan</p>
                          {globalSearchResults.orders.map((o) => (
                            <button key={o.id} onClick={() => { setViewingOrder(o); setShowGlobalResults(false); setGlobalSearch(''); }} className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-50 transition text-left cursor-pointer">
                              <span className="w-7 h-7 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M4 19V5a2 2 0 012-2h9l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2z" /><path d="M14 3v5h5M8 13h8M8 17h5" /></svg>
                              </span>
                              <span className="text-xs font-bold text-slate-700 truncate">#{o.id} — {o.buyer_name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {globalSearchResults.customers.length > 0 && (
                        <div className="p-2 border-t border-slate-50">
                          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 px-3 py-1.5">Pelanggan</p>
                          {globalSearchResults.customers.map((c, i) => (
                            <button key={i} onClick={() => { setActiveTab('customers'); setShowGlobalResults(false); setGlobalSearch(''); }} className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-50 transition text-left cursor-pointer">
                              <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2" /><circle cx="10" cy="7" r="4" /></svg>
                              </span>
                              <span className="text-xs font-bold text-slate-700 truncate">{c.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}  
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* 🔔 Notifikasi pesanan: MENUNGGU (oranye) & SEDANG DIPROSES (biru) */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications((v) => !v)}
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition cursor-pointer"
                title={
                  pendingOrdersList.length + processingOrdersList.length > 0
                    ? `${pendingOrdersList.length} pesanan menunggu diproses • ${processingOrdersList.length} pesanan sedang diproses`
                    : 'Tidak ada pesanan yang perlu diproses'
                }
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4.5 h-4.5 text-slate-600">
                  <path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" />
                </svg>
                {/* 🟠 Badge oranye — pesanan masih MENUNGGU (Pending / Menunggu Konfirmasi) */}
              </button>
              {pendingOrdersList.length > 0 && (
                <button
                  onClick={() => { setActiveTab('orders'); setStatusFilter('Semua'); setShowNotifications(false); }}
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-orange-500 text-white text-[9px] font-black rounded-full flex items-center justify-center ring-2 ring-white cursor-pointer hover:bg-orange-600 transition"
                  title={`${pendingOrdersList.length} pesanan menunggu diproses — klik untuk melihat`}
                >
                  {pendingOrdersList.length}
                </button>
              )}
                {/* 🔵 Badge biru — pesanan masih DIPROSES */}
              {processingOrdersList.length > 0 && (
                <button
                  onClick={() => { setActiveTab('orders'); setStatusFilter('Diproses'); setShowNotifications(false); }}
                  className="absolute -bottom-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-blue-500 text-white text-[9px] font-black rounded-full flex items-center justify-center ring-2 ring-white cursor-pointer hover:bg-blue-600 transition"
                  title={`${processingOrdersList.length} pesanan sedang diproses — klik untuk melihat`}
                >
                  {processingOrdersList.length}
                </button>
              )}
              </div>
              {showNotifications && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setShowNotifications(false)}></div>
                  <div className="absolute right-6 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-xl border border-slate-100 z-40 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-black text-slate-900">Notifikasi Pesanan</p>
                        <p className="text-[10px] text-slate-400 font-medium mt-0.5">Pesanan yang belum selesai ditangani</p>
                      </div>
                      {pendingOrdersList.length + processingOrdersList.length > 0 && (
                        <span className="text-[10px] font-black bg-slate-900 text-white px-2 py-1 rounded-full shrink-0">{pendingOrdersList.length + processingOrdersList.length}</span>
                      )}
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                      {/* 🟠 Grup 1 — MENUNGGU DIPROSES (oranye) */}
                      <div className="px-4 py-2.5 bg-orange-50 border-b border-orange-100 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-orange-600">
                          <span className="w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center shrink-0">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>
                          </span>
                          Menunggu Diproses
                        </span>
                        <span className="text-[10px] font-black bg-orange-500 text-white px-2 py-0.5 rounded-full shrink-0">{pendingOrdersList.length}</span>
                      </div>
                      {pendingOrdersList.length === 0 ? (
                        <p className="text-center text-xs text-slate-400 font-medium py-6">Tidak ada pesanan menunggu diproses</p>
                      ) : (
                        pendingOrdersList.map((o) => (
                          <button key={o.id} onClick={() => { setViewingOrder(o); setShowNotifications(false); }} className="w-full flex items-center justify-between gap-2 px-4 py-3 hover:bg-orange-50/70 transition text-left cursor-pointer border-b border-slate-50 last:border-0">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800 truncate">#{o.id} — {o.buyer_name}</p>
                              <p className="text-[10px] text-slate-400 font-medium">Rp {Number(o.total_price).toLocaleString('id-ID')}</p>
                            </div>
                            <span className={`text-[9px] font-black px-2 py-1 rounded-full shrink-0 ${o.status === 'Menunggu Konfirmasi' ? 'bg-orange-100 text-orange-700' : 'bg-orange-50 text-orange-600'}`}>{o.status}</span>
                          </button>
                        ))
                      )}
                      {pendingOrdersList.length > 0 && (
                        <button onClick={() => { setActiveTab('orders'); setStatusFilter('Semua'); setShowNotifications(false); }} className="w-full text-center text-[10px] font-black text-orange-600 hover:bg-orange-50 py-2.5 transition cursor-pointer border-b border-slate-100">
                          Lihat Semua Pesanan Menunggu
                        </button>
                      )}

                      {/* 🔵 Grup 2 — SEDANG DIPROSES (biru) */}
                      <div className="px-4 py-2.5 bg-blue-50 border-b border-blue-100 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-blue-600">
                          <span className="w-5 h-5 rounded-full bg-blue-500 text-white flex items-center justify-center shrink-0">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><circle cx="12" cy="12" r="10" /><polyline points="12 12 15 12" /><path d="M12 12l2.2 2.2" /></svg>
                          </span>
                          Sedang Diproses
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {stuckCount > 0 && (
                            <span className="text-[10px] font-black bg-red-500 text-white px-2 py-0.5 rounded-full" title={`${stuckCount} pesanan menggantung di status Diproses lebih dari ${STUCK_PROCESSING_MINUTES} menit`}>
                              {stuckCount} terlambat
                            </span>
                          )}
                          <span className="text-[10px] font-black bg-blue-500 text-white px-2 py-0.5 rounded-full shrink-0">{processingOrdersList.length}</span>
                        </span>
                      </div>
                      {processingOrdersList.length === 0 ? (
                        <p className="text-center text-xs text-slate-400 font-medium py-6">Tidak ada pesanan sedang diproses</p>
                      ) : (
                        processingOrdersList.map((o) => (
                          <button key={o.id} onClick={() => { setViewingOrder(o); setShowNotifications(false); }} className="w-full flex items-center justify-between gap-2 px-4 py-3 hover:bg-blue-50/70 transition text-left cursor-pointer border-b border-slate-50 last:border-0">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800 truncate">#{o.id} — {o.buyer_name}</p>
                              <p className="text-[10px] text-slate-400 font-medium">Rp {Number(o.total_price).toLocaleString('id-ID')}</p>
                            </div>
                            <span className="flex items-center gap-1.5 shrink-0">
                              {stuckProcessingMap[String(o.id)] != null && (
                                <span className="text-[9px] font-black px-2 py-1 rounded-full bg-red-50 text-red-600 border border-red-100" title={`Sudah menggantung di status Diproses selama ${stuckProcessingMap[String(o.id)]} menit`}>
                                  {stuckProcessingMap[String(o.id)]} mnt
                                </span>
                              )}
                              <span className="text-[9px] font-black px-2 py-1 rounded-full shrink-0 bg-blue-50 text-blue-600">{o.status}</span>
                            </span>
                          </button>
                        ))
                      )}
                      {processingOrdersList.length > 0 && (
                        <button onClick={() => { setActiveTab('orders'); setStatusFilter('Diproses'); setShowNotifications(false); }} className="w-full text-center text-[10px] font-black text-blue-600 hover:bg-blue-50 py-2.5 transition cursor-pointer">
                          Lihat Semua Pesanan Diproses
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            {/* Tombol logout eksplisit — selalu terlihat, tidak perlu buka dropdown */}
            <button
              onClick={() => setShowLogoutConfirm(true)}
              className="hidden md:flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black text-red-500 hover:bg-red-50 transition cursor-pointer"
              title="Keluar dari dashboard"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><path d="M16 17l5-5-5-5M21 12H9" />
              </svg>
              Logout
            </button>

          {/* Dropdown Profil — berisi info akun + akses cepat keluar */}
          <div className="relative">
            <button
              onClick={() => setShowProfileMenu((v) => !v)}
              className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-2xl hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-500 text-white flex items-center justify-center font-black text-xs shadow-sm shadow-orange-500/20">
                {adminSession?.name ? adminSession.name.charAt(0) : 'A'}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-black text-slate-900 leading-none">{adminSession?.name || 'Admin'}</p>
                <p className="text-[10px] text-slate-400 font-medium mt-0.5">Administrator</p>
              </div>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${showProfileMenu ? 'rotate-180' : ''}`}>
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {showProfileMenu && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShowProfileMenu(false)}></div>
                <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-100 z-40 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 bg-gradient-to-br from-slate-50 to-white">
                    <p className="text-xs font-black text-slate-900">{adminSession?.name || 'Admin'}</p>
                    <p className="text-[11px] text-slate-400 font-medium mt-0.5 truncate">{adminSession?.email}</p>
                    <span className="inline-block mt-2 text-[9px] font-black uppercase tracking-widest text-orange-600 bg-orange-50 px-2 py-1 rounded-full">Administrator Toko</span>
                  </div>
                  <div className="p-2">
                    <button
                      onClick={() => { setActiveTab('settings'); setShowProfileMenu(false); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 4.6a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
                      </svg>
                      Pengaturan Akun
                    </button>
                    <button
                      onClick={() => { setShowProfileMenu(false); setShowLogoutConfirm(true); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 transition cursor-pointer"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><path d="M16 17l5-5-5-5M21 12H9" />
                      </svg>
                      Keluar dari Akun
                    </button>
                  </div>
                </div>
              </>
            )}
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
                  <p className="text-orange-100 text-xs md:text-sm font-medium max-w-lg">Berikut ringkasan performa toko RisolPro per-hari ini. Pantau pesanan, produk, dan pelanggan secara real-time.</p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                  <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M20 7L12 3 4 7m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                  </div>
                  <p className="text-2xl font-black text-slate-900">{products.length}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Produk Aktif</p>
                </div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M4 19V5a2 2 0 012-2h9l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2z" /><path d="M14 3v5h5" />
                    </svg>
                  </div>
                  <p className="text-2xl font-black text-slate-900">{stats.totalOrders}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Total Pesanan</p>
                </div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
                    </svg>
                  </div>
                  <p className="text-xl font-black text-slate-900">Rp {stats.totalRevenue.toLocaleString('id-ID')}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Total Pendapatan (7 Hari)</p>
                </div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" />
                    </svg>
                  </div>
                  <p className="text-2xl font-black text-slate-900">{stats.pending}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Menunggu Diproses</p>
                </div>
                {/* 🔵 Sedang Diproses — kartu biru, sama dengan warna badge notifikasi */}
                {/* col-span-2 di layar kecil: kartu ke-5 nggak jadi yatim di baris baru, lebar penuh dulu */}
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 col-span-2 lg:col-span-1">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <circle cx="12" cy="12" r="10" /><polyline points="12 12 15 12" /><path d="M12 12l2.2 2.2" />
                    </svg>
                  </div>
                  <p className="text-2xl font-black text-slate-900">{stats.processing}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Sedang Diproses</p>
                  {stuckCount > 0 && (
                    <p className="text-[10px] font-black text-red-500 mt-1.5">{stuckCount} menggantung &gt; {STUCK_PROCESSING_MINUTES} mnt</p>
                  )}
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
                      <div className="flex justify-between text-xs font-bold mb-1.5"><span className="text-orange-600">Pending</span><span className="text-slate-900">{stats.pending}</span></div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-orange-500 rounded-full" style={{ width: `${stats.totalOrders ? (stats.pending / stats.totalOrders) * 100 : 0}%` }}></div></div>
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

              {/* 💳 Rincian Metode Pembayaran */}
              <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-100 shadow-sm">
                <h4 className="font-black text-slate-900 text-sm mb-6">Rincian Metode Pembayaran</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-center gap-4 p-4 rounded-2xl bg-sky-50 border border-sky-100">
                    <span className="w-11 h-11 rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/>
                      </svg>
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-sky-700">COD (Bayar di Tempat)</p>
                      <p className="text-lg font-black text-slate-900">{stats.codCount} <span className="text-xs font-bold text-slate-400">pesanan</span></p>
                      <p className="text-[11px] font-bold text-sky-600">Rp {stats.codRevenue.toLocaleString('id-ID')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 p-4 rounded-2xl bg-violet-50 border border-violet-100">
                    <span className="w-11 h-11 rounded-2xl bg-violet-100 text-violet-600 flex items-center justify-center shrink-0">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z"/>
                      </svg>
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-violet-700">QR E-Wallet</p>
                      <p className="text-lg font-black text-slate-900">{stats.qrCount} <span className="text-xs font-bold text-slate-400">pesanan</span></p>
                      <p className="text-[11px] font-bold text-violet-600">Rp {stats.qrRevenue.toLocaleString('id-ID')}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 🏆 Top Products */}
              {stats.topProducts.length > 0 && (
              <div className="bg-white rounded-3xl p-6 md:p-8 border border-slate-100 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h4 className="font-black text-slate-900 text-sm">Produk Terlaris</h4>
                    <p className="text-[11px] text-slate-400 font-medium">Berdasarkan jumlah pesanan</p>
                  </div>
                  <div className="w-10 h-10 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                      <path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 01-10 0V4z" /><path d="M17 5h3a1 1 0 011 1c0 2.5-2 4-4 4M7 5H4a1 1 0 00-1 1c0 2.5 2 4 4 4" />
                    </svg>
                  </div>
                </div>
                <div className="space-y-3">
                  {stats.topProducts.map((p, i) => (
                    <div key={i} className="flex items-center gap-4 p-3 rounded-2xl bg-slate-50/80 hover:bg-slate-50 transition">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${i === 0 ? 'bg-orange-500 text-white' : i === 1 ? 'bg-slate-400 text-white' : i === 2 ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-500'}`}>{i + 1}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">{p.name}</p>
                        <p className="text-[10px] text-slate-400 font-medium">{p.count}x dipesan</p>
                      </div>
                      <p className="text-xs font-black text-orange-600 whitespace-nowrap">Rp {p.revenue.toLocaleString('id-ID')}</p>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {/* 🚫 Out of Stock Alert */}
              {stats.outOfStockProducts.length > 0 && (
              <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-6 md:p-8 border border-slate-700 shadow-sm text-white">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-10 h-10 rounded-2xl bg-red-500 text-white flex items-center justify-center shadow-lg shadow-red-500/40">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                  </div>
                  <div>
                    <h4 className="font-black text-white text-sm">Produk Habis!</h4>
                    <p className="text-[11px] text-slate-300 font-medium">{stats.outOfStockProducts.length} produk sudah ludes dan tidak bisa dipesan</p>
                  </div>
                </div>
                <div className="space-y-2">
                  {stats.outOfStockProducts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between p-3 rounded-2xl bg-white/5 border border-white/10">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-red-500/20 text-red-400 flex items-center justify-center text-xs font-black">0</div>
                        <div>
                          <p className="text-xs font-bold text-white">{p.name}</p>
                          <p className="text-[10px] text-slate-400 font-medium">Rp {Number(p.price).toLocaleString('id-ID')}</p>
                        </div>
                      </div>
                      <button onClick={() => { setActiveTab('products'); }} className="text-[10px] font-black text-orange-400 bg-orange-500/10 hover:bg-orange-500/20 px-3 py-1.5 rounded-lg transition cursor-pointer">Isi Ulang &rarr;</button>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {/* 📦 Low Stock Alert */}
              {stats.lowStockProducts.length > 0 && (
              <div className="bg-gradient-to-br from-red-50 to-amber-50 rounded-3xl p-6 md:p-8 border border-red-100 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-2xl bg-red-500 text-white flex items-center justify-center shadow-md shadow-red-500/30">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
                  </div>
                  <div>
                    <h4 className="font-black text-red-700 text-sm">Stok Hampir Habis!</h4>
                    <p className="text-[11px] text-red-500 font-medium">{stats.lowStockProducts.length} produk perlu segera diisi ulang</p>
                  </div>
                </div>
                <div className="space-y-2">
                  {stats.lowStockProducts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between p-3 rounded-2xl bg-white/80 border border-red-100">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-red-100 text-red-600 flex items-center justify-center">
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800">{p.name}</p>
                          <p className="text-[10px] text-slate-400 font-medium">Rp {Number(p.price).toLocaleString('id-ID')}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={`text-sm font-black ${(p.stock ?? 999) === 0 ? 'text-red-600' : 'text-amber-600'}`}>{p.stock ?? 0}</p>
                        <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">stok tersisa</p>
                      </div>
                    </div>
                  ))}
                </div>
                <button onClick={() => setActiveTab('products')} className="w-full mt-4 text-xs font-black text-red-600 bg-white hover:bg-red-50 py-3 rounded-2xl transition cursor-pointer border border-red-100">Kelola Stok Produk &rarr;</button>
              </div>
              )}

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
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredProducts.map((p) => {
                    const stock = p.stock ?? 999;
                    const isEditingStock = editingStockId === p.id;
                    const isEditingPrice = editingPriceId === p.id;
                    const isEditingName = editingNameId === p.id;
                    const isEditingDesc = editingDescId === p.id;
                    const isOutOfStock = stock === 0;
                    const stockLabel = isOutOfStock ? 'Stok Habis' : stock === 999 ? 'Tanpa Stok' : String(stock);
                    const stockColor = isOutOfStock
                      ? 'bg-red-50 text-red-600 border-red-100'
                      : stock <= 5
                      ? 'bg-amber-50 text-amber-600 border-amber-100'
                      : 'bg-orange-50 text-orange-600 border-orange-100';

                    return (
                    <div key={p.id} className={`group bg-white rounded-[1.25rem] border border-slate-100 overflow-hidden transition-all duration-300 hover:shadow-xl hover:shadow-slate-200/50 hover:-translate-y-1 ${p.is_active === false ? 'opacity-55' : ''}`}>
                      {/* Image Section */}
                      <div className="relative h-44 bg-gradient-to-br from-slate-50 to-slate-100 overflow-hidden">
                        {p.image ? (
                          <img src={p.image} alt={p.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 ease-out" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-200">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round" className="w-12 h-12"><path d="M20 7L12 3 4 7m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
                          </div>
                        )}
                        {/* Soft gradient bottom */}
                        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/50 via-black/10 to-transparent"></div>
                        {/* Overlay stok habis */}
                        {isOutOfStock && (
                          <div className="absolute inset-0 bg-red-950/50 backdrop-blur-[2px] flex items-center justify-center">
                            <span className="bg-red-600 text-white text-[10px] font-black px-3 py-1.5 rounded-full tracking-wide uppercase shadow-lg">Stok Habis</span>
                          </div>
                        )}
                        {/* Tombol aksi kartu — ganti gambar & hapus produk (muncul saat hover, selalu tampil di mobile) */}
                        <div className="absolute top-3 right-3 z-10 flex items-center gap-2 opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 max-lg:opacity-100 max-lg:translate-y-0 transition-all duration-200">
                          <button
                            onClick={() => openImageModal(p)}
                            title="Ganti gambar produk"
                            className="w-9 h-9 rounded-xl bg-white/90 backdrop-blur text-slate-600 hover:text-orange-600 hover:bg-white flex items-center justify-center shadow-lg cursor-pointer"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                              <path d="M14.5 4h-5L7 7H4a2 2 0 00-2 2v9a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2h-3l-2.5-3z" /><circle cx="12" cy="13" r="3" />
                            </svg>
                          </button>
                          <button
                            onClick={() => setDeleteTarget(p)}
                            title="Hapus produk"
                            className="w-9 h-9 rounded-xl bg-white/90 backdrop-blur text-slate-600 hover:text-red-600 hover:bg-white flex items-center justify-center shadow-lg cursor-pointer"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                              <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14zM10 11v6M14 11v6" />
                            </svg>
                          </button>
                        </div>

                      </div>

                      {/* Content Section */}                        <div className="p-5">
                          {/* Name — klik untuk edit inline */}
                          {isEditingName ? (
                            <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200 mb-1.5">
                              <input
                                type="text"
                                value={editingNameValue}
                                onChange={(e) => setEditingNameValue(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') saveQuickName(p); if (e.key === 'Escape') setEditingNameId(null); }}
                                autoFocus
                                className="flex-1 min-w-0 px-2 py-1 text-xs font-extrabold text-slate-900 rounded-lg border-0 bg-white focus:outline-none focus:ring-2 focus:ring-orange-400 shadow-sm"
                              />
                              <button onClick={() => saveQuickName(p)} className="w-7 h-7 rounded-lg bg-orange-500 text-white flex items-center justify-center cursor-pointer hover:bg-orange-600 transition shadow-sm shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polyline points="20 6 9 17 4 12" /></svg>
                              </button>
                              <button onClick={() => setEditingNameId(null)} className="w-7 h-7 rounded-lg bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer hover:bg-slate-300 transition shrink-0">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                              </button>
                            </div>
                          ) : (
                            <h4
                              onClick={() => { setEditingNameId(p.id); setEditingNameValue(p.name); }}
                              className="cursor-pointer group/name w-fit max-w-full font-extrabold text-slate-900 text-[15px] leading-snug mb-1.5 hover:text-orange-600 transition inline-flex items-center gap-1.5"
                              title="Klik untuk edit nama menu"
                            >
                              <span className="truncate">{p.name}</span>
                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3 text-slate-300 group-hover/name:text-orange-500 transition shrink-0"><path d="M17 3a2.85 2.83 0 114 4L7.5 20.5 2 22l1.5-5.5L17 3z" /></svg>
                            </h4>
                          )}
                          {/* Description — klik untuk edit inline */}
                          {isEditingDesc ? (
                            <div className="mb-4 space-y-1.5">
                              <textarea
                                rows={3}
                                value={editingDescValue}
                                onChange={(e) => setEditingDescValue(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Escape') setEditingDescId(null); }}
                                autoFocus
                                placeholder="Deskripsikan cita rasa produk ini..."
                                className="w-full px-2.5 py-2 text-[11px] font-medium text-slate-600 leading-relaxed rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-orange-400 resize-none"
                              />
                              <div className="flex items-center justify-end gap-1.5">
                                <button onClick={() => saveQuickDesc(p)} className="px-2.5 py-1 rounded-lg bg-orange-500 text-white text-[10px] font-black cursor-pointer hover:bg-orange-600 transition shadow-sm">Simpan</button>
                                <button onClick={() => setEditingDescId(null)} className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-500 text-[10px] font-black cursor-pointer hover:bg-slate-300 transition">Batal</button>
                              </div>
                            </div>
                          ) : (
                            <p
                              onClick={() => { setEditingDescId(p.id); setEditingDescValue(p.description || ''); }}
                              className="cursor-pointer group/desc text-[11px] text-slate-400 font-medium leading-relaxed line-clamp-2 mb-4 min-h-[30px] hover:text-slate-600 transition"
                              title="Klik untuk edit deskripsi menu"
                            >
                              {p.description || 'Belum ada deskripsi — klik untuk menambahkan'}
                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="inline w-3 h-3 ml-1 text-slate-300 group-hover/desc:text-orange-500 transition"><path d="M17 3a2.85 2.83 0 114 4L7.5 20.5 2 22l1.5-5.5L17 3z" /></svg>
                            </p>
                          )}

                          <div className="flex items-end justify-between gap-3">
                            <div>
                              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-300 mb-0.5">Harga</p>
                              {isEditingPrice ? (
                                <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200">
                                  <span className="pl-1.5 text-[10px] font-black text-slate-400 select-none">Rp</span>
                                  <input
                                    type="number"
                                    value={editingPriceValue}
                                    onChange={(e) => setEditingPriceValue(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') saveQuickPrice(p); if (e.key === 'Escape') setEditingPriceId(null); }}
                                    autoFocus
                                    min="0"
                                    className="w-20 px-1 py-1 text-xs font-black text-right rounded-lg border-0 bg-white focus:outline-none focus:ring-2 focus:ring-orange-400 shadow-sm"
                                  />
                                  <button onClick={() => saveQuickPrice(p)} className="w-7 h-7 rounded-lg bg-orange-500 text-white flex items-center justify-center cursor-pointer hover:bg-orange-600 transition shadow-sm">
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polyline points="20 6 9 17 4 12"/></svg>
                                  </button>
                                  <button onClick={() => setEditingPriceId(null)} className="w-7 h-7 rounded-lg bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer hover:bg-slate-300 transition">
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => { setEditingPriceId(p.id); setEditingPriceValue(String(p.price)); }}
                                  className="cursor-pointer group/price inline-flex items-center gap-1.5 -ml-1.5 pr-2 py-1 -my-1 rounded-xl hover:bg-orange-50 transition-colors"
                                  title="Klik untuk edit harga"
                                >
                                  <p className="font-black text-orange-500 text-lg leading-none group-hover/price:text-orange-600 transition">Rp {Number(p.price).toLocaleString('id-ID')}</p>
                                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3 text-slate-300 group-hover/price:text-orange-500 transition shrink-0"><path d="M17 3a2.85 2.83 0 114 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
                                </button>
                              )}
                            </div>

                            {/* Stok */}
                            <div className="text-right">
                              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-300 mb-0.5">Stok</p>
                              {isEditingStock ? (
                                <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200">
                                  <input
                                    type="number"
                                    value={editingStockValue}
                                    onChange={(e) => setEditingStockValue(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') saveQuickStock(p); if (e.key === 'Escape') setEditingStockId(null); }}
                                    autoFocus
                                    min="0"
                                    className="w-14 px-1.5 py-1 text-xs font-black text-center rounded-lg border-0 bg-white focus:outline-none focus:ring-2 focus:ring-orange-400 shadow-sm"
                                  />
                                  <button onClick={() => saveQuickStock(p)} className="w-7 h-7 rounded-lg bg-orange-500 text-white flex items-center justify-center cursor-pointer hover:bg-orange-600 transition shadow-sm">
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><polyline points="20 6 9 17 4 12"/></svg>
                                  </button>
                                  <button onClick={() => setEditingStockId(null)} className="w-7 h-7 rounded-lg bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer hover:bg-slate-300 transition">
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => { setEditingStockId(p.id); setEditingStockValue(String(stock === 999 ? '' : stock)); }}
                                  className="cursor-pointer group/stock"
                                  title="Klik untuk edit stok"
                                >
                                  <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-extrabold border transition-all ${stockColor} group-hover/stock:shadow-sm`}>
                                    {stockLabel}
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3 opacity-40 group-hover/stock:opacity-70 transition"><path d="M17 3a2.85 2.83 0 114 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
                                  </div>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                    </div>
                    );
                  })}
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
                <div className="flex items-center gap-2">
                  <button onClick={exportOrdersExcel} className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-black bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition cursor-pointer whitespace-nowrap">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
                    Ekspor Excel
                  </button>
                  <button onClick={fetchOrders} title="Muat ulang" className="w-9 h-9 shrink-0 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-orange-600 hover:border-orange-200 transition cursor-pointer">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="M23 4v6h-6M1 20v-6h6" /><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" /></svg>
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {(['Semua', 'Menunggu Konfirmasi', 'Pending', 'Diproses', 'Selesai'] as StatusFilter[]).map((s) => (
                    <button key={s} onClick={() => setStatusFilter(s)} className={`px-4 py-2 rounded-xl text-xs font-black whitespace-nowrap transition cursor-pointer ${statusFilter === s ? 'bg-slate-900 text-white' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}>{s}</button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
                  {([{ id: 'all', label: 'Semua Waktu' }, { id: 'today', label: 'Hari Ini' }, { id: 'week', label: '7 Hari' }, { id: 'month', label: 'Bulan Ini' }] as { id: 'all' | 'today' | 'week' | 'month'; label: string }[]).map((f) => (
                    <button key={f.id} onClick={() => setDateFilter(f.id)} className={`px-3 py-1.5 rounded-lg text-[10px] font-black whitespace-nowrap transition cursor-pointer ${dateFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{f.label}</button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 mr-1">Metode Bayar:</span>
                {(['Semua', 'COD', 'QREWALLET'] as PaymentFilter[]).map((p) => (
                  <button key={p} onClick={() => setPaymentFilter(p)} className={`px-3.5 py-1.5 rounded-lg text-[10px] font-black whitespace-nowrap transition cursor-pointer ${paymentFilter === p ? 'bg-orange-600 text-white' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}>
                    {p === 'COD' ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded bg-emerald-600 text-white flex items-center justify-center">
                          <svg className="w-2 h-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"/></svg>
                        </span>
                        COD
                      </span>
                    ) : p === 'QREWALLET' ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-3.5 h-3.5 rounded bg-orange-500 text-white flex items-center justify-center">
                          <svg className="w-2 h-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z"/></svg>
                        </span>
                        QR E-Wallet
                      </span>
                    ) : p}
                  </button>
                ))}
              </div>

              {/* Bar aksi massal — muncul saat ada pesanan yang dicentang */}
              {selectedOrderIds.length > 0 && (
                <div className="flex items-center justify-between gap-3 bg-slate-900 text-white rounded-2xl px-5 py-3.5 flex-wrap">
                  <p className="text-xs font-bold">{selectedOrderIds.length} pesanan dipilih</p>
                  <div className="flex items-center gap-2">
                    <button onClick={() => bulkUpdateStatus('Diproses')} disabled={bulkUpdating} className="text-[10px] font-black bg-blue-500 hover:bg-blue-600 px-3 py-2 rounded-lg transition disabled:opacity-50 cursor-pointer">Tandai Diproses</button>
                    <button onClick={() => bulkUpdateStatus('Selesai')} disabled={bulkUpdating} className="text-[10px] font-black bg-emerald-500 hover:bg-emerald-600 px-3 py-2 rounded-lg transition disabled:opacity-50 cursor-pointer">Tandai Selesai</button>
                    <button onClick={() => setShowBulkDeleteOrdersConfirm(true)} className="text-[10px] font-black bg-red-500 hover:bg-red-600 px-3 py-2 rounded-lg transition disabled:opacity-50 cursor-pointer">Hapus</button>
                    <button onClick={() => setSelectedOrderIds([])} className="text-[10px] font-black text-slate-300 hover:text-white px-2 cursor-pointer">Batal</button>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                {loadingOrders ? (
                  <div className="py-20 text-center text-slate-400 text-xs font-bold">Memuat data pesanan...</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-slate-400 uppercase text-[10px] font-black tracking-wider bg-slate-50">
                          <th className="px-4 py-3.5 w-8">
                            <input
                              type="checkbox"
                              checked={filteredOrders.length > 0 && selectedOrderIds.length === filteredOrders.length}
                              onChange={(e) => setSelectedOrderIds(e.target.checked ? filteredOrders.map((o) => o.id) : [])}
                              className="rounded cursor-pointer"
                            />
                          </th>
                          <th className="px-6 py-3.5">ID</th>
                          <th className="px-6 py-3.5">Pemesan</th>
                          <th className="px-6 py-3.5">Kontak</th>
                          <th className="px-6 py-3.5">Alamat</th>
                          <th className="px-6 py-3.5">Bayar</th>
                          <th className="px-6 py-3.5">Total</th>
                          <th className="px-6 py-3.5">Tanggal</th>
                          <th className="px-6 py-3.5">Status</th>
                          <th className="px-6 py-3.5"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredOrders.map((o) => (
                          <tr key={o.id} className={`border-t border-slate-50 hover:bg-slate-50/60 transition ${selectedOrderIds.includes(o.id) ? 'bg-orange-50/40' : ''} ${highlightOrderId === o.id ? 'bg-amber-50 border-l-4 border-l-amber-400' : ''}`}>
                            <td className="px-4 py-4">
                              <input type="checkbox" checked={selectedOrderIds.includes(o.id)} onChange={() => toggleSelectOrder(o.id)} className="rounded cursor-pointer" />
                            </td>
                            <td className="px-6 py-4 font-black text-slate-900">#{o.id}</td>
                            <td className="px-6 py-4 font-bold text-slate-700">{o.buyer_name}</td>
                            <td className="px-6 py-4 text-slate-500 font-medium">{o.phone}</td>
                            <td className="px-6 py-4 text-slate-500 font-medium max-w-[220px]"><span className="block truncate" title={o.address || '-'}>{o.address || '-'}</span></td>
                            <td className="px-6 py-4">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-black whitespace-nowrap inline-flex items-center gap-1.5 ${paymentBadgeClass(o.payment_method)}`}>
                                {paymentIcon(o.payment_method)} {paymentLabel(o.payment_method)}
                              </span>
                            </td>
                            <td className="px-6 py-4 font-bold text-orange-600 whitespace-nowrap">Rp {Number(o.total_price).toLocaleString('id-ID')}</td>
                            <td className="px-6 py-4 text-slate-400 font-medium whitespace-nowrap">{new Date(o.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</td>
                            <td className="px-6 py-4">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${statusBadgeClass(o.status)}`}>{o.status}</span>
                              {/* 💳 Tombol verifikasi pembayaran QR E-Wallet — muncul hanya untuk pesanan QR yang belum diverifikasi */}
                              {(o.payment_method || '').toUpperCase().includes('QR') && !o.payment_verified && o.status === 'Menunggu Konfirmasi' && (
                                <button
                                  onClick={() => verifyQrPayment(o)}
                                  disabled={updatingOrderId === o.id}
                                  className="ml-1.5 mt-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-violet-600 text-white hover:bg-violet-700 transition disabled:opacity-50 cursor-pointer whitespace-nowrap inline-flex"
                                  title="Tandai pembayaran QR sudah diterima — pesanan langsung diproses & pembeli dapat notifikasi"
                                >
                                  {updatingOrderId === o.id ? 'Memverifikasi...' : 'Verifikasi Bayar'}
                                </button>
                              )}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                <button onClick={() => setViewingOrder(o)} className="text-slate-400 hover:text-orange-600 transition cursor-pointer" title="Lihat detail">
                                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                                  </svg>
                                </button>
                                <button onClick={() => setDeleteOrderTarget(o)} className="text-slate-400 hover:text-red-500 transition cursor-pointer" title="Hapus pesanan">
                                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                                    <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                                  </svg>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {filteredOrders.length === 0 && (<tr><td colSpan={10} className="px-6 py-16 text-center text-slate-400 font-medium">Tidak ada pesanan yang cocok.</td></tr>)}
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
              <div className="flex justify-end">
                <button onClick={exportCustomersExcel} className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-black bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition cursor-pointer">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
                  Ekspor Excel
                </button>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300"><p className="text-2xl font-black text-slate-900">{registeredUsers.length}</p><p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Akun Terdaftar</p></div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300"><p className="text-2xl font-black text-slate-900">{customers.filter((c) => c.totalOrders > 0).length}</p><p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Sudah Pernah Order</p></div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300"><p className="text-2xl font-black text-slate-900">{customers.filter((c) => c.registered && c.totalOrders === 0).length}</p><p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Belum Pernah Order</p></div>
                <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300"><p className="text-2xl font-black text-slate-900 truncate">{customers[0]?.name || '-'}</p><p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-1">Pelanggan Teratas</p></div>
              </div>

              {/* Bar aksi massal pelanggan */}
              {selectedCustomerPhones.length > 0 && (
                <div className="flex items-center justify-between gap-3 bg-slate-900 text-white rounded-2xl px-5 py-3.5 flex-wrap">
                  <p className="text-xs font-bold">{selectedCustomerPhones.length} pelanggan dipilih</p>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setShowBulkDeleteCustomersConfirm(true)} className="text-[10px] font-black bg-red-500 hover:bg-red-600 px-3 py-2 rounded-lg transition disabled:opacity-50 cursor-pointer">Hapus Semua</button>
                    <button onClick={() => setSelectedCustomerPhones([])} className="text-[10px] font-black text-slate-300 hover:text-white px-2 cursor-pointer">Batal</button>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead><tr className="text-left text-slate-400 uppercase text-[10px] font-black tracking-wider bg-slate-50">
                      <th className="px-4 py-3.5 w-8">
                        <input
                          type="checkbox"
                          checked={customers.length > 0 && selectedCustomerPhones.length === customers.length}
                          onChange={(e) => setSelectedCustomerPhones(e.target.checked ? customers.map((c) => c.phone) : [])}
                          className="rounded cursor-pointer"
                        />
                      </th>
                      <th className="px-6 py-3.5">Pelanggan</th><th className="px-6 py-3.5">Email</th><th className="px-6 py-3.5">Kontak</th><th className="px-6 py-3.5">Status</th><th className="px-6 py-3.5">Jumlah Order</th><th className="px-6 py-3.5">Total Belanja</th><th className="px-6 py-3.5"></th>
                    </tr></thead>
                    <tbody>
                      {customers.map((c, i) => (
                        <tr key={i} className={`border-t border-slate-50 hover:bg-slate-50/60 transition ${selectedCustomerPhones.includes(c.phone) ? 'bg-orange-50/40' : ''}`}>
                          <td className="px-4 py-4">
                            <input type="checkbox" checked={selectedCustomerPhones.includes(c.phone)} onChange={() => toggleSelectCustomer(c.phone)} className="rounded cursor-pointer" />
                          </td>
                          <td className="px-6 py-4 flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-600 font-black flex items-center justify-center text-[10px] shrink-0">{c.name ? c.name.charAt(0).toUpperCase() : '?'}</div>
                            <span className="font-bold text-slate-800">{c.name}</span>
                          </td>
                          <td className="px-6 py-4 text-slate-500 font-medium truncate max-w-[160px]">{c.email}</td>
                          <td className="px-6 py-4 text-slate-500 font-medium">{c.phone}</td>
                          <td className="px-6 py-4">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${c.registered ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-slate-100 text-slate-500 border border-slate-200'}`}>
                              {c.registered ? 'Terdaftar' : 'Tamu'}
                            </span>
                          </td>
                          <td className="px-6 py-4 font-black text-slate-900">{c.totalOrders}</td>
                          <td className="px-6 py-4 font-bold text-orange-600 whitespace-nowrap">Rp {c.totalSpent.toLocaleString('id-ID')}</td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <button onClick={() => setViewingCustomer(c)} className="text-slate-400 hover:text-orange-600 transition cursor-pointer" title="Lihat detail">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                                </svg>
                              </button>
                              <button onClick={() => setDeleteCustomerTarget({ name: c.name, phone: c.phone })} className="text-slate-400 hover:text-red-500 transition cursor-pointer" title="Hapus pelanggan">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                                  <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                                </svg>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {customers.length === 0 && (<tr><td colSpan={8} className="px-6 py-16 text-center text-slate-400 font-medium">Belum ada data pelanggan. Data akan muncul otomatis begitu ada user yang mendaftar atau melakukan pemesanan.</td></tr>)}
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
                <h4 className="font-black text-slate-900 text-sm mb-2">Notifikasi Pesanan Masuk</h4>
                <p className="text-xs text-slate-400 font-medium mb-5">
                  Aktifkan di perangkat ini supaya Chrome menampilkan notifikasi detail lengkap setiap ada pesanan baru masuk — pembeli, kontak, alamat, daftar item, total & metode bayar. Notifikasi tetap muncul walau dashboard sedang tidak dibuka.
                </p>
                {!adminPushSupported ? (
                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-xs font-bold text-slate-500">
                    Browser ini tidak mendukung push notification. Coba buka dashboard pakai Chrome.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <button
                      onClick={toggleAdminPush}
                      disabled={adminPushLoading}
                      className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider transition border cursor-pointer disabled:opacity-50 ${
                        adminPushEnabled
                          ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border-emerald-100'
                          : 'bg-orange-600 text-white hover:bg-orange-700 border-orange-600 shadow-md shadow-orange-500/20'
                      }`}
                    >
                      {adminPushLoading ? (
                        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
                      ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                        </svg>
                      )}
                      {adminPushLoading ? 'Memproses...' : adminPushEnabled ? 'Notifikasi Aktif — Matikan' : 'Aktifkan Notifikasi Pesanan'}
                    </button>
                  </div>
                )}
              </div>
              <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm">
                <h4 className="font-black text-slate-900 text-sm mb-2">QR Code E-Wallet</h4>
                <p className="text-xs text-slate-400 font-medium mb-5">
                  Ganti QR Code yang tampil saat pembeli membayar. Bisa kapan saja — misalnya QR lama
                  kedaluwarsa atau kamu pindah akun e-wallet. Perubahan langsung berlaku setelah disimpan.
                </p>

                {/* Saklar pembayaran QR — bisa dimatikan selama e-wallet/QRIS belum siap */}
                <div className={`flex items-start justify-between gap-4 p-4 rounded-2xl border mb-6 transition ${qrEnabled ? 'bg-emerald-50/70 border-emerald-100' : 'bg-amber-50/70 border-amber-100'}`}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${qrEnabled ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                      <p className={`text-xs font-black ${qrEnabled ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {qrEnabled ? 'Pembayaran QR aktif' : 'Pembayaran QR dinonaktifkan'}
                      </p>
                    </div>
                    <p className="text-[10px] font-medium text-slate-500 mt-1 leading-relaxed">
                      {qrEnabled
                        ? 'Pembeli bisa memilih QR E-Wallet di halaman checkout.'
                        : 'Pilihan QR E-Wallet disembunyikan dari pembeli. Aktifkan lagi begitu QRIS/e-wallet sudah terdaftar.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleQrEnabled}
                    disabled={togglingQr || loadingQr}
                    role="switch"
                    aria-checked={qrEnabled}
                    aria-label={qrEnabled ? 'Nonaktifkan pembayaran QR' : 'Aktifkan pembayaran QR'}
                    title={qrEnabled ? 'Nonaktifkan sementara pembayaran QR' : 'Aktifkan pembayaran QR'}
                    className={`relative shrink-0 w-12 h-6 rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${qrEnabled ? 'bg-emerald-500' : 'bg-slate-300'}`}
                  >
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${qrEnabled ? 'translate-x-6' : 'translate-x-0'}`}></span>
                  </button>
                </div>

                {loadingQr ? (
                  <div className="h-56 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center">
                    <span className="w-6 h-6 border-2 border-slate-200 border-t-orange-500 rounded-full animate-spin"></span>
                  </div>
                ) : (
                  <>
                    {/* Preview QR yang akan dilihat pembeli */}
                    <div className="mb-6">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Preview untuk Pembeli</span>
                        {!qrEnabled && (
                          <span className="text-[9px] font-black uppercase tracking-widest text-amber-600 bg-amber-50 border border-amber-100 px-2 py-1 rounded-full">Tidak tampil</span>
                        )}
                      </div>
                      <div className="p-5 bg-white border-2 border-slate-100 rounded-3xl shadow-md flex items-center justify-center">
                        {qrSavedPayload ? (
                          <img
                            src={`/api/qris/dynamic?amount=10000&v=${encodeURIComponent(qrSavedAt || '')}`}
                            alt="Preview QRIS dinamis (contoh nominal Rp 10.000)"
                            className="w-48 h-48 object-contain rounded-xl"
                          />
                        ) : qrImageUrl ? (
                          <img src={qrImageUrl} alt="Preview QR E-Wallet" className="w-48 h-48 object-contain rounded-xl" />
                        ) : (
                          <div className="text-center space-y-1.5 py-6">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-slate-300 mx-auto">
                              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                              <path d="M5 15a2 2 0 012-4H19a2 2 0 012 4" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                            <p className="text-[10px] font-bold text-slate-300">Belum ada QR Code</p>
                            <p className="text-[10px] font-medium text-slate-300">Checkout masih pakai QR placeholder</p>
                          </div>
                        )}
                      </div>
                      {qrSavedPayload && (
                        <p className="text-[10px] font-bold text-emerald-600 mt-2 text-center">
                          Contoh QR dengan nominal Rp 10.000 — nominal asli mengikuti total pesanan pembeli.
                        </p>
                      )}
                    </div>

                    {/* Upload gambar QR dari perangkat */}
                    <label className="block cursor-pointer mb-3">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingQr}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) uploadQrImage(file);
                          e.target.value = '';
                        }}
                      />
                      <div className={`border-2 border-dashed rounded-2xl py-4 flex flex-col items-center justify-center gap-1 text-center transition ${uploadingQr ? 'border-orange-200 bg-orange-50' : 'border-slate-200 hover:border-orange-300 hover:bg-orange-50/50'}`}>
                        {uploadingQr ? (
                          <>
                            <span className="w-5 h-5 border-2 border-orange-200 border-t-orange-500 rounded-full animate-spin"></span>
                            <p className="text-xs font-black text-orange-600">Mengunggah gambar QR...</p>
                          </>
                        ) : (
                          <>
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 text-slate-400">
                              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
                            </svg>
                            <p className="text-xs font-black text-slate-700">Klik untuk pilih gambar QR dari perangkat</p>
                            <p className="text-[10px] font-medium text-slate-400">JPG, PNG, atau WebP — maksimal 5MB</p>
                          </>
                        )}
                      </div>
                    </label>

                    <div className="flex items-center gap-3 mb-3">
                      <span className="flex-1 h-px bg-slate-100"></span>
                      <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">atau</span>
                      <span className="flex-1 h-px bg-slate-100"></span>
                    </div>

                    {/* Tempel URL gambar QR */}
                    <div className="mb-3">
                      <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">URL Gambar QR</label>
                      <input
                        type="text"
                        value={qrImageUrl}
                        onChange={(e) => setQrImageUrl(e.target.value)}
                        placeholder="https://... (gambar QR)"
                        className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>

                    {/* ===== QRIS Dinamis: nominal otomatis saat pembeli scan ===== */}
                    <div className="rounded-2xl border border-orange-100 bg-orange-50/40 p-4 mb-4">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <p className="text-[11px] font-black text-orange-700">QRIS Dinamis — Nominal Otomatis</p>
                        {qrPayload.trim() && (
                          <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded-full border ${validateQris(qrPayload.trim()).valid ? 'text-emerald-600 bg-emerald-50 border-emerald-100' : 'text-red-600 bg-red-50 border-red-100'}`}>
                            {validateQris(qrPayload.trim()).valid ? 'Payload valid' : 'Tidak valid'}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 font-medium leading-relaxed mb-3">
                        Upload gambar QRIS statis milikmu (atau tempel payload-nya). Aplikasi mengubahnya jadi QRIS
                        bernominal, jadi pembeli scan → total pesanan langsung terisi di HP-nya. Dana tetap masuk ke
                        rekening yang sama, dan verifikasi pembayaran tetap manual seperti biasa.
                      </p>

                      <label className="block cursor-pointer mb-2">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={decodingQr}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) decodeQrisFromImage(file);
                            e.target.value = '';
                          }}
                        />
                        <div className={`border-2 border-dashed rounded-xl py-3 flex items-center justify-center gap-2 text-center transition ${decodingQr ? 'border-orange-300 bg-white' : 'border-orange-200 hover:border-orange-300 hover:bg-white'}`}>
                          {decodingQr ? (
                            <>
                              <span className="w-4 h-4 border-2 border-orange-200 border-t-orange-500 rounded-full animate-spin"></span>
                              <p className="text-[11px] font-black text-orange-600">Membaca QR dari gambar...</p>
                            </>
                          ) : (
                            <p className="text-[11px] font-black text-orange-700">Upload gambar QRIS statis</p>
                          )}
                        </div>
                      </label>

                      <textarea
                        value={qrPayload}
                        onChange={(e) => setQrPayload(e.target.value)}
                        rows={3}
                        placeholder="00020101021126...  (payload QRIS statis)"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white font-mono text-[10px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-orange-500 break-all"
                      />

                      {qrPayload.trim() && !validateQris(qrPayload.trim()).valid && (
                        <p className="text-[10px] font-bold text-red-600 mt-1.5">
                          {validateQris(qrPayload.trim()).error}
                        </p>
                      )}

                      {qrPayload.trim() && validateQris(qrPayload.trim()).valid && (
                        <p className="text-[10px] font-bold text-emerald-700 mt-1.5">
                          Merchant terbaca: {getMerchantInfo(qrPayload.trim()).name || '-'}
                          {getMerchantInfo(qrPayload.trim()).city ? ` — ${getMerchantInfo(qrPayload.trim()).city}` : ''}
                        </p>
                      )}

                      {qrSavedPayload && qrPayload.trim() === qrSavedPayload && (
                        <p className="text-[10px] font-bold text-emerald-600 mt-1.5">Aktif di checkout — nominal otomatis.</p>
                      )}
                    </div>

                    {qrSavedAt && (
                      <p className="text-[10px] font-medium text-slate-400 mb-4">
                        Terakhir disimpan: {new Date(qrSavedAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </p>
                    )}

                    <div className="flex gap-3">
                      <button
                        onClick={saveQrSettings}
                        disabled={savingQr || uploadingQr}
                        className="flex-1 py-3.5 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black transition shadow-md shadow-orange-500/20 disabled:opacity-50 cursor-pointer"
                      >
                        {savingQr ? 'Menyimpan...' : 'Simpan QR Code'}
                      </button>
                      <button
                        onClick={clearQrSettings}
                        disabled={savingQr || uploadingQr}
                        className="px-5 py-3.5 rounded-2xl border border-red-100 bg-red-50 text-red-600 hover:bg-red-100 text-xs font-black transition disabled:opacity-50 cursor-pointer"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </>
                )}
              </div>
              <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm">
                <h4 className="font-black text-slate-900 text-sm mb-2">Keluar dari Dashboard</h4>
                <p className="text-xs text-slate-400 font-medium mb-5">Sesi admin Anda akan diakhiri dan Anda akan diarahkan kembali ke halaman utama toko.</p>
                <button onClick={() => setShowLogoutConfirm(true)} className="w-full flex items-center justify-center gap-2 bg-red-50 text-red-600 hover:bg-red-100 py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider transition border border-red-100 cursor-pointer">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                    <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><path d="M16 17l5-5-5-5M21 12H9" />
                  </svg>
                  Keluar (Logout)
                </button>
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

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Harga (Rp)</label>
                  <input type="number" value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} placeholder="3500" className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Stok</label>
                  <input type="number" value={productForm.stock} onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })} placeholder="999" min="0" className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
                </div>
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Kategori</label>
                  <select value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })} className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-orange-500">
                    <option value="Gurih">Gurih</option><option value="Pedas">Pedas</option><option value="Sehat">Sehat</option><option value="Manis">Manis</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">Foto Produk</label>
                {/* Preview gambar */}
                <div className="h-40 rounded-2xl overflow-hidden bg-slate-50 border border-slate-100 flex items-center justify-center mb-3">
                  {productForm.image ? (
                    <img src={productForm.image} alt="Preview foto produk" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center space-y-1.5">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-slate-300 mx-auto">
                        <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5L5 21" />
                      </svg>
                      <p className="text-[10px] font-bold text-slate-300">Belum ada foto</p>
                    </div>
                  )}
                </div>

                {/* Upload dari perangkat */}
                <label className="block cursor-pointer mb-3">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingFormImage}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) uploadFormProductImage(file);
                      e.target.value = '';
                    }}
                  />
                  <div className={`border-2 border-dashed rounded-2xl py-4 flex flex-col items-center justify-center gap-1 text-center transition ${uploadingFormImage ? 'border-orange-200 bg-orange-50' : 'border-slate-200 hover:border-orange-300 hover:bg-orange-50/50'}`}>
                    {uploadingFormImage ? (
                      <>
                        <span className="w-5 h-5 border-2 border-orange-200 border-t-orange-500 rounded-full animate-spin"></span>
                        <p className="text-xs font-black text-orange-600">Mengunggah gambar...</p>
                      </>
                    ) : (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 text-slate-400">
                          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
                        </svg>
                        <p className="text-xs font-black text-slate-700">Klik untuk pilih gambar dari perangkat</p>
                        <p className="text-[10px] font-medium text-slate-400">JPG, PNG, atau WebP — maksimal 5MB</p>
                      </>
                    )}
                  </div>
                </label>

                <div className="flex items-center gap-3 mb-3">
                  <span className="flex-1 h-px bg-slate-100"></span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">atau</span>
                  <span className="flex-1 h-px bg-slate-100"></span>
                </div>

                {/* Tempel URL */}
                <input type="text" value={productForm.image} onChange={(e) => setProductForm({ ...productForm, image: e.target.value })} placeholder="https://..." className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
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

      {/* ============= MODAL: GANTI GAMBAR PRODUK ============= */}
      {imageTarget && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Ganti Gambar</p>
                <h3 className="font-black text-slate-900 text-sm truncate">{imageTarget.name}</h3>
              </div>
              <button onClick={() => setImageTarget(null)} aria-label="Tutup" className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></svg></button>
            </div>

            <div className="p-6 space-y-4">
              {/* Preview gambar */}
              <div className="h-40 rounded-2xl overflow-hidden bg-slate-50 border border-slate-100 flex items-center justify-center">
                {imageUrlInput ? (
                  <img src={imageUrlInput} alt="Preview gambar produk" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center space-y-1.5">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-slate-300 mx-auto">
                      <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5L5 21" />
                    </svg>
                    <p className="text-[10px] font-bold text-slate-300">Belum ada gambar</p>
                  </div>
                )}
              </div>

              {/* Upload dari perangkat */}
              <label className="block cursor-pointer">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingImage}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) uploadProductImage(file);
                    e.target.value = '';
                  }}
                />
                <div className={`border-2 border-dashed rounded-2xl py-5 flex flex-col items-center justify-center gap-1.5 text-center transition ${uploadingImage ? 'border-orange-200 bg-orange-50' : 'border-slate-200 hover:border-orange-300 hover:bg-orange-50/50'}`}>
                  {uploadingImage ? (
                    <>
                      <span className="w-5 h-5 border-2 border-orange-200 border-t-orange-500 rounded-full animate-spin"></span>
                      <p className="text-xs font-black text-orange-600">Mengunggah gambar...</p>
                    </>
                  ) : (
                    <>
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 text-slate-400">
                        <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
                      </svg>
                      <p className="text-xs font-black text-slate-700">Klik untuk pilih gambar dari perangkat</p>
                      <p className="text-[10px] font-medium text-slate-400">JPG, PNG, atau WebP — maksimal 5MB</p>
                    </>
                  )}
                </div>
              </label>

              <div className="flex items-center gap-3">
                <span className="flex-1 h-px bg-slate-100"></span>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">atau</span>
                <span className="flex-1 h-px bg-slate-100"></span>
              </div>

              {/* Tempel URL */}
              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1.5">URL Gambar</label>
                <input
                  type="text"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-4 py-3 rounded-2xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>

            <div className="p-6 pt-2 flex gap-3 border-t border-slate-100">
              <button onClick={() => setImageTarget(null)} className="flex-1 py-3.5 rounded-2xl border border-slate-200 text-slate-600 text-xs font-black hover:bg-slate-50 transition cursor-pointer">Batal</button>
              <button onClick={saveProductImage} className="flex-1 py-3.5 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-black transition shadow-md shadow-orange-500/20 cursor-pointer">Simpan Gambar</button>
            </div>
          </div>
        </div>
      )}

      {/* ============= MODAL: KONFIRMASI HAPUS PRODUK ============= */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl p-6 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-500 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-7 h-7">
                <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            <div>
              <h3 className="font-black text-slate-900 text-base">Hapus Produk?</h3>
              <p className="text-xs text-slate-500 font-medium mt-1.5 leading-relaxed">
                Produk <span className="font-black text-slate-700">"{deleteTarget.name}"</span> akan dihapus dari menu dan tidak bisa dikembalikan.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button onClick={() => setDeleteTarget(null)} className="flex-1 py-3 rounded-2xl bg-slate-100 text-slate-600 font-black text-xs uppercase tracking-wider hover:bg-slate-200 transition cursor-pointer">Batal</button>
              <button onClick={confirmDeleteProduct} disabled={deletingProduct} className="flex-1 py-3 rounded-2xl bg-red-500 text-white font-black text-xs uppercase tracking-wider hover:bg-red-600 transition cursor-pointer disabled:opacity-50">{deletingProduct ? 'Menghapus...' : 'Ya, Hapus'}</button>
            </div>
          </div>
        </div>
      )}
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

              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Alamat Pengiriman</p>
                <p className="text-xs font-medium text-slate-700 leading-relaxed">{viewingOrder.address}</p>
              </div>

              {/* 📦 Cara pengiriman yang dipilih user saat checkout */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Cara Pengiriman</p>
                {viewingOrder.shipping_option === 'delivery' ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-black bg-violet-50 text-violet-600 border border-violet-100">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true"><path d="M5 18H3c-.6 0-1-.4-1-1V7c0-.6.4-1 1-1h10c.6 0 1 .4 1 1v11" /><path d="M14 9h4l4 4v4c0 .6-.4 1-1 1h-2" /><circle cx="7" cy="18" r="2" /><path d="M15 18H9" /><circle cx="17" cy="18" r="2" /></svg> Diantar ke Lokasi
                  </span>
                ) : viewingOrder.shipping_option === 'pickup' ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-600 border border-emerald-100">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" /><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" /><path d="M2 7h20" /><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7" /></svg> Ambil di Toko
                  </span>
                ) : (
                  <span className="text-xs font-medium text-slate-400">Tidak dicantumkan</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Metode Bayar</p>
                  <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-black ${paymentBadgeClass(viewingOrder.payment_method)}`}>
                    {paymentIcon(viewingOrder.payment_method)} {paymentLabel(viewingOrder.payment_method)}
                  </span>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Tanggal Pesan</p>
                  <p className="text-xs font-bold text-slate-800">{new Date(viewingOrder.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                </div>
              </div>

              {/* 🛒 Daftar produk yang dipesan oleh pelanggan */}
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

              {/* 💳 Verifikasi pembayaran QR E-Wallet di modal detail */}
              {(viewingOrder.payment_method || '').toUpperCase().includes('QR') && !viewingOrder.payment_verified && viewingOrder.status === 'Menunggu Konfirmasi' && (
                <button
                  onClick={() => { verifyQrPayment(viewingOrder); setViewingOrder({ ...viewingOrder, payment_verified: true, status: 'Diproses' }); }}
                  disabled={updatingOrderId === viewingOrder.id}
                  className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black uppercase tracking-wider transition disabled:opacity-50 cursor-pointer"
                >
                  {updatingOrderId === viewingOrder.id ? 'Memverifikasi...' : 'Verifikasi Pembayaran Sudah Diterima'}
                </button>
              )}

              <div>
                <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-2">Ubah Status</p>
                {/* 🔒 Pesanan "Selesai" dikunci — tombol status dinonaktifkan. */}
                <div className="grid grid-cols-3 gap-2">
                  {['Pending', 'Diproses', 'Selesai'].map((s) => {
                    const locked = isOrderLocked(viewingOrder.status);
                    return (
                      <button
                        key={s}
                        disabled={locked}
                        onClick={() => {
                          if (locked) return;
                          updateOrderStatus(viewingOrder.id, s);
                          setViewingOrder({ ...viewingOrder, status: s });
                        }}
                        className={`py-2.5 rounded-xl text-[10px] font-black border transition ${locked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${viewingOrder.status === s ? statusBadgeClass(s) : 'border-slate-200 text-slate-400 hover:bg-slate-50'}`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
                {isOrderLocked(viewingOrder.status) && (
                  <p className="mt-2 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 flex items-center gap-1.5">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3 shrink-0" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                    Pesanan sudah selesai — status dikunci dan tidak bisa diubah lagi.
                  </p>
                )}
              </div>

              {viewingOrder.phone && (
                <a
                  href={`https://wa.me/${viewingOrder.phone.replace(/\D/g, '').replace(/^0/, '62')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 text-xs font-black transition"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                    <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.362 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0122 16.92z" />
                  </svg>
                  Hubungi Pelanggan via WhatsApp
                </a>
              )}

              {/* Hapus Pesanan */}
              <button
                onClick={() => setDeleteOrderTarget(viewingOrder)}
                className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-red-50 text-red-500 hover:bg-red-100 text-xs font-black transition cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                  <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                </svg>
                Hapus Pesanan Ini
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============= MODAL: KONFIRMASI HAPUS PESANAN ============= */}
      {deleteOrderTarget && (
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
                Pesanan <span className="font-black text-slate-700">#ORD-{deleteOrderTarget.id}</span> akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button onClick={() => setDeleteOrderTarget(null)} className="flex-1 py-3 rounded-2xl bg-slate-100 text-slate-600 font-black text-xs uppercase tracking-wider hover:bg-slate-200 transition cursor-pointer">Batal</button>
              <button onClick={confirmDeleteOrder} disabled={deletingOrderId !== null} className="flex-1 py-3 rounded-2xl bg-red-500 text-white font-black text-xs uppercase tracking-wider hover:bg-red-600 transition cursor-pointer disabled:opacity-50">{deletingOrderId ? 'Menghapus...' : 'Ya, Hapus'}</button>
            </div>
          </div>
        </div>
      )}

      {/* ============= MODAL: DETAIL PELANGGAN & RIWAYAT PESANANNYA ============= */}
      {viewingCustomer && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-orange-100 text-orange-600 font-black flex items-center justify-center text-sm shrink-0">
                  {viewingCustomer.name ? viewingCustomer.name.charAt(0).toUpperCase() : '?'}
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-sm">{viewingCustomer.name}</h3>
                  <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[9px] font-black ${viewingCustomer.registered ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                    {viewingCustomer.registered ? 'Akun Terdaftar' : 'Tamu'}
                  </span>
                </div>
              </div>
              <button onClick={() => setViewingCustomer(null)} aria-label="Tutup" className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></svg></button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Email</p>
                  <p className="text-xs font-bold text-slate-800 truncate">{viewingCustomer.email}</p>
                </div>
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Telepon</p>
                  <p className="text-xs font-bold text-slate-800">{viewingCustomer.phone}</p>
                </div>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <p className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 mb-1">Alamat</p>
                <p className="text-xs font-medium text-slate-700 leading-relaxed">{viewingCustomer.address}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gradient-to-br from-orange-50 to-amber-50 p-3.5 rounded-2xl border border-orange-100 text-center">
                  <p className="text-lg font-black text-orange-600">{viewingCustomer.totalOrders}</p>
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-orange-800/70 mt-0.5">Total Order</p>
                </div>
                <div className="bg-gradient-to-br from-orange-50 to-amber-50 p-3.5 rounded-2xl border border-orange-100 text-center">
                  <p className="text-lg font-black text-orange-600">Rp {viewingCustomer.totalSpent.toLocaleString('id-ID')}</p>
                  <p className="text-[9px] font-extrabold uppercase tracking-widest text-orange-800/70 mt-0.5">Total Belanja</p>
                </div>
              </div>

              {viewingCustomer.phone && viewingCustomer.phone !== '-' && (
                <a
                  href={`https://wa.me/${viewingCustomer.phone.replace(/\D/g, '').replace(/^0/, '62')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full py-2.5 rounded-2xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 text-xs font-black transition"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                    <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.362 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0122 16.92z" />
                  </svg>
                  Hubungi via WhatsApp
                </a>
              )}

              {/* Hapus Pelanggan */}
              <button
                onClick={() => setDeleteCustomerTarget({ name: viewingCustomer.name, phone: viewingCustomer.phone })}
                className="flex items-center justify-center gap-2 w-full py-2.5 rounded-2xl bg-red-50 text-red-500 hover:bg-red-100 text-xs font-black transition cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                  <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                </svg>
                Hapus Data Pelanggan
              </button>

              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Riwayat Pesanan</p>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {getCustomerOrders(viewingCustomer.phone).length === 0 ? (
                    <p className="text-center text-xs text-slate-400 font-medium py-6">Belum ada riwayat pesanan.</p>
                  ) : (
                    getCustomerOrders(viewingCustomer.phone).map((o) => (
                      <button
                        key={o.id}
                        onClick={() => { setViewingOrder(o); setViewingCustomer(null); }}
                        className="w-full flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-100 hover:border-orange-200 transition text-left cursor-pointer"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-800">#ORD-{o.id}</p>
                          <p className="text-[10px] text-slate-400 font-medium">{new Date(o.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-black text-orange-600">Rp {Number(o.total_price).toLocaleString('id-ID')}</p>
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${statusBadgeClass(o.status)}`}>{o.status}</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============= MODAL: KONFIRMASI HAPUS PELANGGAN ============= */}
      {deleteCustomerTarget && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl p-6 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-500 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-7 h-7">
                <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            <div>
              <h3 className="font-black text-slate-900 text-base">Hapus Pelanggan?</h3>
              <p className="text-xs text-slate-500 font-medium mt-1.5 leading-relaxed">
                Semua data pesanan milik <span className="font-black text-slate-700">"{deleteCustomerTarget.name}"</span> akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button onClick={() => setDeleteCustomerTarget(null)} className="flex-1 py-3 rounded-2xl bg-slate-100 text-slate-600 font-black text-xs uppercase tracking-wider hover:bg-slate-200 transition cursor-pointer">Batal</button>
              <button onClick={confirmDeleteCustomer} disabled={deletingCustomerPhone !== null} className="flex-1 py-3 rounded-2xl bg-red-500 text-white font-black text-xs uppercase tracking-wider hover:bg-red-600 transition cursor-pointer disabled:opacity-50">{deletingCustomerPhone ? 'Menghapus...' : 'Ya, Hapus'}</button>
            </div>
          </div>
        </div>
      )}

      {/* ============= MODAL: BULK HAPUS PESANAN ============= */}
      {showBulkDeleteOrdersConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl p-6 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-500 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-7 h-7">
                <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            <div>
              <h3 className="font-black text-slate-900 text-base">Hapus Pesanan Terpilih?</h3>
              <p className="text-xs text-slate-500 font-medium mt-1.5 leading-relaxed">
                <span className="font-black text-slate-700">{selectedOrderIds.length} pesanan</span> akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button onClick={() => setShowBulkDeleteOrdersConfirm(false)} className="flex-1 py-3 rounded-2xl bg-slate-100 text-slate-600 font-black text-xs uppercase tracking-wider hover:bg-slate-200 transition cursor-pointer">Batal</button>
              <button onClick={bulkDeleteOrders} disabled={bulkDeletingOrders} className="flex-1 py-3 rounded-2xl bg-red-500 text-white font-black text-xs uppercase tracking-wider hover:bg-red-600 transition cursor-pointer disabled:opacity-50">{bulkDeletingOrders ? 'Menghapus...' : 'Ya, Hapus'}</button>
            </div>
          </div>
        </div>
      )}

      {/* ============= MODAL: BULK HAPUS PELANGGAN ============= */}
      {showBulkDeleteCustomersConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl p-6 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-500 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-7 h-7">
                <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            </div>
            <div>
              <h3 className="font-black text-slate-900 text-base">Hapus Pelanggan Terpilih?</h3>
              <p className="text-xs text-slate-500 font-medium mt-1.5 leading-relaxed">
                Semua data pesanan milik <span className="font-black text-slate-700">{selectedCustomerPhones.length} pelanggan</span> akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button onClick={() => setShowBulkDeleteCustomersConfirm(false)} className="flex-1 py-3 rounded-2xl bg-slate-100 text-slate-600 font-black text-xs uppercase tracking-wider hover:bg-slate-200 transition cursor-pointer">Batal</button>
              <button onClick={bulkDeleteCustomers} disabled={bulkDeletingCustomers} className="flex-1 py-3 rounded-2xl bg-red-500 text-white font-black text-xs uppercase tracking-wider hover:bg-red-600 transition cursor-pointer disabled:opacity-50">{bulkDeletingCustomers ? 'Menghapus...' : 'Ya, Hapus'}</button>
            </div>
          </div>
        </div>
      )}

      {/* ============= MODAL: KONFIRMASI LOGOUT ============= */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-6 shadow-2xl text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-red-500 flex items-center justify-center mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6">
                <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><path d="M16 17l5-5-5-5M21 12H9" />
              </svg>
            </div>
            <h3 className="font-black text-slate-900 text-sm mb-2">Keluar dari Dashboard Admin?</h3>
            <p className="text-xs text-slate-400 font-medium mb-6">Sesi admin Anda akan diakhiri dan Anda perlu login kembali untuk mengakses dashboard ini.</p>
            <div className="flex gap-3">
              <button onClick={() => setShowLogoutConfirm(false)} className="flex-1 py-3 rounded-2xl border border-slate-200 text-slate-600 text-xs font-black hover:bg-slate-50 transition cursor-pointer">Batal</button>
              <button onClick={handleLogout} className="flex-1 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-xs font-black transition cursor-pointer">Ya, Keluar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}