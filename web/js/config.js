// Alamat API terpusat: lokal otomatis ke backend di laptop, online ke Render.
const lokal = ['localhost', '127.0.0.1', ''].includes(location.hostname);

// Ganti URL Render di bawah setelah layanan simsar-api dibuat.
export const API_URL = lokal
  ? `http://${location.hostname || '127.0.0.1'}:8000/api`
  : 'https://simsar-api-q9zd.onrender.com/api';

// Sama dengan DamageReport::KATEGORI di backend dan daftar di aplikasi Flutter.
export const KATEGORI = [
  'Meja dan Kursi', 'Komputer dan Laptop', 'Peralatan Laboratorium', 'Lampu dan Listrik',
  'Pintu dan Jendela', 'Toilet dan Sanitasi', 'Proyektor', 'Lainnya',
];

export const LOKASI = [
  'Ruang Kelas 10A', 'Ruang Kelas 10B', 'Ruang Kelas 11A', 'Ruang Kelas 11B', 'Ruang Kelas 12A',
  'Ruang Kelas 12B', 'Laboratorium Komputer', 'Perpustakaan', 'Ruang Guru', 'Toilet', 'Halaman Sekolah',
];

export const STATUS = ['Menunggu', 'Diproses', 'Selesai'];
