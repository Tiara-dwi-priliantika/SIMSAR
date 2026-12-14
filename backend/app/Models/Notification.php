<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Notification extends Model
{
    protected $fillable = ['user_id', 'damage_report_id', 'judul', 'pesan'];

    protected function casts(): array
    {
        return ['read_at' => 'datetime'];
    }

    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'laporan_id' => $this->damage_report_id,
            'judul' => $this->judul,
            'pesan' => $this->pesan,
            'dibaca' => $this->read_at !== null,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
