
import 'package:flutter/material.dart';

import '../../data/akun_dummy.dart';
import '../../data/notifikasi_dummy.dart';
import '../../utils/app_colors.dart';

class NotifikasiScreen extends StatelessWidget {
  final AkunDummy akun;

  const NotifikasiScreen({
    super.key,
    required this.akun,
  });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        centerTitle: false,
        title: const Text(
          'Notifikasi',
          style: TextStyle(
            color: AppColors.navy,
            fontSize: 20,
            fontWeight: FontWeight.bold,
          ),
        ),
        iconTheme: const IconThemeData(
          color: AppColors.navy,
        ),
      ),
      body: ValueListenableBuilder<List<Notifikasi>>(
        valueListenable: NotifikasiDummy.notifikasi,
        builder: (context, daftarNotifikasi, child) {
          final daftarPengguna =
              NotifikasiDummy.berdasarkanPengguna(akun.email);

          final belumDibaca = daftarPengguna
              .where((item) => !item.sudahDibaca)
              .length;

          if (daftarPengguna.isEmpty) {
            return _tampilanKosong();
          }

          return Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 12),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        '$belumDibaca notifikasi belum dibaca',
                        style: const TextStyle(
                          color: AppColors.gray,
                          fontSize: 13,
                        ),
                      ),
                    ),
                    if (belumDibaca > 0)
                      TextButton(
                        onPressed: () {
                          NotifikasiDummy.tandaiSemuaDibaca(
                            akun.email,
                          );
                        },
                        child: const Text(
                          'Tandai Semua Dibaca',
                          style: TextStyle(
                            color: AppColors.blue,
                            fontWeight: FontWeight.bold,
                            fontSize: 12,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: ListView.builder(
                  padding: const EdgeInsets.fromLTRB(
                    20,
                    5,
                    20,
                    20,
                  ),
                  itemCount: daftarPengguna.length,
                  itemBuilder: (context, index) {
                    final item = daftarPengguna[index];

                    return _kartuNotifikasi(
                      item,
                      context,
                    );
                  },
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  Widget _kartuNotifikasi(
    Notifikasi item,
    BuildContext context,
  ) {
    final sudahDibaca = item.sudahDibaca;

    Color warnaStatus;
    Color latarStatus;
    IconData ikonStatus;

    switch (item.statusBaru) {
      case 'Diproses':
        warnaStatus = const Color(0xFF2878C8);
        latarStatus = const Color(0xFFE8F2FF);
        ikonStatus = Icons.handyman_outlined;
        break;
      case 'Selesai':
        warnaStatus = const Color(0xFF21966A);
        latarStatus = const Color(0xFFE4F7EE);
        ikonStatus = Icons.check_circle_outline_rounded;
        break;
      default:
        warnaStatus = const Color(0xFFE58A27);
        latarStatus = const Color(0xFFFFF2DF);
        ikonStatus = Icons.info_outline_rounded;
    }

    return InkWell(
      borderRadius: BorderRadius.circular(16),
      onTap: () {
        NotifikasiDummy.tandaiDibaca(item.id);
      },
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: sudahDibaca ? Colors.white : const Color(0xFFF0F6FF),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: sudahDibaca
                ? AppColors.lightGray
                : const Color(0xFFBBD8F5),
          ),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 46,
              height: 46,
              decoration: BoxDecoration(
                color: latarStatus,
                borderRadius: BorderRadius.circular(13),
              ),
              child: Icon(
                ikonStatus,
                color: warnaStatus,
                size: 25,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'Pembaruan Laporan',
                          style: TextStyle(
                            color: AppColors.navy,
                            fontWeight: FontWeight.bold,
                            fontSize: 14,
                          ),
                        ),
                      ),
                      if (!sudahDibaca)
                        Container(
                          width: 9,
                          height: 9,
                          decoration: const BoxDecoration(
                            color: AppColors.blue,
                            shape: BoxShape.circle,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 7),
                  Text(
                    'Laporan ${item.kategori} di ${item.lokasi} '
                    'telah diperbarui.',
                    style: const TextStyle(
                      color: AppColors.gray,
                      fontSize: 12,
                      height: 1.5,
                    ),
                  ),
                  const SizedBox(height: 9),
                  Wrap(
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: 6,
                    children: [
                      Text(
                        item.statusLama,
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.gray,
                        ),
                      ),
                      const Icon(
                        Icons.arrow_forward_rounded,
                        size: 14,
                        color: AppColors.gray,
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 9,
                          vertical: 5,
                        ),
                        decoration: BoxDecoration(
                          color: latarStatus,
                          borderRadius: BorderRadius.circular(7),
                        ),
                        child: Text(
                          item.statusBaru,
                          style: TextStyle(
                            color: warnaStatus,
                            fontWeight: FontWeight.bold,
                            fontSize: 11,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    _formatTanggal(item.tanggal),
                    style: const TextStyle(
                      color: AppColors.gray,
                      fontSize: 10,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _tampilanKosong() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(30),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 85,
              height: 85,
              decoration: BoxDecoration(
                color: AppColors.lightBlue,
                borderRadius: BorderRadius.circular(25),
              ),
              child: const Icon(
                Icons.notifications_none_rounded,
                color: AppColors.blue,
                size: 45,
              ),
            ),
            const SizedBox(height: 18),
            const Text(
              'Belum Ada Notifikasi',
              style: TextStyle(
                color: AppColors.navy,
                fontWeight: FontWeight.bold,
                fontSize: 17,
              ),
            ),
            const SizedBox(height: 8),
            const Text(
              'Pemberitahuan perubahan status laporan '
              'akan muncul di halaman ini.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: AppColors.gray,
                fontSize: 13,
                height: 1.5,
              ),
            ),
          ],
        ),
      ),
    );
  }

  String _formatTanggal(DateTime tanggal) {
    final tanggalFormat =
        '${tanggal.day.toString().padLeft(2, '0')}/'
        '${tanggal.month.toString().padLeft(2, '0')}/'
        '${tanggal.year}';

    final jam =
        tanggal.hour.toString().padLeft(2, '0');

    final menit =
        tanggal.minute.toString().padLeft(2, '0');

    return '$tanggalFormat • $jam:$menit';
  }
}
