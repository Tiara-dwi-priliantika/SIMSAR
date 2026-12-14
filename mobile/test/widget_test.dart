import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:simsar/data/akun.dart';
import 'package:simsar/data/laporan.dart';
import 'package:simsar/data/notifikasi.dart';
import 'package:simsar/screens/auth/login_screen.dart';

void main() {
  testWidgets('Halaman login tampil', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: LoginScreen()));
    expect(find.text('Masuk Sekarang'), findsOneWidget);
  });

  test('JSON API diubah menjadi model aplikasi', () {
    final akun = Akun.fromJson({
      'id': 1,
      'nama': 'Tiara',
      'email': 'tiara@sekolah.sch.id',
      'nis_nip': '123456',
      'role': 'admin',
      'ada_foto_profil': true,
    });
    expect(akun.role, 'admin');
    expect(akun.adaFotoProfil, isTrue);

    final laporan = Laporan.fromJson({
      'id': 7,
      'kode': 'LPR-0007',
      'kategori': 'Proyektor',
      'lokasi': 'Ruang 10A',
      'deskripsi': 'Mati',
      'status': 'Diproses',
      'ada_foto': true,
      'pelapor': {'nama': 'Dian'},
      'created_at': '2026-12-14T08:00:00+07:00',
    });
    expect(laporan.pathFoto, '/reports/7/foto');
    expect(laporan.namaPelapor, 'Dian');
    expect(laporan.judul, 'Kerusakan Proyektor');

    final notif = Notifikasi.fromJson({
      'id': 3,
      'laporan_id': 7,
      'judul': 'Laporan Selesai',
      'pesan': '...',
      'dibaca': false,
      'created_at': null,
    });
    expect(notif.statusBaru, 'Selesai');
    expect(notif.sudahDibaca, isFalse);
  });
}
