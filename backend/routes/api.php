<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::post('register', [AuthController::class, 'register'])->middleware('throttle:login');
    Route::post('login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::post('refresh', [AuthController::class, 'refresh'])->middleware('throttle:30,1');
});

// Angka agregat untuk landing page (tanpa nama pelapor atau isi laporan)
Route::get('public/stats', [ReportController::class, 'stats'])->middleware('throttle:60,1');

Route::middleware(['auth:api', 'active'])->group(function () {
    Route::post('auth/logout', [AuthController::class, 'logout']);

    Route::get('me', [ProfileController::class, 'show']);
    Route::put('me', [ProfileController::class, 'update']);
    Route::post('me/foto', [ProfileController::class, 'uploadFoto']);
    Route::get('me/foto', [ProfileController::class, 'foto']);

    Route::get('reports', [ReportController::class, 'index']);
    Route::post('reports', [ReportController::class, 'store']);
    Route::get('reports/{report}', [ReportController::class, 'show'])->whereNumber('report');
    Route::get('reports/{report}/foto', [ReportController::class, 'foto'])->whereNumber('report');
    // POST (bukan PUT) supaya bisa membawa foto baru lewat multipart
    Route::post('reports/{report}', [ReportController::class, 'update'])->whereNumber('report');
    Route::delete('reports/{report}', [ReportController::class, 'destroy'])->whereNumber('report');
    Route::post('reports/{report}/tanggapan', [ReportController::class, 'tanggapi'])->whereNumber('report')->middleware('throttle:30,1');

    Route::get('notifications', [NotificationController::class, 'index']);
    Route::post('notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::post('notifications/{id}/read', [NotificationController::class, 'markRead'])->whereNumber('id');

    Route::middleware('role:admin')->group(function () {
        Route::patch('reports/{report}/status', [ReportController::class, 'updateStatus'])->whereNumber('report');
        Route::get('stats', [ReportController::class, 'stats']);
        Route::get('reports-export', [ReportController::class, 'export']);

        Route::get('users', [UserController::class, 'index']);
        Route::patch('users/{user}', [UserController::class, 'update'])->whereNumber('user');
        Route::post('users/{user}/reset-sandi', [UserController::class, 'resetSandi'])->whereNumber('user');
        Route::get('users-export', [UserController::class, 'export']);
    });
});
