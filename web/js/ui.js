// Komponen tampilan bersama: template aman, toast, status, grafik dengan tooltip.

const AMAN = Symbol('aman');
const escape = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** HTML yang sudah aman, tidak di-escape lagi saat disisipkan ke html``. */
export const raw = (s) => ({ [AMAN]: true, s: String(s) });

/** Template HTML: setiap nilai dari data (nama, deskripsi, dll.) otomatis di-escape untuk mencegah XSS. */
export function html(str, ...nilai) {
  const isi = (v) => (Array.isArray(v) ? v.map(isi).join('') : v?.[AMAN] ? v.s : escape(v));
  return raw(str.reduce((hasil, s, i) => hasil + s + (i < nilai.length ? isi(nilai[i]) : ''), ''));
}

export function render(el, tpl) {
  el.innerHTML = tpl.s;
  window.lucide?.createIcons();
}

export const ikon = (nama, kelas = 'icon') => raw(`<i data-lucide="${nama}" class="${kelas}" aria-hidden="true"></i>`);

/* ---------- Toast: popup balasan setiap aksi ---------- */
let wadahToast;
export function toast(pesan, tipe = 'ok') {
  wadahToast ??= Object.assign(document.body.appendChild(document.createElement('div')), {
    className: 'toast-wrap',
  });
  wadahToast.setAttribute('role', 'status');
  wadahToast.setAttribute('aria-live', 'polite');
  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.type = tipe;
  el.innerHTML = html`<span class="toast-icon mt-0.5">${ikon(tipe === 'ok' ? 'circle-check' : 'circle-alert')}</span>
    <p class="flex-1 font-medium">${pesan}</p>
    <button type="button" class="-mr-1 rounded p-1 text-muted hover:text-ink" aria-label="Tutup">${ikon('x', 'icon-sm')}</button>`.s;
  el.querySelector('button').onclick = () => el.remove();
  wadahToast.append(el);
  window.lucide?.createIcons();
  setTimeout(() => el.remove(), tipe === 'ok' ? 3500 : 6000);
}

/** Dialog konfirmasi (Esc = batal). Mengembalikan true bila pengguna menyetujui. */
export function konfirmasi({ judul, pesan, tombol = 'Lanjutkan', bahaya = false }) {
  return new Promise((selesai) => {
    const d = document.createElement('dialog');
    d.className = 'confirm';
    d.innerHTML = html`<h2 class="text-lg font-bold">${judul}</h2>
      <p class="mt-2 text-sm text-muted">${pesan}</p>
      <form method="dialog" class="mt-6 flex justify-end gap-2">
        <button value="batal" class="btn-ghost">Batal</button>
        <button value="ya" class="${bahaya ? 'btn-danger' : 'btn-primary'}">${tombol}</button>
      </form>`.s;
    document.body.append(d);
    d.addEventListener('close', () => { selesai(d.returnValue === 'ya'); d.remove(); });
    d.showModal();
  });
}

/* ---------- Status laporan ---------- */
const KELAS_STATUS = { Menunggu: 'chip-wait', Diproses: 'chip-proc', Selesai: 'chip-done' };
const IKON_STATUS = { Menunggu: 'clock-3', Diproses: 'wrench', Selesai: 'circle-check' };
export const chipStatus = (s) => html`<span class="${KELAS_STATUS[s] || 'chip-wait'}">${ikon(IKON_STATUS[s] || 'clock-3', 'h-3.5 w-3.5')}${s}</span>`;
export const jalurStatus = (s) => html`<div class="track" data-status="${s}" aria-hidden="true"><span></span><span></span><span></span></div>`;

/* ---------- Format ---------- */
const fmtTgl = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtJam = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const tanggal = (iso) => (iso ? fmtTgl.format(new Date(iso)) : '-');
export const tanggalJam = (iso) => (iso ? fmtJam.format(new Date(iso)) : '-');
export function sejak(iso) {
  const hari = Math.floor((Date.now() - new Date(iso)) / 864e5);
  if (hari <= 0) return 'hari ini';
  if (hari === 1) return 'kemarin';
  return `${hari} hari lalu`;
}
export const inisial = (nama) => (nama || '?').split(/\s+/).filter((k) => !/^(pak|bu|ibu)$/i.test(k)).slice(0, 2).map((k) => k[0]).join('').toUpperCase();

/* ---------- Grafik dengan tooltip (hover, fokus keyboard, dan sentuh) ---------- */
let tip;
function tampilTip(e, teks) {
  tip ??= Object.assign(document.body.appendChild(document.createElement('div')), { className: 'chart-tip', role: 'tooltip' });
  tip.innerHTML = teks.s;
  tip.hidden = false;
  const r = e.currentTarget.getBoundingClientRect();
  const x = e.clientX ?? r.left + r.width / 2;
  const y = e.clientY ?? r.top;
  tip.style.left = `${Math.min(x + 12, innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${Math.max(y - tip.offsetHeight - 10, 8)}px`;
}
const sembunyiTip = () => tip && (tip.hidden = true);
const isiTip = (d, total, satuan) => html`<strong class="block text-sm">${d.label}</strong>
  <span class="num">${d.value} ${satuan}</span><span class="text-white/70"> · ${total ? Math.round((d.value * 100) / total) : 0}% dari total</span>`;

function pasangTooltip(wadah, data, total, satuan) {
  wadah.querySelectorAll('[data-i]').forEach((el) => {
    const d = data[el.dataset.i];
    const aktif = (on) => {
      wadah.classList.toggle('chart-dim', on);
      wadah.querySelectorAll(`[data-i="${el.dataset.i}"]`).forEach((x) => x.classList.toggle('is-active', on));
    };
    el.addEventListener('pointerenter', (e) => { aktif(true); tampilTip(e, isiTip(d, total, satuan)); });
    el.addEventListener('pointermove', (e) => tampilTip(e, isiTip(d, total, satuan)));
    el.addEventListener('pointerleave', () => { aktif(false); sembunyiTip(); });
    el.addEventListener('focus', (e) => { aktif(true); tampilTip(e, isiTip(d, total, satuan)); });
    el.addEventListener('blur', () => { aktif(false); sembunyiTip(); });
  });
}

/**
 * Donat: data = [{label, value, color}]. Setiap irisan bisa disorot/difokus untuk melihat keterangannya.
 * opsi.gelap: dipakai di latar navy (landing).
 */
export function donat(wadah, data, { judul, satuan = 'laporan', gelap = false } = {}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  // Busur SVG per irisan (bukan lingkaran bergaris putus) supaya area sorot tepat di irisannya
  const R = 15.915;
  const titik = (f) => [21 + R * Math.cos(2 * Math.PI * f), 21 + R * Math.sin(2 * Math.PI * f)].map((n) => n.toFixed(3)).join(' ');
  let mulai = 0;
  const irisan = data.map((d, i) => {
    const f = total ? d.value / total : 0;
    if (!f) return '';
    const atr = html`data-i="${i}" class="chart-seg" tabindex="0" role="img" aria-label="${d.label}: ${d.value} ${satuan}" fill="none" stroke="${d.color}" stroke-width="5"`;
    const jarak = f < 1 ? 0.004 : 0; // celah tipis antar-irisan
    const el = f >= 1
      ? html`<circle cx="21" cy="21" r="${R}" ${atr}></circle>`
      : html`<path d="M ${titik(mulai + jarak)} A ${R} ${R} 0 ${f > 0.5 ? 1 : 0} 1 ${titik(mulai + f - jarak)}" ${atr}></path>`;
    mulai += f;
    return el;
  });
  const teksMuted = gelap ? 'text-white/70' : 'text-muted';
  render(wadah, html`<div class="grid items-center gap-6 sm:grid-cols-[11rem_1fr]">
    <div class="relative mx-auto w-44 sm:w-full">
      <svg viewBox="0 0 42 42" class="-rotate-90 overflow-visible" aria-label="${judul}: ${total} ${satuan}">
        <circle cx="21" cy="21" r="15.915" fill="none" stroke="${gelap ? 'rgb(255 255 255 / .08)' : '#EEF2F6'}" stroke-width="5"></circle>
        ${irisan}
      </svg>
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span class="num text-3xl font-bold tracking-tight">${total}</span><span class="text-xs ${teksMuted}">${satuan}</span>
      </div>
    </div>
    <ul class="space-y-1 text-sm">
      ${data.map((d, i) => html`<li data-i="${i}" class="chart-seg flex items-center gap-3 rounded-md px-2 py-1.5 ${gelap ? 'hover:bg-white/10' : 'hover:bg-canvas'}">
        <span class="h-2.5 w-2.5 shrink-0 rounded-full" style="background:${d.color}"></span>
        <span class="flex-1">${d.label}</span><span class="num font-semibold">${d.value}</span>
        <span class="num w-11 text-right ${teksMuted}">${total ? Math.round((d.value * 100) / total) : 0}%</span></li>`)}
    </ul></div>`);
  pasangTooltip(wadah, data, total, satuan);
}

/** Batang horizontal: data = [{label, value}] berurutan dari terbesar. */
export function batang(wadah, data, { satuan = 'laporan', warna = '#2F80C0' } = {}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const maks = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return render(wadah, html`<p class="py-6 text-center text-sm text-muted">Belum ada data.</p>`);
  render(wadah, html`<ul class="space-y-3">${data.map((d, i) => html`
    <li data-i="${i}" tabindex="0" class="chart-seg grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] sm:grid-cols-[minmax(0,13rem)_1fr_2.5rem] items-center gap-3 rounded-md text-sm">
      <span class="truncate text-ink">${d.label}</span>
      <span class="h-2.5 rounded-full bg-canvas"><span class="block h-full rounded-full" style="width:${(d.value / maks) * 100}%;background:${warna}"></span></span>
      <span class="num text-right font-semibold">${d.value}</span></li>`)}</ul>`);
  pasangTooltip(wadah, data, total, satuan);
}

/**
 * Pita status: angka Menunggu/Diproses/Selesai (Menunggu ditonjolkan karena butuh tindakan)
 * dan satu batang proporsi di bawahnya. data = [{label, value}] urut sesuai STATUS.
 */
export function pita(wadah, data, { tautan = true } = {}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const persen = (v) => (total ? Math.round((v * 100) / total) : 0);
  const sel = (d, i) => {
    const isi = html`<span class="flex items-center gap-2 text-sm font-medium ${i === 0 ? 'text-wait' : 'text-muted'}">
        <span class="h-2.5 w-2.5 rounded-full" style="background:${WARNA_STATUS[d.label]}"></span>${d.label}</span>
      <span class="flex items-baseline gap-2"><span class="num text-3xl font-bold tracking-tight text-ink">${d.value}</span>
        <span class="num text-sm text-muted">${persen(d.value)}%</span></span>`;
    return tautan
      ? html`<a href="#/laporan?status=${d.label}" class="pita-sel" ${i === 0 ? raw('data-utama') : ''}>${isi}</a>`
      : html`<div class="pita-sel" ${i === 0 ? raw('data-utama') : ''}>${isi}</div>`;
  };
  render(wadah, html`<div class="pita">
    <div class="grid grid-cols-3 divide-x divide-line">${data.map(sel)}</div>
    <div class="pita-batang" role="img" aria-label="Proporsi status dari ${total} laporan">${data.map((d, i) => d.value
      ? html`<span data-i="${i}" class="chart-seg" tabindex="0" style="width:${(d.value * 100) / total}%;background:${WARNA_STATUS[d.label]}"></span>` : '')}</div>
  </div>`);
  pasangTooltip(wadah, data, total, 'laporan');
}

export const WARNA_STATUS = { Menunggu: '#F2994A', Diproses: '#2F80C0', Selesai: '#27AE60' };
export const WARNA_KATEGORI = ['#123B5D', '#2F80C0', '#7DB9E8', '#27AE60', '#F2994A', '#F2C94C', '#9AAFC4', '#C2410C'];

/** Toast yang ditampilkan setelah pindah halaman (mis. "Berhasil masuk"). */
export const flash = (pesan, tipe = 'ok') => sessionStorage.setItem('simsar_flash', JSON.stringify([pesan, tipe]));
export function tampilkanFlash() {
  const f = sessionStorage.getItem('simsar_flash');
  if (!f) return;
  sessionStorage.removeItem('simsar_flash');
  toast(...JSON.parse(f));
}
