import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

/// Kesalahan dari server yang pesannya aman ditampilkan ke pengguna.
class ApiException implements Exception {
  final String pesan;
  final int status;
  ApiException(this.pesan, [this.status = 0]);

  @override
  String toString() => pesan;
}

/// Klien REST API SIMSAR: token JWT di secure storage, refresh otomatis sekali saat 401.
class Api {
  // Build release (APK) memakai server online; debug memakai backend lokal.
  // Bisa diganti lewat: --dart-define=API_URL=https://.../api
  static const String baseUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: kReleaseMode
        ? 'https://simsar-api-q9zd.onrender.com/api'
        : kIsWeb
        ? 'http://127.0.0.1:8000/api'
        : 'http://10.0.2.2:8000/api',
  );

  static const _storage = FlutterSecureStorage();
  static const _kunciToken = 'simsar_token';
  static String? _token;
  static Future<bool>? _sedangRefresh;

  /// Dipanggil saat sesi benar-benar habis (refresh gagal), supaya aplikasi kembali ke login.
  static VoidCallback? onSesiHabis;

  static Future<String?> token() async =>
      _token ??= await _storage.read(key: _kunciToken);

  static Future<void> simpanToken(String? t) async {
    _token = t;
    t == null
        ? await _storage.delete(key: _kunciToken)
        : await _storage.write(key: _kunciToken, value: t);
  }

  static Future<dynamic> get(String path) => _json('GET', path);
  static Future<dynamic> post(String path, [Map<String, dynamic>? body]) =>
      _json('POST', path, body);
  static Future<dynamic> put(String path, Map<String, dynamic> body) =>
      _json('PUT', path, body);
  static Future<dynamic> patch(String path, Map<String, dynamic> body) =>
      _json('PATCH', path, body);
  static Future<dynamic> delete(String path) => _json('DELETE', path);

  /// Kirim form multipart dengan satu berkas gambar (foto laporan / foto profil).
  static Future<dynamic> unggah(
    String path,
    Map<String, String> fields,
    Uint8List? foto,
  ) async {
    final res = await _kirim(() async {
      final req = http.MultipartRequest('POST', Uri.parse('$baseUrl$path'))
        ..fields.addAll(fields)
        ..headers.addAll(await _header());
      if (foto != null) {
        req.files.add(
          http.MultipartFile.fromBytes('foto', foto, filename: 'foto.jpg'),
        );
      }
      return http.Response.fromStream(await req.send());
    });
    return _olah(res);
  }

  /// Ambil gambar yang dilindungi token (foto laporan & profil disimpan privat di server).
  static Future<Uint8List> gambar(String path) async {
    final res = await _kirim(
      () async =>
          http.get(Uri.parse('$baseUrl$path'), headers: await _header()),
    );
    if (res.statusCode != 200) {
      throw ApiException('Foto tidak dapat dimuat.', res.statusCode);
    }
    return res.bodyBytes;
  }

  static Future<Map<String, String>> _header() async {
    final t = await token();
    return {
      'Accept': 'application/json',
      if (t != null) 'Authorization': 'Bearer $t',
    };
  }

  static Future<dynamic> _json(
    String metode,
    String path, [
    Map<String, dynamic>? body,
  ]) async {
    final res = await _kirim(() async {
      final req = http.Request(metode, Uri.parse('$baseUrl$path'))
        ..headers.addAll(await _header());
      if (body != null) {
        req.headers['Content-Type'] = 'application/json';
        req.body = jsonEncode(body);
      }
      return http.Response.fromStream(await req.send());
    });
    return _olah(res);
  }

  static Future<http.Response> _kirim(
    Future<http.Response> Function() buat,
  ) async {
    http.Response res;
    try {
      res = await buat().timeout(const Duration(seconds: 60));
    } catch (_) {
      throw ApiException(
        'Tidak dapat terhubung ke server. Periksa koneksi internet.',
      );
    }
    if (res.statusCode == 401 && _token != null) {
      // Tugas latar (cek notifikasi) berjalan di isolat lain dan mungkin sudah
      // memperbarui token: pakai token terbaru di storage sebelum refresh sendiri.
      final dipakai = _token;
      _token = await _storage.read(key: _kunciToken);
      if (_token != null && _token != dipakai) return buat();
      if (_token != null && await _refresh()) return buat();
      await simpanToken(null);
      onSesiHabis?.call();
    }
    return res;
  }

  // Satu refresh bersama: token lama masuk blacklist setelah refresh pertama.
  static Future<bool> _refresh() => _sedangRefresh ??= () async {
    try {
      final res = await http.post(
        Uri.parse('$baseUrl/auth/refresh'),
        headers: await _header(),
      );
      if (res.statusCode != 200) return false;
      await simpanToken(jsonDecode(res.body)['access_token'] as String);
      return true;
    } catch (_) {
      return false;
    } finally {
      _sedangRefresh = null;
    }
  }();

  static dynamic _olah(http.Response res) {
    dynamic data;
    try {
      data = res.body.isEmpty ? null : jsonDecode(res.body);
    } catch (_) {}
    if (res.statusCode >= 200 && res.statusCode < 300) return data;

    // Pesan validasi Laravel: ambil pesan pertama dari "errors"
    String pesan = 'Terjadi kesalahan (${res.statusCode}).';
    if (data is Map) {
      final errors = data['errors'];
      if (errors is Map && errors.isNotEmpty && errors.values.first is List) {
        pesan = (errors.values.first as List).first.toString();
      } else if (data['message'] is String) {
        pesan = data['message'];
      }
    }
    // Akun dinonaktifkan admin saat sedang dipakai: kembali ke halaman login
    if (res.statusCode == 403 &&
        pesan.contains('dinonaktifkan') &&
        _token != null) {
      simpanToken(null);
      onSesiHabis?.call();
    }
    if (res.statusCode == 429) {
      pesan = 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
    }
    if (res.statusCode >= 500) {
      pesan = 'Server sedang bermasalah. Coba lagi nanti.';
    }
    throw ApiException(pesan, res.statusCode);
  }
}
