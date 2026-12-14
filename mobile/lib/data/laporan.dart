import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../services/api.dart';

class Laporan {
  final int id;
  final String kode;
  final String kategori;
  final String lokasi;
  final String deskripsi;
  final DateTime tanggal;
  final String status;
  final bool adaFoto;
  final String? namaPelapor;

  Laporan({
    required this.id,
    required this.kode,
    required this.kategori,
    required this.lokasi,
    required this.deskripsi,
    required this.tanggal,
    required this.status,
    this.adaFoto = false,
    this.namaPelapor,
  });

  factory Laporan.fromJson(Map<String, dynamic> j) => Laporan(
    id: j['id'] as int,
    kode: j['kode'] ?? '',
    kategori: j['kategori'] ?? '',
    lokasi: j['lokasi'] ?? '',
    deskripsi: j['deskripsi'] ?? '',
    tanggal:
        DateTime.tryParse(j['created_at'] ?? '')?.toLocal() ?? DateTime.now(),
    status: j['status'] ?? 'Menunggu',
    adaFoto: j['ada_foto'] == true,
    namaPelapor: j['pelapor']?['nama'],
  );

  String get pathFoto => '/reports/$id/foto';

  String get judul {
    switch (kategori) {
      case 'Meja dan Kursi':
        return 'Kerusakan Meja dan Kursi';
      case 'Komputer dan Laptop':
        return 'Kerusakan Komputer';
      case 'Peralatan Laboratorium':
        return 'Kerusakan Peralatan Laboratorium';
      case 'Lampu dan Listrik':
        return 'Kerusakan Lampu dan Listrik';
      case 'Pintu dan Jendela':
        return 'Kerusakan Pintu dan Jendela';
      case 'Toilet dan Sanitasi':
        return 'Kerusakan Toilet dan Sanitasi';
      case 'Proyektor':
        return 'Kerusakan Proyektor';
      default:
        return 'Laporan Kerusakan Lainnya';
    }
  }

  IconData get ikon {
    switch (kategori) {
      case 'Meja dan Kursi':
        return Icons.chair_alt_rounded;
      case 'Komputer dan Laptop':
        return Icons.computer_rounded;
      case 'Peralatan Laboratorium':
        return Icons.science_rounded;
      case 'Lampu dan Listrik':
        return Icons.lightbulb_outline_rounded;
      case 'Pintu dan Jendela':
        return Icons.door_front_door_rounded;
      case 'Toilet dan Sanitasi':
        return Icons.wash_rounded;
      case 'Proyektor':
        return Icons.videocam_outlined;
      default:
        return Icons.build_rounded;
    }
  }
}

class DataLaporan {
  // Sama dengan DamageReport::KATEGORI di backend
  static const List<String> kategori = [
    'Meja dan Kursi',
    'Komputer dan Laptop',
    'Peralatan Laboratorium',
    'Lampu dan Listrik',
    'Pintu dan Jendela',
    'Toilet dan Sanitasi',
    'Proyektor',
    'Lainnya',
  ];

  /// Laporan milik pengguna (pengguna biasa) atau semua laporan (admin), dari server.
  static final ValueNotifier<List<Laporan>> laporan =
      ValueNotifier<List<Laporan>>([]);

  // shortcut: hanya 100 laporan terbaru yang dimuat; tambahkan paginasi bila laporan sekolah melebihi itu.
  static Future<void> muat() async {
    final res = await Api.get('/reports?per_page=100');
    laporan.value = (res['data'] as List)
        .map((j) => Laporan.fromJson(j))
        .toList();
  }

  static Future<void> kirim({
    required String kategori,
    required String lokasi,
    required String deskripsi,
    Uint8List? foto,
  }) async {
    final res = await Api.unggah('/reports', {
      'kategori': kategori,
      'lokasi': lokasi,
      'deskripsi': deskripsi,
    }, foto);
    laporan.value = [Laporan.fromJson(res['data']), ...laporan.value];
  }

  /// Detail lengkap (riwayat status + tanggapan) langsung dari server.
  static Future<Map<String, dynamic>> detail(int id) async =>
      (await Api.get('/reports/$id'))['data'] as Map<String, dynamic>;

  /// Tanggapan dua arah admin <-> pelapor; server memberi notifikasi ke pihak lain.
  static Future<Map<String, dynamic>> tanggapi(int id, String isi) async =>
      (await Api.post('/reports/$id/tanggapan', {'isi': isi}))['data']
          as Map<String, dynamic>;

  /// Pelapor mengubah laporannya selama masih Menunggu.
  static Future<Map<String, dynamic>> ubah(
    int id, {
    required String kategori,
    required String lokasi,
    required String deskripsi,
  }) async {
    final res = await Api.unggah('/reports/$id', {
      'kategori': kategori,
      'lokasi': lokasi,
      'deskripsi': deskripsi,
    }, null);
    final baru = Laporan.fromJson(res['data']);
    laporan.value = [for (final l in laporan.value) l.id == id ? baru : l];
    return res['data'] as Map<String, dynamic>;
  }

  /// Pelapor membatalkan laporan yang belum diproses (laporan dihapus).
  static Future<void> batalkan(int id) async {
    await Api.delete('/reports/$id');
    laporan.value = laporan.value.where((l) => l.id != id).toList();
  }

  /// Khusus admin. Notifikasi ke pelapor dibuat oleh server.
  static Future<void> ubahStatus(int id, String status) async {
    final res = await Api.patch('/reports/$id/status', {'status': status});
    final baru = Laporan.fromJson(res['data']);
    laporan.value = [for (final l in laporan.value) l.id == id ? baru : l];
  }
}
