import 'dart:async';
import 'dart:math';

import 'package:flutter/widgets.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:workmanager/workmanager.dart';

import '../data/notifikasi.dart';
import 'api.dart';

const _tugas = 'cek-notifikasi-simsar';
const _kunciTerakhir = 'simsar_notif_terakhir';

/// Titik masuk tugas latar (dipanggil Android walau aplikasi ditutup).
@pragma('vm:entry-point')
void pemanggilLatar() {
  Workmanager().executeTask((_, _) async {
    WidgetsFlutterBinding.ensureInitialized();
    try {
      await NotifHp.cekBaru();
    } catch (_) {
      // Tidak ada internet / server tidur: coba lagi di jadwal berikutnya
    }
    return true;
  });
}

/// Notifikasi di layar HP tanpa Firebase: aplikasi mengecek server berkala
/// (tiap 1 menit saat terbuka, tiap ~15 menit di latar belakang = batas minimum Android).
// shortcut: notifikasi latar bisa tertunda 15+ menit (mode hemat baterai); ganti ke Firebase Cloud Messaging bila perlu instan.
class NotifHp {
  static final _plugin = FlutterLocalNotificationsPlugin();
  static bool _siap = false;
  static Timer? _timer;

  static Future<void> _init() async {
    if (_siap) return;
    await _plugin.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('@mipmap/ic_launcher'),
      ),
    );
    _siap = true;
  }

  /// Dipanggil setelah login / sesi dipulihkan.
  static Future<void> mulai() async {
    try {
      await _init();
      await _plugin
          .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin
          >()
          ?.requestNotificationsPermission();
      await Workmanager().initialize(pemanggilLatar);
      await Workmanager().registerPeriodicTask(
        _tugas,
        _tugas,
        frequency: const Duration(minutes: 15),
        constraints: Constraints(networkType: NetworkType.connected),
        existingWorkPolicy: ExistingPeriodicWorkPolicy.keep,
      );
    } catch (_) {
      // Platform tanpa dukungan (web/test): aplikasi tetap jalan tanpa notifikasi HP
    }
    _timer?.cancel();
    _timer = Timer.periodic(
      const Duration(minutes: 1),
      (_) => DataNotifikasi.muat().catchError((_) {}),
    );
  }

  static Future<void> berhenti() async {
    _timer?.cancel();
    _timer = null;
    try {
      await Workmanager().cancelByUniqueName(_tugas);
    } catch (_) {}
    (await SharedPreferences.getInstance()).remove(_kunciTerakhir);
  }

  /// Tampilkan notifikasi server yang belum dibaca dan belum pernah ditampilkan.
  /// [data] diisi bila daftar notifikasi baru saja diambil (hemat satu request).
  static Future<void> cekBaru({List? data}) async {
    if (await Api.token() == null) return;
    final daftar = data ?? (await Api.get('/notifications'))['data'] as List;
    final prefs = await SharedPreferences.getInstance();
    await prefs.reload(); // nilai bisa diubah isolat lain (tugas latar)
    final terakhir = prefs.getInt(_kunciTerakhir);
    final maks = daftar.fold<int>(0, (m, n) => max(m, n['id'] as int));
    if (terakhir != null) {
      await _init();
      final baru = daftar
          .where((n) => (n['id'] as int) > terakhir && n['dibaca'] != true)
          .toList()
          .reversed;
      for (final n in baru) {
        await _plugin.show(
          id: n['id'] as int,
          title: n['judul'] as String?,
          body: n['pesan'] as String?,
          notificationDetails: NotificationDetails(
            android: AndroidNotificationDetails(
              'simsar_laporan',
              'Laporan SIMSAR',
              channelDescription: 'Status laporan dan tanggapan dari sarpras',
              importance: Importance.high,
              priority: Priority.high,
              // Pesan panjang (tanggapan) tetap terbaca utuh saat notifikasi dibuka
              styleInformation: BigTextStyleInformation(
                n['pesan'] as String? ?? '',
              ),
            ),
          ),
        );
      }
    }
    // Pertama kali (terakhir == null): hanya catat posisi, jangan munculkan notifikasi lama
    if (terakhir == null || maks > terakhir) {
      await prefs.setInt(_kunciTerakhir, maks);
    }
  }
}
