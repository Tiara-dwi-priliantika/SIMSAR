<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        // Maks 5 percobaan per menit per kombinasi email + IP (anti brute-force)
        RateLimiter::for('login', fn (Request $r) => Limit::perMinute(5)
            ->by(strtolower((string) $r->input('email')).'|'.$r->ip())
            ->response(fn () => response()->json(['message' => 'Terlalu banyak percobaan. Coba lagi dalam satu menit.'], 429)));
    }
}
