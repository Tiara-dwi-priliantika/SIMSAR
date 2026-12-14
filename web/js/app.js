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
    const n = await api.get('/notifications');
    const b = $('#badge-notif');
    b.hidden = !n.belum_dibaca;
    b.textContent = n.belum_dibaca > 9 ? '9+' : n.belum_dibaca;
    if (admin()) {
      const m = await api.get('/reports?status=Menunggu&per_page=1');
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
const cache = new Map();
const bersihkanCache = () => cache.clear();

function muat(el, paths, tampil, ulang) {
  const lama = paths.map((p) => cache.get(p));
  const adaLama = lama.every(Boolean);
  if (adaLama) tampil(...lama);
  else render(el, memuat());
  return Promise.all(paths.map((p) => api.get(p)))
    .then((baru) => {
      paths.forEach((p, i) => cache.set(p, baru[i]));
      // el terlepas = pengguna sudah pindah halaman; data lama tidak boleh menimpa halaman baru
      if (el.isConnected && (!adaLama || JSON.stringify(baru) !== JSON.stringify(lama))) tampil(...baru);
    })
    .catch((err) => {
      if (!el.isConnected) return;
      if (adaLama) toast(`Data belum diperbarui: ${err.message}`, 'error');
      else gagal(el, err, ulang);
    });
}

// Isi cache halaman utama di belakang setelah halaman pertama tampil
async function prefetch() {
  const paths = admin()
    ? ['/stats', '/reports?status=Menunggu&per_page=100', '/reports?per_page=15&page=1', '/notifications']
    : ['/reports?per_page=100', '/notifications', '/reports?per_page=15&page=1'];
  for (const p of paths) {
    if (cache.has(p)) continue;
    try { cache.set(p, await api.get(p)); } catch { return; }
  }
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
  root.querySelectorAll('[data-buka]').forEach((el) => el.addEventListener('click', (e) => {
    e.stopPropagation();
    bukaDetail(+el.dataset.buka);
  }));
}

/* ---------- Halaman: Beranda ---------- */
function berandaAdmin(el) {
  return muat(el, ['/stats', '/reports?status=Menunggu&per_page=100'], (stat, antre) => {
    const jumlah = Object.fromEntries(stat.per_status.map((s) => [s.status, s.jumlah]));
    const antrean = antre.data.slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); // paling lama menunggu di atas
    render(el, html`
      ${kepala(`Halo, ${akun.nama}`, antrean.length
        ? `${jumlah.Menunggu} laporan menunggu verifikasi. Yang paling lama masuk ${sejak(antrean[0].created_at)}, mulai dari sana.`
        : 'Semua laporan sudah diverifikasi. Laporan baru dari siswa dan guru akan muncul di antrean.',
        html`<a href="#/laporan" class="btn-ghost">${ikon('clipboard-list', 'icon-sm')}Semua laporan</a>`)}
      <section class="panel overflow-hidden" aria-labelledby="judul-antre">
        <div class="panel-kepala bg-wait-bg/60">
          <h3 id="judul-antre" class="flex items-center gap-2.5 font-bold"><span class="text-wait">${ikon('inbox')}</span>Perlu diverifikasi
            <span class="num rounded-full bg-wait-dot px-2 text-xs font-bold text-navy">${jumlah.Menunggu || 0}</span></h3>
          <a href="#/laporan?status=Menunggu" class="text-sm font-semibold text-blue hover:underline">Lihat semua</a>
        </div>
        ${antrean.length ? html`<ul class="divide-y divide-line">${antrean.slice(0, 7).map((r) => {
          const lama = hariMenunggu(r.created_at) >= 7;
          return html`<li data-buka="${r.id}" class="flex cursor-pointer items-center gap-4 px-5 py-3.5 transition-colors hover:bg-canvas">
            <span class="grid h-10 w-10 shrink-0 place-items-center rounded-lg ${lama ? 'bg-danger-bg text-danger' : 'bg-wait-bg text-wait'}">${ikon(lama ? 'alarm-clock' : 'clock-3')}</span>
            <div class="min-w-0 flex-1"><p class="truncate font-semibold">${r.kategori} <span class="font-normal text-muted">di</span> ${r.lokasi}</p>
              <p class="truncate text-sm text-muted">${r.deskripsi}</p></div>
            <div class="hidden w-44 shrink-0 text-sm lg:block"><p class="truncate">${r.pelapor?.nama}</p><p class="text-xs text-muted">${jenisPelapor(r.pelapor?.nis_nip)}</p></div>
            <div class="hidden w-28 shrink-0 text-right sm:block"><p class="num text-sm font-semibold ${lama ? 'text-danger' : 'text-wait'}">${sejak(r.created_at)}</p><p class="kode text-xs text-muted">${r.kode}</p></div>
            <button type="button" class="btn-ghost btn-sm">Periksa</button></li>`;
        })}</ul>${antrean.length > 7 ? html`<a href="#/laporan?status=Menunggu" class="block border-t border-line px-5 py-3 text-sm font-semibold text-blue hover:bg-canvas">${antrean.length - 7} laporan lain menunggu</a>` : ''}`
        : kosong('circle-check', 'Antrean kosong', 'Tidak ada laporan baru yang menunggu. Laporan baru akan muncul di sini.')}
      </section>
      <section class="mt-6" aria-labelledby="judul-status">
        <div class="mb-3 flex items-baseline justify-between"><h3 id="judul-status" class="font-bold">Status semua laporan</h3><span class="num text-sm text-muted">${stat.total} laporan</span></div>
        <div id="pita-status"></div>
      </section>
      <div class="mt-6 grid gap-6 lg:grid-cols-2">
        <section class="panel p-5" aria-labelledby="judul-kat">
          <div class="flex items-baseline justify-between"><h3 id="judul-kat" class="font-bold">Sarana paling sering rusak</h3><a href="#/statistik" class="text-sm font-semibold text-blue hover:underline">Statistik</a></div>
          <div class="mt-4" id="batang-kat"></div>
        </section>
        <section class="panel p-5" aria-labelledby="judul-lok">
          <h3 id="judul-lok" class="font-bold">Lokasi paling sering melapor</h3>
          <div class="mt-4" id="batang-lok"></div>
        </section>
      </div>`);
    pita($('#pita-status', el), stat.per_status.map((s) => ({ label: s.status, value: s.jumlah })));
    batang($('#batang-kat', el), stat.per_kategori.slice(0, 5).map((k) => ({ label: k.nama, value: k.jumlah })));
    batang($('#batang-lok', el), stat.per_lokasi.slice(0, 5).map((k) => ({ label: k.nama, value: k.jumlah })), { warna: '#123B5D' });
    pasangBukaDetail(el);
  }, () => berandaAdmin(el));
}

// Kartu pelacak laporan terakhir: tiga langkah seperti jalur status di tabel
function pelacak(r) {
  const tahap = STATUS.indexOf(r.status);
  const warna = WARNA_STATUS[r.status];
  const langkah = [
    ['Dikirim', tanggal(r.created_at)],
    ['Ditangani', tahap >= 1 ? 'Oleh sarpras' : 'Menunggu verifikasi'],
    ['Selesai', r.tanggal_penyelesaian ? tanggal(r.tanggal_penyelesaian) : 'Belum'],
  ];
  return html`<button type="button" data-buka="${r.id}" class="block w-full rounded-xl bg-surface p-5 text-left text-ink shadow-lg shadow-navy-hover/30 transition-transform hover:-translate-y-0.5">
    <span class="flex items-start justify-between gap-3"><span class="min-w-0"><span class="block text-sm font-semibold">Laporan terakhirmu</span>
      <span class="block truncate text-sm text-muted">${r.kategori} di ${r.lokasi}</span></span><span class="kode shrink-0 text-xs text-muted">${r.kode}</span></span>
    <span class="mt-5 grid grid-cols-3 gap-2">${langkah.map(([nama, ket], i) => html`<span>
      <span class="block h-1.5 rounded-full ${i <= tahap ? '' : 'bg-line'}" ${i <= tahap ? raw(`style="background:${warna}"`) : ''}></span>
      <span class="mt-2 block text-xs font-semibold ${i <= tahap ? 'text-ink' : 'text-muted'}">${nama}</span>
      <span class="num block text-xs text-muted">${ket}</span></span>`)}</span></button>`;
}

function beranda(el) {
  if (admin()) return berandaAdmin(el);
  return muat(el, ['/reports?per_page=100', '/notifications'], (lap, notif) => {
    const hitung = (s) => lap.data.filter((r) => r.status === s).length;
    const terakhir = lap.data[0];
    render(el, html`
      <section class="relative overflow-hidden rounded-2xl bg-navy text-white">
        <img src="img/logo.png" alt="" class="pointer-events-none absolute -bottom-24 -left-16 w-80 opacity-[.07] select-none">
        <div class="relative grid grid-cols-[minmax(0,1fr)] gap-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-center">
          <div><h2 class="text-2xl font-bold sm:text-3xl">Halo, ${akun.nama}</h2>
            <p class="mt-2 max-w-xl text-white/75">${hitung('Menunggu') + hitung('Diproses')
              ? `${hitung('Menunggu') + hitung('Diproses')} laporanmu masih berjalan. Kami kabari setiap kali statusnya berubah.`
              : 'Lihat fasilitas yang rusak di sekolah? Kirim laporan dengan foto, sarpras akan menindaklanjutinya.'}</p>
            <a href="#/lapor" class="btn mt-5 bg-white text-navy hover:bg-sky">${ikon('camera', 'icon-sm')}Buat laporan</a></div>
          ${terakhir ? pelacak(terakhir) : ''}
        </div>
      </section>
      <div class="mt-6" id="pita-saya"></div>
      <div class="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section class="panel overflow-hidden" aria-labelledby="judul-lap">
          <div class="panel-kepala"><h3 id="judul-lap" class="font-bold">Laporan terbaru saya</h3>
            <a href="#/laporan" class="text-sm font-semibold text-blue hover:underline">Lihat semua</a></div>
          ${lap.data.length ? tabelLaporan(lap.data.slice(0, 5)) : kosong('clipboard-list', 'Belum ada laporan', 'Laporan yang kamu kirim akan muncul di sini beserta statusnya.', html`<a href="#/lapor" class="btn-primary mt-5">Buat laporan pertama</a>`)}
        </section>
        <section class="panel overflow-hidden" aria-labelledby="judul-notif">
          <div class="panel-kepala"><h3 id="judul-notif" class="font-bold">Kabar terbaru</h3>
            <a href="#/notifikasi" class="text-sm font-semibold text-blue hover:underline">Semua</a></div>
          ${notif.data.length ? html`<ul class="divide-y divide-line">${notif.data.slice(0, 4).map((n) => {
            const [ic, warna] = jenisNotif(n);
            return html`<li class="flex gap-3 px-5 py-3.5 ${n.dibaca ? '' : 'bg-sky/50'}"><span class="grid h-8 w-8 shrink-0 place-items-center rounded-full ${warna}">${ikon(ic, 'icon-sm')}</span>
              <div class="min-w-0"><p class="text-sm font-semibold">${n.judul}</p><p class="text-sm text-muted">${n.pesan}</p>
              <p class="num mt-1 text-xs text-muted">${tanggalJam(n.created_at)}</p></div></li>`;
          })}</ul>`
          : kosong('bell', 'Belum ada kabar', 'Notifikasi muncul saat sarpras mengubah status laporanmu.')}
        </section>
      </div>`);
    pita($('#pita-saya', el), STATUS.map((s) => ({ label: s, value: hitung(s) })));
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
  render(dialogDetail, html`<div class="p-6">${memuat(5)}</div>`);
  if (!dialogDetail.open) dialogDetail.showModal();
  try {
    const { data: r } = await api.get(`/reports/${id}`);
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
  } catch (err) {
    render(dialogDetail, html`<div class="p-6">${kosong('circle-alert', 'Laporan tidak dapat dibuka', err.message)}
      <button type="button" class="btn-ghost mx-auto mt-2 flex" data-tutup>Tutup</button></div>`);
    $('[data-tutup]', dialogDetail).onclick = () => dialogDetail.close();
  }
}

const lightbox = $('#lightbox');
lightbox.addEventListener('click', () => lightbox.close());
function bukaLightbox(img) {
  lightbox.innerHTML = html`<img src="${img.src}" alt="${img.alt}" class="max-h-[92dvh] max-w-[92vw] rounded-xl object-contain">`.s;
  lightbox.showModal();
}

/* ---------- Halaman: Buat laporan (pengguna) ---------- */
function lapor(el) {
  if (admin()) return (location.hash = '#/laporan');
  render(el, html`
    ${kepala('Laporkan kerusakan', 'Isi sejelas mungkin dan sertakan foto, supaya sarpras bisa langsung tahu apa yang perlu diperbaiki.')}
    <form id="form-lapor" class="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start" novalidate>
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
        <p class="error-text" data-error role="alert"></p>
        <button type="submit" class="btn-primary justify-self-start">${ikon('send', 'icon-sm')}Kirim laporan</button>
      </section>
      <div class="grid content-start gap-6 lg:sticky lg:top-24">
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
    data.append('foto', form.foto.files[0]);
    const tombol = $('[type=submit]', form);
    tombol.disabled = true;
    tombol.textContent = 'Mengirim...';
    try {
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

/* ---------- Halaman: Notifikasi ---------- */
function jenisNotif(n) {
  if (/selesai/i.test(n.judul)) return ['circle-check', 'bg-done-bg text-done'];
  if (/diproses/i.test(n.judul)) return ['wrench', 'bg-proc-bg text-proc'];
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
      api.post(`/notifications/${b.dataset.notif}/read`).then(() => { cache.delete('/notifications'); segarkanLencana(); }).catch(() => {});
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
          <div><h3 class="text-lg font-bold">Ganti kata sandi</h3><p class="text-sm text-muted">Minimal 8 karakter. Kamu tetap masuk di perangkat ini setelah menggantinya.</p></div>
          <div class="grid gap-5 sm:grid-cols-3">
            <div class="field"><label class="label" for="s-lama">Kata sandi lama</label><input id="s-lama" name="password_lama" type="password" class="input" autocomplete="current-password"></div>
            <div class="field"><label class="label" for="s-baru">Kata sandi baru</label><input id="s-baru" name="password" type="password" class="input" autocomplete="new-password"></div>
            <div class="field"><label class="label" for="s-ulang">Ulangi kata sandi baru</label><input id="s-ulang" name="password_confirmation" type="password" class="input" autocomplete="new-password"></div>
          </div>
          <button type="submit" class="btn-ghost justify-self-start">Ganti kata sandi</button>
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
  fs.onsubmit = (e) => {
    if (fs.password.value.length < 8) { e.preventDefault(); return toast('Kata sandi baru minimal 8 karakter.', 'error'); }
    if (fs.password.value !== fs.password_confirmation.value) { e.preventDefault(); return toast('Ulangi kata sandi baru belum sama.', 'error'); }
    return kirimForm(fs, () => Object.fromEntries(new FormData(fs)), 'Kata sandi berhasil diganti.', () => fs.reset())(e);
  };
  $('#p-foto', el).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast('Ukuran foto lebih dari 5 MB.', 'error');
    const data = new FormData();
    data.append('foto', file);
    try {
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
  Promise.resolve(rute()).finally(() => setTimeout(prefetch, 300));
  tampilkanFlash();
  segarkanLencana();
  // Data akun terbaru dari server (mis. peran diubah admin)
  api.get('/me').then((r) => { if (r.user.role !== akun.role) { sesi.simpan(null, r.user); location.reload(); } else { akun = r.user; sesi.simpan(null, r.user); kerangka(); } }).catch(() => {});
}
