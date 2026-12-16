<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * Hanya untuk pengguna internal (staf, guru, admin).
 *
 * Akun KANDIDAT dan AFFILIATE bisa dibuat sendiri oleh publik (pendaftaran,
 * daftar affiliate), jadi "sudah login" saja tidak cukup untuk endpoint
 * data internal. Middleware ini menolak peran-peran publik tersebut.
 */
class InternalUserMiddleware
{
    public const PUBLIC_ROLES = ['KANDIDAT', 'AFFILIATE', 'SISWA'];

    public function handle(Request $request, Closure $next)
    {
        $user = Auth::user();

        if (! $user) {
            abort(401);
        }

        if (in_array($user->role, self::PUBLIC_ROLES, true)) {
            abort(403, 'Akses ditolak');
        }

        return $next($request);
    }
}
