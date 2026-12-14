<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DamageReport extends Model
{
    use HasFactory;

    public const STATUS = ['Menunggu', 'Diproses', 'Selesai'];

    // Sama dengan daftar kategori di aplikasi Flutter (lapor_kerusakan_screen.dart)
    public const KATEGORI = [
        'Meja dan Kursi', 'Komputer dan Laptop', 'Peralatan Laboratorium', 'Lampu dan Listrik',
        'Pintu dan Jendela', 'Toilet dan Sanitasi', 'Proyektor', 'Lainnya',
    ];

    protected $fillable = ['kategori', 'lokasi', 'deskripsi', 'foto_path'];

    protected $hidden = ['foto_path'];

    protected $attributes = ['status' => 'Menunggu'];

    protected function casts(): array
    {
        return ['tanggal_penyelesaian' => 'date:Y-m-d'];
    }

    public function pelapor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function logs(): HasMany
    {
        return $this->hasMany(ReportStatusLog::class)->orderBy('id');
    }

    public function tanggapan(): HasMany
    {
        return $this->hasMany(Tanggapan::class)->orderBy('id');
    }

    public function kode(): string
    {
        return sprintf('LP-%s-%04d', $this->created_at?->format('Y') ?? date('Y'), $this->id);
    }

    public function toApi(bool $detail = false): array
    {
        $data = [
            'id' => $this->id,
            'kode' => $this->kode(),
            'kategori' => $this->kategori,
            'lokasi' => $this->lokasi,
            'deskripsi' => $this->deskripsi,
            'status' => $this->status,
            'keterangan_penanganan' => $this->keterangan_penanganan,
            'tanggal_penyelesaian' => $this->tanggal_penyelesaian?->format('Y-m-d'),
            'ada_foto' => (bool) $this->foto_path,
            'pelapor' => $this->pelapor ? [
                'id' => $this->pelapor->id,
                'nama' => $this->pelapor->nama,
                'nis_nip' => $this->pelapor->nis_nip,
            ] : null,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];

        if ($detail) {
            $data['riwayat_status'] = $this->logs->map(fn ($l) => [
                'status_lama' => $l->status_lama,
                'status_baru' => $l->status_baru,
                'keterangan' => $l->keterangan,
                'created_at' => $l->created_at?->toIso8601String(),
            ])->values();
            $data['tanggapan'] = $this->tanggapan->map(fn ($t) => [
                'id' => $t->id,
                'isi' => $t->isi,
                'pengirim' => $t->pengirim ? ['id' => $t->pengirim->id, 'nama' => $t->pengirim->nama, 'role' => $t->pengirim->role] : null,
                'created_at' => $t->created_at?->toIso8601String(),
            ])->values();
        }

        return $data;
    }
}
