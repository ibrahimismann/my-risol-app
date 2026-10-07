-- ============================================================
-- KUNCI STATUS "SELESAI" pada tabel orders
-- ============================================================
-- Aturan: begitu sebuah pesanan berstatus "Selesai", statusnya FINAL —
-- tidak boleh diubah lagi (mis. dibalik jadi "Diproses" atau "Pending").
--
-- Trigger ini adalah penjaga terakhir di level DATABASE. Jadi walaupun
-- status diubah langsung lewat REST API / console browser (bukan dari UI
-- dashboard yang sudah diblokir), perubahan itu tetap ditolak.
--
-- Cara pakai: jalankan file ini di Supabase > SQL Editor.
--
-- Catatan: trigger ini MENDIAMKAN perubahan (mempertahankan nilai
-- "Selesai"), bukan melempar error. Alasannya: update massal lewat satu
-- statement (mis. .in('id', [...]) yang menyertakan 1 pesanan selesai +
-- beberapa pesanan lain) tetap berhasil untuk pesanan lain, tidak gagal
-- total. Baris yang terkunci cukup diabaikan.
-- ============================================================

create or replace function public.lock_selesai_order_status()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'Selesai' and new.status is distinct from old.status then
    -- Pertahankan status "Selesai"; abaikan percobaan perubahan.
    new.status := old.status;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_lock_selesai_order_status on public.orders;

create trigger trg_lock_selesai_order_status
before update on public.orders
for each row
execute function public.lock_selesai_order_status();
