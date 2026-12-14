<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rules\Password;
use PHPOpenSourceSaver\JWTAuth\Exceptions\JWTException;
use PHPOpenSourceSaver\JWTAuth\Facades\JWTAuth;

class AuthController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'nama' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'nis_nip' => ['required', 'string', 'regex:/^[0-9]{5,30}$/', 'unique:users,nis_nip'],
            'password' => ['required', 'confirmed', Password::min(8)],
        ]);

        // Registrasi publik selalu menjadi 'pengguna'; admin hanya dibuat lewat perintah server
        $user = User::create($data);

        return $this->tokenResponse(auth('api')->login($user), $user, 201);
    }

    public function login(Request $request): JsonResponse
    {
        $cred = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $token = auth('api')->attempt($cred);
        // 422 (bukan 401) supaya salah ketik sandi tidak dianggap sesi habis oleh aplikasi
        if (! $token) {
            return response()->json(['message' => 'Email atau kata sandi salah.'], 422);
        }

        $user = auth('api')->user();
        if (! $user->is_active) {
            auth('api')->logout();

            return response()->json(['message' => 'Akun ini dinonaktifkan. Hubungi admin sekolah.'], 403);
        }

        return $this->tokenResponse($token, $user);
    }

    public function refresh(): JsonResponse
    {
        try {
            $token = JWTAuth::parseToken()->refresh();
            $user = JWTAuth::setToken($token)->toUser();
        } catch (JWTException) {
            return response()->json(['message' => 'Sesi tidak valid atau sudah berakhir. Silakan masuk lagi.'], 401);
        }

        // Akun sudah dihapus (toUser mengembalikan false): sesi tidak berlaku lagi
        if (! $user instanceof User) {
            return response()->json(['message' => 'Sesi tidak valid atau sudah berakhir. Silakan masuk lagi.'], 401);
        }
        if (! $user->is_active) {
            return response()->json(['message' => 'Akun ini dinonaktifkan. Hubungi admin sekolah.'], 403);
        }

        return $this->tokenResponse($token, $user);
    }

    public function logout(): JsonResponse
    {
        auth('api')->logout();

        return response()->json(['message' => 'Berhasil keluar.']);
    }

    private function tokenResponse(string $token, User $user, int $status = 200): JsonResponse
    {
        return response()->json([
            'access_token' => $token,
            'token_type' => 'Bearer',
            'expires_in' => auth('api')->factory()->getTTL() * 60,
            'user' => $user->toApi(),
        ], $status);
    }
}
