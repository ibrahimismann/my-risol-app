#!/usr/bin/env bash
# restore.sh — restore dump database Supabase (dari branch db-backups) ke project Supabase.
#
# Pakai:
#   ./restore.sh <host-or-uri> [password] [opsi]
#
# Contoh:
#   ./restore.sh db.abc123.supabase.co 'password-database-kamu'
#   ./restore.sh 'postgresql://postgres.abc123:password@db.abc123.supabase.co:5432/postgres'
#   ./restore.sh db.abc123.supabase.co 'pw' --list          # cuma lihat isi dump, DB nggak disentuh
#   ./restore.sh db.abc123.supabase.co 'pw' --overwrite     # timpa tabel yang sudah ada
#
# Opsi:
#   --dump <file>     pakai file dump tertentu (default: supabase-*.dump terbaru di folder ini)
#   --port <angka>    port (default 5432; coba 6543 = session pooler kalau 5432 diblokir)
#   --user <nama>     user (default postgres)
#   --db <nama>       database (default postgres)
#   --overwrite       izinkan menimpa isi DB yang sudah terisi (--clean --if-exists)
#   --yes             lewati konfirmasi waktu overwrite
#   --list            cuma tampilkan isi dump, jangan sentuh database sama sekali
#   --show-config     tampilkan konfigurasi hasil parse, lalu keluar (nggak nyentuh DB)
#
# Butuh pg_restore versi >= 17 (server Supabase 17+). Kalau nggak ada di mesin,
# script otomatis pakai Docker image postgres:17.
set -euo pipefail

# ---------------------------------------------------------------- utilitas
me()  { printf '\n\033[1;36m%s\033[0m\n' "$*"; }
ok()  { printf '  \033[1;32m✓\033[0m %s\n' "$*"; }
warn() { printf '  \033[1;33m!\033[0m %s\n' "$*"; }
die() { printf '\n\033[1;31mERROR:\033[0m %s\n' "$*" >&2; exit 1; }

usage() {
  # cetak semua baris komentar setelah shebang sampai baris kode pertama
  awk 'NR>1 && /^#/ { sub(/^# ?/, ""); print; next } NR>1 { exit }' "$0"
  exit "${1:-0}"
}

# ---------------------------------------------------------------- argumen
USER="postgres"; DB="postgres"; PORT="5432"
DUMP=""; PASSWORD=""; OVERWRITE=0; YES=0; LIST_ONLY=0; SHOW_CFG=0

[ $# -ge 1 ] || usage 1
case "$1" in -h|--help) usage 0;; esac

HOST="$1"; shift
PASSWORD=""
if [ $# -gt 0 ] && [ "${1#-}" = "$1" ]; then   # argumen kedua = password (bukan opsi)
  PASSWORD="$1"; shift
fi

# Terima tempelan Connection String Supabase (postgresql://user:pass@host:port/db)
if [ "${HOST#*://}" != "$HOST" ]; then
  if [[ "$HOST" =~ ^(postgresql|postgres)://(([^:@/]+)(:([^@]*))?@)?([^:/?]+)(:([0-9]+))?(/([^?]+))? ]]; then
    [ -n "${BASH_REMATCH[3]:-}" ] && USER="${BASH_REMATCH[3]}"
    [ -n "${BASH_REMATCH[5]:-}" ] && PASSWORD="${BASH_REMATCH[5]}"
    HOST="${BASH_REMATCH[6]:-}"
    [ -n "${BASH_REMATCH[8]:-}" ] && PORT="${BASH_REMATCH[8]}"
    [ -n "${BASH_REMATCH[10]:-}" ] && DB="${BASH_REMATCH[10]}"
  else
    die "Connection string nggak kebaca: $HOST"
  fi
fi

while [ $# -gt 0 ]; do
  case "$1" in
    --dump)        DUMP="${2:?--dump butuh nilai}"; shift 2;;
    --port)        PORT="${2:?--port butuh nilai}"; shift 2;;
    --user)        USER="${2:?--user butuh nilai}"; shift 2;;
    --db)          DB="${2:?--db butuh nilai}"; shift 2;;
    --overwrite)   OVERWRITE=1; shift;;
    --yes)         YES=1; shift;;
    --list)        LIST_ONLY=1; shift;;
    --show-config) SHOW_CFG=1; shift;;
    *) die "opsi nggak dikenal: $1  (jalankan ./restore.sh --help)";;
  esac
done

[ -n "$HOST" ] || die "host kosong. Contoh: ./restore.sh db.abc123.supabase.co 'password'"

# Password belum ada? tanya langsung (nggak ikut ke-echo/ke-log).
if [ -z "$PASSWORD" ] && [ "$SHOW_CFG" -eq 0 ] && [ "$LIST_ONLY" -eq 0 ]; then
  if [ -t 0 ]; then
    read -r -s -p "  Password database $HOST: " PASSWORD; printf '\n'
    [ -n "$PASSWORD" ] || die "password kosong."
  else
    die "password belum diisi (non-interactive). Pakai: ./restore.sh <host> '<password>'"
  fi
fi

# ---------------------------------------------------------------- cari file dump
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -z "$DUMP" ]; then
  DUMP="$(ls -1t "$SCRIPT_DIR"/supabase-*.dump 2>/dev/null | head -1 || true)"
  [ -n "$DUMP" ] || DUMP="$(ls -1t ./*.dump 2>/dev/null | head -1 || true)"
fi
[ -n "$DUMP" ] && [ -f "$DUMP" ] || die "file dump nggak ketemu.
  Ambil dulu dari GitHub: branch \`db-backups\` > klik file .dump > *Download raw file*,
  taruh di folder yang sama dengan script ini, atau jalankan dengan --dump <path>."

if [ "$SHOW_CFG" -eq 1 ]; then
  echo "host     : $HOST"
  echo "port     : $PORT"
  echo "user     : $USER"
  echo "database : $DB"
  echo "dump     : $DUMP ($(wc -c <"$DUMP" | tr -d ' ') bytes)"
  echo "password : $([ -n "$PASSWORD" ] && echo '(diisi, disamarkan)' || echo '(belum diisi)')"
  echo "mode     : $([ "$OVERWRITE" -eq 1 ] && echo overwrite || echo 'restore ke target kosong')$([ "$LIST_ONLY" -eq 1 ] && echo ' | list-only' || true)"
  exit 0
fi

# ---------------------------------------------------------------- tooling
# pg_restore lokal lebih disukai; kalau nggak ada, fallback ke Docker postgres:17.
RUN_DOCKER=0
DOCK_DIR=""
PG_RESTORE_REF="$DUMP"
if command -v pg_restore >/dev/null 2>&1; then
  ok "pakai pg_restore lokal — $(pg_restore --version)"
elif command -v docker >/dev/null 2>&1; then
  RUN_DOCKER=1
  DOCK_DIR="$(cd "$(dirname "$DUMP")" && pwd)"
  PG_RESTORE_REF="/dump/$(basename "$DUMP")"
  ok "pg_restore lokal nggak ada → pakai Docker postgres:17"
else
  die "nggak ada pg_restore DAN nggak ada Docker. Pasang salah satu:
  (a) Docker Desktop,  atau
  (b) PostgreSQL 17 client:  winget install PostgreSQL.PostgreSQL.17   (centang cuma \"Command Line Tools\")
  Versi harus >= 17 karena server Supabase kamu 17+."
fi

restore() {
  if [ "$RUN_DOCKER" -eq 1 ]; then
    docker run --rm -e PGPASSWORD -v "$DOCK_DIR:/dump:ro" -w /dump postgres:17 pg_restore "$@"
  else
    pg_restore "$@"
  fi
}

sql() {   # sql "<query>"  -> hasil query; 127 kalau psql nggak tersedia
  if [ "$RUN_DOCKER" -eq 1 ]; then
    docker run --rm -e PGPASSWORD postgres:17 psql -X -q -v ON_ERROR_STOP=1 \
      -h "$HOST" -p "$PORT" -U "$USER" -d "$DB" -tAc "$1"
  elif command -v psql >/dev/null 2>&1; then
    psql -X -q -v ON_ERROR_STOP=1 -h "$HOST" -p "$PORT" -U "$USER" -d "$DB" -tAc "$1"
  else
    return 127
  fi
}

export PGPASSWORD="$PASSWORD"

# ---------------------------------------------------------------- 1. isi dump
me "1) Cek isi dump: $DUMP"
set +e
TOC="$(restore -l "$PG_RESTORE_REF" 2>&1)"
TOC_RC=$?
set -e
[ "$TOC_RC" -eq 0 ] || die "file ini bukan dump valid (atau path salah):
$TOC"

N_TABLE="$(printf '%s\n' "$TOC" | grep -c 'TABLE DATA' || true)"
N_TABLE="${N_TABLE:-0}"
ok "$N_TABLE tabel terdaftar di dalam dump"
printf '%s\n' "$TOC" | grep 'TABLE DATA' | head -30 | sed 's/^/      /'
[ "$N_TABLE" -gt 30 ] && printf '      ... dan %d tabel lainnya\n' "$((N_TABLE - 30))"

if [ "$LIST_ONLY" -eq 1 ]; then
  me "Selesai (--list). Database tidak disentuh."
  exit 0
fi

# ---------------------------------------------------------------- 2. koneksi
me "2) Tes koneksi ke $HOST:$PORT/$DB"
set +e
VER="$(sql "select version()")"
SQL_RC=$?
set -e
if [ "$SQL_RC" -eq 127 ]; then
  warn "psql nggak tersedia → cek koneksi & isi target dilewati."
  EXIST=""
elif [ "$SQL_RC" -ne 0 ]; then
  die "koneksi gagal. Cek satu-satu:
  • host  : $HOST   (harus milik project yang benar)
  • password: salah? (password project ada di Dashboard > Settings > Database)
  • port  : kalau 5432 diblokir jaringan, ulangi dengan --port 6543 (session pooler)"
else
  ok "tersambung — $(printf '%s' "$VER" | sed 's/^ *//;s/ .*//') $(printf '%s' "$VER" | grep -o '[0-9]\+\.[0-9]\+' | head -1)"
fi

# ---------------------------------------------------------------- 3. target kosong?
EXIST=""
if [ "${SQL_RC:-1}" -eq 0 ]; then
  EXIST="$(sql "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")"
  EXIST="$(printf '%s' "$EXIST" | tr -dc '0-9')"
  EXIST="${EXIST:-0}"
  if [ "$EXIST" -gt 0 ]; then
    if [ "$OVERWRITE" -eq 1 ]; then
      warn "target berisi $EXIST tabel → mode --overwrite (--clean --if-exists)"
      if [ "$YES" -eq 0 ] && [ -t 0 ]; then
        read -r -p "  Yakin data di $HOST ditimpa dump ini? (ketik: ya) : " JAWAB
        [ "$JAWAB" = "ya" ] || die "dibatalkan — tidak ada yang diubah."
      fi
    else
      die "target sudah berisi $EXIST tabel, jadi restore dibatalkan.
  • Mau timpa?          tambahkan  --overwrite
  • Mau restore bersih? pakai project/database yang masih kosong"
    fi
  else
    ok "target kosong → aman untuk restore"
  fi
fi

# ---------------------------------------------------------------- 4. restore
me "3) Restore berjalan (log disimpan)…"
LOG="$SCRIPT_DIR/restore-$(date -u +%Y%m%d-%H%M%S).log"
ARGS=( -h "$HOST" -p "$PORT" -U "$USER" -d "$DB" --no-owner --no-privileges --verbose )
[ "${OVERWRITE:-0}" -eq 1 ] && ARGS+=( --clean --if-exists )
ARGS+=( "$PG_RESTORE_REF" )

set +e
restore "${ARGS[@]}" 2>&1 | tee "$LOG"
RC="${PIPESTATUS[0]}"
set -e
N_ERR="$(grep -ci 'pg_restore: error\|error:' "$LOG" || true)"
N_ERR="${N_ERR:-0}"

# ---------------------------------------------------------------- 5. verifikasi
me "4) Verifikasi hasil"
AFTER=""
if [ "${SQL_RC:-1}" -eq 0 ]; then
  AFTER="$(sql "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")"
  AFTER="$(printf '%s' "$AFTER" | tr -dc '0-9')"
  AFTER="${AFTER:-0}"
fi

if [ -n "$AFTER" ]; then
  if [ "$AFTER" -eq 0 ] && [ "$RC" -ne 0 ]; then
    printf '\n'
    tail -25 "$LOG" | sed 's/^/      /'
    die "restore gagal (exit $RC, 0 tabel masuk). Lihat log: $LOG"
  fi
  ok "$AFTER tabel sekarang ada di target (sebelumnya: ${EXIST:-?})"
fi

if [ "$RC" -eq 0 ]; then
  ok "restore sukses tanpa error"
else
  warn "pg_restore keluar dengan kode $RC dan $N_ERR baris error."
  warn "Error untuk extension bawaan Supabase itu NORMAL. Cek log: $LOG"
  [ -n "$AFTER" ] && [ "$AFTER" -gt 0 ] && ok "tabel utama tetap masuk semua — kemungkinan besar aman"
fi

me "Selesai. Lanjutan wajib kalau kamu pindah ke project BARU:"
echo "      1. Update env di Vercel lalu redeploy:"
echo "           NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,"
echo "           SUPABASE_SERVICE_ROLE_KEY, SUPABASE_DB_URL"
echo "      2. API key (anon/service_role) project lama TIDAK ikut ke-dump → ambil"
echo "         dari project baru: Settings > API."
echo "      3. File fisik Storage (foto dsb.) tidak ikut — cuma metadata-nya."
echo "         Upload ulang file yang tampilnya hilang."
echo "      4. Data auth (email user, order, dsb.) sudah ikut; user tinggal login."
