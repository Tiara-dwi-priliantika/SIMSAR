<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;

class BuatAdmin extends Command
{
    protected $signature = 'simsar:admin {--dari-env : Ambil data dari ADMIN_EMAIL, ADMIN_NAMA, ADMIN_PASSWORD}';

    protected $description = 'Buat akun admin SIMSAR bila belum ada (password tidak pernah ditulis di kode)';

    public function handle(): int
    {
        if ($this->option('dari-env')) {
            [$email, $nama, $password] = [env('ADMIN_EMAIL'), env('ADMIN_NAMA', 'Admin Sarpras'), env('ADMIN_PASSWORD')];
            if (! $email || ! $password) {
                $this->line('ADMIN_EMAIL/ADMIN_PASSWORD kosong, admin tidak dibuat.');

                return self::SUCCESS;
            }
        } else {
            $email = $this->ask('Email admin');
            $nama = $this->ask('Nama admin', 'Admin Sarpras');
            $password = $this->secret('Kata sandi (min. 8 karakter)');
        }

        if (strlen((string) $password) < 8) {
            $this->error('Kata sandi minimal 8 karakter.');

            return self::FAILURE;
        }

        if (User::where('email', $email)->exists()) {
            $this->line("Admin {$email} sudah ada, tidak diubah.");

            return self::SUCCESS;
        }

        $user = new User(['nama' => $nama, 'email' => $email, 'password' => $password]);
        $user->role = 'admin';
        $user->save();
        $this->info("Admin {$email} dibuat.");

        return self::SUCCESS;
    }
}
