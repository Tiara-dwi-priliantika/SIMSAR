import 'package:flutter/material.dart';

import '../data/laporan.dart';
import '../utils/app_colors.dart';

/// Bagian bawah detail laporan: tanggapan dua arah (admin <-> pelapor),
/// plus tombol ubah/batalkan untuk pelapor selama laporan masih Menunggu.
class PanelLaporan extends StatefulWidget {
  final int laporanId;
  final bool pelapor;

  const PanelLaporan({
    super.key,
    required this.laporanId,
    this.pelapor = false,
  });

  @override
  State<PanelLaporan> createState() => _PanelLaporanState();
}

class _PanelLaporanState extends State<PanelLaporan> {
  Map<String, dynamic>? _detail;
  String? _galat;
  bool _mengirim = false;
  final _isi = TextEditingController();

  @override
  void initState() {
    super.initState();
    _muat();
  }

  @override
  void dispose() {
    _isi.dispose();
    super.dispose();
  }

  Future<void> _muat() async {
    try {
      final d = await DataLaporan.detail(widget.laporanId);
      if (mounted) setState(() => (_detail = d, _galat = null));
    } catch (e) {
      if (mounted) setState(() => _galat = e.toString());
    }
  }

  void _pesan(String teks, {bool galat = false}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(teks),
        backgroundColor: galat ? Colors.red.shade700 : AppColors.navy,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  Future<void> _kirim() async {
    final isi = _isi.text.trim();
    if (isi.isEmpty) return;
    setState(() => _mengirim = true);
    try {
      final d = await DataLaporan.tanggapi(widget.laporanId, isi);
      _isi.clear();
      if (!mounted) return;
      setState(() => _detail = d);
      FocusScope.of(context).unfocus();
      _pesan(
        widget.pelapor
            ? 'Tanggapan terkirim ke sarpras.'
            : 'Tanggapan terkirim ke pelapor.',
      );
    } catch (e) {
      if (mounted) _pesan(e.toString(), galat: true);
    } finally {
      if (mounted) setState(() => _mengirim = false);
    }
  }

  Future<void> _batalkan() async {
    final ya = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Batalkan laporan?'),
        content: const Text(
          'Laporan beserta fotonya akan dihapus dan tidak bisa dikembalikan.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Tidak'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(c, true),
            style: TextButton.styleFrom(foregroundColor: Colors.red.shade700),
            child: const Text('Ya, batalkan'),
          ),
        ],
      ),
    );
    if (ya != true || !mounted) return;
    try {
      await DataLaporan.batalkan(widget.laporanId);
      if (!mounted) return;
      _pesan('Laporan dibatalkan.');
      Navigator.pop(context); // tutup lembar detail
    } catch (e) {
      if (mounted) _pesan(e.toString(), galat: true);
    }
  }

  Future<void> _ubah() async {
    final d = _detail!;
    String kategori = d['kategori'];
    final lokasi = TextEditingController(text: d['lokasi']);
    final deskripsi = TextEditingController(text: d['deskripsi']);
    final simpan = await showDialog<bool>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (c, atur) => AlertDialog(
          title: const Text('Ubah laporan'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: kategori,
                  isExpanded: true,
                  decoration: const InputDecoration(
                    labelText: 'Sarana yang rusak',
                  ),
                  items: [
                    for (final k in DataLaporan.kategori)
                      DropdownMenuItem(value: k, child: Text(k)),
                  ],
                  onChanged: (v) => atur(() => kategori = v ?? kategori),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: lokasi,
                  maxLength: 100,
                  decoration: const InputDecoration(labelText: 'Lokasi'),
                ),
                TextField(
                  controller: deskripsi,
                  maxLength: 500,
                  minLines: 3,
                  maxLines: 6,
                  decoration: const InputDecoration(
                    labelText: 'Deskripsi kerusakan',
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Batal'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Simpan'),
            ),
          ],
        ),
      ),
    );
    if (simpan != true || !mounted) return;
    if (lokasi.text.trim().isEmpty || deskripsi.text.trim().length < 10) {
      _pesan(
        'Lokasi wajib diisi dan deskripsi minimal 10 karakter.',
        galat: true,
      );
      return;
    }
    try {
      final baru = await DataLaporan.ubah(
        widget.laporanId,
        kategori: kategori,
        lokasi: lokasi.text.trim(),
        deskripsi: deskripsi.text.trim(),
      );
      if (!mounted) return;
      _pesan('Laporan diperbarui.');
      setState(() => _detail = baru);
    } catch (e) {
      if (mounted) _pesan(e.toString(), galat: true);
    }
  }

  String _jam(String? iso) {
    final t = DateTime.tryParse(iso ?? '')?.toLocal();
    if (t == null) return '';
    String d(int n) => n.toString().padLeft(2, '0');
    return '${d(t.day)}/${d(t.month)}/${t.year} ${d(t.hour)}:${d(t.minute)}';
  }

  @override
  Widget build(BuildContext context) {
    if (_galat != null) {
      return TextButton.icon(
        onPressed: _muat,
        icon: const Icon(Icons.refresh_rounded),
        label: const Text('Tanggapan gagal dimuat. Coba lagi'),
      );
    }
    if (_detail == null) {
      return const Padding(
        padding: EdgeInsets.all(16),
        child: Center(child: CircularProgressIndicator(strokeWidth: 2.5)),
      );
    }
    final tanggapan = (_detail!['tanggapan'] as List?) ?? [];
    final bisaUbah = widget.pelapor && _detail!['status'] == 'Menunggu';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Tanggapan',
          style: TextStyle(fontWeight: FontWeight.bold, color: AppColors.navy),
        ),
        const SizedBox(height: 8),
        if (tanggapan.isEmpty)
          Text(
            widget.pelapor
                ? 'Belum ada tanggapan. Tambahkan informasi untuk sarpras bila perlu.'
                : 'Belum ada tanggapan. Tanyakan detail ke pelapor bila perlu.',
            style: const TextStyle(color: AppColors.gray, fontSize: 13),
          ),
        for (final t in tanggapan) _gelembung(t),
        const SizedBox(height: 8),
        Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: TextField(
                controller: _isi,
                minLines: 1,
                maxLines: 4,
                maxLength: 1000,
                textCapitalization: TextCapitalization.sentences,
                decoration: InputDecoration(
                  hintText: widget.pelapor
                      ? 'Tulis tanggapan untuk sarpras'
                      : 'Tulis tanggapan untuk pelapor',
                  counterText: '',
                  isDense: true,
                  filled: true,
                  fillColor: AppColors.background,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: const BorderSide(color: AppColors.lightGray),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.filled(
              onPressed: _mengirim ? null : _kirim,
              tooltip: 'Kirim tanggapan',
              style: IconButton.styleFrom(backgroundColor: AppColors.navy),
              icon: _mengirim
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : const Icon(Icons.send_rounded, color: Colors.white),
            ),
          ],
        ),
        if (bisaUbah) ...[
          const Divider(height: 32),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _ubah,
                  icon: const Icon(Icons.edit_outlined, size: 18),
                  label: const Text('Ubah'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _batalkan,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.red.shade700,
                  ),
                  icon: const Icon(Icons.delete_outline_rounded, size: 18),
                  label: const Text('Batalkan'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          const Text(
            'Bisa diubah atau dibatalkan selama sarpras belum memprosesnya.',
            style: TextStyle(color: AppColors.gray, fontSize: 12),
          ),
        ],
      ],
    );
  }

  Widget _gelembung(dynamic t) {
    final dariAdmin = t['pengirim']?['role'] == 'admin';
    // Pesan milik sendiri di kanan: pelapor -> pesan pelapor, admin -> pesan admin
    final sendiri = widget.pelapor ? !dariAdmin : dariAdmin;
    return Align(
      alignment: sendiri ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        constraints: BoxConstraints(
          maxWidth: MediaQuery.of(context).size.width * 0.72,
        ),
        decoration: BoxDecoration(
          color: sendiri ? AppColors.lightBlue : AppColors.background,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.lightGray),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              sendiri
                  ? 'Kamu'
                  : (dariAdmin
                        ? 'Sarpras · ${t['pengirim']?['nama'] ?? ''}'
                        : (t['pengirim']?['nama'] ?? 'Pelapor')),
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: AppColors.navy,
              ),
            ),
            const SizedBox(height: 3),
            Text(
              t['isi'] ?? '',
              style: const TextStyle(fontSize: 13, height: 1.4),
            ),
            const SizedBox(height: 3),
            Text(
              _jam(t['created_at']),
              style: const TextStyle(fontSize: 10, color: AppColors.gray),
            ),
          ],
        ),
      ),
    );
  }
}
