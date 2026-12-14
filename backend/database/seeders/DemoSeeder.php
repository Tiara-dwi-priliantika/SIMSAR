<?php

namespace Database\Seeders;

use App\Models\DamageReport;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Data demo: 10 pengguna (siswa & guru) dengan 20 laporan, untuk presentasi.
 * Tidak membuat admin; perubahan status dicatat atas nama admin pertama bila sudah ada.
 * Sandi akun demo acak (atau DEMO_PASSWORD) dan hanya dicetak di terminal, tidak disimpan di repo.
 *
 *   php artisan db:seed --class=DemoSeeder --env=tidb --force
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        if (User::where('email', 'like', '%@demo.simsar.id')->exists()) {
            $this->command?->warn('Data demo sudah ada, tidak ditambahkan lagi.');
        } else {
            $sandi = env('DEMO_PASSWORD') ?: Str::password(14, symbols: false);
            // Satu transaksi: kalau gagal di tengah, tidak ada data demo setengah jadi
            DB::transaction(fn () => $this->isi($sandi));
            $this->command?->info('10 pengguna demo dan 20 laporan dibuat.');
            $this->command?->line("Email: rani@demo.simsar.id ... agus@demo.simsar.id | Sandi semua akun demo: {$sandi}");
        }

        // Akun guru contoh untuk presentasi; sandi dari GURU_PASSWORD (tidak ditulis di repo)
        if (User::where('email', 'guru@simsar.id')->exists()) {
            $this->command?->warn('Akun guru contoh sudah ada.');
        } else {
            $sandi = env('GURU_PASSWORD') ?: Str::password(14, symbols: false);
            DB::transaction(fn () => $this->isiGuru($sandi));
            $this->command?->info("Akun guru contoh: guru@simsar.id | Sandi: {$sandi}");
        }
    }

    private function isiGuru(string $sandi): void
    {
        $guru = User::create([
            'nama' => 'Ibu Rina Marlina', 'email' => 'guru@simsar.id', 'nis_nip' => '198806152014022003', 'password' => $sandi,
        ]);
        $admin = User::where('role', 'admin')->orderBy('id')->first();
        foreach ([
            ['Proyektor', 'Ruang Kelas 11A', 'Proyektor mati mendadak setelah 10 menit dipakai saat jam pelajaran Biologi.', 18, 'Selesai', 'Kipas pendingin proyektor dibersihkan dan kabel daya diganti.'],
            ['Meja dan Kursi', 'Ruang Guru', 'Kursi kerja di meja wali kelas XI patah di bagian sandaran.', 9, 'Diproses', 'Kursi pengganti sudah diajukan ke bendahara.'],
            ['Lampu dan Listrik', 'Laboratorium Komputer', 'Lampu di atas meja guru berkedip terus, mengganggu saat praktik.', 2, 'Menunggu', null],
        ] as [$kategori, $lokasi, $deskripsi, $hari, $status, $ket]) {
            $this->laporan($guru, $kategori, $lokasi, $deskripsi, $hari, $status, $ket, $admin);
        }
    }

    private function isi(string $sandi): void
    {
        $admin = User::where('role', 'admin')->orderBy('id')->first();

        $orang = [
            ['Rani Puspita', 'rani', '0062145893'],
            ['Dimas Saputra', 'dimas', '0061983427'],
            ['Nabila Azzahra', 'nabila', '0063012558'],
            ['Fajar Pratama', 'fajar', '0060877215'],
            ['Salsabila Putri', 'salsa', '0062561904'],
            ['Rizky Ramadhan', 'rizky', '0061744380'],
            ['Aulia Rahmawati', 'aulia', '0063290116'],
            ['Bagas Wicaksono', 'bagas', '0060598723'],
            ['Ibu Sari Wulandari', 'sari', '198703122010012019'],
            ['Pak Agus Setiawan', 'agus', '197911052006041011'],
        ];
        $users = collect($orang)->map(fn ($o) => User::create([
            'nama' => $o[0], 'email' => "{$o[1]}@demo.simsar.id", 'nis_nip' => $o[2], 'password' => $sandi,
        ]))->values();

        // [indeks pelapor, kategori, lokasi, deskripsi, hari lalu, status, keterangan penanganan]
        $laporan = [
            [0, 'Meja dan Kursi', 'Ruang Kelas 10A', 'Kaki kursi barisan belakang patah, dua kursi tidak bisa dipakai.', 52, 'Selesai', 'Kursi dilas ulang dan diberi karet kaki baru.'],
            [1, 'Lampu dan Listrik', 'Ruang Kelas 11B', 'Dua lampu di bagian depan kelas mati sejak Senin, papan tulis jadi gelap.', 47, 'Selesai', 'Lampu diganti LED 18 watt.'],
            [8, 'Komputer dan Laptop', 'Laboratorium Komputer', 'PC nomor 14 tidak mau menyala, lampu power tidak hidup sama sekali.', 44, 'Selesai', 'Power supply PC 14 diganti.'],
            [2, 'Toilet dan Sanitasi', 'Toilet', 'Keran wastafel toilet putri bocor terus, lantai selalu basah.', 40, 'Selesai', 'Keran diganti dan seal pipa dikencangkan.'],
            [9, 'Proyektor', 'Ruang Kelas 12A', 'Proyektor menyala tapi gambar kekuningan dan buram di sisi kiri.', 37, 'Selesai', 'Lampu proyektor diganti, lensa dibersihkan.'],
            [3, 'Pintu dan Jendela', 'Perpustakaan', 'Engsel jendela samping lepas, kaca bisa jatuh kalau tertiup angin.', 33, 'Selesai', 'Engsel diganti dan kaca dikencangkan.'],
            [4, 'Meja dan Kursi', 'Ruang Kelas 10B', 'Permukaan meja guru retak dan bagian laci tidak bisa ditutup.', 29, 'Selesai', 'Laci diperbaiki, permukaan meja dilapis HPL.'],
            [5, 'Peralatan Laboratorium', 'Laboratorium Komputer', 'Kabel LAN di meja 3 sampai 6 putus, komputer tidak dapat internet.', 26, 'Selesai', 'Kabel LAN baru dipasang dan dirapikan dengan duct.'],
            [8, 'Lampu dan Listrik', 'Ruang Guru', 'Stop kontak di dekat meja wali kelas berbau hangus saat dipakai.', 22, 'Diproses', 'Stop kontak dimatikan sementara, menunggu teknisi listrik.'],
            [6, 'Toilet dan Sanitasi', 'Toilet', 'Flush toilet nomor 2 tidak berfungsi, air tidak mengalir.', 19, 'Diproses', 'Tabung flush sedang dipesan.'],
            [7, 'Lainnya', 'Halaman Sekolah', 'Tiang ring basket miring dan bautnya berkarat, berbahaya saat dipakai.', 16, 'Diproses', 'Area ditutup sementara, tukang las dijadwalkan.'],
            [9, 'Komputer dan Laptop', 'Laboratorium Komputer', 'Keyboard di PC 7 dan 9 banyak tombol yang tidak berfungsi.', 13, 'Diproses', 'Keyboard pengganti sedang diambil dari gudang.'],
            [0, 'Proyektor', 'Ruang Kelas 11A', 'Remote proyektor hilang dan tombol di badan proyektor macet.', 10, 'Diproses', null],
            [1, 'Pintu dan Jendela', 'Ruang Kelas 12B', 'Gagang pintu kelas lepas, pintu tidak bisa dikunci dari dalam.', 8, 'Menunggu', null],
            [2, 'Meja dan Kursi', 'Perpustakaan', 'Tiga kursi baca goyang karena baut di sandaran longgar.', 6, 'Menunggu', null],
            [3, 'Lampu dan Listrik', 'Ruang Kelas 10A', 'Kipas angin langit-langit berbunyi keras dan berputar lambat.', 5, 'Menunggu', null],
            [4, 'Peralatan Laboratorium', 'Laboratorium Komputer', 'Headset untuk praktik listening, lima buah suaranya hanya satu sisi.', 4, 'Menunggu', null],
            [5, 'Toilet dan Sanitasi', 'Toilet', 'Pintu bilik toilet putra tidak bisa dikunci, slot kunci patah.', 3, 'Menunggu', null],
            [6, 'Proyektor', 'Ruang Guru', 'Kabel HDMI proyektor rapat sering putus-putus gambarnya.', 2, 'Menunggu', null],
            [7, 'Lainnya', 'Halaman Sekolah', 'Paving di depan gerbang ambles, genangan air saat hujan.', 1, 'Menunggu', null],
        ];

        foreach ($laporan as [$i, $kategori, $lokasi, $deskripsi, $hari, $status, $ket]) {
            $this->laporan($users[$i], $kategori, $lokasi, $deskripsi, $hari, $status, $ket, $admin);
        }
    }

    /** Satu laporan lengkap dengan riwayat status bertahap dan notifikasi ke pelapor. */
    private function laporan(User $pelapor, string $kategori, string $lokasi, string $deskripsi, int $hari, string $status, ?string $ket, ?User $admin): void
    {
        $dibuat = Carbon::now()->subDays($hari)->setTime(7 + $hari % 7, ($hari * 13) % 60);

        $r = new DamageReport(compact('kategori', 'lokasi', 'deskripsi'));
        $r->user_id = $pelapor->id;
        $r->status = $status;
        $r->keterangan_penanganan = $ket;
        $r->created_at = $dibuat;
        $r->updated_at = $dibuat;
        $r->save();
        $r->logs()->create(['changed_by' => $pelapor->id, 'status_baru' => 'Menunggu'])
            ->forceFill(['created_at' => $dibuat])->save();

        // Riwayat status bertahap: Menunggu -> Diproses (1 hari) -> Selesai (3-4 hari)
        $langkah = $status === 'Menunggu' ? [] : ($status === 'Diproses' ? ['Diproses'] : ['Diproses', 'Selesai']);
        $lama = 'Menunggu';
        foreach ($langkah as $n => $baru) {
            $waktu = $dibuat->copy()->addDays($n === 0 ? 1 : 3 + $hari % 2)->setTime(10, 15);
            $r->logs()->create([
                'changed_by' => $admin?->id, 'status_lama' => $lama, 'status_baru' => $baru,
                'keterangan' => $baru === $status ? $ket : 'Laporan diverifikasi, penanganan dijadwalkan.',
            ])->forceFill(['created_at' => $waktu])->save();
            Notification::create([
                'user_id' => $pelapor->id, 'damage_report_id' => $r->id, 'judul' => "Laporan {$baru}",
                'pesan' => "Laporan {$r->kode()} ({$kategori}) sekarang berstatus {$baru}.",
            ])->forceFill(['created_at' => $waktu, 'updated_at' => $waktu, 'read_at' => $hari > 14 ? $waktu : null])->save();
            $lama = $baru;
            if ($baru === 'Selesai') {
                $r->forceFill(['tanggal_penyelesaian' => $waktu->toDateString(), 'updated_at' => $waktu])->save();
            } else {
                $r->forceFill(['updated_at' => $waktu])->save();
            }
        }
    }
}
