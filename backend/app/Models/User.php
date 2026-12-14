<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use PHPOpenSourceSaver\JWTAuth\Contracts\JWTSubject;

class User extends Authenticatable implements JWTSubject
{
    use HasFactory;

    protected $fillable = ['nama', 'email', 'nis_nip', 'password', 'foto_profil'];

    // role & is_active sengaja tidak fillable: hanya diubah lewat kode admin/seeder, bukan input pengguna
    protected $hidden = ['password', 'foto_profil'];

    protected $attributes = ['role' => 'pengguna', 'is_active' => true];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'is_active' => 'boolean',
        ];
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function reports(): HasMany
    {
        return $this->hasMany(DamageReport::class);
    }

    public function notifikasi(): HasMany
    {
        return $this->hasMany(Notification::class);
    }

    public function getJWTIdentifier()
    {
        return $this->getKey();
    }

    public function getJWTCustomClaims(): array
    {
        return ['role' => $this->role];
    }

    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'nama' => $this->nama,
            'email' => $this->email,
            'nis_nip' => $this->nis_nip,
            'role' => $this->role,
            'is_active' => $this->is_active,
            'ada_foto_profil' => (bool) $this->foto_profil,
        ];
    }
}
