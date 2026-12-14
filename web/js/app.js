import { api, sesi, wajibMasuk } from './api.js';
import { KATEGORI, LOKASI, STATUS } from './config.js';
import {
  WARNA_KATEGORI, WARNA_STATUS, batang, chipStatus, donat, flash, html, ikon, inisial, jalurStatus,
  konfirmasi, pita, raw, render, sejak, tampilkanFlash, tanggal, tanggalJam, toast,
} from './ui.js';

let akun = wajibMasuk();
const $ = (s, el = document) => el.querySelector(s);
const halaman = $('#halaman');
const admin = () => akun?.role === 'admin';
// Guru memakai NIP (18 digit) atau NUPTK (16 digit); siswa memakai NIS/NISN (10 digit)
const jenisPelapor = (nis) => (String(nis || '').length >= 16 ? 'Guru' : 'Siswa');
const labelAkun = () => (admin() ? 'Pengelola sarana dan prasarana' : `Pelapor · ${jenisPelapor(akun.nis_nip)}`);

/* ---------- Kerangka: menu, akun, notifikasi ---------- */
const MENU = {
  admin: [
    ['beranda', 'Beranda', 'layout-dashboard'],
    ['laporan', 'Kelola laporan', 'clipboard-list'],
    ['statistik', 'Statistik', 'chart-pie'],
    ['pengguna', 'Kelola akun', 'users-round'],
    ['notifikasi', 'Notifikasi', 'bell'],
    ['profil', 'Profil', 'user-round'],
  ],
  pengguna: [
    ['beranda', 'Beranda', 'layout-dashboard'],
    ['lapor', 'Buat laporan', 'camera'],
    ['laporan', 'Laporan saya', 'clipboard-list'],
    ['notifikasi', 'Notifikasi', 'bell'],
    ['profil', 'Profil', 'user-round'],
  ],
};

function kerangka() {
  $('#peran').textContent = labelAkun();
  render($('#menu'), html`${MENU[admin() ? 'admin' : 'pengguna'].map(([id, label, ic]) => html`
    <a class="nav-link" href="#/${id}" data-menu="${id}">${ikon(ic)}<span>${label}</span>${id === 'laporan' && admin() ? raw('<span class="nav-badge" id="badge-menunggu" hidden></span>') : ''}</a>`)}`);
  $('#nama-akun').textContent = akun.nama;
  $('#email-akun').textContent = akun.email;
  pasangAvatar($('#avatar'));
}

async function pasangAvatar(el, besar = false) {
  el.textContent = inisial(akun.nama);
  if (!akun.ada_foto_profil) return;
  try {
    const url = URL.createObjectURL(await api.blob('/me/foto'));
    el.innerHTML = html`<img src="${url}" alt="" class="h-full w-full object-cover">`.s;
  } catch { /* tetap tampil inisial */ }
  if (besar) el.classList.add('text-2xl');
}

async function segarkanLencana() {
  try {
    const n = await ambil('/notifications');
    const b = $('#badge-notif');
    b.hidden = !n.belum_dibaca;
    b.textContent = n.belum_dibaca > 9 ? '9+' : n.belum_dibaca;
    if (admin()) {
      const m = await ambil('/reports?status=Menunggu&per_page=1');
      const bm = $('#badge-menunggu');
      if (bm) { bm.hidden = !m.meta.total; bm.textContent = m.meta.total; }
    }
  } catch { /* lencana tidak penting untuk menghentikan halaman */ }
}

// Laci navigasi di layar kecil
const sidebar = $('#sidebar');
function laci(buka) {
  sidebar.classList.toggle('-translate-x-full', !buka);
  $('#latar-nav').hidden = !buka;
  $('#buka-nav').setAttribute('aria-expanded', buka);
}
$('#buka-nav').onclick = () => laci(true);
$('#latar-nav').onclick = () => laci(false);
addEventListener('keydown', (e) => e.key === 'Escape' && laci(false));

$('#keluar').onclick = async () => {
  if (!(await konfirmasi({ judul: 'Keluar dari SIMSAR?', pesan: 'Kamu perlu masuk lagi untuk mengirim atau mengelola laporan.', tombol: 'Keluar', bahaya: true }))) return;
  try { await api.post('/auth/logout'); } catch { /* tetap keluar di perangkat ini */ }
  bersihkanCache();
  sesi.hapus();
  flash('Kamu sudah keluar.');
  location.href = 'masuk.html';
};

/* ---------- State umum: memuat, kosong, gagal ---------- */
const memuat = (baris = 4) => html`<div class="space-y-3" aria-busy="true" aria-label="Memuat">${Array.from({ length: baris }, () => raw('<div class="skeleton h-14"></div>'))}</div>`;
const kosong = (ic, judul, teks, aksi = '') => html`<div class="grid place-items-center px-6 py-14 text-center">
  <span class="grid h-12 w-12 place-items-center rounded-full bg-sky text-navy">${ikon(ic)}</span>
  <p class="mt-4 font-semibold">${judul}</p><p class="mt-1 max-w-sm text-sm text-muted">${teks}</p>${aksi}</div>`;

function gagal(el, err, ulang) {
  render(el, html`<div class="panel grid place-items-center px-6 py-14 text-center">
    <span class="grid h-12 w-12 place-items-center rounded-full bg-danger-bg text-danger">${ikon('wifi-off')}</span>
    <p class="mt-4 font-semibold">Data tidak dapat dimuat</p><p class="mt-1 max-w-sm text-sm text-muted">${err.message}</p>
    <button class="btn-ghost mt-5" type="button" data-ulang>${ikon('rotate-cw', 'icon-sm')}Coba lagi</button></div>`);
  $('[data-ulang]', el).onclick = ulang;
}

/* ---------- Data dengan cache: halaman yang pernah dibuka tampil seketika, lalu diperbarui di belakang ---------- */
// Cache disimpan di sessionStorage (per tab, per akun) supaya setelah refresh halaman tetap tampil seketika
const KUNCI_CACHE = 'simsar_cache';
const cache = new Map((() => {
  try {
    const c = JSON.parse(sessionStorage.getItem(KUNCI_CACHE));
    return c?.akun === akun?.id ? c.isi : [];
  } catch { return []; }
})());
let tundaSimpan;
const simpanCache = () => {
  clearTimeout(tundaSimpan);
  tundaSimpan = setTimeout(() => {
    try { sessionStorage.setItem(KUNCI_CACHE, JSON.stringify({ akun: akun?.id, isi: [...cache] })); } catch { /* kuota penuh: cache tetap di memori */ }
  }, 200);
};
const isiCache = (p, data) => { cache.set(p, data); simpanCache(); };
const bersihkanCache = () => { cache.clear(); sessionStorage.removeItem(KUNCI_CACHE); };
// Ambil data ke cache tanpa menampilkan apa pun; permintaan yang sama tidak dikirim dua kali
const sedangAmbil = new Map();
function ambil(p) {
  if (!sedangAmbil.has(p)) sedangAmbil.set(p, api.get(p).then((d) => { isiCache(p, d); return d; }).finally(() => sedangAmbil.delete(p)));
  return sedangAmbil.get(p);
}

function muat(el, paths, tampil, ulang) {
  const lama = paths.map((p) => cache.get(p));
  const adaLama = lama.every(Boolean);
  if (adaLama) tampil(...lama);
  else render(el, memuat());
  return Promise.all(paths.map(ambil))
    .then((baru) => {
      // el terlepas = pengguna sudah pindah halaman; data lama tidak boleh menimpa halaman baru
      if (el.isConnected && (!adaLama || JSON.stringify(baru) !== JSON.stringify(lama))) tampil(...baru);
    })
    .catch((err) => {
      if (!el.isConnected) return;
      if (adaLama) toast(`Data belum diperbarui: ${err.message}`, 'error');
      else gagal(el, err, ulang);
    });
}

// Isi cache semua halaman menu (termasuk filter status) sekaligus setelah halaman pertama tampil
function prefetch() {
  const daftar = ['', ...STATUS].map((s) => `/reports?per_page=15&page=1${s ? `&status=${s}` : ''}`);
  const paths = admin()
    ? ['/stats', '/reports?status=Menunggu&per_page=100', '/notifications', ...daftar]
    : ['/reports?per_page=100', '/notifications', ...daftar];
  paths.filter((p) => !cache.has(p)).forEach((p) => ambil(p).catch(() => {}));
}

/* ---------- Foto terlindungi token ---------- */
function muatFoto(root = document) {
  root.querySelectorAll('img[data-foto]').forEach(async (img) => {
    try {
      img.src = URL.createObjectURL(await api.blob(img.dataset.foto));
    } catch {
      img.replaceWith(Object.assign(document.createElement('p'), { className: 'rounded-lg bg-canvas p-6 text-center text-sm text-muted', textContent: 'Foto tidak tersedia.' }));
    }
  });
}

/* ---------- Bagian umum halaman ---------- */
const kepala = (judul, teks, aksi = '') => html`<div class="kepala"><div><h2>${judul}</h2>${teks ? html`<p>${teks}</p>` : ''}</div>
  ${aksi ? html`<div class="flex shrink-0 flex-wrap gap-2">${aksi}</div>` : ''}</div>`;
const nomorInduk = (nis) => (String(nis || '').length >= 16 ? 'NIP' : 'NIS');
const hariMenunggu = (iso) => Math.floor((Date.now() - new Date(iso)) / 864e5);

/* ---------- Daftar laporan (dipakai beranda & halaman laporan) ---------- */
const barisLaporan = (r) => html`<tr data-buka="${r.id}" data-status="${r.status}">
  <td><button type="button" class="kode whitespace-nowrap text-navy hover:underline" data-buka="${r.id}">${r.kode}</button></td>
  <td><span class="block font-medium">${r.kategori}</span><span class="text-xs text-muted">${r.lokasi}</span></td>
  ${admin() ? html`<td class="hidden md:table-cell"><span class="block">${r.pelapor?.nama}</span><span class="text-xs text-muted">${jenisPelapor(r.pelapor?.nis_nip)} <span class="kode text-xs">${r.pelapor?.nis_nip}</span></span></td>` : ''}
  <td class="num hidden whitespace-nowrap text-muted sm:table-cell">${tanggal(r.created_at)}</td>
  <td class="w-40"><div class="grid gap-1.5">${chipStatus(r.status)}${jalurStatus(r.status)}</div></td></tr>`;

const tabelLaporan = (data) => html`<div class="overflow-x-auto"><table class="table">
  <thead><tr><th scope="col">Kode</th><th scope="col">Sarana dan lokasi</th>
  ${admin() ? raw('<th scope="col" class="hidden md:table-cell">Pelapor</th>') : ''}
  <th scope="col" class="hidden sm:table-cell">Tanggal lapor</th><th scope="col">Status</th></tr></thead>
  <tbody>${data.map(barisLaporan)}</tbody></table></div>`;

function pasangBukaDetail(root) {
  root.querySelectorAll('[data-buka]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      bukaDetail(+el.dataset.buka);
    });
    // Detail sudah diambil saat kursor/jari mendekat, jadi panel terbuka tanpa menunggu
    el.addEventListener('pointerenter', () => { const p = `/reports/${el.dataset.buka}`; if (!cache.has(p)) ambil(p).catch(() => {}); }, { once: true });
  });
}

/* ---------- Halaman: Beranda ---------- */
function beranda(el) {
  if (admin()) {
    return muat(el, ['/stats', '/reports?status=Menunggu&per_page=100'], (stat, antre) => {
      const jumlah = Object.fromEntries(stat.per_status.map((s) => [s.status, s.jumlah]));
      const antrean = antre.data.slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); // paling lama menunggu di atas
      render(el, html`
        <div class="mb-6"><h2 class="text-2xl font-bold">Halo, ${akun.nama}</h2>
          <p class="mt-1 text-muted">${jumlah.Menunggu ? `${jumlah.Menunggu} laporan menunggu verifikasi. Mulai dari yang paling lama.` : 'Semua laporan sudah diverifikasi.'}</p></div>
        <section class="panel" aria-labelledby="judul-antre">
            <div class="flex items-center justify-between border-b border-line px-5 py-4">
              <h3 id="judul-antre" class="font-bold">Perlu diverifikasi</h3>
              <a href="#/laporan?status=Menunggu" class="text-sm font-semibold text-blue hover:underline">Lihat semua</a>
            </div>
            ${antrean.length ? html`<ul class="divide-y divide-line">${antrean.slice(0, 7).map((r) => html`
              <li data-buka="${r.id}" class="flex cursor-pointer items-center gap-4 px-5 py-3.5 hover:bg-canvas">
                <span class="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-wait-bg text-wait">${ikon('clock-3')}</span>
                <div class="min-w-0 flex-1"><p class="truncate font-medium">${r.kategori} · ${r.lokasi}</p>
                  <p class="truncate text-sm text-muted">${r.deskripsi}</p></div>
                <div class="hidden text-right text-xs sm:block"><p class="num font-semibold text-wait">${sejak(r.created_at)}</p><p class="kode text-muted">${r.kode}</p></div>
                <button type="button" class="btn-ghost btn-sm">Periksa</button></li>`)}</ul>`
            : kosong('circle-check', 'Antrean kosong', 'Tidak ada laporan baru yang menunggu. Laporan baru akan muncul di sini.')}
        </section>
        <div class="mt-6 grid gap-6 lg:grid-cols-2">
            <section class="panel p-5" aria-labelledby="judul-status">
              <div class="flex items-baseline justify-between"><h3 id="judul-status" class="font-bold">Status semua laporan</h3><span class="num text-sm text-muted">${stat.total} total</span></div>
              <div class="mt-4" id="donat-status"></div>
            </section>
            <section class="panel p-5" aria-labelledby="judul-kat">
              <h3 id="judul-kat" class="font-bold">Sarana paling sering rusak</h3>
              <div class="mt-4" id="batang-kat"></div>
            </section>
        </div>`);
      donat($('#donat-status', el), stat.per_status.map((s) => ({ label: s.status, value: s.jumlah, color: WARNA_STATUS[s.status] })), { judul: 'Status laporan' });
      batang($('#batang-kat', el), stat.per_kategori.slice(0, 5).map((k) => ({ label: k.nama, value: k.jumlah })));
      pasangBukaDetail(el);
    }, () => beranda(el));
  }
  return muat(el, ['/reports?per_page=100', '/notifications'], (lap, notif) => {
      const hitung = (s) => lap.data.filter((r) => r.status === s).length;
      render(el, html`
        <section class="flex flex-col gap-5 rounded-xl bg-navy p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div><h2 class="text-2xl font-bold">Halo, ${akun.nama}</h2>
            <p class="mt-1 text-white/75">Lihat fasilitas yang rusak? Kirim laporan dengan foto, kami kabari saat statusnya berubah.</p></div>
          <a href="#/lapor" class="btn shrink-0 bg-white text-navy hover:bg-sky">${ikon('camera', 'icon-sm')}Buat laporan</a>
        </section>
        <div class="mt-6 grid grid-cols-3 gap-3">
          ${STATUS.map((s) => html`<a href="#/laporan?status=${s}" class="panel lift flex items-center justify-between gap-2 p-4 sm:p-5">
            <div><p class="text-sm text-muted">${s}</p><p class="num mt-1 text-2xl font-bold sm:text-3xl">${hitung(s)}</p></div><span class="hidden sm:block">${chipStatus(s)}</span></a>`)}
        </div>
        <div class="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <section class="panel" aria-labelledby="judul-lap">
            <div class="flex items-center justify-between border-b border-line px-5 py-4"><h3 id="judul-lap" class="font-bold">Laporan terbaru saya</h3>
              <a href="#/laporan" class="text-sm font-semibold text-blue hover:underline">Lihat semua</a></div>
            ${lap.data.length ? tabelLaporan(lap.data.slice(0, 5)) : kosong('clipboard-list', 'Belum ada laporan', 'Laporan yang kamu kirim akan muncul di sini beserta statusnya.', html`<a href="#/lapor" class="btn-primary mt-5">Buat laporan pertama</a>`)}
          </section>
          <section class="panel" aria-labelledby="judul-notif">
            <div class="flex items-center justify-between border-b border-line px-5 py-4"><h3 id="judul-notif" class="font-bold">Kabar terbaru</h3>
              <a href="#/notifikasi" class="text-sm font-semibold text-blue hover:underline">Semua</a></div>
            ${notif.data.length ? html`<ul class="divide-y divide-line">${notif.data.slice(0, 4).map((n) => html`
              <li class="px-5 py-3.5 ${n.dibaca ? '' : 'bg-sky/60'}"><p class="text-sm font-semibold">${n.judul}</p><p class="text-sm text-muted">${n.pesan}</p>
              <p class="num mt-1 text-xs text-muted">${tanggalJam(n.created_at)}</p></li>`)}</ul>`
            : kosong('bell', 'Belum ada kabar', 'Notifikasi muncul saat sarpras mengubah status laporanmu.')}
          </section>
        </div>`);
    pasangBukaDetail(el);
  }, () => beranda(el));
}

/* ---------- Halaman: Daftar laporan (cari, filter, halaman, ekspor) ---------- */
function laporan(el, query) {
  const f = { status: query.get('status') || '', q: query.get('q') || '', page: +query.get('page') || 1 };
  render(el, html`
    ${admin()
      ? kepala('Kelola laporan', 'Cari, saring, lalu buka laporan untuk memverifikasi dan memperbarui statusnya.', html`<button id="ekspor" type="button" class="btn-ghost">${ikon('download', 'icon-sm')}Ekspor CSV</button>`)
      : kepala('Laporan saya', 'Semua laporan yang pernah kamu kirim. Buka salah satu untuk melihat riwayat dan keterangan sarpras.', html`<a href="#/lapor" class="btn-primary">${ikon('camera', 'icon-sm')}Buat laporan</a>`)}
    <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div class="seg overflow-x-auto" role="group" aria-label="Filter status">
        ${['', ...STATUS].map((s) => html`<button type="button" data-status="${s}" aria-pressed="${f.status === s}">${s || 'Semua'}</button>`)}
      </div>
      <form id="cari" class="relative lg:w-80" role="search">
        <label for="q" class="sr-only">Cari laporan</label>
        <span class="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted">${ikon('search', 'icon-sm')}</span>
        <input id="q" name="q" type="search" class="input pl-9" placeholder="Cari lokasi, kategori, deskripsi" value="${f.q}">
      </form>
    </div>
    <section class="panel mt-4 overflow-hidden" id="hasil" aria-live="polite"></section>`);

  const ubah = (baru) => {
    const p = new URLSearchParams({ ...f, ...baru });
    [...p.keys()].forEach((k) => !p.get(k) && p.delete(k));
    location.hash = `#/laporan${p.size ? `?${p}` : ''}`;
  };
  el.querySelectorAll('[data-status]').forEach((b) => (b.onclick = () => ubah({ status: b.dataset.status, page: '' })));
  $('#cari', el).onsubmit = (e) => { e.preventDefault(); ubah({ q: $('#q', el).value.trim(), page: '' }); };
  if ($('#ekspor', el)) $('#ekspor', el).onclick = () => ekspor(f);

  const hasil = $('#hasil', el);
  const p = new URLSearchParams({ per_page: 15, page: f.page });
  if (f.status) p.set('status', f.status);
  if (f.q) p.set('q', f.q);
  return muat(hasil, [`/reports?${p}`], (res) => {
    if (!res.data.length) {
      const adaFilter = f.status || f.q;
      render(hasil, adaFilter
        ? kosong('search-x', 'Tidak ada laporan yang cocok', 'Coba kata kunci lain atau pilih status Semua.')
        : kosong('clipboard-list', 'Belum ada laporan', admin() ? 'Laporan dari siswa dan guru akan muncul di sini.' : 'Kirim laporan pertamamu dari menu Buat laporan.', admin() ? '' : html`<a href="#/lapor" class="btn-primary mt-5">Buat laporan</a>`));
      return;
    }
    const { current_page: hal, last_page: akhir, total } = res.meta;
    render(hasil, html`${tabelLaporan(res.data)}
      <div class="flex items-center justify-between gap-3 bg-canvas/60 px-4 py-3 text-sm text-muted">
        <p class="num">${total} laporan, halaman ${hal} dari ${akhir}</p>
        <div class="flex gap-2">
          <button type="button" class="btn-ghost btn-sm" data-hal="${hal - 1}" ${hal <= 1 ? raw('disabled') : ''}>${ikon('chevron-left', 'icon-sm')}Sebelumnya</button>
          <button type="button" class="btn-ghost btn-sm" data-hal="${hal + 1}" ${hal >= akhir ? raw('disabled') : ''}>Berikutnya${ikon('chevron-right', 'icon-sm')}</button>
        </div></div>`);
    hasil.querySelectorAll('[data-hal]').forEach((b) => (b.onclick = () => ubah({ page: b.dataset.hal })));
    pasangBukaDetail(hasil);
  }, () => laporan(el, query));
}

async function ekspor(f) {
  try {
    const p = new URLSearchParams();
    if (f.status) p.set('status', f.status);
    if (f.q) p.set('q', f.q);
    const url = URL.createObjectURL(await api.blob(`/reports-export?${p}`));
    Object.assign(document.createElement('a'), { href: url, download: `rekap-laporan-simsar-${new Date().toISOString().slice(0, 10)}.csv` }).click();
    URL.revokeObjectURL(url);
    toast('File CSV rekap laporan berhasil diunduh.');
  } catch (err) {
    toast(`Ekspor gagal: ${err.message}`, 'error');
  }
}

/* ---------- Panel detail laporan + verifikasi admin ---------- */
const dialogDetail = $('#detail');
dialogDetail.addEventListener('click', (e) => e.target === dialogDetail && dialogDetail.close());

async function bukaDetail(id) {
  const path = `/reports/${id}`;
  const lama = cache.get(path);
  if (lama) tampilDetail(lama.data);
  else render(dialogDetail, html`<div class="p-6">${memuat(5)}</div>`);
  if (!dialogDetail.open) dialogDetail.showModal();
  try {
    const baru = await ambil(path);
    // Perbarui hanya bila berubah dan admin tidak sedang mengisi form
    const sedangIsi = dialogDetail.contains(document.activeElement) && document.activeElement.closest('form');
    if (dialogDetail.open && (!lama || (JSON.stringify(baru) !== JSON.stringify(lama) && !sedangIsi))) tampilDetail(baru.data);
  } catch (err) {
    if (lama) return toast(`Detail belum diperbarui: ${err.message}`, 'error');
    render(dialogDetail, html`<div class="p-6">${kosong('circle-alert', 'Laporan tidak dapat dibuka', err.message)}
      <button type="button" class="btn-ghost mx-auto mt-2 flex" data-tutup>Tutup</button></div>`);
    $('[data-tutup]', dialogDetail).onclick = () => dialogDetail.close();
  }
}

function tampilDetail(r) {
    render(dialogDetail, html`
      <div class="flex h-full flex-col">
        <header class="flex items-start gap-3 border-b border-line px-6 py-4">
          <div class="min-w-0 flex-1"><p class="num text-sm font-semibold text-muted">${r.kode}</p>
            <h2 id="detail-judul" class="text-xl font-bold">${r.kategori}</h2></div>
          ${chipStatus(r.status)}
          <button type="button" class="btn-ghost btn-sm" data-tutup aria-label="Tutup panel">${ikon('x', 'icon-sm')}</button>
        </header>
        <div class="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          ${r.ada_foto ? html`<button type="button" class="block w-full overflow-hidden rounded-lg bg-canvas" data-perbesar aria-label="Perbesar foto kerusakan">
            <img data-foto="/reports/${r.id}/foto" alt="Foto kerusakan ${r.kategori} di ${r.lokasi}" class="max-h-72 w-full object-cover"></button>` : html`<p class="rounded-lg bg-canvas p-5 text-center text-sm text-muted">Laporan ini dikirim tanpa foto.</p>`}
          <dl class="grid grid-cols-[8.5rem_1fr] gap-x-4 gap-y-2.5 text-sm">
            <dt class="text-muted">Lokasi</dt><dd class="font-medium">${r.lokasi}</dd>
            <dt class="text-muted">Pelapor</dt><dd class="font-medium">${r.pelapor?.nama} <span class="font-normal text-muted">· ${jenisPelapor(r.pelapor?.nis_nip)}</span>
              <span class="num block text-xs font-normal text-muted">${r.pelapor?.nis_nip ? `${String(r.pelapor.nis_nip).length >= 16 ? 'NIP' : 'NIS'} ${r.pelapor.nis_nip}` : ''}</span></dd>
            <dt class="text-muted">Dilaporkan</dt><dd class="num">${tanggalJam(r.created_at)}</dd>
            <dt class="text-muted">Selesai</dt><dd class="num">${r.tanggal_penyelesaian ? tanggal(r.tanggal_penyelesaian) : 'Belum selesai'}</dd>
          </dl>
          <div><h3 class="text-sm font-semibold">Deskripsi kerusakan</h3><p class="mt-1 text-sm text-ink/85">${r.deskripsi}</p></div>
          <div><h3 class="text-sm font-semibold">Keterangan penanganan</h3>
            <p class="mt-1 text-sm ${r.keterangan_penanganan ? 'text-ink/85' : 'text-muted'}">${r.keterangan_penanganan || 'Belum ada keterangan dari sarpras.'}</p></div>
          <div><h3 class="text-sm font-semibold">Riwayat status</h3>
            <ol class="mt-3 space-y-4 border-l-2 border-line pl-5">${(r.riwayat_status || []).slice().reverse().map((l) => html`
              <li class="relative"><span class="absolute top-1.5 -left-[1.6rem] h-3 w-3 rounded-full ring-4 ring-surface" style="background:${WARNA_STATUS[l.status_baru]}"></span>
                <p class="text-sm font-semibold">${l.status_lama ? `${l.status_lama} → ${l.status_baru}` : 'Laporan dikirim'}</p>
                ${l.keterangan ? html`<p class="text-sm text-muted">${l.keterangan}</p>` : ''}
                <p class="num text-xs text-muted">${tanggalJam(l.waktu || l.created_at)}${l.oleh ? ` · ${l.oleh}` : ''}</p></li>`)}</ol></div>
          <section aria-labelledby="judul-tanggapan"><h3 id="judul-tanggapan" class="text-sm font-semibold">Tanggapan</h3>
            ${(r.tanggapan || []).length ? html`<ul class="mt-3 space-y-3">${r.tanggapan.map((t) => {
              const sendiri = t.pengirim?.id === akun.id;
              return html`<li class="max-w-[85%] rounded-lg px-4 py-3 text-sm ${sendiri ? 'ml-auto bg-sky' : 'bg-canvas'}">
                <p class="text-xs font-semibold ${t.pengirim?.role === 'admin' ? 'text-navy' : 'text-muted'}">${sendiri ? 'Kamu' : (t.pengirim?.nama || 'Akun dihapus')}${t.pengirim?.role === 'admin' && !sendiri ? ' · Sarpras' : ''}</p>
                <p class="mt-1 whitespace-pre-line text-ink/90">${t.isi}</p>
                <p class="num mt-1 text-xs text-muted">${tanggalJam(t.created_at)}</p></li>`;
            })}</ul>` : html`<p class="mt-1 text-sm text-muted">${admin() ? 'Belum ada tanggapan. Tanyakan detail ke pelapor bila perlu.' : 'Belum ada tanggapan. Tambahkan informasi untuk sarpras bila perlu.'}</p>`}
            <form id="form-tanggapan" class="mt-3 grid gap-2" novalidate>
              <label for="t-isi" class="sr-only">Tulis tanggapan</label>
              <textarea id="t-isi" name="isi" rows="2" maxlength="1000" class="input" placeholder="${admin() ? 'Contoh: Kursi nomor berapa yang rusak?' : 'Contoh: Kursinya di baris paling belakang.'}"></textarea>
              <button type="submit" class="btn-ghost btn-sm justify-self-end">${ikon('send', 'icon-sm')}Kirim tanggapan</button>
            </form></section>
          ${!admin() && r.status === 'Menunggu' && r.pelapor?.id === akun.id ? html`<div class="flex flex-wrap gap-2 border-t border-line pt-5">
            <button type="button" class="btn-ghost btn-sm" data-ubah>${ikon('pencil', 'icon-sm')}Ubah laporan</button>
            <button type="button" class="btn-danger btn-sm" data-batal>${ikon('trash-2', 'icon-sm')}Batalkan laporan</button>
            <p class="w-full text-xs text-muted">Bisa diubah atau dibatalkan selama sarpras belum memprosesnya.</p></div>` : ''}
        </div>
        ${admin() ? html`<form id="form-status" class="grid gap-4 border-t border-line bg-canvas px-6 py-5" novalidate>
          <h3 class="font-bold">Verifikasi dan perbarui status</h3>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="field"><label class="label" for="f-status">Status</label>
              <select id="f-status" name="status" class="input">${STATUS.map((s) => html`<option ${s === r.status ? raw('selected') : ''}>${s}</option>`)}</select></div>
            <div class="field" id="wadah-tgl"><label class="label" for="f-tgl">Tanggal selesai</label>
              <input id="f-tgl" name="tanggal_penyelesaian" type="date" class="input num" value="${r.tanggal_penyelesaian || new Date().toISOString().slice(0, 10)}"></div>
          </div>
          <div class="field"><label class="label" for="f-ket">Keterangan penanganan</label>
            <textarea id="f-ket" name="keterangan_penanganan" rows="3" maxlength="1000" class="input" placeholder="Contoh: kursi dibawa ke bengkel, kembali hari Jumat.">${r.keterangan_penanganan || ''}</textarea>
            <span class="hint">Keterangan ini terlihat oleh pelapor.</span></div>
          <button type="submit" class="btn-primary justify-self-start">Simpan perubahan</button>
        </form>` : ''}
      </div>`);
    $('[data-tutup]', dialogDetail).onclick = () => dialogDetail.close();
    muatFoto(dialogDetail);
    const perbesar = $('[data-perbesar]', dialogDetail);
    if (perbesar) perbesar.onclick = () => bukaLightbox($('img', perbesar));
    const ft = $('#form-tanggapan', dialogDetail);
    ft.onsubmit = async (e) => {
      e.preventDefault();
      const isi = ft.isi.value.trim();
      if (!isi) return ft.isi.focus();
      const tombol = $('[type=submit]', ft);
      tombol.disabled = true;
      try {
        const { data } = await api.post(`/reports/${r.id}/tanggapan`, { isi });
        isiCache(`/reports/${r.id}`, { data });
        tampilDetail(data);
        toast(admin() ? 'Tanggapan terkirim ke pelapor.' : 'Tanggapan terkirim ke sarpras.');
      } catch (err) {
        toast(err.message, 'error');
        tombol.disabled = false;
      }
    };
    const tUbah = $('[data-ubah]', dialogDetail);
    if (tUbah) tUbah.onclick = () => tampilUbah(r);
    const tBatal = $('[data-batal]', dialogDetail);
    if (tBatal) tBatal.onclick = async () => {
      if (!await konfirmasi({ judul: `Batalkan laporan ${r.kode}?`, pesan: 'Laporan beserta fotonya akan dihapus dan tidak bisa dikembalikan.', tombol: 'Ya, batalkan', bahaya: true })) return;
      try {
        await api.del(`/reports/${r.id}`);
        bersihkanCache();
        dialogDetail.close();
        toast(`Laporan ${r.kode} dibatalkan.`);
        rute();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    const form = $('#form-status', dialogDetail);
    if (form) {
      const tgl = () => ($('#wadah-tgl', form).hidden = form.status.value !== 'Selesai');
      form.status.onchange = tgl;
      tgl();
      form.onsubmit = async (e) => {
        e.preventDefault();
        const tombol = $('[type=submit]', form);
        tombol.disabled = true;
        tombol.textContent = 'Menyimpan...';
        try {
          const isi = { status: form.status.value, keterangan_penanganan: form.keterangan_penanganan.value.trim() || null };
          if (isi.status === 'Selesai') isi.tanggal_penyelesaian = form.tanggal_penyelesaian.value || null;
          await api.patch(`/reports/${r.id}/status`, isi);
          bersihkanCache();
          toast(isi.status === r.status ? `Keterangan laporan ${r.kode} disimpan.` : `Status ${r.kode} diubah menjadi ${isi.status}. Pelapor sudah diberi tahu.`);
          dialogDetail.close();
          rute();
          segarkanLencana();
        } catch (err) {
          toast(err.message, 'error');
          tombol.disabled = false;
          tombol.textContent = 'Simpan perubahan';
        }
      };
    }
}

/* Ubah laporan oleh pelapor (selama Menunggu); foto tetap kecuali diganti */
function tampilUbah(r) {
  const lokasiDaftar = LOKASI.includes(r.lokasi);
  render(dialogDetail, html`<form id="form-ubah" class="flex h-full flex-col" novalidate>
    <header class="flex items-start gap-3 border-b border-line px-6 py-4">
      <div class="min-w-0 flex-1"><p class="num text-sm font-semibold text-muted">${r.kode}</p><h2 id="detail-judul" class="text-xl font-bold">Ubah laporan</h2></div>
      <button type="button" class="btn-ghost btn-sm" data-kembali aria-label="Batal mengubah">${ikon('x', 'icon-sm')}</button></header>
    <div class="flex-1 space-y-5 overflow-y-auto px-6 py-5">
      <div class="field"><label class="label" for="u-kat">Sarana yang rusak</label>
        <select id="u-kat" name="kategori" class="input">${KATEGORI.map((k) => html`<option ${k === r.kategori ? raw('selected') : ''}>${k}</option>`)}</select></div>
      <div class="field"><label class="label" for="u-lok">Lokasi</label>
        <select id="u-lok" name="lokasi_pilih" class="input">${LOKASI.map((k) => html`<option ${k === r.lokasi ? raw('selected') : ''}>${k}</option>`)}<option value="lain" ${lokasiDaftar ? '' : raw('selected')}>Lokasi lainnya</option></select></div>
      <div class="field" id="u-wadah-lain" ${lokasiDaftar ? raw('hidden') : ''}><label class="label" for="u-lain">Nama lokasi</label>
        <input id="u-lain" name="lokasi_lain" class="input" maxlength="100" value="${lokasiDaftar ? '' : r.lokasi}"></div>
      <div class="field"><label class="label" for="u-desk">Deskripsi kerusakan</label>
        <textarea id="u-desk" name="deskripsi" rows="5" maxlength="500" class="input">${r.deskripsi}</textarea></div>
      <div class="field"><label class="label" for="u-foto">Ganti foto (opsional)</label>
        <input id="u-foto" name="foto" type="file" accept="image/jpeg,image/png,image/webp" class="input">
        <span class="hint">Kosongkan bila foto lama tetap dipakai.</span></div>
      <p class="error-text" data-error role="alert"></p>
    </div>
    <footer class="flex gap-2 border-t border-line bg-canvas px-6 py-4">
      <button type="submit" class="btn-primary">Simpan perubahan</button>
      <button type="button" class="btn-ghost" data-kembali>Batal</button></footer></form>`);
  const f = $('#form-ubah', dialogDetail);
  dialogDetail.querySelectorAll('[data-kembali]').forEach((b) => (b.onclick = () => tampilDetail(r)));
  f.lokasi_pilih.onchange = () => ($('#u-wadah-lain', f).hidden = f.lokasi_pilih.value !== 'lain');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const lokasi = f.lokasi_pilih.value === 'lain' ? f.lokasi_lain.value.trim() : f.lokasi_pilih.value;
    const salah = !lokasi ? 'Pilih atau tulis lokasi kerusakan.' : f.deskripsi.value.trim().length < 10 ? 'Deskripsi minimal 10 karakter supaya jelas.'
      : f.foto.files[0]?.size > 5 * 1024 * 1024 ? 'Ukuran foto lebih dari 5 MB.' : '';
    $('[data-error]', f).textContent = salah;
    if (salah) return;
    const tombol = $('[type=submit]', f);
    tombol.disabled = true;
    tombol.textContent = 'Menyimpan...';
    try {
      const data = new FormData();
      data.append('kategori', f.kategori.value);
      data.append('lokasi', lokasi);
      data.append('deskripsi', f.deskripsi.value.trim());
      if (f.foto.files[0]) data.append('foto', await kecilkanFoto(f.foto.files[0]));
      const { data: baru } = await api.post(`/reports/${r.id}`, data);
      bersihkanCache();
      isiCache(`/reports/${r.id}`, { data: baru });
      tampilDetail(baru);
      toast(`Laporan ${r.kode} diperbarui.`);
      rute();
    } catch (err) {
      $('[data-error]', f).textContent = err.message;
      tombol.disabled = false;
      tombol.textContent = 'Simpan perubahan';
    }
  };
}

const lightbox = $('#lightbox');
lightbox.addEventListener('click', () => lightbox.close());
function bukaLightbox(img) {
  lightbox.innerHTML = html`<img src="${img.src}" alt="${img.alt}" class="max-h-[92dvh] max-w-[92vw] rounded-xl object-contain">`.s;
  lightbox.showModal();
}

/* ---------- Kecilkan foto sebelum diunggah (hemat kuota database & cepat di sinyal lemah) ---------- */
async function kecilkanFoto(file, sisiMaks = 1600) {
  try {
    const bmp = await createImageBitmap(file);
    const skala = Math.min(1, sisiMaks / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * skala), height: Math.round(bmp.height * skala) });
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
    return blob && blob.size < file.size ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file; // browser lama: kirim apa adanya, server tetap membatasi 5 MB
  }
}

/* ---------- Halaman: Buat laporan (pengguna) ---------- */
function lapor(el) {
  if (admin()) return (location.hash = '#/laporan');
  render(el, html`
    ${kepala('Laporkan kerusakan', 'Isi sejelas mungkin dan sertakan foto, supaya sarpras bisa langsung tahu apa yang perlu diperbaiki.')}
    <form id="form-lapor" class="grid grid-cols-[minmax(0,1fr)] gap-6" novalidate>
      <section class="panel grid content-start gap-5 p-6">
        <div class="grid gap-5 sm:grid-cols-2">
          <div class="field"><label class="label" for="l-kat">Sarana yang rusak</label>
            <select id="l-kat" name="kategori" class="input" required><option value="">Pilih kategori</option>${KATEGORI.map((k) => html`<option>${k}</option>`)}</select></div>
          <div class="field"><label class="label" for="l-lok">Lokasi</label>
            <select id="l-lok" name="lokasi_pilih" class="input" required><option value="">Pilih lokasi</option>${LOKASI.map((k) => html`<option>${k}</option>`)}<option value="lain">Lokasi lainnya</option></select></div>
        </div>
        <div class="field" id="wadah-lain" hidden><label class="label" for="l-lain">Nama lokasi</label>
          <input id="l-lain" name="lokasi_lain" class="input" maxlength="100" placeholder="Contoh: Ruang OSIS"></div>
        <div class="field"><label class="label" for="l-desk">Deskripsi kerusakan</label>
          <textarea id="l-desk" name="deskripsi" rows="5" maxlength="500" class="input" required placeholder="Apa yang rusak, sejak kapan, dan seberapa mengganggu?"></textarea>
          <span class="hint num" id="hitung">0 / 500 karakter</span></div>
      </section>
        <section class="panel p-6">
          <h3 class="font-bold">Foto kerusakan</h3><p class="mt-1 text-sm text-muted">Wajib. JPG, PNG, atau WEBP, maksimal 5 MB. Foto dari dekat dan dari jauh sama-sama membantu.</p>
          <label for="l-foto" id="area-foto" class="mt-4 grid min-h-48 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-line-strong bg-canvas p-4 text-center text-sm text-muted transition-colors hover:border-blue">
            <span class="grid justify-items-center gap-2">${ikon('image-plus')}<span><span class="font-semibold text-blue">Pilih foto</span> dari perangkat</span></span>
          </label>
          <input id="l-foto" name="foto" type="file" accept="image/jpeg,image/png,image/webp" class="sr-only">
        </section>
        <section class="panel p-6" aria-labelledby="judul-pratinjau">
          <h3 id="judul-pratinjau" class="font-bold">Pratinjau laporan</h3>
          <p class="mt-1 text-sm text-muted">Seperti ini laporanmu tampil di antrean sarpras.</p>
          <div id="pratinjau" class="mt-4" aria-live="polite"></div>
        </section>
        <div class="grid gap-3">
          <p class="error-text" data-error role="alert"></p>
          <button type="submit" class="btn-primary justify-self-start">${ikon('send', 'icon-sm')}Kirim laporan</button>
        </div>
    </form>`);
  const form = $('#form-lapor', el);
  const error = $('[data-error]', form);
  const lokasiDipilih = () => (form.lokasi_pilih.value === 'lain' ? form.lokasi_lain.value.trim() : form.lokasi_pilih.value);
  const pratinjau = () => render($('#pratinjau', form), html`<div class="rounded-lg border border-line border-l-4 border-l-wait-dot p-4">
    <div class="flex items-start justify-between gap-3"><div class="min-w-0">
      <p class="truncate font-semibold ${form.kategori.value ? '' : 'text-muted'}">${form.kategori.value || 'Sarana belum dipilih'}</p>
      <p class="truncate text-sm ${lokasiDipilih() ? 'text-ink' : 'text-muted'}">${lokasiDipilih() || 'Lokasi belum dipilih'}</p></div>${chipStatus('Menunggu')}</div>
    <p class="mt-3 line-clamp-3 text-sm ${form.deskripsi.value.trim() ? 'text-ink/85' : 'text-muted'}">${form.deskripsi.value.trim() || 'Deskripsi kerusakan akan tampil di sini.'}</p>
    <p class="mt-3 border-t border-line pt-3 text-xs text-muted">Pelapor: <span class="font-semibold text-ink">${akun.nama}</span>, ${jenisPelapor(akun.nis_nip)}</p></div>`);
  pratinjau();
  form.kategori.onchange = pratinjau;
  form.lokasi_lain.oninput = pratinjau;
  form.lokasi_pilih.onchange = () => { $('#wadah-lain', form).hidden = form.lokasi_pilih.value !== 'lain'; pratinjau(); };
  form.deskripsi.oninput = () => { $('#hitung', form).textContent = `${form.deskripsi.value.length} / 500 karakter`; pratinjau(); };
  form.foto.onchange = () => {
    const file = form.foto.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast('Ukuran foto lebih dari 5 MB. Pilih foto yang lebih kecil.', 'error'); form.foto.value = ''; return; }
    render($('#area-foto', form), html`<img src="${URL.createObjectURL(file)}" alt="Pratinjau foto kerusakan" class="max-h-72 rounded-md object-contain"><span class="mt-2 text-xs">Klik untuk ganti foto</span>`);
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const lokasi = form.lokasi_pilih.value === 'lain' ? form.lokasi_lain.value.trim() : form.lokasi_pilih.value;
    const cek = [
      [!form.kategori.value, 'Pilih sarana yang rusak.', form.kategori],
      [!lokasi, 'Pilih atau tulis lokasi kerusakan.', form.lokasi_pilih.value === 'lain' ? form.lokasi_lain : form.lokasi_pilih],
      [form.deskripsi.value.trim().length < 10, 'Deskripsi minimal 10 karakter supaya jelas.', form.deskripsi],
      [!form.foto.files[0], 'Tambahkan foto kerusakan sebagai bukti.', form.foto],
    ].find(([salah]) => salah);
    form.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
    if (cek) {
      error.textContent = cek[1];
      cek[2].setAttribute('aria-invalid', 'true');
      (cek[2] === form.foto ? $('#area-foto', form) : cek[2]).focus?.();
      return;
    }
    error.textContent = '';
    const data = new FormData();
    data.append('kategori', form.kategori.value);
    data.append('lokasi', lokasi);
    data.append('deskripsi', form.deskripsi.value.trim());
    const tombol = $('[type=submit]', form);
    tombol.disabled = true;
    tombol.textContent = 'Mengirim...';
    try {
      data.append('foto', await kecilkanFoto(form.foto.files[0]));
      const { data: r } = await api.post('/reports', data);
      bersihkanCache();
      toast(`Laporan ${r.kode} terkirim.`);
      render(el, html`<section class="panel mx-auto max-w-lg p-8 text-center">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-done-bg text-done">${ikon('circle-check')}</span>
        <h2 class="mt-4 text-2xl font-bold">Laporan terkirim</h2>
        <p class="mt-2 text-muted">Nomor laporanmu <strong class="num text-ink">${r.kode}</strong>. Status awalnya Menunggu, dan kamu akan mendapat notifikasi saat sarpras memprosesnya.</p>
        <div class="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" class="btn-primary" data-buka-baru>Lihat detail laporan</button>
          <a href="#/beranda" class="btn-ghost">Kembali ke beranda</a></div></section>`);
      $('[data-buka-baru]', el).onclick = () => bukaDetail(r.id);
    } catch (err) {
      error.textContent = err.message;
      toast(`Laporan gagal dikirim: ${err.message}`, 'error');
      tombol.disabled = false;
      render(tombol, html`${ikon('send', 'icon-sm')}Kirim laporan`);
    }
  };
}

/* ---------- Halaman: Statistik (admin) ---------- */
function statistik(el) {
  if (!admin()) return (location.hash = '#/beranda');
  return muat(el, ['/stats'], (s) => {
    const kat = s.per_kategori[0];
    const lok = s.per_lokasi[0];
    render(el, html`
      ${kepala('Statistik laporan', s.total
        ? `${s.total} laporan tercatat. Paling banyak tentang ${kat?.nama?.toLowerCase()}, dan ${lok?.nama} paling sering melapor. Sorot grafik untuk rinciannya.`
        : 'Belum ada laporan yang tercatat.',
        html`<button id="ekspor-stat" type="button" class="btn-ghost">${ikon('download', 'icon-sm')}Ekspor CSV</button>`)}
      <div id="g-status"></div>
      <div class="mt-6 grid gap-6 lg:grid-cols-2">
        <section class="panel p-5"><h3 class="font-bold">Laporan per kategori sarana</h3><div class="mt-4" id="g-kat"></div></section>
        <section class="panel p-5"><h3 class="font-bold">Lokasi dengan laporan terbanyak</h3><div class="mt-4" id="g-lok"></div></section>
      </div>`);
    pita($('#g-status', el), s.per_status.map((x) => ({ label: x.status, value: x.jumlah })));
    donat($('#g-kat', el), s.per_kategori.map((x, i) => ({ label: x.nama, value: x.jumlah, color: WARNA_KATEGORI[i % WARNA_KATEGORI.length] })), { judul: 'Laporan per kategori' });
    batang($('#g-lok', el), s.per_lokasi.map((x) => ({ label: x.nama, value: x.jumlah })), { warna: '#123B5D' });
    $('#ekspor-stat', el).onclick = () => ekspor({});
  }, () => statistik(el));
}

/* ---------- Halaman: Kelola akun (admin) ---------- */
function pengguna(el, query) {
  if (!admin()) return (location.hash = '#/beranda');
  const f = { q: query.get('q') || '', role: query.get('role') || '', aktif: query.get('aktif') || '', page: +query.get('page') || 1 };
  const FILTER = [['', '', 'Semua'], ['role', 'pengguna', 'Pelapor'], ['role', 'admin', 'Admin'], ['aktif', '0', 'Nonaktif']];
  const dipilih = ([k, v]) => (k ? f[k] === v : !f.role && !f.aktif);
  render(el, html`
    ${kepala('Kelola akun', 'Nonaktifkan akun yang disalahgunakan, beri peran admin ke petugas sarpras, atau buat sandi sementara untuk pengguna yang lupa.',
      html`<button id="ekspor-akun" type="button" class="btn-ghost">${ikon('download', 'icon-sm')}Ekspor CSV</button>`)}
    <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div class="seg overflow-x-auto" role="group" aria-label="Filter akun">
        ${FILTER.map((x) => html`<button type="button" data-k="${x[0]}" data-v="${x[1]}" aria-pressed="${dipilih(x)}">${x[2]}</button>`)}
      </div>
      <form id="cari-akun" class="relative lg:w-80" role="search">
        <label for="qa" class="sr-only">Cari akun</label>
        <span class="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted">${ikon('search', 'icon-sm')}</span>
        <input id="qa" type="search" class="input pl-9" placeholder="Cari nama, email, NIS/NIP" value="${f.q}">
      </form>
    </div>
    <section class="panel mt-4 overflow-hidden" id="hasil-akun" aria-live="polite"></section>`);

  const ubah = (baru) => {
    const p = new URLSearchParams({ ...f, ...baru });
    [...p.keys()].forEach((k) => !p.get(k) && p.delete(k));
    location.hash = `#/pengguna${p.size ? `?${p}` : ''}`;
  };
  el.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => ubah({ role: '', aktif: '', page: '', ...(b.dataset.k ? { [b.dataset.k]: b.dataset.v } : {}) })));
  $('#cari-akun', el).onsubmit = (e) => { e.preventDefault(); ubah({ q: $('#qa', el).value.trim(), page: '' }); };
  const filterUrl = () => {
    const p = new URLSearchParams();
    ['q', 'role', 'aktif'].forEach((k) => f[k] && p.set(k, f[k]));
    return p;
  };
  $('#ekspor-akun', el).onclick = async () => {
    try {
      const url = URL.createObjectURL(await api.blob(`/users-export?${filterUrl()}`));
      Object.assign(document.createElement('a'), { href: url, download: `daftar-pengguna-simsar-${new Date().toISOString().slice(0, 10)}.csv` }).click();
      URL.revokeObjectURL(url);
      toast('File CSV daftar akun berhasil diunduh.');
    } catch (err) {
      toast(`Ekspor gagal: ${err.message}`, 'error');
    }
  };

  const hasil = $('#hasil-akun', el);
  const p = filterUrl();
  p.set('per_page', 15);
  p.set('page', f.page);
  const path = `/users?${p}`;
  const segarkan = () => { [...cache.keys()].filter((k) => k.startsWith('/users')).forEach((k) => cache.delete(k)); simpanCache(); pengguna(el, query); };
  return muat(hasil, [path], (res) => {
    if (!res.data.length) return render(hasil, kosong('users-round', 'Tidak ada akun yang cocok', 'Coba kata kunci lain atau pilih filter Semua.'));
    const { current_page: hal, last_page: akhir, total } = res.meta;
    render(hasil, html`<div class="overflow-x-auto"><table class="table">
      <thead><tr><th scope="col">Nama</th><th scope="col" class="hidden md:table-cell">Jenis</th><th scope="col" class="hidden sm:table-cell">Laporan</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Aksi</span></th></tr></thead>
      <tbody>${res.data.map((u) => html`<tr class="cursor-default">
        <td><span class="block font-medium">${u.nama}${u.id === akun.id ? html` <span class="text-xs font-normal text-muted">(kamu)</span>` : ''}</span><span class="block text-xs text-muted">${u.email}</span></td>
        <td class="hidden md:table-cell"><span class="block">${u.jenis}</span><span class="kode text-xs text-muted">${u.nis_nip || ''}</span></td>
        <td class="num hidden sm:table-cell">${u.jumlah_laporan}</td>
        <td>${u.is_active ? raw('<span class="chip-done">Aktif</span>') : raw('<span class="chip-wait">Nonaktif</span>')}</td>
        <td class="text-right">${u.id === akun.id ? '' : html`<div class="flex flex-wrap justify-end gap-1.5">
          <button type="button" class="btn-ghost btn-sm" data-aksi="aktif" data-id="${u.id}">${u.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
          <button type="button" class="btn-ghost btn-sm" data-aksi="peran" data-id="${u.id}">${u.role === 'admin' ? 'Jadikan pelapor' : 'Jadikan admin'}</button>
          <button type="button" class="btn-ghost btn-sm" data-aksi="sandi" data-id="${u.id}">Reset sandi</button></div>`}</td></tr>`)}</tbody></table></div>
      <div class="flex items-center justify-between gap-3 bg-canvas/60 px-4 py-3 text-sm text-muted">
        <p class="num">${total} akun, halaman ${hal} dari ${akhir}</p>
        <div class="flex gap-2">
          <button type="button" class="btn-ghost btn-sm" data-hal="${hal - 1}" ${hal <= 1 ? raw('disabled') : ''}>${ikon('chevron-left', 'icon-sm')}Sebelumnya</button>
          <button type="button" class="btn-ghost btn-sm" data-hal="${hal + 1}" ${hal >= akhir ? raw('disabled') : ''}>Berikutnya${ikon('chevron-right', 'icon-sm')}</button>
        </div></div>`);
    hasil.querySelectorAll('[data-hal]').forEach((b) => (b.onclick = () => ubah({ page: b.dataset.hal })));
    hasil.querySelectorAll('[data-aksi]').forEach((b) => (b.onclick = async () => {
      const u = res.data.find((x) => x.id === +b.dataset.id);
      try {
        if (b.dataset.aksi === 'aktif') {
          const ya = await konfirmasi(u.is_active
            ? { judul: `Nonaktifkan ${u.nama}?`, pesan: 'Akun ini langsung keluar dan tidak bisa masuk sampai diaktifkan lagi. Laporannya tetap tersimpan.', tombol: 'Nonaktifkan', bahaya: true }
            : { judul: `Aktifkan ${u.nama}?`, pesan: 'Akun ini bisa masuk dan mengirim laporan lagi.', tombol: 'Aktifkan' });
          if (!ya) return;
          await api.patch(`/users/${u.id}`, { is_active: !u.is_active });
          toast(`${u.nama} ${u.is_active ? 'dinonaktifkan' : 'diaktifkan'}.`);
        } else if (b.dataset.aksi === 'peran') {
          const jadiAdmin = u.role !== 'admin';
          const ya = await konfirmasi(jadiAdmin
            ? { judul: `Jadikan ${u.nama} admin?`, pesan: 'Admin bisa melihat semua laporan, mengubah status, dan mengelola akun lain.', tombol: 'Jadikan admin' }
            : { judul: `Jadikan ${u.nama} pelapor?`, pesan: 'Akses admin dicabut. Akun ini hanya bisa mengirim dan melihat laporannya sendiri.', tombol: 'Cabut admin', bahaya: true });
          if (!ya) return;
          await api.patch(`/users/${u.id}`, { role: jadiAdmin ? 'admin' : 'pengguna' });
          toast(`Peran ${u.nama} diubah menjadi ${jadiAdmin ? 'admin' : 'pelapor'}.`);
        } else {
          if (!await konfirmasi({ judul: `Reset sandi ${u.nama}?`, pesan: 'Sandi lama tidak berlaku lagi. Sandi sementara akan ditampilkan sekali untuk kamu berikan ke pemilik akun.', tombol: 'Buat sandi sementara', bahaya: true })) return;
          const { sandi_sementara: s } = await api.post(`/users/${u.id}/reset-sandi`);
          await konfirmasi({ judul: 'Sandi sementara', pesan: `Berikan sandi ini ke ${u.nama} (${u.email}): ${s} — minta ia segera menggantinya di halaman Profil. Sandi ini tidak ditampilkan lagi.`, tombol: 'Sudah dicatat' });
          return;
        }
        segarkan();
      } catch (err) {
        toast(err.message, 'error');
      }
    }));
  }, () => pengguna(el, query));
}

/* ---------- Halaman: Notifikasi ---------- */
function jenisNotif(n) {
  if (/selesai/i.test(n.judul)) return ['circle-check', 'bg-done-bg text-done'];
  if (/diproses/i.test(n.judul)) return ['wrench', 'bg-proc-bg text-proc'];
  if (/tanggapan/i.test(n.judul)) return ['message-circle', 'bg-sky text-navy'];
  if (/baru|menunggu/i.test(n.judul)) return ['inbox', 'bg-wait-bg text-wait'];
  return ['bell', 'bg-sky text-navy'];
}

const awalHari = (d) => new Date(d).setHours(0, 0, 0, 0);
function kelompokHari(iso) {
  const selisih = Math.round((awalHari(Date.now()) - awalHari(iso)) / 864e5);
  if (selisih <= 0) return 'Hari ini';
  if (selisih === 1) return 'Kemarin';
  if (selisih < 7) return 'Minggu ini';
  return 'Lebih lama';
}

function notifikasi(el) {
  return muat(el, ['/notifications'], (n) => {
    const grup = [];
    n.data.forEach((x) => {
      const nama = kelompokHari(x.created_at);
      if (grup.at(-1)?.[0] !== nama) grup.push([nama, []]);
      grup.at(-1)[1].push(x);
    });
    render(el, html`<div class="mx-auto max-w-3xl">
      ${kepala('Notifikasi', n.belum_dibaca ? `${n.belum_dibaca} notifikasi belum dibaca.` : 'Semua notifikasi sudah dibaca.',
        n.belum_dibaca ? html`<button id="baca-semua" type="button" class="btn-ghost">${ikon('check-check', 'icon-sm')}Tandai semua dibaca</button>` : '')}
      ${n.data.length ? grup.map(([nama, isi]) => html`<section class="mb-6" aria-label="${nama}">
        <h3 class="mb-2 text-sm font-semibold text-muted">${nama}</h3>
        <ul class="panel divide-y divide-line overflow-hidden">${isi.map((x) => {
          const [ic, warna] = jenisNotif(x);
          return html`<li><button type="button" data-notif="${x.id}" data-laporan="${x.laporan_id ?? ''}" class="flex w-full items-start gap-4 px-5 py-4 text-left transition-colors hover:bg-canvas ${x.dibaca ? '' : 'bg-sky/50'}">
            <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full ${warna}">${ikon(ic, 'icon-sm')}</span>
            <span class="min-w-0 flex-1"><span class="flex items-center gap-2 font-semibold">${x.judul}${x.dibaca ? '' : raw('<span class="titik-baru h-2 w-2 rounded-full bg-blue" aria-label="Belum dibaca"></span>')}</span>
              <span class="block text-sm text-muted">${x.pesan}</span>
              <span class="num mt-1 block text-xs text-muted">${tanggalJam(x.created_at)}</span></span>
            ${x.laporan_id ? html`<span class="self-center text-sm font-semibold text-blue">Buka</span>` : ''}</button></li>`;
        })}</ul></section>`)
      : html`<section class="panel">${kosong('bell', 'Belum ada notifikasi', admin() ? 'Kamu akan diberi tahu saat ada laporan baru.' : 'Kamu akan diberi tahu saat status laporanmu berubah.')}</section>`}
    </div>`);
    const semua = $('#baca-semua', el);
    if (semua) semua.onclick = async () => {
      try {
        await api.post('/notifications/read-all');
        toast('Semua notifikasi ditandai sudah dibaca.');
        bersihkanCache();
        notifikasi(el);
        segarkanLencana();
      } catch (err) { toast(err.message, 'error'); }
    };
    el.querySelectorAll('[data-notif]').forEach((b) => (b.onclick = async () => {
      api.post(`/notifications/${b.dataset.notif}/read`).then(() => { cache.delete('/notifications'); simpanCache(); segarkanLencana(); }).catch(() => {});
      b.classList.remove('bg-sky/50');
      b.querySelector('.titik-baru')?.remove();
      if (b.dataset.laporan) bukaDetail(+b.dataset.laporan);
    }));
  }, () => notifikasi(el));
}

/* ---------- Halaman: Profil ---------- */
function profil(el) {
  render(el, html`
    ${kepala('Profil', admin() ? 'Data akun pengelola sarana dan prasarana.' : 'Nama dan nomor induk ini yang terlihat oleh sarpras saat kamu melapor.')}
    <div class="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
      <section class="panel overflow-hidden lg:sticky lg:top-24">
        <div class="relative h-24 overflow-hidden bg-navy"><img src="img/logo.png" alt="" class="pointer-events-none absolute -top-8 -right-6 w-40 opacity-[.12] select-none"></div>
        <div class="-mt-12 grid justify-items-center gap-3 px-6 pb-5 text-center">
          <span id="avatar-besar" class="relative grid h-24 w-24 place-items-center overflow-hidden rounded-full bg-sky text-2xl font-bold text-navy ring-4 ring-gold"></span>
          <div><p class="text-lg font-bold">${akun.nama}</p><p class="text-sm text-muted">${labelAkun()}</p></div>
          <label class="btn-ghost btn-sm cursor-pointer" for="p-foto">${ikon('image-up', 'icon-sm')}Ganti foto profil</label>
          <input id="p-foto" type="file" accept="image/jpeg,image/png,image/webp" class="sr-only">
        </div>
        <dl class="grid gap-2.5 border-t border-line px-6 py-4 text-sm">
          <div class="flex justify-between gap-4"><dt class="text-muted">${nomorInduk(akun.nis_nip)}</dt>${akun.nis_nip ? html`<dd class="kode">${akun.nis_nip}</dd>` : raw('<dd class="text-muted">Belum diisi</dd>')}</div>
          <div class="flex justify-between gap-4"><dt class="text-muted">Email</dt><dd class="truncate">${akun.email}</dd></div>
        </dl>
        <div id="aktivitas" class="border-t border-line px-6 py-4"></div>
      </section>
      <div class="grid gap-6">
        <form id="form-profil" class="panel grid gap-5 p-6" novalidate>
          <div><h3 class="text-lg font-bold">Data akun</h3><p class="text-sm text-muted">Perubahan langsung berlaku di laporan berikutnya.</p></div>
          <div class="grid gap-5 sm:grid-cols-2">
            <div class="field"><label class="label" for="p-nama">Nama lengkap</label><input id="p-nama" name="nama" class="input" value="${akun.nama}" maxlength="100" required></div>
            <div class="field"><label class="label" for="p-nis">NIS atau NIP</label><input id="p-nis" name="nis_nip" class="input kode" value="${akun.nis_nip || ''}" inputmode="numeric"></div>
            <div class="field sm:col-span-2"><label class="label" for="p-email">Email</label><input id="p-email" name="email" type="email" class="input" value="${akun.email}" required></div>
          </div>
          <button type="submit" class="btn-primary justify-self-start">Simpan perubahan</button>
        </form>
        <form id="form-sandi" class="panel grid gap-5 p-6" novalidate>
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div><h3 class="text-lg font-bold">Kata sandi</h3><p class="text-sm text-muted">Ganti kata sandi secara berkala supaya akunmu tetap aman.</p></div>
            <button type="button" id="buka-sandi" class="btn-ghost" aria-expanded="false" aria-controls="isian-sandi">${ikon('key-round', 'icon-sm')}Ganti kata sandi</button>
          </div>
          <div id="isian-sandi" class="grid gap-5 border-t border-line pt-5" hidden>
          <p class="text-sm text-muted">Minimal 8 karakter. Kamu tetap masuk di perangkat ini setelah menggantinya.</p>
          <div class="grid gap-5 sm:grid-cols-3">
            <div class="field"><label class="label" for="s-lama">Kata sandi lama</label><input id="s-lama" name="password_lama" type="password" class="input" autocomplete="current-password"></div>
            <div class="field"><label class="label" for="s-baru">Kata sandi baru</label><input id="s-baru" name="password" type="password" class="input" autocomplete="new-password"></div>
            <div class="field"><label class="label" for="s-ulang">Ulangi kata sandi baru</label><input id="s-ulang" name="password_confirmation" type="password" class="input" autocomplete="new-password"></div>
          </div>
          <div class="flex gap-2"><button type="submit" class="btn-primary">Simpan kata sandi</button>
            <button type="button" id="batal-sandi" class="btn-ghost">Batal</button></div>
          </div>
        </form>
      </div>
    </div>`);
  pasangAvatar($('#avatar-besar', el), true);

  // Ringkasan aktivitas akun di kartu kiri
  const akt = $('#aktivitas', el);
  const angka = (judul, data) => render(akt, html`<p class="text-sm font-semibold">${judul}</p>
    <dl class="mt-3 grid grid-cols-3 gap-2 text-center">${data.map(([label, nilai]) => html`<div class="rounded-lg bg-canvas px-2 py-2.5">
      <dd class="num text-xl font-bold">${nilai}</dd><dt class="text-xs text-muted">${label}</dt></div>`)}</dl>`);
  if (admin()) {
    muat(akt, ['/stats'], (s) => {
      const j = Object.fromEntries(s.per_status.map((x) => [x.status, x.jumlah]));
      angka('Laporan di sekolah', [['Total', s.total], ['Menunggu', j.Menunggu || 0], ['Selesai', j.Selesai || 0]]);
    }, () => {});
  } else {
    muat(akt, ['/reports?per_page=100'], (lap) => {
      const h = (st) => lap.data.filter((r) => r.status === st).length;
      angka('Laporan kamu', [['Dikirim', lap.data.length], ['Diproses', h('Diproses')], ['Selesai', h('Selesai')]]);
    }, () => {});
  }

  const simpanAkun = (user) => { akun = user; sesi.simpan(null, user); kerangka(); };
  const kirimForm = (form, isi, pesanOk, setelah) => async (e) => {
    e.preventDefault();
    const tombol = $('[type=submit]', form);
    const teks = tombol.textContent;
    tombol.disabled = true;
    tombol.textContent = 'Menyimpan...';
    try {
      const res = await api.put('/me', isi());
      simpanAkun(res.user);
      toast(pesanOk);
      setelah?.();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      tombol.disabled = false;
      tombol.textContent = teks;
    }
  };
  const fp = $('#form-profil', el);
  fp.onsubmit = kirimForm(fp, () => ({ nama: fp.nama.value.trim(), email: fp.email.value.trim(), nis_nip: fp.nis_nip.value.trim() || null }), 'Profil berhasil disimpan.', () => profil(el));
  const fs = $('#form-sandi', el);
  const bukaSandi = (buka) => {
    $('#isian-sandi', fs).hidden = !buka;
    $('#buka-sandi', fs).hidden = buka;
    $('#buka-sandi', fs).setAttribute('aria-expanded', buka);
    if (buka) fs.password_lama.focus(); else fs.reset();
  };
  $('#buka-sandi', fs).onclick = () => bukaSandi(true);
  $('#batal-sandi', fs).onclick = () => bukaSandi(false);
  fs.onsubmit = (e) => {
    if (!fs.password_lama.value) { e.preventDefault(); return toast('Masukkan kata sandi lama.', 'error'); }
    if (fs.password.value.length < 8) { e.preventDefault(); return toast('Kata sandi baru minimal 8 karakter.', 'error'); }
    if (fs.password.value !== fs.password_confirmation.value) { e.preventDefault(); return toast('Ulangi kata sandi baru belum sama.', 'error'); }
    return kirimForm(fs, () => Object.fromEntries(new FormData(fs)), 'Kata sandi berhasil diganti.', () => bukaSandi(false))(e);
  };
  $('#p-foto', el).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast('Ukuran foto lebih dari 5 MB.', 'error');
    const data = new FormData();
    try {
      data.append('foto', await kecilkanFoto(file, 800));
      const res = await api.post('/me/foto', data);
      simpanAkun(res.user);
      toast('Foto profil berhasil diperbarui.');
      profil(el);
    } catch (err) {
      toast(`Foto gagal diunggah: ${err.message}`, 'error');
    }
  };
}

/* ---------- Router berbasis hash ---------- */
const HALAMAN = {
  beranda: ['Beranda', beranda],
  laporan: [() => (admin() ? 'Kelola laporan' : 'Laporan saya'), laporan],
  lapor: ['Buat laporan', lapor],
  statistik: ['Statistik', statistik],
  pengguna: ['Kelola akun', pengguna],
  notifikasi: ['Notifikasi', notifikasi],
  profil: ['Profil', profil],
};

function rute() {
  const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const nama = HALAMAN[path] ? path : 'beranda';
  const [judul, fn] = HALAMAN[nama];
  const teks = typeof judul === 'function' ? judul() : judul;
  $('#judul').textContent = teks;
  document.title = `${teks} — SIMSAR`;
  document.querySelectorAll('[data-menu]').forEach((a) => (a.dataset.menu === nama ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  laci(false);
  // Wadah baru setiap pindah halaman: respons lambat dari halaman sebelumnya jatuh ke wadah yang sudah terlepas
  const wadah = document.createElement('div');
  halaman.replaceChildren(wadah);
  return fn(wadah, new URLSearchParams(qs));
}

if (akun) {
  kerangka();
  $('#hari-ini').textContent = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  addEventListener('hashchange', () => { rute(); halaman.focus({ preventScroll: true }); });
  Promise.resolve(rute()).finally(prefetch);
  tampilkanFlash();
  segarkanLencana();
  // Data akun terbaru dari server (mis. peran diubah admin)
  api.get('/me').then((r) => { if (r.user.role !== akun.role) { sesi.simpan(null, r.user); location.reload(); } else { akun = r.user; sesi.simpan(null, r.user); kerangka(); } }).catch(() => {});
}
