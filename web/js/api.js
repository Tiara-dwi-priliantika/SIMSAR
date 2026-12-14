import { API_URL } from './config.js';

const KUNCI_TOKEN = 'simsar_token';
const KUNCI_AKUN = 'simsar_akun';

export class ApiError extends Error {
  constructor(pesan, status = 0, errors = null) {
    super(pesan);
    this.status = status;
    this.errors = errors; // pesan validasi per kolom dari Laravel
  }
}

export const sesi = {
  token: () => localStorage.getItem(KUNCI_TOKEN),
  akun: () => JSON.parse(localStorage.getItem(KUNCI_AKUN) || 'null'),
  simpan(token, akun) {
    if (token) localStorage.setItem(KUNCI_TOKEN, token);
    if (akun) localStorage.setItem(KUNCI_AKUN, JSON.stringify(akun));
  },
  hapus() {
    localStorage.removeItem(KUNCI_TOKEN);
    localStorage.removeItem(KUNCI_AKUN);
  },
};

let refreshBersama = null;

// Satu refresh untuk semua permintaan yang gagal bersamaan: token lama masuk blacklist setelah refresh pertama.
function refresh() {
  refreshBersama ??= fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    headers: { Accept: 'application/json', Authorization: `Bearer ${sesi.token()}` },
  })
    .then(async (r) => {
      if (!r.ok) return false;
      sesi.simpan((await r.json()).access_token);
      return true;
    })
    .catch(() => false)
    .finally(() => { refreshBersama = null; });
  return refreshBersama;
}

async function kirim(metode, path, body) {
  const buat = () => {
    const headers = { Accept: 'application/json' };
    if (sesi.token()) headers.Authorization = `Bearer ${sesi.token()}`;
    let isi = body;
    if (body && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      isi = JSON.stringify(body);
    }
    return fetch(`${API_URL}${path}`, { method: metode, headers, body: isi });
  };

  let res;
  try {
    res = await buat();
    if (res.status === 401 && sesi.token()) {
      if (await refresh()) {
        res = await buat();
      } else {
        sesi.hapus();
        location.href = 'masuk.html?sesi=habis';
        throw new ApiError('Sesi berakhir. Silakan masuk lagi.', 401);
      }
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.');
  }
  return res;
}

async function olah(res) {
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok) return data;
  // Akun dinonaktifkan admin saat sedang dipakai: keluarkan dari aplikasi
  if (res.status === 403 && sesi.token() && /dinonaktifkan/i.test(data?.message || '')) {
    sesi.hapus();
    location.href = 'masuk.html?sesi=nonaktif';
  }
  let pesan = data?.message || `Terjadi kesalahan (${res.status}).`;
  const errors = data?.errors || null;
  if (errors) pesan = Object.values(errors)[0][0];
  if (res.status === 429) pesan = 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
  if (res.status >= 500) pesan = 'Server sedang bermasalah. Coba lagi beberapa saat lagi.';
  throw new ApiError(pesan, res.status, errors);
}

export const api = {
  get: (p) => kirim('GET', p).then(olah),
  post: (p, b) => kirim('POST', p, b).then(olah),
  put: (p, b) => kirim('PUT', p, b).then(olah),
  patch: (p, b) => kirim('PATCH', p, b).then(olah),
  del: (p) => kirim('DELETE', p).then(olah),
  /** Berkas yang dilindungi token (foto laporan, foto profil, CSV). */
  async blob(p) {
    const res = await kirim('GET', p);
    if (!res.ok) throw new ApiError('Berkas tidak dapat dimuat.', res.status);
    return res.blob();
  },
};

/** Halaman yang butuh login: kembalikan akun, atau arahkan ke halaman masuk. */
export function wajibMasuk() {
  if (!sesi.token()) {
    location.replace('masuk.html');
    return null;
  }
  return sesi.akun();
}
