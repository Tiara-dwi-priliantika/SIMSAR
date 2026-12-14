import 'dart:typed_data';

import '../services/api.dart';
import '../services/notif_hp.dart';
import 'laporan.dart';
import 'notifikasi.dart';

class Akun {
  final int id;
  String nama;
  String email;
  String nisNip;
  final String role;
  bool adaFotoProfil;

  Akun({
    required this.id,
    required this.nama,
    required this.email,
    required this.nisNip,
    this.role = 'pengguna',
    this.adaFotoProfil = false,
  });

  factory Akun.fromJson(Map<String, dynamic> j) => Akun(
    id: j['id'] as int,
    nama: j['nama'] ?? '',
    email: j['email'] ?? '',
    nisNip: j['nis_nip'] ?? '',
    role: j['role'] ?? 'pengguna',
    adaFotoProfil: j['ada_foto_profil'] == true,
  );

  void salinDari(Akun lain) {
    nama = lain.nama;
    email = lain.email;
    nisNip = lain.nisNip;
    adaFotoProfil = lain.adaFotoProfil;
  }
}

class PengelolaAkun {
  /// Masuk; melempar ApiException berisi pesan dari server bila gagal.
  static Future<Akun> login({
    required String email,
    required String password,
  }) async {
    final res = await Api.post('/auth/login', {
      'email': email,
      'password': password,
    });
    await Api.simpanToken(res['access_token']);
    return _mulaiSesi(Akun.fromJson(res['user']));
  }

  /// Daftar akun pengguna baru. Mengembalikan pesan error, atau null bila berhasil.
  /// Pengguna tetap diminta login sesudahnya, jadi token pendaftaran tidak disimpan.
  static Future<String?> daftar({
    required String nama,
    required String email,
    required String nisNip,
    required String password,
  }) async {
    try {
      await Api.post('/auth/register', {
        'nama': nama,
        'email': email,
        'nis_nip': nisNip,
        'password': password,
        'password_confirmation': password,
      });
      return null;
    } on ApiException catch (e) {
      return e.pesan;
    }
  }

  /// Sesi yang tersimpan dari pembukaan sebelumnya, atau null bila harus login.
  static Future<Akun?> sesiTersimpan() async {
    if (await Api.token() == null) return null;
    try {
      return await _mulaiSesi(Akun.fromJson((await Api.get('/me'))['user']));
    } catch (_) {
      return null;
    }
  }

  static Future<void> perbarui(
    Akun akun, {
    required String nama,
    required String email,
    required String nisNip,
  }) async {
    final res = await Api.put('/me', {
      'nama': nama,
      'email': email,
      'nis_nip': nisNip,
    });
    akun.salinDari(Akun.fromJson(res['user']));
  }

  static Future<void> unggahFoto(Akun akun, Uint8List foto) async {
    final res = await Api.unggah('/me/foto', {}, foto);
    akun.salinDari(Akun.fromJson(res['user']));
  }

  static Future<Uint8List?> fotoProfil(Akun akun) async {
    if (!akun.adaFotoProfil) return null;
    try {
      return await Api.gambar('/me/foto');
    } catch (_) {
      return null;
    }
  }

  static Future<void> logout() async {
    try {
      await Api.post('/auth/logout');
    } catch (_) {
      // Tetap keluar di perangkat walau server tidak terjangkau
    }
    await NotifHp.berhenti();
    await Api.simpanToken(null);
    DataLaporan.laporan.value = [];
    DataNotifikasi.notifikasi.value = [];
  }

  static Future<Akun> _mulaiSesi(Akun akun) async {
    // Data awal dimuat di belakang; layar tetap terbuka walau gagal
    DataLaporan.muat().ignore();
    DataNotifikasi.muat().ignore();
    NotifHp.mulai().ignore();
    return akun;
  }
}
