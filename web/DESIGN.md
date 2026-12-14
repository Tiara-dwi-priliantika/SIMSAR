# Sistem desain SIMSAR (web)

Sumber token: `src/app.css` (blok `@theme`). Build: `npm install` lalu `npm run build` → `css/simsar.css` (ikut di-commit karena Render tidak menjalankan build).

## Warna

| Token | Nilai | Dipakai untuk |
|---|---|---|
| `navy` | `#123B5D` | Sidebar, tombol utama, judul merek |
| `blue` | `#2F80C0` | Tautan, fokus keyboard, status Diproses |
| `canvas` | `#F7F9FC` | Latar halaman |
| `surface` | `#FFFFFF` | Panel, tabel, form |
| `ink` / `muted` | `#0F172A` / `#5B6676` | Teks utama / teks pendukung |
| `line` / `line-strong` | `#E2E8F0` / `#CBD5E1` | Garis panel / garis input |
| `wait`, `proc`, `done` | teks gelap di atas `*-bg` lembut | Status Menunggu, Diproses, Selesai (lolos kontras AA) |
| `danger` | `#B42318` | Error dan aksi berbahaya, laporan yang menunggu 7 hari atau lebih |
| `gold` | `#C8942B` | Emas lambang sekolah. Hanya aksen: penanda menu aktif dan cincin avatar profil. Tidak untuk teks. |

Titik warna status (`wait-dot`, `proc-dot`, `done-dot`) hanya untuk grafik dan jalur status, tidak untuk teks.

## Tipografi

Plus Jakarta Sans untuk teks. IBM Plex Mono (kelas `.kode`) untuk kode laporan dan NIS/NIP supaya mudah dicocokkan. Angka dan tanggal memakai `.num` (`tabular-nums`). Tidak ada label huruf kapital semua dan tidak ada emoji sebagai ikon; ikon memakai Lucide.

## Komponen

- `.panel`: wadah putih bergaris tipis. Prioritas utama (antrean Menunggu, kartu Menunggu verifikasi) diberi latar `wait-bg`, bukan kartu yang sama dengan metrik lain.
- `.track`: jalur status 3 langkah, dipakai di tabel, beranda, dan detail.
- `.kepala`: kepala setiap halaman. Judul, satu kalimat konteks yang berisi data nyata (mis. "9 laporan menunggu, yang paling lama masuk 8 hari lalu"), dan aksi utama. Di desktop judul ada di sini; topbar menampilkan tanggal hari ini.
- `pita()` (`.pita`): tiga angka status dengan satu batang proporsi. Menggantikan kartu statistik seragam; Menunggu selalu ditonjolkan.
- Baris tabel diberi garis warna status di tepi kiri (`tr[data-status]`).
- Pelacak "Laporan terakhirmu" di beranda pelapor dan pratinjau laporan di halaman Buat laporan memakai bahasa visual jalur status yang sama.
- Lambang sekolah dipakai samar (opacity 7–12%) hanya di area navy: sidebar, kartu sambutan, kepala kartu profil.
- `.chip-wait|proc|done`: label status.
- `.btn-primary`, `.btn-ghost`, `.btn-danger`, `.btn-sm`.
- `.input`, `.field`, `.label`, `.hint`, `.error-text`; input salah diberi `aria-invalid="true"`.
- `.toast`: balasan untuk setiap aksi (berhasil hijau, gagal merah). Fungsi `toast()` dan `flash()` di `js/ui.js`.
- `.drawer` (detail laporan), `.lightbox` (foto), `.confirm`: semuanya `<dialog>`, tertutup dengan Esc.
- Grafik `donat()` dan `batang()` di `js/ui.js`: setiap irisan/batang bisa disorot, difokus dengan Tab, atau diketuk untuk melihat nama, jumlah, dan persentase.

## State halaman

Setiap halaman data punya tampilan memuat (skeleton), kosong (dengan arahan aksi), dan gagal (dengan tombol Coba lagi).

## Gerak

Satu animasi pembuka di hero landing. Gerak lain hanya menjawab aksi pengguna: toast masuk, panel detail bergeser. Semua dimatikan bila `prefers-reduced-motion: reduce`.

## Keamanan tampilan

Semua data dari server disisipkan lewat template `html```, yang meng-escape nilai, untuk mencegah XSS. Token JWT disimpan di `localStorage` dan dikirim sebagai header `Authorization`, bukan cookie.
