<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Foto disimpan di database (TiDB) karena disk Render gratis terhapus setiap restart
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('berkas', function (Blueprint $table) {
            $table->id();
            $table->string('path')->unique();
            $table->string('mime', 50);
            $table->binary('isi');
            $table->timestamps();
        });

        // binary() = BLOB (maks 64 KB) di MySQL/TiDB; foto bisa sampai 5 MB
        if (in_array(DB::getDriverName(), ['mysql', 'mariadb'])) {
            DB::statement('ALTER TABLE berkas MODIFY isi MEDIUMBLOB NOT NULL');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('berkas');
    }
};
