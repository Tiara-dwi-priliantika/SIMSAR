<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/** Simpan dan sajikan foto dari tabel `berkas` (bertahan walau server Render restart). */
class Berkas
{
    public static function simpan(UploadedFile $file, string $folder): string
    {
        $path = $folder.'/'.Str::random(40).'.'.$file->extension();
        DB::table('berkas')->insert([
            'path' => $path,
            'mime' => $file->getMimeType(),
            'isi' => $file->get(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $path;
    }

    public static function respon(?string $path): Response
    {
        $b = $path ? DB::table('berkas')->where('path', $path)->first() : null;
        abort_unless($b, 404);
        $isi = is_resource($b->isi) ? stream_get_contents($b->isi) : $b->isi;

        return response($isi, 200, [
            'Content-Type' => $b->mime,
            'Cache-Control' => 'private, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public static function hapus(?string $path): void
    {
        if ($path) {
            DB::table('berkas')->where('path', $path)->delete();
        }
    }
}
