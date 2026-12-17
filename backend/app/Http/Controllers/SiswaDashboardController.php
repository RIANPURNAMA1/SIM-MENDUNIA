<?php

namespace App\Http\Controllers;

use App\Models\Batch;
use App\Models\JadwalLevel;
use App\Models\KelasSensei;
use App\Models\MatchingJobForm;
use App\Models\Pendaftar;
use App\Models\QuizAttempt;
use App\Models\QuizPaket;
use App\Models\Siswa;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class SiswaDashboardController extends Controller
{
    public function index()
    {
        $user = Auth::guard('sanctum')->user();

        $pendaftar = Pendaftar::with(['product', 'matchingJobForm', 'batch.cabang'])
            ->where('user_id', $user->id)
            ->orderBy('created_at', 'desc')
            ->first();

        $siswa = Siswa::with('batchRelasi.cabang')->where('user_id', $user->id)->first();

        // Fallback ke user_id: formulir bisa tersimpan tanpa pendaftar_id (atau dengan
        // pendaftar lain), sehingga isian & dokumen (mis. ijazah) tidak ikut termuat.
        $matchingJob = $pendaftar?->matchingJobForm
            ?: MatchingJobForm::where('user_id', $user->id)->latest('id')->first();
        $matchingJobData = $matchingJob ? [
            'id' => $matchingJob->id,
            'penempatan_kandidat_id' => $matchingJob->penempatan_kandidat_id,
            'status_formulir' => $matchingJob->status_formulir,
            'data' => $matchingJob->data ?: [],
        ] : null;

        // Auto-sync address from pendaftar to siswa if siswa doesn't have it
        if ($siswa && $pendaftar) {
            $synced = false;
            foreach (['provinsi', 'kabupaten', 'kecamatan', 'desa', 'alamat'] as $field) {
                if (empty($siswa->$field) && !empty($pendaftar->$field)) {
                    $siswa->$field = $pendaftar->$field;
                    $synced = true;
                }
            }
            if (empty($siswa->no_hp) && !empty($pendaftar->telepon)) {
                $siswa->no_hp = $pendaftar->telepon;
                $synced = true;
            }
            if ($synced) $siswa->save();
        }

        $batches = Batch::aktif()->orderBy('nama_batch')->get(['id', 'nama_batch']);

        $hasClass = false;
        $jadwalLevels = [];
        $batchId = $siswa?->batch_id ?: $pendaftar?->batch_id;
        if ($batchId) {
            $hasClass = KelasSensei::where('batch_id', $batchId)
                ->where('status', 'aktif')
                ->exists();

            $jadwalData = JadwalLevel::where('batch_id', $batchId)->get();
            foreach ($jadwalData as $j) {
                $jadwalLevels[$j->level] = [
                    'tanggal_mulai' => $j->tanggal_mulai->format('Y-m-d'),
                    'tanggal_selesai' => $j->tanggal_selesai->format('Y-m-d'),
                ];
            }
        }

        return response()->json([
            'pendaftar' => $pendaftar,
            'user' => $user,
            'siswa' => $siswa,
            'matching_job' => $matchingJobData,
            'batches' => $batches,
            'has_class' => $hasClass,
            'jadwal_levels' => $jadwalLevels,
            'quiz_leaderboard' => $this->quizLeaderboard($siswa?->id, $batchId),
        ]);
    }

    public function quizLeaderboardApi()
    {
        $user = Auth::guard('sanctum')->user();
        $pendaftar = Pendaftar::with(['product'])
            ->where('user_id', $user->id)
            ->orderBy('created_at', 'desc')
            ->first();

        $siswa = Siswa::where('user_id', $user->id)->first();
        $batchId = $siswa?->batch_id ?: $pendaftar?->batch_id;

        return response()->json([
            'leaderboard' => $this->quizLeaderboard($siswa?->id, $batchId),
        ]);
    }

    /**
     * Leaderboard nilai tertinggi setiap paket soal yang aktif.
     */
    private function quizLeaderboard(?int $siswaId, ?int $batchId): array
    {
        $packets = QuizPaket::with('course:id,title')
            ->where('status', 'aktif')
            ->when($batchId, fn ($q) => $q->where(fn ($qq) => $qq->whereNull('batch_id')->orWhere('batch_id', $batchId)))
            ->orderByDesc('id')
            ->take(8)
            ->get();

        // Sólo entradas de participantes del mismo batch del candidato
        $batchSiswaIds = $batchId ? Siswa::where('batch_id', $batchId)->pluck('id') : [];

        $result = [];
        foreach ($packets as $paket) {
            $bestRows = QuizAttempt::query()
                ->where('quiz_paket_id', $paket->id)
                ->where('status', 'submitted')
                ->whereNotNull('score')
                ->when($batchId, fn ($q) => $q->whereIn('siswa_id', $batchSiswaIds))
                ->selectRaw('siswa_id, MAX(score) as best_score, MIN(COALESCE(submitted_at, started_at)) as first_best_at')
                ->groupBy('siswa_id')
                ->orderByDesc('best_score')
                ->orderBy('first_best_at')
                ->take(5)
                ->get();

            $siswaMap = collect();
            if ($bestRows->isNotEmpty()) {
                $siswaMap = Siswa::with('batchRelasi.cabang:id,nama_cabang')
                    ->whereIn('id', $bestRows->pluck('siswa_id'))
                    ->get(['id', 'nama', 'batch_id', 'level'])
                    ->keyBy('id');
            }

            $entries = $bestRows->values()->map(function ($r, $i) use ($siswaMap) {
                $s = $siswaMap->get($r->siswa_id);
                return [
                    'rank' => $i + 1,
                    'siswa_id' => (int) $r->siswa_id,
                    'nama' => $s?->nama ?? 'Tanpa nama',
                    'batch' => $s?->batchRelasi?->nama_batch,
                    'cabang' => $s?->batchRelasi?->cabang?->nama_cabang,
                    'level' => $s?->level,
                    'best_score' => (int) $r->best_score,
                ];
            });

            $myBest = null;
            $myRank = null;
            if ($siswaId) {
                $myBest = QuizAttempt::where('quiz_paket_id', $paket->id)
                    ->where('siswa_id', $siswaId)
                    ->where('status', 'submitted')
                    ->whereNotNull('score')
                    ->max('score');

                if ($myBest !== null) {
                    $myBest = (int) $myBest;
                    $higher = QuizAttempt::where('quiz_paket_id', $paket->id)
                        ->where('status', 'submitted')
                        ->where('score', '>', $myBest)
                        ->when($batchId, fn ($q) => $q->whereIn('siswa_id', $batchSiswaIds))
                        ->distinct()
                        ->count('siswa_id');
                    $myRank = $higher + 1;
                }
            }

            $result[] = [
                'paket_id' => (int) $paket->id,
                'title' => $paket->title,
                'course' => $paket->course?->title,
                'level' => $paket->level,
                'max_score' => (int) $paket->questions()->sum('points') ?: null,
                'entries' => $entries,
                'my_score' => $myBest,
                'my_rank' => $myRank,
            ];
        }

        return $result;
    }

    public function updateProfile(Request $request)
    {
        $user = Auth::guard('sanctum')->user();

        $request->validate([
            'name' => 'sometimes|string|max:255',
            'no_hp' => 'nullable|regex:/^\+?[0-9]{9,15}$/',
            'alamat' => 'nullable|string',
            'tempat_lahir' => 'nullable|string|max:255',
            'tanggal_lahir' => 'nullable|date|before_or_equal:today',
            'jenis_kelamin' => 'nullable|in:L,P',
            'agama' => 'nullable|string|max:100',
            'nik' => 'nullable|string|size:16|regex:/^[0-9]+$/',
            'pendidikan_terakhir' => 'nullable|string|max:100',
            'foto_profil' => 'nullable|image|mimes:jpg,jpeg,png|max:5120',
            'foto_ktp' => 'nullable|image|mimes:jpg,jpeg,png|max:5120',
            'foto_ijazah' => 'nullable|image|mimes:jpg,jpeg,png|max:5120',
            'foto_kk' => 'nullable|image|mimes:jpg,jpeg,png|max:5120',
            'foto' => 'nullable|image|mimes:jpg,jpeg,png|max:5120',
            'batch_id' => 'nullable|exists:batches,id',
            'desa' => 'nullable|string|max:255',
            'kecamatan' => 'nullable|string|max:255',
            'kabupaten' => 'nullable|string|max:255',
            'provinsi' => 'nullable|string|max:255',
            'tahun_lulus' => 'nullable|string|size:4',
            'tinggi_badan' => 'nullable|numeric|between:50,250',
            'berat_badan' => 'nullable|numeric|between:20,300',
            'goldar' => 'nullable|in:A,B,AB,O',
            'ukuran_baju' => 'nullable|in:XS,S,M,L,XL,XXL',
            'status_pernikahan' => 'nullable|in:Belum Nikah,Nikah,Cerai',
            'no_hp_ortu' => 'nullable|regex:/^\+?[0-9]{9,15}$/',
            'nama_ortu' => 'nullable|string|max:255',
            'keterangan' => 'nullable|string|max:500',
        ]);

        // Update User fields
        $userData = $request->only([
            'name', 'no_hp', 'alamat', 'tempat_lahir',
            'tanggal_lahir', 'jenis_kelamin', 'agama', 'nik', 'pendidikan_terakhir'
        ]);
        $user->fill(array_filter($userData, fn($v) => $v !== null));

        // Handle file uploads to User
        $fileFields = ['foto_profil', 'foto_ktp', 'foto_ijazah', 'foto_kk'];
        foreach ($fileFields as $field) {
            if ($request->hasFile($field)) {
                $file = $request->file($field);
                $filename = time() . '_' . $field . '.' . $file->extension();
                $file->move(public_path('uploads/' . $field), $filename);
                $user->$field = 'uploads/' . $field . '/' . $filename;
            }
        }

        $user->save();

        // Update or create Siswa record
        $siswa = Siswa::firstOrNew(['user_id' => $user->id]);
        $siswa->nama = $user->name;

        if ($request->has('no_hp')) $siswa->no_hp = $request->no_hp;
        if ($request->has('alamat')) $siswa->alamat = $request->alamat;
        if ($request->has('tempat_lahir')) $siswa->tempat_lahir = $request->tempat_lahir;
        if ($request->has('tanggal_lahir')) $siswa->tanggal_lahir = $request->tanggal_lahir;
        if ($request->has('jenis_kelamin')) $siswa->jenis_kelamin = $request->jenis_kelamin;
        if ($request->has('agama')) $siswa->agama = $request->agama;
        if ($request->has('batch_id')) $siswa->batch_id = $request->batch_id;
        if ($request->has('nik')) $siswa->nik = $request->nik;
        if ($request->has('pendidikan_terakhir')) $siswa->pendidikan_terakhir = $request->pendidikan_terakhir;
        if ($request->has('desa')) $siswa->desa = $request->desa;
        if ($request->has('kecamatan')) $siswa->kecamatan = $request->kecamatan;
        if ($request->has('kabupaten')) $siswa->kabupaten = $request->kabupaten;
        if ($request->has('provinsi')) $siswa->provinsi = $request->provinsi;
        if ($request->has('tahun_lulus')) $siswa->tahun_lulus = $request->tahun_lulus;
        if ($request->has('tinggi_badan')) $siswa->tinggi_badan = $request->tinggi_badan;
        if ($request->has('berat_badan')) $siswa->berat_badan = $request->berat_badan;
        if ($request->has('goldar')) $siswa->goldar = $request->goldar;
        if ($request->has('ukuran_baju')) $siswa->ukuran_baju = $request->ukuran_baju;
        if ($request->has('status_pernikahan')) $siswa->status_pernikahan = $request->status_pernikahan;
        if ($request->has('no_hp_ortu')) $siswa->no_hp_ortu = $request->no_hp_ortu;
        if ($request->has('nama_ortu')) $siswa->nama_ortu = $request->nama_ortu;
        if ($request->has('keterangan')) $siswa->keterangan = $request->keterangan;
        $siswa->status = $siswa->status ?? 'AKTIF';

        // Handle foto upload for Siswa
        if ($request->hasFile('foto')) {
            $file = $request->file('foto');
            $filename = time() . '_foto_siswa.' . $file->extension();
            $file->move(public_path('uploads/siswa'), $filename);
            $siswa->foto = 'uploads/siswa/' . $filename;
        }

        $siswa->save();

        return response()->json([
            'message' => 'Profil berhasil diperbarui',
            'user' => $user,
            'siswa' => $siswa,
        ]);
    }

    /**
     * POST /api/siswa/data-diri — simpan data matching job (Data Diri & Matching Job).
     * Menyimpan salinan lokal (tabel matching_job_forms) dan meneruskan ke Sistem
     * Penempatan agar data juga tampil di halaman admin /data-kandidat.
     */
    public function storeDataDiri(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        $payload = $request->json()->all();

        // IP pembatasan: hanya role siswa/kandidat yang boleh.
        if (!in_array($user->role, ['SISWA', 'KANDIDAT'])) {
            return response()->json(['success' => false, 'message' => 'Tidak diizinkan.'], 403);
        }

        // Samakan nilai pilihan dengan ENUM di Sistem Penempatan. Nilai lama
        // 'Dana Talang' (masih bisa terkirim dari draf tersimpan di browser)
        // ditolak kolom ENUM('Dana Pribadi','Dana Talang LPK') -> 500 "Server error".
        if (($payload['sumber_biaya'] ?? null) === 'Dana Talang') {
            $payload['sumber_biaya'] = 'Dana Talang LPK';
        }

        // Validasi per-field sebelum menyentuh database / Sistem Penempatan, supaya
        // input yang tidak sesuai dijawab 422 dengan nama field yang jelas
        // (bukan 500 "Server Error" akibat batas panjang/tipe kolom).
        $validator = \Illuminate\Support\Facades\Validator::make(
            $payload,
            self::dataDiriRules(),
            self::dataDiriMessages(),
            self::dataDiriLabels()
        );
        if ($validator->fails()) {
            $errors = $validator->errors()->toArray();
            return response()->json([
                'success' => false,
                'message' => 'Ada isian yang belum sesuai: ' . implode(', ', array_map(
                    fn ($k) => self::dataDiriLabels()[$k] ?? $k,
                    array_slice(array_keys($errors), 0, 5)
                )) . (count($errors) > 5 ? ', dll.' : '') . '.',
                'errors' => $errors,
            ], 422);
        }

        $pendaftar = Pendaftar::where('user_id', $user->id)
            ->orderBy('created_at', 'desc')
            ->first();

        // KEAMANAN: ID kandidat di Sistem Penempatan TIDAK diambil dari klien
        // (siswa bisa mengganti angkanya lalu menimpa data kandidat lain).
        // Pakai ID yang tersimpan di formulir milik user ini; bila belum ada,
        // cari kandidat yang email-nya sama persis dengan email akun user.
        $existingForm = MatchingJobForm::where('user_id', $user->id)->first();
        $ownPenempatanId = $existingForm?->penempatan_kandidat_id
            ?: self::findOwnPenempatanId((string) $user->email);
        $payload['penempatan_kandidat_id'] = $ownPenempatanId;

        // Status hanya boleh draft/submitted; status progres tidak boleh diatur siswa.
        $payload['status_formulir'] = ($payload['status_formulir'] ?? 'draft') === 'submitted' ? 'submitted' : 'draft';
        $payload['status_progres'] = 'Pending';

        // 1. Teruskan ke Sistem Penempatan (proxy) untuk menjaga perilaku lama.
        $isUpdate = !empty($ownPenempatanId);
        $path = $isUpdate
            ? '/api/integrasi/kandidat/' . rawurlencode((string) $ownPenempatanId)
            : '/api/integrasi/kandidat';
        $method = $isUpdate ? 'PUT' : 'POST';

        $penempatanId = $isUpdate ? $ownPenempatanId : null;
        $proxyBody = null;
        $proxyError = null;
        try {
            $client = Http::timeout(30)->withHeaders([
                'x-api-key' => (string) config('services.penempatan.api_key'),
            ]);
            $response = $method === 'PUT'
                ? $client->put(rtrim((string) config('services.penempatan.base_url'), '/') . $path, $payload)
                : $client->post(rtrim((string) config('services.penempatan.base_url'), '/') . $path, $payload);
            $proxyBody = $response->json() ?: [];
            $proxyStatus = $response->status();
            $penempatanId = $proxyBody['data']['id'] ?? ($isUpdate ? $payload['penempatan_kandidat_id'] : null);
        } catch (\Exception $e) {
            Log::error('Siswa storeDataDiri penempatan failed: ' . $e->getMessage());
            $proxyError = 'Gagal terhubung ke Sistem Penempatan.';
        }

        try {
        // 2. Simpan salinan lokal (selalu, agar tampil di /data-kandidat).
        // Pertahankan data.dokumen (catatan file yg diupload) dari simpanan
        // sebelumnya agar simpan ulang tidak menghapus referensi file ijazah dll.
        // Dibaca ulang (bukan $existingForm di atas) karena berkas bisa saja baru
        // selesai diunggah selama permintaan ke Sistem Penempatan berjalan.
        $freshForm = MatchingJobForm::where('user_id', $user->id)->first();
        $existingDokumen = $freshForm ? ($freshForm->data['dokumen'] ?? []) : [];
        $data = collect($payload)->except(['penempatan_kandidat_id'])->all();
        $data['dokumen'] = $existingDokumen;
        $form = MatchingJobForm::updateOrCreate(
            ['user_id' => $user->id],
            [
                'pendaftar_id' => $pendaftar?->id,
                'penempatan_kandidat_id' => $penempatanId,
                'status_formulir' => $payload['status_formulir'] ?? 'draft',
                'nama' => $payload['nama_romaji'] ?? $user->name,
                'email' => $payload['email'] ?? $user->email,
                'data' => $data,
            ]
        );

        // 2a. Simpan ke tabel relasional per-field (matching_job_details).
        \App\Models\MatchingJobDetail::syncFromForm($form, $payload);

        // 2b. Sinkronkan data diri ke tabel siswas & users agar tampil di /data-kandidat.
        if (!empty($payload['jenis_kelamin'])) {
            $payload['jenis_kelamin'] = match (mb_strtolower(trim($payload['jenis_kelamin']))) {
                'laki-laki', 'laki laki', 'l', 'male' => 'L',
                'perempuan', 'p', 'wanita', 'female' => 'P',
                default => $payload['jenis_kelamin'],
            };
        }

        $fieldMap = [
            'nik' => 'nik',
            'jenis_kelamin' => 'jenis_kelamin',
            'tempat_lahir' => 'tempat_lahir',
            'agama' => 'agama',
            'alamat_lengkap' => 'alamat',
            // Wilayah disimpan juga di siswas agar terisi kembali saat formulir dibuka ulang.
            'alamat_provinsi' => 'provinsi',
            'alamat_kabupaten' => 'kabupaten',
            'alamat_kecamatan' => 'kecamatan',
            'alamat_desa' => 'desa',
            'pendidikan_terakhir' => 'pendidikan_terakhir',
            'tinggi_badan' => 'tinggi_badan',
            'berat_badan' => 'berat_badan',
            'golongan_darah' => 'goldar',
            'ukuran_baju' => 'ukuran_baju',
            'status_pernikahan' => 'status_pernikahan',
            'kontak_ortu_nama' => 'nama_ortu',
            'kontak_ortu_hp' => 'no_hp_ortu',
        ];

        $siswa = Siswa::firstOrNew(['user_id' => $user->id]);
        $dirty = false;
        foreach ($fieldMap as $src => $dst) {
            if (array_key_exists($src, $payload) && $payload[$src] !== null && $payload[$src] !== '') {
                $siswa->$dst = $payload[$src];
                $dirty = true;
            }
        }
        if (!empty($payload['tanggal_lahir'])) {
            try {
                $parsed = \Carbon\Carbon::parse($payload['tanggal_lahir'])->format('Y-m-d');
                $siswa->tanggal_lahir = $parsed;
                $dirty = true;
            } catch (\Throwable $e) {
                // abaikan jika format tanggal tidak bisa di-parse.
            }
        }
        if (!empty($payload['nomor_hp'])) {
            $siswa->no_hp = $payload['nomor_hp'];
            $dirty = true;
        }
        if (blank($siswa->nama)) {
            $siswa->nama = $payload['nama_romaji'] ?? $user->name;
            $dirty = true;
        }
        if ($dirty) {
            $siswa->save();
        }

        // NIK juga ke tabel users sebagai fallback.
        if (!empty($payload['nik'])) {
            $user->nik = $payload['nik'];
            $user->save();
        }
        } catch (\Illuminate\Database\QueryException $e) {
            Log::error('Siswa storeDataDiri gagal simpan lokal: ' . $e->getMessage());
            [$status, $field, $message] = self::explainQueryException($e);
            return response()->json([
                'success' => false,
                'message' => $message,
                'errors' => $field ? [$field => [$message]] : (object) [],
            ], $status);
        }

        // Jika proxy gagal terhubung, tetap laporkan sukses lokal + peringatan.
        if ($proxyError) {
            return response()->json([
                'success' => true,
                'partial' => true,
                'message' => 'Data tersimpan lokal, tetapi gagal terhubung ke Sistem Penempatan.',
                'data' => [
                    'id' => $penempatanId,
                    'matching_job_form_id' => $form->id,
                    'status_formulir' => $form->status_formulir,
                ],
            ], 200);
        }

        $responseData = $proxyBody ?: [];
        $responseData['data'] = array_merge($proxyBody['data'] ?? [], [
            'id' => $penempatanId,
            'matching_job_form_id' => $form->id,
            'status_formulir' => $form->status_formulir,
        ]);

        return response()->json(array_merge($responseData, ['success' => ($proxyStatus ?? 200) < 500]));
    }

    /**
     * POST /api/siswa/data-diri/dokumen?jenis_dokumen=... — unggah satu dokumen
     * (ijazah, paklaring, dll). Berkas SELALU disimpan lokal di SIM dan dicatat di
     * matching_job_forms.data.dokumen, sehingga tidak hilang meski Sistem Penempatan
     * belum/tidak dapat dijangkau. Penerusan ke Penempatan hanya upaya tambahan.
     */
    public function uploadDokumenDataDiri(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user || !in_array($user->role, ['SISWA', 'KANDIDAT'])) {
            return response()->json(['success' => false, 'message' => 'Tidak diizinkan.'], 403);
        }

        $jenis = (string) $request->query('jenis_dokumen', '');
        if ($jenis === '' || !preg_match('/^[a-zA-Z0-9_]{1,60}$/', $jenis)) {
            return response()->json([
                'success' => false,
                'message' => 'Jenis dokumen tidak valid.',
                'errors' => ['jenis_dokumen' => ['Jenis dokumen tidak valid.']],
            ], 422);
        }

        // Batas ukuran mengikuti form: standar 500KB, Foto Full Body 3MB, Video Perkenalan 20MB.
        $isVideo = str_starts_with($jenis, 'video');
        $maxKb = $isVideo ? 20480 : ($jenis === 'foto_full_body' ? 3072 : 500);
        $maxLabel = $maxKb >= 1024 ? round($maxKb / 1024) . 'MB' : $maxKb . 'KB';
        $mimes = $isVideo ? 'mp4,mov,webm' : 'jpg,jpeg,png,webp,pdf';

        $validator = \Illuminate\Support\Facades\Validator::make($request->all(), [
            'file' => ['required', 'file', 'max:' . $maxKb, 'mimes:' . $mimes],
        ], [
            'file.required' => 'Berkas wajib dipilih.',
            'file.max' => "Ukuran berkas maksimal {$maxLabel}.",
            'file.mimes' => $isVideo ? 'Format video harus MP4, MOV, atau WEBM.' : 'Format berkas harus JPG, PNG, WEBP, atau PDF.',
            'file.uploaded' => "Berkas gagal diunggah. Pastikan ukurannya tidak melebihi {$maxLabel}.",
        ]);
        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $file = $request->file('file');

        $pendaftar = Pendaftar::where('user_id', $user->id)->orderBy('created_at', 'desc')->first();
        $form = MatchingJobForm::firstOrCreate(
            ['user_id' => $user->id],
            [
                'pendaftar_id' => $pendaftar?->id,
                'status_formulir' => 'draft',
                'nama' => $user->name,
                'email' => $user->email,
                'data' => [],
            ]
        );

        try {
            $folder = 'uploads/matching-job/' . ($form->pendaftar_id ?: 'u' . $user->id);
            $dir = public_path($folder);
            \Illuminate\Support\Facades\File::ensureDirectoryExists($dir);
            // KEAMANAN: nama & ekstensi ditentukan server dari isi file (bukan nama dari klien),
            // dan diberi bagian acak agar URL dokumen pribadi (KTP, KK) tidak mudah ditebak.
            $allowedExt = $isVideo ? ['mp4', 'mov', 'webm'] : ['pdf', 'jpg', 'jpeg', 'png', 'webp'];
            $ext = in_array($file->extension(), $allowedExt, true) ? $file->extension() : 'bin';
            $filename = $jenis . '_' . time() . '_' . bin2hex(random_bytes(8)) . '.' . $ext;
            \Illuminate\Support\Facades\File::copy($file->getRealPath(), $dir . '/' . $filename);
            $path = $folder . '/' . $filename;

            $data = $form->data ?: [];
            $existing = is_array($data['dokumen'] ?? null) ? $data['dokumen'] : [];
            foreach ($existing as $old) {
                if (($old['jenis'] ?? null) === $jenis && !empty($old['path']) && file_exists(public_path($old['path']))) {
                    @unlink(public_path($old['path']));
                }
            }
            $entry = [
                'jenis' => $jenis,
                'nama_file' => $file->getClientOriginalName(),
                'path' => $path,
                'url' => asset($path),
                'uploaded_at' => now()->toDateTimeString(),
            ];
            $data['dokumen'] = array_merge(
                array_values(array_filter($existing, fn ($d) => ($d['jenis'] ?? null) !== $jenis)),
                [$entry]
            );
            $form->update(['data' => $data]);
        } catch (\Throwable $e) {
            Log::error('uploadDokumenDataDiri gagal simpan lokal: ' . $e->getMessage());
            return response()->json([
                'success' => false,
                'message' => 'Gagal menyimpan berkas di server. Silakan coba lagi.',
            ], 500);
        }

        // Upaya tambahan: teruskan ke Sistem Penempatan bila kandidat sudah terdaftar di sana.
        $forwarded = null;
        if ($form->penempatan_kandidat_id) {
            try {
                $res = Http::timeout(60)
                    ->withHeaders(['x-api-key' => (string) config('services.penempatan.api_key')])
                    ->attach('file', fopen($file->getRealPath(), 'r'), $file->getClientOriginalName())
                    ->post(rtrim((string) config('services.penempatan.base_url'), '/')
                        . "/api/integrasi/kandidat/{$form->penempatan_kandidat_id}/upload-dokumen?jenis_dokumen={$jenis}");
                $forwarded = $res->successful();
            } catch (\Throwable $e) {
                Log::warning('uploadDokumenDataDiri gagal teruskan ke Penempatan: ' . $e->getMessage());
                $forwarded = false;
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'Berkas berhasil diunggah.',
            'data' => [
                'jenis' => $jenis,
                'nama_file' => $entry['nama_file'],
                'url' => $entry['url'],
            ],
            'forwarded' => $forwarded,
        ]);
    }

    /**
     * Cari ID kandidat di Sistem Penempatan milik user ini, berdasarkan email akun
     * (dicocokkan persis di server, bukan dari input klien). Null bila tidak ada.
     */
    private static function findOwnPenempatanId(string $email): ?int
    {
        $email = mb_strtolower(trim($email));
        if ($email === '') return null;
        try {
            $res = Http::timeout(15)
                ->withHeaders(['x-api-key' => (string) config('services.penempatan.api_key')])
                ->get(rtrim((string) config('services.penempatan.base_url'), '/') . '/api/integrasi/kandidat', [
                    'search' => $email,
                    'limit' => 20,
                ]);
            foreach (($res->json('data') ?? []) as $k) {
                $kEmail = mb_strtolower(trim((string) ($k['email_kontak'] ?? $k['email'] ?? '')));
                if ($kEmail === $email && !empty($k['id'])) {
                    return (int) $k['id'];
                }
            }
        } catch (\Throwable $e) {
            Log::warning('findOwnPenempatanId gagal: ' . $e->getMessage());
        }
        return null;
    }

    /** Aturan validasi Data Diri (batas mengikuti panjang kolom di database). */
    private static function dataDiriRules(): array
    {
        $money = ['nullable', 'numeric', 'min:0', 'max:99999999999999'];
        $text = ['nullable', 'string', 'max:2000'];
        $short = ['nullable', 'string', 'max:255'];
        $bool = ['nullable', 'boolean'];
        $phone = ['nullable', 'string', 'max:30', 'regex:/^[0-9+()\s-]{8,30}$/'];
        $year = ['nullable', 'integer', 'min:1950', 'max:2100'];

        return [
            'status_formulir' => ['nullable', 'in:draft,submitted'],
            'nama_romaji' => ['nullable', 'string', 'max:255'],
            'nama_katakana' => ['nullable', 'string', 'max:255'],
            'nik' => ['nullable', 'string', 'regex:/^\d{16}$/'],
            'cabang_sim_nama' => $short,
            'nama_cabang' => $short,
            'cabang_id' => ['nullable', 'integer'],
            'alamat_lengkap' => ['nullable', 'string', 'max:1000'],
            'pendidikan_terakhir' => ['nullable', 'string', 'max:100'],
            'sim_dimiliki' => ['nullable', 'string', 'max:50'],
            'kondisi_kesehatan' => ['nullable', 'string', 'max:50'],
            'catatan_kesehatan' => $text,
            'penglihatan_kanan' => ['nullable', 'string', 'max:50'],
            'penglihatan_kiri' => ['nullable', 'string', 'max:50'],
            'jenis_buta_warna' => ['nullable', 'string', 'max:20'],
            'riwayat_penyakit' => $text,
            'lama_belajar_jepang' => ['nullable', 'string', 'max:50'],
            'level_bahasa_jepang' => ['nullable', 'string', 'max:30'],
            'id_prometric' => ['nullable', 'string', 'max:100'],
            'password_prometric' => ['nullable', 'string', 'max:100'],
            'hubungan_keluarga_jepang' => $short,
            'status_kerabat_jepang' => $short,
            'kontak_keluarga_jepang' => $short,
            'detail_kenalan' => $text,
            'tujuan_ke_jepang' => $text,
            'alasan_ke_jepang' => $text,
            'cita_cita_setelah_jepang' => $text,
            'kelebihan_diri' => $text,
            'kekurangan_diri' => $text,
            'hobi' => $text,
            'keahlian' => $text,
            'promosi_diri' => $text,
            'catatan_tambahan' => $text,
            'lama_tinggal_jepang' => ['nullable', 'string', 'max:30'],
            'lama_kerja_perusahaan' => ['nullable', 'string', 'max:30'],
            'rencana_pulang' => ['nullable', 'string', 'max:30'],
            // Harus cocok dengan ENUM di Sistem Penempatan agar tidak 500 di sana.
            'sumber_biaya' => ['nullable', 'in:Dana Pribadi,Dana Talang LPK'],
            'biaya_disiapkan' => ['nullable', 'in:5-10 Juta,10-20 Juta,20-30 Juta,40-50 Juta,Lainnya'],
            'sudah_vaksin' => $bool, 'berkacamata' => $bool, 'lensa_kontak' => $bool, 'buta_warna' => $bool,
            'bertato' => $bool, 'merokok' => $bool, 'minum_alkohol' => $bool, 'pernah_ke_jepang' => $bool,
            'keluarga_di_jepang' => $bool, 'kenalan_di_jepang' => $bool, 'bersedia_shift' => $bool,
            'bersedia_lembur' => $bool, 'bersedia_hari_libur' => $bool,
            'pendidikan.*.jenjang' => ['nullable', 'string', 'max:30'],
            'pendidikan.*.nama_sekolah' => $short,
            'pendidikan.*.jurusan' => $short,
            'pendidikan.*.bulan_masuk' => ['nullable', 'string', 'max:20'],
            'pendidikan.*.bulan_lulus' => ['nullable', 'string', 'max:20'],
            'pendidikan.*.tahun_masuk' => $year,
            'pendidikan.*.tahun_lulus' => $year,
            'pengalaman.*.nama_perusahaan' => $short,
            'pengalaman.*.alamat_perusahaan' => $short,
            'pengalaman.*.posisi' => $short,
            'pengalaman.*.bulan_masuk' => ['nullable', 'string', 'max:20'],
            'pengalaman.*.bulan_keluar' => ['nullable', 'string', 'max:20'],
            'pengalaman.*.tahun_masuk' => $year,
            'pengalaman.*.tahun_keluar' => $year,
            'pengalaman.*.masih_bekerja' => $bool,
            'pengalaman.*.deskripsi_pekerjaan' => $text,
            'pengalaman.*.alasan_keluar' => $text,
            'keluarga.*.hubungan' => ['nullable', 'string', 'max:30'],
            'keluarga.*.nama' => $short,
            'keluarga.*.usia' => ['nullable', 'integer', 'min:0', 'max:120'],
            'keluarga.*.pekerjaan' => $short,
            'keluarga.*.penghasilan' => ['nullable', 'string', 'max:100'],
            'keahlian_dimiliki' => ['nullable', 'array', 'max:3'],
            'keahlian_dimiliki.*.keahlian' => ['nullable', 'string', 'max:100'],
            'keahlian_dimiliki.*.tingkat' => ['nullable', 'string', 'max:30'],
            'keahlian_dimiliki.*.lama_pengalaman' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'keahlian_dimiliki.*.deskripsi' => $text,
            'sertifikat_ssw.*' => ['nullable', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:255'],
            'email_kontak' => ['nullable', 'email', 'max:255'],
            'tempat_lahir' => ['nullable', 'string', 'max:255'],
            'tanggal_lahir' => ['nullable', 'date', 'before_or_equal:today', 'after:1900-01-01'],
            'umur' => ['nullable', 'integer', 'min:0', 'max:120'],
            'jenis_kelamin' => ['nullable', 'string', 'max:20'],
            'status_pernikahan' => ['nullable', 'string', 'max:30'],
            'agama' => ['nullable', 'string', 'max:30'],
            'tinggi_badan' => ['nullable', 'numeric', 'min:0', 'max:300'],
            'berat_badan' => ['nullable', 'numeric', 'min:0', 'max:500'],
            'golongan_darah' => ['nullable', 'string', 'max:5'],
            'tangan_dominan' => ['nullable', 'string', 'max:10'],
            'ukuran_baju' => ['nullable', 'string', 'max:10'],
            'lingkar_pinggang' => ['nullable', 'numeric', 'min:0', 'max:500'],
            'panjang_telapak_kaki' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'nomor_hp' => $phone,
            'kontak_ortu_nama' => ['nullable', 'string', 'max:100'],
            'kontak_ortu_hp' => $phone,
            'alamat_provinsi' => ['nullable', 'string', 'max:100'],
            'alamat_kabupaten' => ['nullable', 'string', 'max:100'],
            'alamat_kecamatan' => ['nullable', 'string', 'max:100'],
            'alamat_desa' => ['nullable', 'string', 'max:100'],
            'level_jlpt' => ['nullable', 'string', 'max:10'],
            'level_jft' => ['nullable', 'string', 'max:10'],
            'penghasilan_keluarga' => $money,
            'rencana_pengiriman_uang' => $money,
            'pendidikan' => ['nullable', 'array'],
            'pengalaman' => ['nullable', 'array'],
            'keluarga' => ['nullable', 'array'],
            'sertifikat_ssw' => ['nullable', 'array'],
        ];
    }

    private static function dataDiriLabels(): array
    {
        return [
            'nama_romaji' => 'Nama Lengkap',
            'nama_katakana' => 'Nama Katakana',
            'nik' => 'NIK',
            'email' => 'Email',
            'email_kontak' => 'Email Kontak',
            'tempat_lahir' => 'Tempat Lahir',
            'tanggal_lahir' => 'Tanggal Lahir',
            'umur' => 'Umur',
            'jenis_kelamin' => 'Jenis Kelamin',
            'status_pernikahan' => 'Status Pernikahan',
            'agama' => 'Agama',
            'tinggi_badan' => 'Tinggi Badan',
            'berat_badan' => 'Berat Badan',
            'golongan_darah' => 'Golongan Darah',
            'tangan_dominan' => 'Tangan Dominan',
            'ukuran_baju' => 'Ukuran Baju',
            'lingkar_pinggang' => 'Lingkar Pinggang',
            'panjang_telapak_kaki' => 'Panjang Telapak Kaki',
            'nomor_hp' => 'Nomor HP',
            'kontak_ortu_nama' => 'Nama Orang Tua',
            'kontak_ortu_hp' => 'No. HP Orang Tua',
            'alamat_provinsi' => 'Provinsi',
            'alamat_kabupaten' => 'Kab./Kota',
            'alamat_kecamatan' => 'Kecamatan',
            'alamat_desa' => 'Desa',
            'level_jlpt' => 'Level JLPT',
            'level_jft' => 'Level JFT',
            'penghasilan_keluarga' => 'Penghasilan Keluarga',
            'rencana_pengiriman_uang' => 'Rencana Pengiriman Uang',
            'sumber_biaya' => 'Sumber Biaya Keberangkatan',
            'biaya_disiapkan' => 'Biaya yang Disiapkan',
            'pendidikan' => 'Pendidikan',
            'pengalaman' => 'Pengalaman Kerja',
            'keluarga' => 'Data Keluarga',
            'sertifikat_ssw' => 'Sertifikat SSW',
            'alamat_lengkap' => 'Alamat Lengkap',
            'riwayat_penyakit' => 'Riwayat Penyakit',
            'pendidikan.*.nama_sekolah' => 'Nama Sekolah',
            'pendidikan.*.tahun_masuk' => 'Tahun Masuk',
            'pendidikan.*.tahun_lulus' => 'Tahun Lulus',
            'pengalaman.*.nama_perusahaan' => 'Nama Perusahaan',
            'pengalaman.*.posisi' => 'Posisi',
            'pengalaman.*.tahun_masuk' => 'Tahun Masuk',
            'pengalaman.*.tahun_keluar' => 'Tahun Keluar',
            'keluarga.*.nama' => 'Nama Anggota Keluarga',
            'keluarga.*.usia' => 'Usia Anggota Keluarga',
            'keluarga.*.pekerjaan' => 'Pekerjaan Anggota Keluarga',
            'keahlian_dimiliki' => 'Keahlian',
            'keahlian_dimiliki.*.lama_pengalaman' => 'Lama Pengalaman',
            'keahlian_dimiliki.*.deskripsi' => 'Deskripsi Keahlian',
        ];
    }

    private static function dataDiriMessages(): array
    {
        return [
            'required' => ':attribute wajib diisi.',
            'string' => ':attribute harus berupa teks.',
            'max.string' => ':attribute maksimal :max karakter.',
            'max.numeric' => ':attribute tidak boleh lebih dari :max.',
            'min.numeric' => ':attribute tidak boleh kurang dari :min.',
            'numeric' => ':attribute harus berupa angka.',
            'integer' => ':attribute harus berupa bilangan bulat.',
            'email' => ':attribute bukan format email yang valid.',
            'date' => ':attribute bukan tanggal yang valid.',
            'before_or_equal' => ':attribute tidak boleh melewati hari ini.',
            'after' => ':attribute terlalu lama, periksa kembali tahunnya.',
            'array' => ':attribute formatnya tidak valid.',
            'max.array' => ':attribute maksimal :max pilihan.',
            'boolean' => ':attribute harus dipilih Ya atau Tidak.',
            'in' => 'Pilihan :attribute tidak valid.',
            'nik.regex' => 'NIK harus 16 digit angka.',
            'regex' => 'Format :attribute tidak valid.',
        ];
    }

    /**
     * Terjemahkan error database (data terlalu panjang, tipe salah, di luar
     * jangkauan, duplikat) menjadi pesan yang menyebut kolom/isian bermasalah.
     *
     * @return array{0:int,1:?string,2:string}
     */
    private static function explainQueryException(\Illuminate\Database\QueryException $e): array
    {
        $msg = $e->getMessage();
        $labels = self::dataDiriLabels();
        $columnLabel = function (?string $col) use ($labels): ?string {
            return $col && isset($labels[$col]) ? $labels[$col] : $col;
        };

        // Kolom database -> key payload (beda nama pada beberapa field).
        $alias = [
            'goldar' => 'golongan_darah', 'no_hp' => 'nomor_hp', 'no_hp_ortu' => 'kontak_ortu_hp',
            'nama_ortu' => 'kontak_ortu_nama', 'alamat' => 'alamat_lengkap',
        ];

        if (preg_match("/Data too long for column '([^']+)'/", $msg, $m)) {
            $field = $alias[$m[1]] ?? $m[1];
            return [422, $field, ($columnLabel($field) ?? $field) . ' terlalu panjang. Persingkat isiannya.'];
        }
        if (preg_match("/(?:Out of range value|Numeric value out of range).*column '([^']+)'/i", $msg, $m)) {
            $field = $alias[$m[1]] ?? $m[1];
            return [422, $field, ($columnLabel($field) ?? $field) . ' di luar batas yang diizinkan.'];
        }
        if (preg_match("/Incorrect (?:integer|decimal|double|date|datetime|string) value.*column '([^']+)'/i", $msg, $m)) {
            $field = $alias[$m[1]] ?? $m[1];
            return [422, $field, ($columnLabel($field) ?? $field) . ' tidak sesuai format.'];
        }
        if (preg_match("/Duplicate entry '([^']*)'.*for key '([^']+)'/i", $msg, $m)) {
            $field = str_contains($m[2], 'nik') ? 'nik' : (str_contains($m[2], 'email') ? 'email' : null);
            return [422, $field, ($field ? ($columnLabel($field) . ' ') : 'Data ') . "sudah dipakai pengguna lain ({$m[1]})."];
        }

        return [500, null, 'Gagal menyimpan data. Silakan coba lagi atau hubungi admin.'];
    }

    public function absensiSaya()
    {
        $user = Auth::guard('sanctum')->user();

        $siswa = Siswa::with(['shift', 'kelasRelasi', 'batchRelasi.cabang'])
            ->where('user_id', $user->id)
            ->first();

        if (!$siswa) {
            return response()->json([
                'message' => 'Data siswa tidak ditemukan',
            ], 404);
        }

        $riwayat = $siswa->absensi()
            ->whereBetween('tanggal', [Carbon::now()->subMonth(), Carbon::now()])
            ->orderBy('tanggal', 'desc')
            ->orderBy('jam_masuk', 'desc')
            ->get();

        // Generate LIBUR entries untuk weekend & hari libur nasional yang tidak ada di DB
        $liburEntries = [];
        $start = Carbon::now()->subMonth()->copy()->startOfDay();
        $end = Carbon::now()->copy()->endOfDay();
        $existingDates = $riwayat->pluck('tanggal')
            ->map(fn($d) => $d instanceof \DateTimeInterface ? $d->format('Y-m-d') : (string) $d)
            ->values();

        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $dateStr = $cursor->toDateString();
            if (($cursor->isWeekend() || \App\Models\HariLibur::where('tanggal', $dateStr)->exists())
                && !$existingDates->contains($dateStr)) {
                $liburEntries[] = [
                    'id' => 'libur-' . $dateStr,
                    'siswa_id' => $siswa->id,
                    'tanggal' => $dateStr,
                    'jam_masuk' => null,
                    'jam_keluar' => null,
                    'status' => 'LIBUR',
                    'keterangan' => $cursor->isWeekend() ? 'Weekend' : 'Hari Libur Nasional',
                ];
            }
            $cursor->addDay();
        }

        // Generate ALFA untuk hari aktif (weekday, bukan hari libur) yang tidak ada absensi
        $alfaEntries = [];
        $kelasPeriods = \App\Models\KelasSensei::where('batch_id', $siswa->batch_id)
            ->whereNotNull('tanggal_mulai')
            ->whereNotNull('tanggal_selesai')
            ->get(['tanggal_mulai', 'tanggal_selesai']);

        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $dateStr = $cursor->toDateString();
            $inClassPeriod = $kelasPeriods->contains(function ($k) use ($dateStr) {
                $from = $k->tanggal_mulai instanceof \DateTimeInterface ? $k->tanggal_mulai->toDateString() : substr((string) $k->tanggal_mulai, 0, 10);
                $to = $k->tanggal_selesai instanceof \DateTimeInterface ? $k->tanggal_selesai->toDateString() : substr((string) $k->tanggal_selesai, 0, 10);
                return $dateStr >= $from && $dateStr <= $to;
            });
            if ($inClassPeriod
                && !$cursor->isWeekend()
                && !\App\Models\HariLibur::where('tanggal', $dateStr)->exists()
                && !$existingDates->contains($dateStr)) {
                $alfaEntries[] = [
                    'id' => 'alfa-' . $dateStr,
                    'siswa_id' => $siswa->id,
                    'tanggal' => $dateStr,
                    'jam_masuk' => null,
                    'jam_keluar' => null,
                    'status' => 'ALPA',
                    'keterangan' => 'Tidak hadir tanpa keterangan',
                ];
            }
            $cursor->addDay();
        }

        $riwayat = collect($liburEntries)->merge($alfaEntries)->merge($riwayat)->sortByDesc('tanggal')->values();

        // Kelas aktif untuk siswa ini
        $batchId = $siswa->batch_id;
        $kelasList = [];
        if ($batchId) {
            $kelasSensei = KelasSensei::with(['user', 'batchRelasi'])
                ->where('batch_id', $batchId)
                ->orderBy('level')
                ->get();

            foreach ($kelasSensei as $ks) {
                $absensiQuery = \App\Models\AbsensiSiswa::where('siswa_id', $siswa->id)
                    ->where('kelas_sensei_id', $ks->id);

                $totalPertemuan = \App\Models\AbsensiSiswa::where('kelas_sensei_id', $ks->id)
                    ->distinct('tanggal')->count('tanggal');
                $absenTerisi = (clone $absensiQuery)->whereNotNull('jam_masuk')->count();
                $alpa = (clone $absensiQuery)->where('status', 'alpha')->count();
                $izin = (clone $absensiQuery)->where('status', 'izin')->count();

                $today = now()->toDateString();
                $mulai = $ks->tanggal_mulai?->toDateString();
                $selesai = $ks->tanggal_selesai?->toDateString();
                $status = 'selesai';
                if ($ks->status === 'aktif' && $mulai && $selesai && $today >= $mulai && $today <= $selesai) {
                    $status = 'aktif';
                } elseif ($ks->status === 'aktif' && $mulai && $today < $mulai) {
                    $status = 'belum_mulai';
                }

                $kelasList[] = [
                    'id' => $ks->id,
                    'batch_id' => $ks->batch_id,
                    'batch' => $ks->batchRelasi->nama_batch ?? '-',
                    'level' => $ks->level,
                    'nama_kelas' => $ks->nama_kelas,
                    'sensei' => $ks->user->name ?? '-',
                    'tanggal_mulai' => $mulai,
                    'tanggal_selesai' => $selesai,
                    'total_pertemuan' => $totalPertemuan,
                    'absen_terisi' => $absenTerisi,
                    'alpa' => $alpa,
                    'izin' => $izin,
                    'status' => $status,
                ];
            }
        }

        return response()->json([
            'siswa' => $siswa,
            'riwayat' => $riwayat,
            'kelas_aktif' => $kelasList,
        ]);
    }

    public function siswaBatches()
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $siswa = Siswa::where('user_id', $user->id)->first();
        if (!$siswa) {
            return response()->json(['message' => 'Data siswa tidak ditemukan'], 404);
        }

        $batchIds = \App\Models\StudentAssessment::where('siswa_id', $siswa->id)
            ->whereNotNull('nilai')
            ->distinct()
            ->pluck('batch_id');

        if ($batchIds->isEmpty() && $siswa->batch_id) {
            $batchIds->push($siswa->batch_id);
        }

        $batches = Batch::whereIn('id', $batchIds)
            ->orderByDesc('id')
            ->get()
            ->map(function ($b) {
                $jadwalLevels = \App\Models\JadwalLevel::where('batch_id', $b->id)
                    ->orderBy('level')
                    ->get(['level', 'tanggal_mulai', 'tanggal_selesai']);

                return [
                    'id' => $b->id,
                    'nama_batch' => $b->nama_batch,
                    'tanggal_mulai' => $b->tanggal_mulai?->format('Y-m-d'),
                    'tanggal_selesai' => $b->tanggal_selesai?->format('Y-m-d'),
                    'levels' => $jadwalLevels->map(fn($j) => [
                        'level' => $j->level,
                        'tanggal_mulai' => $j->tanggal_mulai?->format('Y-m-d'),
                        'tanggal_selesai' => $j->tanggal_selesai?->format('Y-m-d'),
                    ]),
                ];
            });

        return response()->json(['batches' => $batches]);
    }

    public function nilaiSaya(Request $request, $batchId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $siswa = Siswa::where('user_id', $user->id)->first();
        if (!$siswa) {
            return response()->json(['message' => 'Data siswa tidak ditemukan'], 404);
        }

        $levelParam = $request->query('level');

        $componentQuery = \App\Models\AssessmentComponent::with('category')
            ->whereHas('category', function ($q) use ($levelParam) {
                if ($levelParam) {
                    $q->where('level', $levelParam);
                }
            });

        $components = $componentQuery->get();

        $assessments = \App\Models\StudentAssessment::where('siswa_id', $siswa->id)
            ->where('batch_id', $batchId)
            ->whereNotNull('nilai')
            ->with('component.category')
            ->get();

        $dailyGroups = $assessments->groupBy('tanggal')->sortKeysDesc();

        $daily = [];
        foreach ($dailyGroups as $tanggal => $items) {
            $componentScores = [];
            $totalAvg = 0;
            $countComponents = 0;

            foreach ($items as $item) {
                $compName = $item->component->sub_komponen ?? '-';
                $componentScores[] = [
                    'nama' => $compName,
                    'nilai' => (float) $item->nilai,
                ];
                $totalAvg += (float) $item->nilai;
                $countComponents++;
            }

            usort($componentScores, fn($a, $b) => strcmp($a['nama'], $b['nama']));

            $daily[] = [
                'tanggal' => $tanggal,
                'rata_rata' => $countComponents > 0 ? round($totalAvg / $countComponents, 1) : null,
                'komponen' => $componentScores,
            ];
        }

        $allNilai = $assessments->pluck('nilai')->map(fn($v) => (float) $v);
        $overallAvg = $allNilai->isNotEmpty() ? round($allNilai->avg(), 1) : null;

        return response()->json([
            'overall_avg' => $overallAvg,
            'total_penilaian' => $allNilai->count(),
            'total_hari' => $dailyGroups->count(),
            'daily' => array_values($daily),
        ]);
    }

    public function nilaiLms(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $siswa = Siswa::where('user_id', $user->id)->first();
        if (!$siswa) {
            return response()->json(['message' => 'Data siswa tidak ditemukan'], 404);
        }

        $batchId = $request->query('batch_id') ?: $siswa->batch_id;
        if (!$batchId) {
            return response()->json([
                'batch' => null,
                'levels' => [],
                'summary' => ['overall_avg' => null, 'total_penilaian' => 0, 'total_hari' => 0],
            ]);
        }

        $batch = Batch::find($batchId);

        $assessments = \App\Models\StudentAssessment::where('siswa_id', $siswa->id)
            ->where('batch_id', $batchId)
            ->whereNotNull('nilai')
            ->with('component.category')
            ->get();

        $dailyGroups = $assessments->groupBy('tanggal')->sortKeysDesc();

        $daily = [];
        foreach ($dailyGroups as $tanggal => $items) {
            $componentScores = [];
            $totalAvg = 0;
            $countComponents = 0;

            foreach ($items as $item) {
                $compName = $item->component->sub_komponen ?? '-';
                $level = $item->component->category->level ?? '-';
                $componentScores[] = [
                    'nama' => $compName,
                    'nilai' => (float) $item->nilai,
                    'level' => $level,
                ];
                $totalAvg += (float) $item->nilai;
                $countComponents++;
            }

            $daily[] = [
                'tanggal' => $tanggal,
                'rata_rata' => $countComponents > 0 ? round($totalAvg / $countComponents, 1) : null,
                'komponen' => $componentScores,
            ];
        }

        $allNilai = $assessments->pluck('nilai')->map(fn($v) => (float) $v);
        $overallAvg = $allNilai->isNotEmpty() ? round($allNilai->avg(), 1) : null;

        $levelGroups = $assessments->groupBy(fn($a) => $a->component->category->level ?? 'Umum');
        $levels = [];
        foreach ($levelGroups as $levelName => $levelAssessments) {
            $levelDaily = $levelAssessments->groupBy('tanggal')->sortKeysDesc();
            $levelDailyArr = [];
            foreach ($levelDaily as $tanggal => $items) {
                $componentScores = [];
                $totalAvg = 0;
                $count = 0;
                foreach ($items as $item) {
                    $componentScores[] = [
                        'nama' => $item->component->sub_komponen ?? '-',
                        'nilai' => (float) $item->nilai,
                    ];
                    $totalAvg += (float) $item->nilai;
                    $count++;
                }
                $levelDailyArr[] = [
                    'tanggal' => $tanggal,
                    'rata_rata' => $count > 0 ? round($totalAvg / $count, 1) : null,
                    'komponen' => $componentScores,
                ];
            }
            $levelNilai = $levelAssessments->pluck('nilai')->map(fn($v) => (float) $v);
            $levels[] = [
                'level' => $levelName,
                'rata_rata' => $levelNilai->isNotEmpty() ? round($levelNilai->avg(), 1) : null,
                'total_pertemuan' => $levelDaily->count(),
                'total_nilai' => $levelNilai->count(),
                'daily' => $levelDailyArr,
            ];
        }
        usort($levels, fn($a, $b) => strcmp($a['level'], $b['level']));

        return response()->json([
            'batch' => $batch ? [
                'id' => $batch->id,
                'nama_batch' => $batch->nama_batch,
                'tanggal_mulai' => $batch->tanggal_mulai?->format('Y-m-d'),
                'tanggal_selesai' => $batch->tanggal_selesai?->format('Y-m-d'),
            ] : null,
            'levels' => $levels,
            'summary' => [
                'overall_avg' => $overallAvg,
                'total_penilaian' => $allNilai->count(),
                'total_hari' => $dailyGroups->count(),
            ],
            'daily' => $daily,
        ]);
    }

    public function evaluations(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $siswa = Siswa::where('user_id', $user->id)->first();
        if (!$siswa) return response()->json(['message' => 'Data siswa tidak ditemukan'], 404);

        $batchId = $request->query('batch_id') ?: $siswa->batch_id;

        $evaluations = \App\Models\LevelEvaluation::where('siswa_id', $siswa->id)
            ->where('batch_id', $batchId)
            ->with('user:name')
            ->get()
            ->keyBy('level');

        return response()->json(['evaluations' => $evaluations]);
    }

    public function storeStudentEvaluation(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $siswa = Siswa::where('user_id', $user->id)->first();
        if (!$siswa) return response()->json(['message' => 'Data siswa tidak ditemukan'], 404);

        $request->validate([
            'batch_id' => 'required|exists:batches,id',
            'level' => 'required|string',
            'rating' => 'nullable|integer|min:1|max:5',
            'komentar' => 'nullable|string|max:1000',
            'scores' => 'nullable|array',
            'scores.*' => 'nullable|integer|min:1|max:5',
            'text_responses' => 'nullable|array',
            'text_responses.*' => 'nullable|string|max:1000',
        ]);

        $eval = \App\Models\StudentEvaluation::updateOrCreate(
            ['siswa_id' => $siswa->id, 'batch_id' => $request->batch_id, 'level' => $request->level],
            [
                'rating' => $request->rating,
                'komentar' => $request->komentar,
                'scores' => $request->scores,
                'text_responses' => $request->text_responses,
            ]
        );

        return response()->json(['success' => true, 'data' => $eval], 201);
    }

    public function getStudentEvaluations(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $siswa = Siswa::where('user_id', $user->id)->first();
        if (!$siswa) return response()->json(['message' => 'Data siswa tidak ditemukan'], 404);

        $batchId = $request->query('batch_id') ?: $siswa->batch_id;

        $evaluations = \App\Models\StudentEvaluation::where('siswa_id', $siswa->id)
            ->where('batch_id', $batchId)
            ->get()
            ->keyBy('level');

        return response()->json(['evaluations' => $evaluations]);
    }
}
