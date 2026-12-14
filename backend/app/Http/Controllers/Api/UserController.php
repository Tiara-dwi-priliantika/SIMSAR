<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Kelola akun (khusus admin): daftar, aktif/nonaktif, ubah peran, reset sandi, export CSV. */
class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $request->validate(['per_page' => ['nullable', 'integer', 'min:1', 'max:100']]);
        $page = $this->query($request)->paginate($request->integer('per_page', 20));

        return response()->json([
            'data' => collect($page->items())->map(fn (User $u) => $this->baris($u)),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'role' => ['sometimes', Rule::in(['admin', 'pengguna'])],
            'is_active' => ['sometimes', 'boolean'],
        ]);
        // Admin tidak boleh mengunci dirinya sendiri (menonaktifkan atau menurunkan perannya)
        abort_if($user->id === $request->user()->id, 422, 'Akun sendiri tidak bisa diubah dari halaman ini.');

        $user->forceFill($data)->save();

        return response()->json(['data' => $this->baris($user->loadCount('reports'))]);
    }

    /** Buat sandi sementara; ditampilkan sekali ke admin untuk diberikan ke pemilik akun. */
    public function resetSandi(Request $request, User $user): JsonResponse
    {
        abort_if($user->id === $request->user()->id, 422, 'Ganti sandi sendiri lewat halaman Profil.');
        $sandi = Str::password(10, symbols: false);
        $user->forceFill(['password' => $sandi])->save();

        return response()->json(['sandi_sementara' => $sandi]);
    }

    public function export(Request $request): StreamedResponse
    {
        $rows = $this->query($request)->get();

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Nama', 'Email', 'NIS/NIP', 'Jenis', 'Peran', 'Status', 'Jumlah Laporan', 'Terdaftar']);
            foreach ($rows as $u) {
                fputcsv($out, array_map([ReportController::class, 'csvAman'], [
                    $u->nama, $u->email, $u->nis_nip ? "\t".$u->nis_nip : '', $this->jenis($u),
                    $u->isAdmin() ? 'Admin' : 'Pengguna', $u->is_active ? 'Aktif' : 'Nonaktif',
                    (string) $u->reports_count, $u->created_at?->format('Y-m-d H:i'),
                ]));
            }
            fclose($out);
        }, 'daftar-pengguna-simsar-'.date('Ymd').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function query(Request $request): Builder
    {
        $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'role' => ['nullable', Rule::in(['admin', 'pengguna'])],
            'aktif' => ['nullable', Rule::in(['0', '1'])],
        ]);

        return User::withCount('reports')
            ->when($request->filled('role'), fn ($q) => $q->where('role', $request->string('role')))
            ->when($request->filled('aktif'), fn ($q) => $q->where('is_active', $request->input('aktif') === '1'))
            ->when($request->filled('q'), function ($q) use ($request) {
                $kata = '%'.addcslashes($request->string('q'), '%_\\').'%';
                $q->where(fn ($w) => $w->where('nama', 'like', $kata)->orWhere('email', 'like', $kata)->orWhere('nis_nip', 'like', $kata));
            })
            ->orderBy('nama');
    }

    // Sama dengan aturan di web/aplikasi: NIP guru >= 16 digit, NIS siswa lebih pendek
    private function jenis(User $u): string
    {
        return $u->isAdmin() ? 'Admin' : (strlen((string) $u->nis_nip) >= 16 ? 'Guru' : 'Siswa');
    }

    private function baris(User $u): array
    {
        return $u->toApi() + [
            'jenis' => $this->jenis($u),
            'jumlah_laporan' => (int) $u->reports_count,
            'created_at' => $u->created_at?->toIso8601String(),
        ];
    }
}
