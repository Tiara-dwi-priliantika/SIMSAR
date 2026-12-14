import 'package:flutter/material.dart';

import '../services/api.dart';
import '../services/notif_hp.dart';

class Notifikasi {
  final int id;
  final int? laporanId;
  final String judul;
  final String pesan;
  final DateTime tanggal;
  final bool sudahDibaca;

  Notifikasi({
    required this.id,
    this.laporanId,
    required this.judul,
    required this.pesan,
    required this.tanggal,
    this.sudahDibaca = false,
  });

  factory Notifikasi.fromJson(Map<String, dynamic> j) => Notifikasi(
    id: j['id'] as int,
    laporanId: j['laporan_id'] as int?,
    judul: j['judul'] ?? '',
    pesan: j['pesan'] ?? '',
    tanggal:
        DateTime.tryParse(j['created_at'] ?? '')?.toLocal() ?? DateTime.now(),
    sudahDibaca: j['dibaca'] == true,
  );

  // Server menulis judul "Laporan <Status>" saat status berubah
  String get statusBaru =>
      judul.startsWith('Laporan ') ? judul.substring(8) : '';

  Notifikasi copyWith({bool? sudahDibaca}) => Notifikasi(
    id: id,
    laporanId: laporanId,
    judul: judul,
    pesan: pesan,
    tanggal: tanggal,
    sudahDibaca: sudahDibaca ?? this.sudahDibaca,
  );
}

class DataNotifikasi {
  /// Notifikasi milik pengguna yang sedang login (server hanya mengirim milik sendiri).
  static final ValueNotifier<List<Notifikasi>> notifikasi =
      ValueNotifier<List<Notifikasi>>([]);

  static Future<void> muat() async {
    final res = await Api.get('/notifications');
    notifikasi.value = (res['data'] as List)
        .map((j) => Notifikasi.fromJson(j))
        .toList();
    NotifHp.cekBaru(data: res['data'] as List).ignore();
  }

  static int jumlahBelumDibaca() =>
      notifikasi.value.where((n) => !n.sudahDibaca).length;

  static Future<void> tandaiDibaca(int id) async {
    _tandai((n) => n.id == id);
    await Api.post('/notifications/$id/read');
  }

  static Future<void> tandaiSemuaDibaca() async {
    _tandai((_) => true);
    await Api.post('/notifications/read-all');
  }

  static void _tandai(bool Function(Notifikasi) cocok) {
    notifikasi.value = [
      for (final n in notifikasi.value)
        cocok(n) ? n.copyWith(sudahDibaca: true) : n,
    ];
  }
}
