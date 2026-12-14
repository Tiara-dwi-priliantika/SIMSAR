import { api, sesi } from './api.js';
import { flash, tampilkanFlash, toast } from './ui.js';

lucide.createIcons();
tampilkanFlash();

// Sudah login: langsung ke dashboard
if (sesi.token()) location.replace('app.html');
const alasan = new URLSearchParams(location.search).get('sesi');
if (alasan) {
  const p = document.getElementById('pesan-sesi');
  p.hidden = false;
  if (alasan === 'nonaktif') p.lastChild.textContent = 'Akun kamu dinonaktifkan oleh admin sekolah. Hubungi admin untuk mengaktifkannya kembali.';
}

const forms = { masuk: document.getElementById('form-masuk'), daftar: document.getElementById('form-daftar') };

function pilihTab(nama) {
  document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === nama));
  Object.entries(forms).forEach(([k, f]) => (f.hidden = k !== nama));
  forms[nama].querySelector('input').focus();
}
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
  history.replaceState(null, '', b.dataset.tab === 'daftar' ? '#daftar' : location.pathname + location.search);
  pilihTab(b.dataset.tab);
}));
if (location.hash === '#daftar') pilihTab('daftar');
addEventListener('hashchange', () => pilihTab(location.hash === '#daftar' ? 'daftar' : 'masuk'));

document.querySelectorAll('.lihat-sandi').forEach((b) => b.addEventListener('click', () => {
  const input = b.previousElementSibling;
  const tampil = input.type === 'password';
  input.type = tampil ? 'text' : 'password';
  b.setAttribute('aria-label', tampil ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
  b.innerHTML = `<i data-lucide="${tampil ? 'eye-off' : 'eye'}" class="icon-sm"></i>`;
  lucide.createIcons();
}));

/** Kirim form: validasi bawaan browser + pesan error per kolom dari server. */
function pasang(form, validasi, kirim) {
  const error = form.querySelector('[data-error]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    form.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
    const data = Object.fromEntries(new FormData(form));
    const salah = validasi(data, form);
    if (salah) {
      error.textContent = salah.pesan;
      salah.el?.setAttribute('aria-invalid', 'true');
      salah.el?.focus();
      return;
    }
    const tombol = form.querySelector('[type=submit]');
    const teks = tombol.textContent;
    tombol.disabled = true;
    tombol.textContent = 'Memproses...';
    try {
      await kirim(data);
    } catch (err) {
      error.textContent = err.message;
      const kolom = err.errors && Object.keys(err.errors)[0];
      form.elements[kolom]?.setAttribute('aria-invalid', 'true');
      toast(err.message, 'error');
    } finally {
      tombol.disabled = false;
      tombol.textContent = teks;
    }
  });
}

const emailValid = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);

pasang(forms.masuk, (d, f) => {
  if (!emailValid(d.email)) return { pesan: 'Masukkan alamat email yang valid.', el: f.email };
  if (!d.password) return { pesan: 'Kata sandi wajib diisi.', el: f.password };
}, async (d) => {
  const res = await api.post('/auth/login', d);
  sesi.simpan(res.access_token, res.user);
  flash(`Berhasil masuk. Selamat datang, ${res.user.nama}.`);
  location.href = 'app.html';
});

pasang(forms.daftar, (d, f) => {
  if (!d.nama.trim()) return { pesan: 'Nama lengkap wajib diisi.', el: f.nama };
  if (!/^[0-9]{5,30}$/.test(d.nis_nip)) return { pesan: 'NIS/NIP berupa 5–30 digit angka.', el: f.nis_nip };
  if (!emailValid(d.email)) return { pesan: 'Masukkan alamat email yang valid.', el: f.email };
  if (d.password.length < 8) return { pesan: 'Kata sandi minimal 8 karakter.', el: f.password };
  if (d.password !== d.password_confirmation) return { pesan: 'Ulangi kata sandi belum sama.', el: f.password_confirmation };
}, async (d) => {
  const res = await api.post('/auth/register', d);
  sesi.simpan(res.access_token, res.user);
  flash('Akun berhasil dibuat. Kamu sudah bisa mengirim laporan.');
  location.href = 'app.html';
});
