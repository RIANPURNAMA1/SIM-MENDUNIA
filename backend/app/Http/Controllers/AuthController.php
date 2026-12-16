<?php

namespace App\Http\Controllers;

use App\Services\WhatsAppService;
use App\Models\PasswordResetOtp;
use App\Models\User;
use App\Models\LoginLog;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    // ========== API Sanctum ==========

    public function loginForm()
    {
        return view('Auth.login');
    }

    public function registerForm()
    {
        return view('Auth.register');
    }

   
   // Tampilkan form lupa password
    public function show()
    {
        return view('Auth.forgot-password');
    }

    // KEAMANAN: reset password langsung (cukup email + password baru, tanpa
    // verifikasi apa pun) memungkinkan siapa saja mengambil alih akun orang
    // lain. Dinonaktifkan; gunakan alur OTP WhatsApp
    // (/api/auth/forgot-password -> verify-otp -> reset-password).
    public function reset(Request $request)
    {
        return redirect()->route('password.request')->withErrors([
            'email' => 'Reset password langsung dinonaktifkan. Gunakan fitur lupa password via WhatsApp (OTP).',
        ]);
    }



    public function login(Request $request)
    {
        $request->validate([
            'email' => 'required',
            'password' => 'required'
        ]);

        // Cari user by email atau name
        $user = User::where('email', $request->email)
            ->orWhere('name', $request->email)
            ->first();

        if (!$user || !Hash::check($request->password, $user->password)) {
            return response()->json([
                'message' => 'Email/Nama atau password salah'
            ], 401);
        }

        if ($user->status !== 'AKTIF') {
            return response()->json([
                'message' => 'Akun tidak aktif'
            ], 403);
        }

        Auth::login($user, true);

        $user->update(['last_login' => now()]);

        $redirect = match ($user->role) {
            'HR', 'MANAGER' => route('dashboard'),
            'ACCOUNTING'    => route('dashboard'),
            'KARYAWAN', 'KANDIDAT', 'GURU' => route('absensi.index'),
            default         => route('login')
        };

        return response()->json([
            'message'  => 'Login berhasil',
            'redirect' => $redirect
        ]);
    }


    public function register(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:100',
            'email' => 'required|email|unique:users',
            'password' => 'required|min:6|confirmed',
            'cabang_id' => 'nullable|integer'
        ]);

        // KEAMANAN: registrasi publik selalu KANDIDAT. Role lain (HR, MANAGER,
        // dst.) hanya boleh dibuat oleh admin lewat manajemen user.
        User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
            'role' => 'KANDIDAT',
            'cabang_id' => $data['cabang_id'] ?? null,
            'status' => 'AKTIF'
        ]);

        return redirect()->route('login')->with('success', 'Registrasi berhasil');
    }

    public function logout(Request $request)
    {
        Auth::logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'status' => true,
            'message' => 'Logout berhasil',
            'redirect' => route('login')
        ]);
    }

    // ========== API Sanctum ==========

    public function loginApi(Request $request)
    {
        $request->validate([
            'email'    => 'required',
            'password' => 'required',
        ]);

        $user = User::where('email', $request->email)
            ->orWhere('name', $request->email)
            ->first();

        if (!$user || !Hash::check($request->password, $user->password)) {
            return response()->json([
                'message' => 'Email/Nama atau password salah'
            ], 401);
        }

        if ($user->status !== 'AKTIF') {
            return response()->json([
                'message' => 'Akun tidak aktif'
            ], 403);
        }

        Auth::login($user, true);
        $user->update(['last_login' => now()]);

        $ua = $request->userAgent() ?? '';
        $browser = 'Unknown';
        $platform = 'Unknown';
        if (preg_match('/(Chrome|Firefox|Safari|Edge|Opera|Brave)\b/i', $ua, $m)) $browser = $m[1];
        if (preg_match('/\b(Windows|Mac|Linux|Android|iOS|iPhone|iPad)\b/i', $ua, $m)) $platform = $m[1];

        LoginLog::create([
            'user_id'   => $user->id,
            'ip_address'=> $request->ip(),
            'user_agent'=> $ua,
            'browser'   => $browser,
            'platform'  => $platform,
            'login_at'  => now(),
        ]);

        return response()->json([
            'message' => 'Login berhasil',
            'user'    => $user,
        ]);
    }

    public function registerApi(Request $request)
    {
        $data = $request->validate([
            'name'     => 'required|string|max:100',
            'email'    => 'required|email|unique:users',
            'password' => 'required|min:6|confirmed',
            'cabang_id'=> 'nullable|integer',
        ]);

        // KEAMANAN: role tidak lagi diambil dari input; registrasi publik
        // selalu KANDIDAT agar tidak ada yang bisa mendaftar sebagai admin.
        $user = User::create([
            'name'     => $data['name'],
            'email'    => $data['email'],
            'password' => Hash::make($data['password']),
            'role'     => 'KANDIDAT',
            'cabang_id'=> $data['cabang_id'] ?? null,
            'status'   => 'AKTIF',
        ]);

        Auth::login($user, true);

        return response()->json([
            'message' => 'Registrasi berhasil',
            'user'    => $user,
        ], 201);
    }

    /**
     * Lupa password langkah 1: kirim kode OTP 6 digit ke nomor WhatsApp.
     * Akun dikenali dari nomor WhatsApp yang terdaftar (profil user, data
     * siswa, data guru, atau data pendaftaran). Pesan sukses selalu sama
     * supaya tidak membocorkan apakah sebuah nomor terdaftar.
     */
    public function forgotPasswordApi(Request $request)
    {
        $request->validate([
            'phone' => 'required|string|max:30',
        ]);

        $phone = $this->normalizePhone($request->phone);
        if (!$phone) {
            return response()->json([
                'message' => 'Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx.',
            ], 422);
        }

        $message = 'Jika nomor WhatsApp tersebut terdaftar, kode OTP reset password sudah kami kirim ke WhatsApp Anda.';
        $expireMinutes = 10;
        $cooldownSeconds = 60;
        $masked = $this->maskPhone($phone);

        $last = PasswordResetOtp::where('phone', $phone)->latest()->first();
        if ($last && $last->created_at && $last->created_at->addSeconds($cooldownSeconds)->isFuture()) {
            $wait = max(1, (int) ceil(now()->diffInSeconds($last->created_at->addSeconds($cooldownSeconds))));

            return response()->json([
                'message' => "Tunggu {$wait} detik sebelum meminta kode baru.",
                'cooldown' => $wait,
            ], 429);
        }

        $users = $this->usersByPhone($phone);
        if ($users->isEmpty()) {
            return response()->json(['message' => $message, 'masked_phone' => $masked]);
        }

        $code = (string) random_int(100000, 999999);

        PasswordResetOtp::where('phone', $phone)->delete();
        PasswordResetOtp::create([
            'phone' => $phone,
            'email' => $users->count() === 1 ? $users->first()->email : null,
            'code_hash' => Hash::make($code),
            'attempts' => 0,
            'expires_at' => now()->addMinutes($expireMinutes),
        ]);

        $appName = config('app.name');
        $nama = $users->count() === 1 ? ($users->first()->name ?: 'Pengguna') : 'Pengguna';
        $text = "*Kode OTP Reset Password*\n\n"
            . "Halo {$nama},\n\n"
            . "Kode OTP untuk reset password akun {$appName} Anda:\n\n"
            . "*{$code}*\n\n"
            . "Berlaku {$expireMinutes} menit dan hanya bisa dipakai 1 kali. "
            . "JANGAN bagikan kode ini kepada siapa pun, termasuk yang mengaku sebagai admin.\n\n"
            . "Jika Anda tidak meminta reset password, abaikan pesan ini.";

        $sent = false;
        try {
            $sent = (bool) app(WhatsAppService::class)->sendMessage($phone, $text);
        } catch (\Throwable $e) {
            report($e);
        }

        if (!$sent) {
            PasswordResetOtp::where('phone', $phone)->delete();

            $fail = ['message' => 'Gagal mengirim kode OTP ke WhatsApp. Silakan coba lagi beberapa saat lagi atau hubungi admin.'];
            if (app()->environment('local')) {
                $fail['dev_code'] = $code;
            }

            return response()->json($fail, 500);
        }

        $payload = ['message' => $message, 'expire_minutes' => $expireMinutes, 'masked_phone' => $masked];
        if (app()->environment('local')) {
            $payload['dev_code'] = $code;
        }

        return response()->json($payload);
    }

    /**
     * Lupa password langkah 2: verifikasi OTP -> token reset sementara.
     * Setelah OTP terbukti benar, daftar akun yang memakai nomor ini ikut
     * dikirim supaya pengguna bisa memilih akun bila nomornya dipakai >1 akun.
     */
    public function verifyOtpApi(Request $request)
    {
        $request->validate([
            'phone' => 'required|string|max:30',
            'code' => 'required|digits:6',
        ]);

        $phone = $this->normalizePhone($request->phone);

        $otp = $phone
            ? PasswordResetOtp::where('phone', $phone)->whereNull('verified_at')->latest()->first()
            : null;

        if (!$otp) {
            return response()->json(['message' => 'Kode OTP tidak ditemukan. Silakan minta kode baru.'], 422);
        }

        if ($otp->expires_at && $otp->expires_at->isPast()) {
            return response()->json(['message' => 'Kode OTP sudah kedaluwarsa. Silakan minta kode baru.'], 422);
        }

        if ($otp->attempts >= 5) {
            return response()->json(['message' => 'Terlalu banyak percobaan kode. Silakan minta kode baru.'], 422);
        }

        if (!Hash::check($request->code, $otp->code_hash)) {
            $otp->increment('attempts');

            return response()->json([
                'message' => 'Kode OTP salah. Periksa kembali kode yang Anda terima.',
                'attempts_left' => max(0, 5 - $otp->fresh()->attempts),
            ], 422);
        }

        $token = Str::random(64);
        $otp->update([
            'verified_at' => now(),
            'verified_token' => $token,
            'expires_at' => now()->addMinutes(15),
        ]);

        $accounts = $this->usersByPhone($phone)->map(fn (User $u) => [
            'id' => (int) $u->id,
            'name' => $u->name,
            'email' => $this->maskEmail($u->email),
            'role' => $u->role,
        ])->values();

        return response()->json([
            'message' => 'Kode OTP benar. Silakan buat password baru.',
            'token' => $token,
            'accounts' => $accounts,
        ]);
    }

    /**
     * Lupa password langkah 3: konsumsi token hasil verifikasi OTP lalu
     * simpan password baru untuk akun yang dipilih (wajib bila nomor
     * dipakai lebih dari satu akun).
     */
    public function resetPasswordApi(Request $request)
    {
        $request->validate([
            'token' => 'required|string',
            'phone' => 'required|string|max:30',
            'user_id' => 'nullable|integer',
            'password' => ['required', 'confirmed', 'min:8', 'regex:/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).+$/'],
        ], [
            'password.regex' => 'Password harus mengandung minimal satu huruf kecil, satu huruf besar, satu angka, dan satu simbol (! @ # $ % ^ & *)',
        ]);

        $phone = $this->normalizePhone($request->phone);

        $otp = $phone
            ? PasswordResetOtp::where('phone', $phone)
                ->where('verified_token', $request->token)
                ->whereNotNull('verified_at')
                ->latest()
                ->first()
            : null;

        if (!$otp) {
            return response()->json([
                'message' => 'Sesi reset tidak berlaku. Silakan minta kode OTP baru.',
            ], 422);
        }

        if ($otp->expires_at && $otp->expires_at->isPast()) {
            $otp->delete();

            return response()->json([
                'message' => 'Sesi reset sudah kedaluwarsa. Silakan minta kode OTP baru.',
            ], 422);
        }

        $users = $this->usersByPhone($phone);
        if ($users->isEmpty()) {
            return response()->json(['message' => 'Akun untuk nomor ini tidak ditemukan.'], 404);
        }

        if ($users->count() > 1 && !$request->filled('user_id')) {
            return response()->json([
                'message' => 'Nomor ini terdaftar di beberapa akun. Pilih akun yang ingin direset.',
                'need_account' => true,
            ], 400);
        }

        $user = $request->filled('user_id')
            ? $users->firstWhere('id', (int) $request->user_id)
            : $users->first();

        if (!$user) {
            return response()->json(['message' => 'Akun yang dipilih tidak sesuai dengan nomor WhatsApp ini.'], 403);
        }

        $user->forceFill([
            'password' => Hash::make($request->password),
            'remember_token' => Str::random(60),
        ])->save();

        if (method_exists($user, 'tokens')) {
            $user->tokens()->delete();
        }

        event(new PasswordReset($user));

        $otp->delete();

        return response()->json([
            'message' => 'Password berhasil diubah. Silakan login dengan password baru Anda.',
        ]);
    }

    /**
     * Normalisasi nomor ke format 62xxxxxxxxx (hanya digit). Null bila tidak valid.
     */
    private function normalizePhone(?string $raw): ?string
    {
        $digits = preg_replace('/\D/', '', (string) $raw);
        if ($digits === '') {
            return null;
        }
        if (str_starts_with($digits, '0')) {
            $digits = '62' . substr($digits, 1);
        } elseif (str_starts_with($digits, '8')) {
            $digits = '62' . $digits;
        }

        return (str_starts_with($digits, '62') && strlen($digits) >= 10 && strlen($digits) <= 15)
            ? $digits
            : null;
    }

    /**
     * Semua akun yang nomor WhatsApp-nya cocok, dicari di profil user, data
     * siswa, data guru dan data pendaftaran. Akun Manager/HR dikecualikan
     * (tidak boleh direset lewat fitur ini).
     */
    private function usersByPhone(string $phone): \Illuminate\Support\Collection
    {
        // Prefilter SQL memakai 9 digit terakhir (format tersimpan beragam:
        // 08.., 62.., +62 8.., dengan spasi/strip), lalu dicocokkan persis di PHP.
        $tail = substr($phone, -9);
        $clean = fn (string $col) => "REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE({$col}, ' ', ''), '-', ''), '+', ''), '.', ''), '(', ''), ')', '')";
        $match = fn ($num) => $this->normalizePhone($num) === $phone;

        $ids = collect();

        User::whereRaw($clean('no_hp') . ' LIKE ?', ['%' . $tail])
            ->get(['id', 'no_hp'])
            ->each(function ($u) use (&$ids, $match) {
                if ($match($u->no_hp)) $ids->push((int) $u->id);
            });

        $sources = [
            [\App\Models\Siswa::class, 'no_hp'],
            [\App\Models\Guru::class, 'no_hp'],
            [\App\Models\Pendaftar::class, 'telepon'],
        ];
        foreach ($sources as [$model, $col]) {
            $model::whereNotNull('user_id')
                ->whereRaw($clean($col) . ' LIKE ?', ['%' . $tail])
                ->get(['user_id', $col])
                ->each(function ($row) use (&$ids, $match, $col) {
                    if ($match($row->{$col})) $ids->push((int) $row->user_id);
                });
        }

        $ids = $ids->unique()->values();
        if ($ids->isEmpty()) {
            return collect();
        }

        return User::whereIn('id', $ids)
            ->whereNotIn('role', ['MANAGER', 'HR'])
            ->orderBy('name')
            ->get();
    }

    /** 6281234567890 -> 0812****890 (untuk ditampilkan ke pengguna). */
    private function maskPhone(string $phone): string
    {
        $digits = preg_replace('/\D/', '', $phone);
        if (str_starts_with($digits, '62')) {
            $digits = '0' . substr($digits, 2);
        }
        if (strlen($digits) <= 7) {
            return $digits;
        }

        return substr($digits, 0, 4) . str_repeat('*', strlen($digits) - 7) . substr($digits, -3);
    }

    /** rianpurnama@gmail.com -> ri*********@gmail.com */
    private function maskEmail(?string $email): ?string
    {
        if (!$email || !str_contains($email, '@')) {
            return $email;
        }
        [$local, $domain] = explode('@', $email, 2);
        $keep = min(2, strlen($local));

        return substr($local, 0, $keep) . str_repeat('*', max(1, strlen($local) - $keep)) . '@' . $domain;
    }

    public function logoutApi(Request $request)
    {
        $user = $request->user() ?? Auth::user();
        if ($user) {
            $user->setRememberToken(null);
            $user->save();
            if (method_exists($user, 'tokens')) {
                $user->tokens()->delete();
            }
        }

        try {
            Auth::guard('web')->logout();
        } catch (\Throwable $e) {}

        try {
            Auth::logout();
        } catch (\Throwable $e) {}

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        $cookieName = config('session.cookie', 'laravel_session');
        $recallerName = Auth::guard('web')->getRecallerName();

        return response()->json([
            'message' => 'Logout berhasil',
        ])
        ->withCookie(cookie()->forget($cookieName))
        ->withCookie(cookie()->forget('XSRF-TOKEN'))
        ->withCookie(cookie()->forget($recallerName));
    }

    public function userApi(Request $request)
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }
        return response()->json($user);
    }

    public function registerAffiliate(Request $request)
    {
        $data = $request->validate([
            'name'          => 'required|string|max:100',
            'email'         => 'required|email|unique:users',
            'password'      => 'required|min:6',
            'telepon'       => 'nullable|string|max:20',
            'alamat'        => 'nullable|string',
            'provinsi'      => 'nullable|string|max:100',
            'kabupaten'     => 'nullable|string|max:100',
            'kecamatan'     => 'nullable|string|max:100',
            'desa'          => 'nullable|string|max:100',
            'nama_rekening' => 'nullable|string|max:100',
            'no_rekening'   => 'nullable|string|max:30',
            'bank'          => 'nullable|string|max:50',
        ]);

        $user = User::create([
            'name'          => $data['name'],
            'email'         => $data['email'],
            'password'      => Hash::make($data['password']),
            'role'          => 'AFFILIATE',
            'status'        => 'AKTIF',
            'no_hp'         => $data['telepon'] ?? null,
            'alamat'        => $data['alamat'] ?? null,
            'provinsi'      => $data['provinsi'] ?? null,
            'kabupaten'     => $data['kabupaten'] ?? null,
            'kecamatan'     => $data['kecamatan'] ?? null,
            'desa'          => $data['desa'] ?? null,
            'nama_rekening' => $data['nama_rekening'] ?? null,
            'no_rekening'   => $data['no_rekening'] ?? null,
            'bank'          => $data['bank'] ?? null,
        ]);

        Auth::login($user, true);

        return response()->json([
            'message' => 'Pendaftaran affiliate berhasil',
            'user'    => $user,
        ], 201);
    }
}
