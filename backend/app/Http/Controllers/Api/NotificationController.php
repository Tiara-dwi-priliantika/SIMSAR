<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $items = $request->user()->notifikasi()->latest('id')->limit(50)->get();

        return response()->json([
            'data' => $items->map->toApi(),
            'belum_dibaca' => $request->user()->notifikasi()->whereNull('read_at')->count(),
        ]);
    }

    public function markRead(Request $request, int $id): JsonResponse
    {
        // Dicari lewat relasi user, jadi notifikasi milik orang lain menghasilkan 404
        $n = $request->user()->notifikasi()->findOrFail($id);
        $n->forceFill(['read_at' => $n->read_at ?? now()])->save();

        return response()->json(['data' => $n->toApi()]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $request->user()->notifikasi()->whereNull('read_at')->update(['read_at' => now()]);

        return response()->json(['message' => 'Semua notifikasi ditandai sudah dibaca.']);
    }
}
