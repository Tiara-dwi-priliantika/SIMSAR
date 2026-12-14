<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Symfony\Component\HttpFoundation\Response;

class ProfileController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json(['user' => $request->user()->toApi()]);
    }

    // Selalu memakai user dari token, jadi tidak ada ID di URL yang bisa ditukar (anti-IDOR)
    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'nama' => ['sometimes', 'required', 'string', 'max:100'],
            'email' => ['sometimes', 'required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'nis_nip' => ['sometimes', 'nullable', 'string', 'regex:/^[0-9]{5,30}$/', Rule::unique('users', 'nis_nip')->ignore($user->id)],
            'password_lama' => ['required_with:password', 'string'],
            'password' => ['sometimes', 'confirmed', Password::min(8)],
        ]);

        if (isset($data['password']) && ! Hash::check($data['password_lama'], $user->password)) {
            return response()->json(['message' => 'Kata sandi lama salah.', 'errors' => ['password_lama' => ['Kata sandi lama salah.']]], 422);
        }

        unset($data['password_lama']);
        $user->update($data);

        return response()->json(['user' => $user->fresh()->toApi()]);
    }

    public function uploadFoto(Request $request): JsonResponse
    {
        $request->validate(['foto' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120']]);
        $user = $request->user();

        $lama = $user->foto_profil;
        $path = $request->file('foto')->store("profil/{$user->id}", 'local');
        $user->forceFill(['foto_profil' => $path])->save();
        if ($lama) {
            Storage::disk('local')->delete($lama);
        }

        return response()->json(['user' => $user->toApi()]);
    }

    public function foto(Request $request): Response
    {
        $path = $request->user()->foto_profil;
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path);
    }
}
