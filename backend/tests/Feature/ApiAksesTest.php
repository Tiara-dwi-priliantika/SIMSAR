<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\ReportController;
use App\Models\DamageReport;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class ApiAksesTest extends TestCase
{
    use RefreshDatabase;

    private function token(User $u): array
    {
        return ['Authorization' => 'Bearer '.auth('api')->login($u)];
    }

    private function laporan(User $u, array $attr = []): DamageReport
    {
        $r = new DamageReport(['kategori' => 'Proyektor', 'lokasi' => 'Ruang Kelas 10A', 'deskripsi' => 'Tidak menyala']);
        $r->user_id = $u->id;
        $r->forceFill($attr)->save();

        return $r;
    }

    public function test_register_selalu_jadi_pengguna_dan_login(): void
    {
        $res = $this->postJson('/api/auth/register', [
            'nama' => 'Budi', 'email' => 'budi@x.test', 'nis_nip' => '0012345', 'role' => 'admin',
            'password' => 'rahasia123', 'password_confirmation' => 'rahasia123',
        ])->assertCreated()->assertJsonPath('user.role', 'pengguna');
        $this->assertNotEmpty($res->json('access_token'));

        $this->postJson('/api/auth/login', ['email' => 'budi@x.test', 'password' => 'salah-sandi'])
            ->assertStatus(422)->assertJsonPath('message', 'Email atau kata sandi salah.');
        $this->postJson('/api/auth/login', ['email' => 'budi@x.test', 'password' => 'rahasia123'])->assertOk();
    }

    public function test_login_dibatasi_5_kali_per_menit(): void
    {
        User::factory()->create(['email' => 'a@x.test']);
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', ['email' => 'a@x.test', 'password' => 'salah'])->assertStatus(422);
        }
        $this->postJson('/api/auth/login', ['email' => 'a@x.test', 'password' => 'salah'])->assertStatus(429);
    }

    public function test_akun_nonaktif_ditolak_login_dan_token_lamanya(): void
    {
        $u = User::factory()->nonaktif()->create(['email' => 'n@x.test']);
        $this->postJson('/api/auth/login', ['email' => 'n@x.test', 'password' => 'password'])->assertForbidden();
        $this->getJson('/api/me', $this->token($u))->assertForbidden();
    }

    public function test_tanpa_token_dan_token_palsu_ditolak(): void
    {
        foreach (['/api/me', '/api/reports', '/api/notifications', '/api/stats', '/api/reports-export'] as $url) {
            $this->getJson($url)->assertUnauthorized();
            $this->getJson($url, ['Authorization' => 'Bearer token.palsu.sekali'])->assertUnauthorized();
        }
    }

    public function test_refresh_token_memberi_token_baru(): void
    {
        $u = User::factory()->create();
        $res = $this->postJson('/api/auth/refresh', [], $this->token($u))->assertOk();
        $this->assertNotEmpty($res->json('access_token'));
        $this->postJson('/api/auth/refresh', [], ['Authorization' => 'Bearer x.y.z'])->assertUnauthorized();
    }

    public function test_tamu_tanpa_header_json_dapat_401(): void
    {
        $this->get('/api/reports')->assertUnauthorized();
    }

    public function test_refresh_token_akun_terhapus_ditolak_401(): void
    {
        $u = User::factory()->create();
        $header = $this->token($u);
        $u->delete();

        $this->postJson('/api/auth/refresh', [], $header)->assertUnauthorized();
    }

    public function test_matrix_endpoint_khusus_admin(): void
    {
        $pengguna = User::factory()->create();
        $admin = User::factory()->admin()->create();
        $r = $this->laporan($pengguna);

        $this->patchJson("/api/reports/{$r->id}/status", ['status' => 'Selesai'], $this->token($pengguna))->assertForbidden();
        $this->getJson('/api/stats', $this->token($pengguna))->assertForbidden();
        $this->getJson('/api/reports-export', $this->token($pengguna))->assertForbidden();

        $this->getJson('/api/stats', $this->token($admin))->assertOk()->assertJsonPath('total', 1);
        $this->get('/api/reports-export', $this->token($admin))->assertOk();
    }

    public function test_ringkasan_publik_hanya_angka_tanpa_data_pribadi(): void
    {
        $this->laporan(User::factory()->create(['nama' => 'Nama Rahasia']));

        $res = $this->getJson('/api/public/stats')->assertOk()->assertJsonPath('total', 1);
        $this->assertStringNotContainsString('Nama Rahasia', $res->getContent());
        $this->assertStringNotContainsString('Tidak menyala', $res->getContent());
    }

    public function test_pengguna_hanya_melihat_laporannya_sendiri(): void
    {
        [$a, $b] = User::factory()->count(2)->create();
        $milikA = $this->laporan($a);
        $milikB = $this->laporan($b);

        $this->getJson('/api/reports', $this->token($a))->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $milikA->id);
        $this->getJson("/api/reports/{$milikB->id}", $this->token($a))->assertNotFound();
        $this->getJson("/api/reports/{$milikB->id}/foto", $this->token($a))->assertNotFound();

        $admin = User::factory()->admin()->create();
        $this->getJson('/api/reports', $this->token($admin))->assertJsonCount(2, 'data');
        $this->getJson("/api/reports/{$milikB->id}", $this->token($admin))->assertOk();
    }

    public function test_buat_laporan_dengan_foto_dan_admin_mendapat_notifikasi(): void
    {
        $u = User::factory()->create();
        $admin = User::factory()->admin()->create();
        $foto = UploadedFile::fake()->image('kursi.jpg', 640, 480);

        $res = $this->post('/api/reports', [
            'kategori' => 'Meja dan Kursi', 'lokasi' => 'Ruang Kelas 10B', 'deskripsi' => 'Kaki kursi patah',
            'foto' => $foto,
        ], $this->token($u) + ['Accept' => 'application/json'])->assertCreated();

        $id = $res->json('data.id');
        $this->assertTrue($res->json('data.ada_foto'));
        $this->assertSame('Menunggu', $res->json('data.status'));
        // Foto tersimpan di database dan kembali utuh byte per byte
        $f = $this->get("/api/reports/{$id}/foto", $this->token($u))->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->assertSame(file_get_contents($foto->getPathname()), $f->getContent());
        $this->getJson('/api/notifications', $this->token($admin))->assertJsonPath('belum_dibaca', 1);

        // Kategori di luar daftar dan deskripsi > 500 karakter ditolak
        $this->postJson('/api/reports', ['kategori' => 'Roket', 'lokasi' => 'X', 'deskripsi' => str_repeat('a', 501)], $this->token($u))
            ->assertStatus(422)->assertJsonValidationErrors(['kategori', 'deskripsi']);
    }

    public function test_admin_ubah_status_tercatat_dan_pelapor_dinotifikasi(): void
    {
        $u = User::factory()->create();
        $admin = User::factory()->admin()->create();
        $r = $this->laporan($u);

        $this->patchJson("/api/reports/{$r->id}/status", ['status' => 'Selesai', 'keterangan_penanganan' => 'Lampu diganti'], $this->token($admin))
            ->assertOk()->assertJsonPath('data.status', 'Selesai')
            ->assertJsonPath('data.tanggal_penyelesaian', now()->toDateString())
            ->assertJsonPath('data.riwayat_status.0.status_baru', 'Selesai');

        $notif = $this->getJson('/api/notifications', $this->token($u))->assertJsonPath('belum_dibaca', 1)->json('data.0.id');
        $this->postJson("/api/notifications/{$notif}/read", [], $this->token($u))->assertOk()->assertJsonPath('data.dibaca', true);
        // Notifikasi milik orang lain tidak bisa ditandai
        $this->postJson("/api/notifications/{$notif}/read", [], $this->token($admin))->assertNotFound();

        $this->patchJson("/api/reports/{$r->id}/status", ['status' => 'Hilang'], $this->token($admin))->assertStatus(422);
    }

    public function test_filter_berbahaya_tidak_merusak_query(): void
    {
        $u = User::factory()->create();
        $this->laporan($u);
        $this->getJson("/api/reports?q=' OR 1=1 --", $this->token($u))->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/reports?q=%25', $this->token($u))->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/reports?status=Menunggu; DROP TABLE users', $this->token($u))->assertStatus(422);
        $this->getJson('/api/reports?q=Kelas', $this->token($u))->assertJsonCount(1, 'data');
    }

    public function test_profil_tidak_bisa_naik_jadi_admin_dan_sandi_lama_dicek(): void
    {
        $u = User::factory()->create();
        $this->putJson('/api/me', ['nama' => 'Nama Baru', 'role' => 'admin', 'is_active' => false], $this->token($u))
            ->assertOk()->assertJsonPath('user.nama', 'Nama Baru')->assertJsonPath('user.role', 'pengguna')->assertJsonPath('user.is_active', true);

        $this->putJson('/api/me', ['password_lama' => 'salah', 'password' => 'baru12345', 'password_confirmation' => 'baru12345'], $this->token($u))
            ->assertStatus(422);
    }

    public function test_csv_aman_dari_formula_injection(): void
    {
        $this->assertSame("'=HYPERLINK(\"x\")", ReportController::csvAman('=HYPERLINK("x")'));
        $this->assertSame("'+1", ReportController::csvAman('+1'));
        $this->assertSame("'@SUM(A1)", ReportController::csvAman('@SUM(A1)'));
        $this->assertSame('Proyektor', ReportController::csvAman('Proyektor'));
    }

    public function test_ganti_foto_profil_menghapus_foto_lama_dari_database(): void
    {
        $u = User::factory()->create();
        $h = $this->token($u) + ['Accept' => 'application/json'];

        $this->get('/api/me/foto', $h)->assertNotFound();
        $this->post('/api/me/foto', ['foto' => UploadedFile::fake()->image('a.png')], $h)->assertOk();
        $this->post('/api/me/foto', ['foto' => UploadedFile::fake()->image('b.png')], $h)->assertOk();

        $this->assertSame(1, \DB::table('berkas')->count());
        $this->get('/api/me/foto', $h)->assertOk()->assertHeader('Content-Type', 'image/png');
    }

    public function test_pelapor_ubah_dan_batalkan_hanya_saat_menunggu(): void
    {
        $a = User::factory()->create();
        $b = User::factory()->create();
        $r = $this->laporan($a);
        $baru = ['kategori' => 'Lainnya', 'lokasi' => 'Kantin', 'deskripsi' => 'Kran bocor'];

        $this->postJson("/api/reports/{$r->id}", $baru, $this->token($b))->assertNotFound();
        $this->postJson("/api/reports/{$r->id}", $baru, $this->token($a))->assertOk()->assertJsonPath('data.lokasi', 'Kantin');

        $r->forceFill(['status' => 'Diproses'])->save();
        $this->postJson("/api/reports/{$r->id}", $baru, $this->token($a))->assertStatus(422);
        $this->deleteJson("/api/reports/{$r->id}", [], $this->token($a))->assertStatus(422);

        $m = $this->laporan($a);
        $m->tanggapan()->create(['user_id' => $a->id, 'isi' => 'tes']);
        $this->deleteJson("/api/reports/{$m->id}", [], $this->token($b))->assertNotFound();
        $this->deleteJson("/api/reports/{$m->id}", [], $this->token($a))->assertOk();
        $this->assertDatabaseMissing('damage_reports', ['id' => $m->id]);
        $this->assertDatabaseMissing('tanggapan', ['damage_report_id' => $m->id]);
    }

    public function test_tanggapan_dua_arah_memberi_notifikasi(): void
    {
        $u = User::factory()->create();
        $lain = User::factory()->create();
        $admin = User::factory()->admin()->create();
        $r = $this->laporan($u);

        $this->postJson("/api/reports/{$r->id}/tanggapan", ['isi' => 'Meja nomor berapa?'], $this->token($admin))
            ->assertCreated()->assertJsonPath('data.tanggapan.0.pengirim.role', 'admin');
        $this->getJson('/api/notifications', $this->token($u))->assertJsonPath('belum_dibaca', 1)
            ->assertJsonPath('data.0.judul', 'Tanggapan dari admin');

        $this->postJson("/api/reports/{$r->id}/tanggapan", ['isi' => 'Nomor 12'], $this->token($u))->assertCreated();
        $this->getJson('/api/notifications', $this->token($admin))->assertJsonPath('belum_dibaca', 1);

        $this->postJson("/api/reports/{$r->id}/tanggapan", ['isi' => 'ikut'], $this->token($lain))->assertNotFound();
        $this->postJson("/api/reports/{$r->id}/tanggapan", ['isi' => ''], $this->token($u))->assertStatus(422);
        $this->getJson("/api/reports/{$r->id}", $this->token($u))->assertJsonCount(2, 'data.tanggapan');
    }

    public function test_admin_kelola_akun(): void
    {
        $admin = User::factory()->admin()->create();
        $u = User::factory()->create(['nama' => 'Budi Santoso']);
        $this->laporan($u);

        $this->getJson('/api/users', $this->token($u))->assertForbidden();
        $this->getJson('/api/users?q=Budi', $this->token($admin))->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.jumlah_laporan', 1);

        // Nonaktifkan: token pengguna langsung ditolak
        $this->patchJson("/api/users/{$u->id}", ['is_active' => false], $this->token($admin))->assertOk()->assertJsonPath('data.is_active', false);
        $this->getJson('/api/me', $this->token($u->fresh()))->assertForbidden();

        $this->patchJson("/api/users/{$admin->id}", ['is_active' => false], $this->token($admin))->assertStatus(422);
        $this->patchJson("/api/users/{$u->id}", ['role' => 'superadmin'], $this->token($admin))->assertStatus(422);

        $sandi = $this->postJson("/api/users/{$u->id}/reset-sandi", [], $this->token($admin))->assertOk()->json('sandi_sementara');
        $this->patchJson("/api/users/{$u->id}", ['is_active' => true], $this->token($admin))->assertOk();
        $this->postJson('/api/auth/login', ['email' => $u->email, 'password' => $sandi])->assertOk();

        $csv = $this->get('/api/users-export', $this->token($admin))->assertOk()->streamedContent();
        $this->assertStringContainsString('Budi Santoso', $csv);
        $this->get('/api/users-export', $this->token($u) + ['Accept' => 'application/json'])->assertForbidden();
    }
}
