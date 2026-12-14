import { API_URL } from './config.js';
import { sesi } from './api.js';
import { donat, html, render } from './ui.js';

lucide.createIcons();

// Tutup menu HP setelah tautan dipilih
document.querySelectorAll('#site-menu a').forEach((a) => a.addEventListener('click', () => {
  const m = document.getElementById('site-menu');
  if (m.matches(':popover-open')) m.hidePopover();
}));

// Sudah login: tombol masuk langsung ke dashboard
if (sesi.token()) {
  document.querySelectorAll('a[href="masuk.html"]').forEach((a) => {
    a.href = 'app.html';
    if (/Masuk Sistem/.test(a.textContent)) a.textContent = 'Buka Dashboard';
  });
}

// Ringkasan: angka agregat asli dari database (tanpa data pribadi)
const WARNA = ['#FFFFFF', '#7DB9E8', '#F2994A', '#5FD08E', '#F2C94C', '#9AAFC4', '#C4B5FD', '#FCA5A5'];
try {
  const res = await fetch(`${API_URL}/public/stats`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(res.status);
  const s = await res.json();
  const per = Object.fromEntries(s.per_status.map((x) => [x.status, x.jumlah]));
  document.querySelectorAll('[data-angka]').forEach((el) => {
    el.textContent = el.dataset.angka === 'total' ? s.total : per[el.dataset.angka] ?? 0;
  });
  const wadah = document.getElementById('donat-kategori');
  if (!s.total) {
    render(wadah, html`<p class="py-10 text-center text-white/70">Belum ada laporan yang masuk.</p>`);
  } else {
    donat(wadah, s.per_kategori.map((k, i) => ({ label: k.nama, value: k.jumlah, color: WARNA[i % WARNA.length] })), { judul: 'Sarana rusak per kategori', gelap: true });
  }
} catch {
  render(document.getElementById('donat-kategori'), html`<p class="py-10 text-center text-white/70">Ringkasan belum dapat dimuat. Coba muat ulang halaman beberapa saat lagi.</p>`);
  document.getElementById('ket-ringkasan').textContent = 'Server SIMSAR sedang tidak dapat dihubungi.';
}
