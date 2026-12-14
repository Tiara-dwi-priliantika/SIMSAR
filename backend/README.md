# SIMSAR Backend (REST API Laravel)

API untuk aplikasi Android SIMSAR dan website admin. Satu backend, satu database.

## Menjalankan di laptop

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret
touch database/database.sqlite
php artisan migrate --seed      # data contoh, HANYA untuk lokal
php artisan serve               # http://localhost:8000/api
php artisan test                # 14 test, termasuk matrix hak akses
```

Akun contoh dari seeder (lokal saja): `admin@simsar.test`, `rani@simsar.test`, `sari@simsar.test`.
Kata sandinya diambil dari `SEED_PASSWORD` di `.env`, bawaannya `simsar-lokal-123`.

## Endpoint

| Metode | Path | Siapa |
|---|---|---|
| POST | `/api/auth/register` | publik (selalu jadi `pengguna`) |
| POST | `/api/auth/login` | publik, maks 5x/menit per email+IP |
| POST | `/api/auth/refresh` | pemegang token (boleh yang sudah kedaluwarsa, maks 14 hari) |
| POST | `/api/auth/logout` | login |
| GET/PUT | `/api/me` | login, hanya profil sendiri |
| GET/POST | `/api/me/foto` | login |
| GET | `/api/reports?status=&q=` | pengguna: miliknya, admin: semua |
| POST | `/api/reports` (multipart, field `foto`) | login |
| GET | `/api/reports/{id}`, `/api/reports/{id}/foto` | pemilik atau admin |
| GET | `/api/notifications` | login |
| POST | `/api/notifications/{id}/read`, `/api/notifications/read-all` | pemilik notifikasi |
| PATCH | `/api/reports/{id}/status` | admin |
| GET | `/api/stats` | admin |
| GET | `/api/reports-export` (CSV) | admin |

Salah sandi saat login dibalas **422**, bukan 401, supaya aplikasi tidak mengira sesinya habis.

## Panduan deploy online (TiDB Cloud + Render)

### 1. Database di TiDB Cloud

> **Status (14 Des 2026): sudah dibuat dan sudah dimigrasi.**
> - Host: `gateway01.ap-southeast-1.prod.aws.tidbcloud.com`, port `4000`
> - Database: `db_simsar`
> - User aplikasi: `2JpBQJq6puDSH6s.user_simsar` (hak akses hanya ke `db_simsar`, bukan root)
> - Sandi user aplikasi **tidak ditulis di repo** (repo ini publik). Sandinya ada di `backend/.env.tidb` di laptop pengembang (diabaikan git). Salin dari sana ke `DB_PASSWORD` di Render.
> - Perintah dari laptop memakai file itu: `php artisan migrate --env=tidb --force`
> - Akun root TiDB jangan dipakai oleh aplikasi. Setelah deploy berhasil, sebaiknya ganti sandi root di TiDB Cloud.

Langkah awal yang sudah dijalankan (untuk referensi bila perlu membuat ulang):

Buka cluster di TiDB Cloud, pilih **SQL Editor**, lalu jalankan (ganti sandi):

```sql
CREATE DATABASE IF NOT EXISTS db_simsar;
CREATE USER 'user_simsar'@'%' IDENTIFIED BY 'password-kuat-unik';
GRANT ALL PRIVILEGES ON db_simsar.* TO 'user_simsar'@'%';
FLUSH PRIVILEGES;
```

Di TiDB Serverless, nama user otomatis diberi awalan, misalnya `2abcXYZ.user_simsar`. Lihat awalannya di tombol **Connect**.
Catat **Host** dan **Port 4000** dari tombol yang sama. Satu akun TiDB bisa dipakai banyak proyek karena database dan user-nya dipisah.

### 2. Backend di Render

1. Di Render pilih **New > Blueprint**, sambungkan repo `Tiara-dwi-priliantika/SIMSAR`. Render membaca `render.yaml` dan membuat `simsar-api` serta `simsar-web`.
   Kalau akun Render tidak punya akses ke repo Tiara, pakai **New > Web Service > Public Git Repository** dengan URL repo, Root Directory `backend`, Runtime Docker, lalu isi semua variabel dari `render.yaml` secara manual.
2. Isi variabel rahasia di `simsar-api > Environment`:
   - `APP_KEY`: hasil `php artisan key:generate --show` di laptop
   - `APP_URL`: `https://simsar-api.onrender.com` (sesuaikan dengan nama service)
   - `DB_HOST`, `DB_USERNAME`, `DB_PASSWORD`: dari langkah 1
   - `CORS_ALLOWED_ORIGINS`: URL `simsar-web`, misalnya `https://simsar-web.onrender.com`
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD`: akun admin pertama, dibuat otomatis saat start
3. Deploy. `docker-start.sh` menjalankan `migrate --force` (tanpa seed), membuat admin, lalu menyalakan Apache.
4. Cek `https://simsar-api.onrender.com/up` (harus 200).

Base URL API untuk Flutter dan web: `https://simsar-api.onrender.com/api`.

### Catatan paket gratis Render

- Server tidur setelah 15 menit tanpa akses. Panggilan pertama bisa makan waktu 30–60 detik, jadi timeout di aplikasi dibuat minimal 60 detik.
- **Disk Render gratis tidak permanen.** Foto laporan dan foto profil akan hilang setiap kali server di-deploy ulang atau restart. Data di database tetap aman. Untuk foto permanen, pasang Render Disk (berbayar) di `/var/www/html/storage/app/private`, atau pindahkan ke penyimpanan S3/Cloudinary dengan mengganti `FILESYSTEM_DISK`.
