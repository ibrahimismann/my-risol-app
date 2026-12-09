This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Database Backup (otomatis)

Backup database Supabase jalan otomatis tiap 2 hari lewat GitHub Actions
(`.github/workflows/db-backup.yml`). Karena repo ini **publik**, file dump
**tidak** disimpan di repo ini — dump diunggah ke **repo private terpisah**
(30 file `.dump` terbaru). Kalau repo backup belum di-set, workflow tetap
jalan (dump + laporan email) tapi dump tidak diunggah.

### Setup (sekali saja)
1. Buat repo **private** khusus backup, misal `my-risol-app-backups`.
2. Ambil connection string: **Supabase Dashboard → pilih project → Connect → Connection string → URI**, ganti `[YOUR-PASSWORD]` dengan password database.
3. Simpan sebagai secret di GitHub: **repo → Settings → Secrets and variables → Actions → New repository secret**: `SUPABASE_DB_URL`, lalu `BACKUP_REPO` (mis. `ibrahimismann/my-risol-app-backups`) dan `BACKUP_TOKEN` (fine-grained PAT dengan akses **Contents: Read and write** ke repo backup itu).
4. Tes sekali: tab **Actions → Daily DB Backup → Run workflow**, pastikan hijau dan dump muncul di repo backup.

### Backup manual (kapan aja)
```bash
pg_dump --no-owner --no-privileges -Fc -f backup-$(date +%F).dump "$SUPABASE_DB_URL"
```

### Restore (kalau database hilang / pindah project)
```bash
# dari mesin yang punya pg_restore
pg_restore --no-owner --dbname="$SUPABASE_DB_URL_BARU" supabase-YYYY-MM-DD.dump
```
Terus update `NEXT_PUBLIC_SUPABASE_URL` + key di Vercel, lalu redeploy.

### Ambil file backup
Ambil dari repo backup private (clone/pull seperti repo biasa), lalu:
```bash
git clone https://github.com/USER/my-risol-app-backups.git
ls my-risol-app-backups/*.dump
```
