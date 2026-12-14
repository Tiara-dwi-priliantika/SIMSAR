<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DamageReport;
use App\Models\Notification;
use App\Models\User;
use App\Support\Berkas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    private const DETAIL = ['pelapor', 'logs', 'tanggapan.pengirim'];

    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'status' => ['nullable', Rule::in(DamageReport::STATUS)],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $page = $this->query($request)->paginate($request->integer('per_page', 20));

        return response()->json([
            'data' => collect($page->items())->map->toApi(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'kategori' => ['required', Rule::in(DamageReport::KATEGORI)],
            'lokasi' => ['required', 'string', 'max:100'],
            'deskripsi' => ['required', 'string', 'max:500'],
            'foto' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $report = new DamageReport($data);
        $report->user_id = $request->user()->id;

        DB::transaction(function () use ($report, $request) {
            if ($request->hasFile('foto')) {
                $report->foto_path = Berkas::simpan($request->file('foto'), 'laporan/'.date('Y'));
            }
            $report->save();
            $report->logs()->create(['changed_by' => $request->user()->id, 'status_baru' => 'Menunggu']);
            // Beri tahu semua admin aktif bahwa ada laporan baru
            User::where('role', 'admin')->where('is_active', true)->pluck('id')->each(fn ($id) => Notification::create([
                'user_id' => $id,
                'damage_report_id' => $report->id,
                'judul' => 'Laporan baru masuk',
                'pesan' => "{$report->kode()}: {$report->kategori} di {$report->lokasi}.",
            ]));
        });

        return response()->json(['data' => $report->load(self::DETAIL)->toApi(true)], 201);
    }

    public function show(Request $request, DamageReport $report): JsonResponse
    {
        $this->authorizeView($request, $report);

        return response()->json(['data' => $report->load(self::DETAIL)->toApi(true)]);
    }

    public function foto(Request $request, DamageReport $report): Response
    {
        $this->authorizeView($request, $report);

        return Berkas::respon($report->foto_path);
    }

    /** Pelapor boleh mengubah laporannya selama masih Menunggu (belum ditangani admin). */
    public function update(Request $request, DamageReport $report): JsonResponse
    {
        $this->authorizeMilikMenunggu($request, $report);
        $data = $request->validate([
            'kategori' => ['required', Rule::in(DamageReport::KATEGORI)],
            'lokasi' => ['required', 'string', 'max:100'],
            'deskripsi' => ['required', 'string', 'max:500'],
            'foto' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        DB::transaction(function () use ($report, $request, $data) {
            $lama = $report->foto_path;
            $report->fill(collect($data)->except('foto')->all());
            if ($request->hasFile('foto')) {
                $report->foto_path = Berkas::simpan($request->file('foto'), 'laporan/'.date('Y'));
                Berkas::hapus($lama);
            }
            $report->save();
        });

        return response()->json(['data' => $report->load(self::DETAIL)->toApi(true)]);
    }

    /** Pelapor membatalkan laporan yang belum ditangani: laporan dan fotonya dihapus. */
    public function destroy(Request $request, DamageReport $report): JsonResponse
    {
        $this->authorizeMilikMenunggu($request, $report);

        DB::transaction(function () use ($report) {
            // Dihapus eksplisit, tidak bergantung pada ON DELETE CASCADE di database
            $report->logs()->delete();
            $report->tanggapan()->delete();
            Notification::where('damage_report_id', $report->id)->delete();
            Berkas::hapus($report->foto_path);
            $report->delete();
        });

        return response()->json(['message' => 'Laporan dibatalkan.']);
    }

    /** Tanggapan dua arah: admin ke pelapor, atau pelapor ke admin. */
    public function tanggapi(Request $request, DamageReport $report): JsonResponse
    {
        $this->authorizeView($request, $report);
        $data = $request->validate(['isi' => ['required', 'string', 'max:1000']]);
        $user = $request->user();

        DB::transaction(function () use ($report, $data, $user) {
            $report->tanggapan()->create(['user_id' => $user->id, 'isi' => $data['isi']]);
            $penerima = $user->isAdmin()
                ? collect([$report->user_id])
                : User::where('role', 'admin')->where('is_active', true)->pluck('id');
            $penerima->reject(fn ($id) => $id === $user->id)->each(fn ($id) => Notification::create([
                'user_id' => $id,
                'damage_report_id' => $report->id,
                'judul' => $user->isAdmin() ? 'Tanggapan dari admin' : 'Tanggapan dari pelapor',
                'pesan' => mb_strimwidth("{$report->kode()}: {$data['isi']}", 0, 500, '...'),
            ]));
        });

        return response()->json(['data' => $report->load(self::DETAIL)->toApi(true)], 201);
    }

    public function updateStatus(Request $request, DamageReport $report): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(DamageReport::STATUS)],
            'keterangan_penanganan' => ['nullable', 'string', 'max:1000'],
            'tanggal_penyelesaian' => ['nullable', 'date'],
        ]);

        $lama = $report->status;
        $report->status = $data['status'];
        $report->keterangan_penanganan = $data['keterangan_penanganan'] ?? $report->keterangan_penanganan;
        $report->tanggal_penyelesaian = $data['status'] === 'Selesai'
            ? ($data['tanggal_penyelesaian'] ?? now()->toDateString())
            : null;

        DB::transaction(function () use ($report, $lama, $request) {
            $report->save();
            $report->logs()->create([
                'changed_by' => $request->user()->id,
                'status_lama' => $lama,
                'status_baru' => $report->status,
                'keterangan' => $report->keterangan_penanganan,
            ]);
            if ($lama !== $report->status) {
                Notification::create([
                    'user_id' => $report->user_id,
                    'damage_report_id' => $report->id,
                    'judul' => "Laporan {$report->status}",
                    'pesan' => "Laporan {$report->kode()} ({$report->kategori}) sekarang berstatus {$report->status}.",
                ]);
            }
        });

        return response()->json(['data' => $report->load(self::DETAIL)->toApi(true)]);
    }

    public function stats(): JsonResponse
    {
        // Satu query berkelompok, lalu dijumlah di PHP: database online (TiDB) butuh ~150 ms per query
        $baris = DamageReport::select('status', 'kategori', 'lokasi', DB::raw('COUNT(*) as jumlah'))
            ->groupBy('status', 'kategori', 'lokasi')->get();
        $total = (int) $baris->sum('jumlah');
        $persen = fn (int $n) => $total ? round($n * 100 / $total, 1) : 0;
        $hitung = fn (string $kolom, int $limit = 0) => $baris->groupBy($kolom)
            ->map(fn ($g, $nama) => ['nama' => $nama, 'jumlah' => (int) $g->sum('jumlah')])
            ->sortByDesc('jumlah')->values()
            ->when($limit, fn ($c) => $c->take($limit))
            ->map(fn ($r) => $r + ['persen' => $persen($r['jumlah'])])->values();
        $perStatus = $baris->groupBy('status')->map(fn ($g) => (int) $g->sum('jumlah'));

        return response()->json([
            'total' => $total,
            'per_status' => collect(DamageReport::STATUS)->map(fn ($s) => [
                'status' => $s, 'jumlah' => $perStatus[$s] ?? 0, 'persen' => $persen($perStatus[$s] ?? 0),
            ]),
            'per_kategori' => $hitung('kategori'),
            'per_lokasi' => $hitung('lokasi', 10),
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        $rows = $this->query($request)->get();

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // BOM agar Excel membaca UTF-8
            fputcsv($out, ['Kode', 'Tanggal Laporan', 'Pelapor', 'NIS/NIP', 'Kategori', 'Lokasi', 'Deskripsi', 'Status', 'Keterangan Penanganan', 'Tanggal Penyelesaian']);
            foreach ($rows as $r) {
                fputcsv($out, array_map([self::class, 'csvAman'], [
                    $r->kode(), $r->created_at?->format('Y-m-d H:i'), $r->pelapor?->nama,
                    // Tab di depan supaya NIS/NIP tetap teks (nol di depan tidak hilang di Excel)
                    $r->pelapor?->nis_nip ? "\t".$r->pelapor->nis_nip : '',
                    $r->kategori, $r->lokasi, $r->deskripsi, $r->status,
                    $r->keterangan_penanganan, $r->tanggal_penyelesaian?->format('Y-m-d'),
                ]));
            }
            fclose($out);
        }, 'rekap-laporan-simsar-'.date('Ymd').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // Cegah CSV formula injection: sel yang diawali = + - @ diberi tanda kutip satu
    public static function csvAman(?string $v): string
    {
        $v = (string) $v;

        return preg_match('/^[=+\-@\r]/', $v) ? "'".$v : $v;
    }

    private function query(Request $request)
    {
        $user = $request->user();

        return DamageReport::with('pelapor')
            ->when(! $user->isAdmin(), fn ($q) => $q->where('user_id', $user->id))
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->string('status')))
            ->when($request->filled('q'), function ($q) use ($request) {
                $kata = '%'.addcslashes($request->string('q'), '%_\\').'%';
                $q->where(fn ($w) => $w->where('lokasi', 'like', $kata)
                    ->orWhere('kategori', 'like', $kata)
                    ->orWhere('deskripsi', 'like', $kata));
            })
            ->latest('id');
    }

    private function authorizeMilikMenunggu(Request $request, DamageReport $report): void
    {
        abort_unless($report->user_id === $request->user()->id, 404);
        abort_unless($report->status === 'Menunggu', 422, 'Laporan sudah ditangani admin sehingga tidak bisa diubah atau dibatalkan.');
    }

    private function authorizeView(Request $request, DamageReport $report): void
    {
        $user = $request->user();
        // 404 (bukan 403) supaya pengguna tidak bisa menebak ID laporan milik orang lain
        abort_unless($user->isAdmin() || $report->user_id === $user->id, 404);
    }
}
