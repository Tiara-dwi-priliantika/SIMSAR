<?php

namespace Database\Seeders;

use App\Models\DamageReport;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Database\Seeder;

// Data contoh untuk LOKAL saja. Jangan dijalankan di database online (docker-start.sh tidak menjalankan seed).
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $sandi = env('SEED_PASSWORD', 'simsar-lokal-123');

        $admin = new User(['nama' => 'Pak Hendra (Sarpras)', 'email' => 'admin@simsar.test', 'password' => $sandi]);
        $admin->role = 'admin';
        $admin->save();

        $siswa = User::create(['nama' => 'Rani Puspita', 'email' => 'rani@simsar.test', 'nis_nip' => '0062145871', 'password' => $sandi]);
        $guru = User::create(['nama' => 'Ibu Sari Wulandari', 'email' => 'sari@simsar.test', 'nis_nip' => '198703122010012004', 'password' => $sandi]);

        $contoh = [
            [$siswa, 'Meja dan Kursi', 'Ruang Kelas 10A', 'Kaki kursi barisan belakang patah, dua kursi tidak bisa dipakai.', 'Diproses', 'Kursi diambil tukang untuk dilas, kembali hari Jumat.'],
            [$siswa, 'Lampu dan Listrik', 'Ruang Kelas 11B', 'Dua lampu di bagian depan kelas mati sejak Senin.', 'Selesai', 'Lampu diganti LED 18 watt.'],
            [$guru, 'Komputer dan Laptop', 'Laboratorium Komputer', 'PC nomor 14 tidak mau menyala, lampu power tidak hidup.', 'Menunggu', null],
            [$guru, 'Proyektor', 'Ruang Kelas 12A', 'Proyektor menyala tapi gambar berwarna kuning.', 'Menunggu', null],
            [$siswa, 'Toilet dan Sanitasi', 'Toilet', 'Keran wastafel toilet putri bocor terus.', 'Diproses', 'Keran baru sudah dipesan.'],
            [$guru, 'Pintu dan Jendela', 'Perpustakaan', 'Engsel jendela samping lepas, kaca bisa jatuh.', 'Selesai', 'Engsel diganti dan kaca dikencangkan.'],
        ];

        foreach ($contoh as [$user, $kategori, $lokasi, $deskripsi, $status, $ket]) {
            $r = new DamageReport(compact('kategori', 'lokasi', 'deskripsi'));
            $r->user_id = $user->id;
            $r->status = $status;
            $r->keterangan_penanganan = $ket;
            $r->tanggal_penyelesaian = $status === 'Selesai' ? now()->subDay()->toDateString() : null;
            $r->save();
            $r->logs()->create(['changed_by' => $user->id, 'status_baru' => 'Menunggu']);
            if ($status !== 'Menunggu') {
                $r->logs()->create(['changed_by' => $admin->id, 'status_lama' => 'Menunggu', 'status_baru' => $status, 'keterangan' => $ket]);
                Notification::create(['user_id' => $user->id, 'damage_report_id' => $r->id, 'judul' => "Laporan {$status}",
                    'pesan' => "Laporan {$r->kode()} ({$kategori}) sekarang berstatus {$status}."]);
            }
        }
    }
}
