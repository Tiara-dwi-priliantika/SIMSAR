import 'package:flutter/material.dart';

class Notifikasi {
  final String id;
  final String pemilikEmail;
  final String laporanId;
  final String kategori;
  final String lokasi;
  final String statusLama;
  final String statusBaru;
  final DateTime tanggal;
  final bool sudahDibaca;

  Notifikasi({
    required this.id,
    required this.pemilikEmail,
    required this.laporanId,
    required this.kategori,
    required this.lokasi,
    required this.statusLama,
    required this.statusBaru,
    required this.tanggal,
    this.sudahDibaca = false,
  });

  Notifikasi copyWith({
    bool? sudahDibaca,
  }) {
    return Notifikasi(
      id: id,
      pemilikEmail: pemilikEmail,
      laporanId: laporanId,
      kategori: kategori,
      lokasi: lokasi,
      statusLama: statusLama,
      statusBaru: statusBaru,
      tanggal: tanggal,
      sudahDibaca: sudahDibaca ?? this.sudahDibaca,
    );
  }
}

class NotifikasiDummy {
  static final ValueNotifier<List<Notifikasi>> notifikasi =
      ValueNotifier<List<Notifikasi>>([]);

  // MENAMBAHKAN NOTIFIKASI KETIKA STATUS LAPORAN BERUBAH
  static void tambah({
    required String pemilikEmail,
    required String laporanId,
    required String kategori,
    required String lokasi,
    required String statusLama,
    required String statusBaru,
  }) {
    if (pemilikEmail.trim().isEmpty || statusLama == statusBaru) {
      return;
    }

    final notifikasiBaru = Notifikasi(
      id: 'N${DateTime.now().microsecondsSinceEpoch}',
      pemilikEmail: pemilikEmail,
      laporanId: laporanId,
      kategori: kategori,
      lokasi: lokasi,
      statusLama: statusLama,
      statusBaru: statusBaru,
      tanggal: DateTime.now(),
    );

    notifikasi.value = [
      notifikasiBaru,
      ...notifikasi.value,
    ];
  }

  // MENGAMBIL NOTIFIKASI MILIK PENGGUNA
  static List<Notifikasi> berdasarkanPengguna(String email) {
    return notifikasi.value
        .where((item) => item.pemilikEmail == email)
        .toList()
      ..sort((a, b) => b.tanggal.compareTo(a.tanggal));
  }

  // MENGHITUNG NOTIFIKASI YANG BELUM DIBACA
  static int jumlahBelumDibaca(String email) {
    return notifikasi.value
        .where(
          (item) =>
              item.pemilikEmail == email && !item.sudahDibaca,
        )
        .length;
  }

  // MENANDAI SATU NOTIFIKASI SUDAH DIBACA
  static void tandaiDibaca(String id) {
    notifikasi.value = notifikasi.value.map((item) {
      if (item.id == id) {
        return item.copyWith(sudahDibaca: true);
      }

      return item;
    }).toList();
  }

  // MENANDAI SEMUA NOTIFIKASI PENGGUNA SUDAH DIBACA
  static void tandaiSemuaDibaca(String email) {
    notifikasi.value = notifikasi.value.map((item) {
      if (item.pemilikEmail == email) {
        return item.copyWith(sudahDibaca: true);
      }

      return item;
    }).toList();
  }
}