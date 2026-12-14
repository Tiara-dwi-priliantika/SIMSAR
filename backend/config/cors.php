<?php

// Origin web yang boleh memanggil API, dipisah koma. Contoh produksi:
// CORS_ALLOWED_ORIGINS=https://simsar-web.onrender.com
// Aplikasi Android tidak terkena CORS, jadi hanya web yang perlu didaftarkan.
$origins = array_values(array_filter(array_map('trim', explode(',', (string) env(
    'CORS_ALLOWED_ORIGINS',
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080'
)))));

return [
    'paths' => ['api/*'],
    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    'allowed_origins' => $origins,
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['Authorization', 'Content-Type', 'Accept', 'X-Requested-With'],
    'exposed_headers' => ['Content-Disposition'],
    'max_age' => 3600,
    // Token dikirim lewat header Authorization, bukan cookie
    'supports_credentials' => false,
];
