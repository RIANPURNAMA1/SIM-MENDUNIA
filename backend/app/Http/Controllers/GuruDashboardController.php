<?php

namespace App\Http\Controllers;

use App\Models\AbsensiSensei;
use App\Models\AbsensiSiswa;
use App\Models\Batch;
use App\Models\Cabang;
use App\Models\Course;
use App\Models\CourseFile;
use App\Models\Lesson;
use App\Models\LessonRecap;
use App\Models\LessonSlide;
use App\Models\QuizPaket;
use App\Models\QuizAttempt;
use Illuminate\Support\Facades\Storage;
use App\Models\DailyAssessmentStatus;
use App\Models\LmsAssignment;
use App\Models\LmsProgress;
use App\Models\LmsSubmission;
use App\Models\Siswa;
use App\Models\Guru;
use App\Models\HariLibur;
use App\Models\KelasSensei;
use App\Models\Shift;
use App\Models\StudentAssessment;
use App\Models\AssessmentCategory;
use App\Models\AssessmentComponent;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class GuruDashboardController extends Controller
{
    public function index()
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }
        $guru = Guru::where('user_id', $user->id)->first();
        $today = now()->toDateString();
        $bulanIni = now()->month;
        $tahunIni = now()->year;

        $kelasAktif = KelasSensei::where('user_id', $user->id)
            ->where('status', 'aktif')
            ->whereDate('tanggal_mulai', '<=', $today)
            ->whereDate('tanggal_selesai', '>=', $today)
            ->with(['absensi' => function ($q) use ($today) {
                $q->where('tanggal', $today);
            }, 'batchRelasi'])
            ->get()
            ->map(function ($k) {
                $k->tanggal_mulai_formatted = \Carbon\Carbon::parse($k->tanggal_mulai)->format('d M');
                $k->tanggal_selesai_formatted = \Carbon\Carbon::parse($k->tanggal_selesai)->format('d M');
                return $k;
            });

        $totalKelas = KelasSensei::where('user_id', $user->id)->count();

        $kehadiranBulanIni = AbsensiSensei::where('user_id', $user->id)
            ->whereMonth('tanggal', $bulanIni)
            ->whereYear('tanggal', $tahunIni)
            ->pluck('tanggal')
            ->map(fn ($t) => \Carbon\Carbon::parse($t))
            ->reject(fn ($t) => $t->isWeekend()) // Sabtu & Minggu tidak dihitung
            ->map(fn ($t) => $t->toDateString())
            ->unique()
            ->count();

        $riwayatSensei = AbsensiSensei::where('user_id', $user->id)
            ->with('kelasSensei.batchRelasi')
            ->orderBy('tanggal', 'desc')
            ->take(10)
            ->get();

        $shifts = $user->shifts;
        $cabangs = $user->cabang;

        return response()->json([
            'guru' => $guru,
            'user' => $user,
            'kelas_aktif' => $kelasAktif,
            'total_kelas' => $totalKelas,
            'kehadiran_bulan_ini' => $kehadiranBulanIni,
            'riwayat_sensei' => $riwayatSensei,
            'shifts' => $shifts,
            'cabangs' => $cabangs,
        ]);
    }

    public function kelasSaya()
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $kelas = KelasSensei::where('user_id', $user->id)
            ->with('batchRelasi')
            ->orderBy('created_at', 'desc')
            ->get()
            ->map(function ($k) {
                $k->tanggal_mulai_formatted = \Carbon\Carbon::parse($k->tanggal_mulai)->format('d M');
                $k->tanggal_selesai_formatted = \Carbon\Carbon::parse($k->tanggal_selesai)->format('d M');
                $k->total_pertemuan = $k->totalPertemuan();
                return $k;
            });

        $cabangIds = $user->cabang_ids ?? [];

        // Tampilkan seluruh batch pada cabang guru ini, bukan hanya batch yang
        // sudah pernah dibuatkan kelas, supaya sensei bisa membuat kelas baru di
        // batch lain pada cabangnya.
        $batchQuery = Batch::when(count($cabangIds) > 0, fn ($q) => $q->whereIn('cabang_id', $cabangIds))
            ->orderBy('nama_batch');
        $batches = $batchQuery->get();

        return response()->json([
            'kelas' => $kelas,
            'batches' => $batches,
        ]);
    }

    public function storeKelas(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $request->validate([
            'batch_id' => 'nullable|exists:batches,id',
            'nama_kelas' => 'required|string|max:255',
            'level' => 'nullable|string|max:255',
            'tanggal_mulai' => 'nullable|date',
            'tanggal_selesai' => 'nullable|date|after_or_equal:tanggal_mulai',
            'catatan' => 'nullable|string',
        ]);

        $cabangIds = $user->cabang_ids ?? [];
        if ($request->batch_id && count($cabangIds) > 0) {
            $batch = Batch::find($request->batch_id);
            if (!$batch || !in_array($batch->cabang_id, $cabangIds)) {
                return response()->json(['message' => 'Batch tidak tersedia untuk cabang Anda'], 422);
            }
        }

        $tanggalMulai = $request->tanggal_mulai;
        $tanggalSelesai = $request->tanggal_selesai;

        if ($request->batch_id && $request->level) {
            $duplicate = KelasSensei::where('user_id', $user->id)
                ->where('batch_id', $request->batch_id)
                ->where('level', $request->level)
                ->exists();
            if ($duplicate) {
                return response()->json([
                    'message' => 'Kelas untuk batch & level ini sudah dibuat. Tidak boleh duplikat.',
                ], 422);
            }
        }

        if (!$tanggalMulai && $request->batch_id && $request->level) {
            $jadwal = \App\Models\JadwalLevel::where('batch_id', $request->batch_id)
                ->where('level', $request->level)
                ->first();
            if ($jadwal) {
                $tanggalMulai = $jadwal->tanggal_mulai->format('Y-m-d');
                $tanggalSelesai = $jadwal->tanggal_selesai->format('Y-m-d');
            }
        }

        if (!$tanggalMulai || !$tanggalSelesai) {
            return response()->json(['message' => 'Tanggal mulai dan selesai wajib diisi atau atur di Jadwal Level'], 422);
        }

        $kelas = \Illuminate\Support\Facades\DB::transaction(function () use ($request, $user, $tanggalMulai, $tanggalSelesai) {
            $kelas = KelasSensei::create([
                'user_id' => $user->id,
                'batch_id' => $request->batch_id,
                'nama_kelas' => $request->nama_kelas,
                'level' => $request->level,
                'tanggal_mulai' => $tanggalMulai,
                'tanggal_selesai' => $tanggalSelesai,
                'catatan' => $request->catatan,
                'status' => 'aktif',
            ]);

            $nextSort = (Course::where('user_id', $user->id)->max('sort') ?? 0) + 1;

            $course = Course::create([
                'user_id' => $user->id,
                'batch_id' => $request->batch_id,
                'kelas_sensei_id' => $kelas->id,
                'title' => $request->nama_kelas,
                'description' => $request->catatan,
                'level' => $request->level,
                'sort' => $nextSort,
                'status' => 'aktif',
            ]);

            $dates = $kelas->daftarPertemuan();
            $sort = 1;
            foreach ($dates as $date) {
                $label = Carbon::parse($date)->translatedFormat('d M Y');
                Lesson::create([
                    'course_id' => $course->id,
                    'title' => "Pertemuan {$sort}",
                    'content' => '<p><strong>Pertemuan ' . $sort . '</strong><br/>' . e($label) . '</p>',
                    'sort' => $sort,
                    'status' => 'aktif',
                ]);
                $sort++;
            }

            return $kelas;
        });

        $kelas->load('batchRelasi');
        $kelas->tanggal_mulai_formatted = \Carbon\Carbon::parse($kelas->tanggal_mulai)->format('d M');
        $kelas->tanggal_selesai_formatted = \Carbon\Carbon::parse($kelas->tanggal_selesai)->format('d M');

        return response()->json([
            'success' => true,
            'message' => 'Kelas berhasil ditambahkan dan kursus LMS dibuat otomatis',
            'data' => $kelas,
        ]);
    }

    public function cekAbsen(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $request->validate(['kelas_id' => 'required|exists:kelas_sensei,id']);

        $today = now()->toDateString();

        $absen = AbsensiSensei::where('user_id', $user->id)
            ->where('kelas_sensei_id', $request->kelas_id)
            ->where('tanggal', $today)
            ->first();

        return response()->json([
            'absen' => $absen,
        ]);
    }

    public function absenMasuk(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $request->validate([
            'kelas_id' => 'required|exists:kelas_sensei,id',
            'foto' => 'nullable|string',
            'lat' => 'nullable|numeric',
            'long' => 'nullable|numeric',
        ]);

        $today = now()->toDateString();
        $now = now();

        // Cek hari libur
        if (HariLibur::apakahLibur($today)) {
            return response()->json([
                'success' => false,
                'message' => 'Hari ini adalah hari libur. Absensi tidak dibuka.',
            ], 403);
        }

        // Validasi geolokasi jika ada koordinat
        if ($request->filled('lat') && $request->filled('long')) {
            $cabangs = $user->cabang;
            if ($cabangs && $cabangs->isNotEmpty()) {
                $inRadius = false;
                foreach ($cabangs as $cabang) {
                    if ($cabang->titikDalamJangkauan((float) $request->lat, (float) $request->long)) {
                        $inRadius = true;
                        break;
                    }
                }
                if (!$inRadius) {
                    return response()->json([
                        'success' => false,
                        'message' => 'Lokasi Anda di luar radius cabang yang ditentukan.',
                    ], 422);
                }
            }
        }

        $kelas = KelasSensei::findOrFail($request->kelas_id);
        if ($kelas->user_id !== $user->id) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        $existing = AbsensiSensei::where('user_id', $user->id)
            ->where('kelas_sensei_id', $request->kelas_id)
            ->where('tanggal', $today)
            ->first();

        if ($existing) {
            return response()->json([
                'success' => false,
                'message' => 'Anda sudah absen masuk hari ini untuk kelas ini',
            ]);
        }

        // Tentukan status berdasarkan SHIFT AKTIF (harus sesuai jadwal shift user)
        $service = app(\App\Services\ShiftResolutionService::class);
        $shift = $service->resolveActiveShift($user, $now, $today);

        if ($shift && $shift->status === 'NONAKTIF') {
            return response()->json([
                'success' => false,
                'message' => 'Shift Anda sedang dinonaktifkan. Absensi tidak dapat dilakukan.',
            ], 403);
        }

        $jamMasukShift = '09:00:00';
        $toleransi = 0;
        $shiftId = $shift->id ?? null;

        if ($shift) {
            $jamMasukShift = $shift->jam_masuk;
            $toleransi = $shift->toleransi ?? 0;
        } elseif ($user->shifts->isEmpty()) {
            // Tanpa shift sama sekali → gunakan default lama (kompatibilitas)
        } else {
            // Punya shift, tapi tidak ada yang aktif pada jam ini
            return response()->json([
                'success' => false,
                'message' => 'Tidak ada shift yang aktif pada jam ini. Absen masuk tidak dapat dilakukan.',
            ], 422);
        }

        $jamMasukParse = \Carbon\Carbon::parse($jamMasukShift);
        $batasToleransi = $jamMasukParse->copy()->addMinutes($toleransi);
        $status = $now->gt($batasToleransi) ? 'TERLAMBAT' : 'HADIR';

        $fotoPath = null;
        if ($request->foto) {
            $fotoPath = AbsensiSensei::savePhoto($request->foto, 'masuk');
        }

        $absen = AbsensiSensei::create([
            'kelas_sensei_id' => $request->kelas_id,
            'user_id' => $user->id,
            'shift_id' => $shiftId,
            'tanggal' => $today,
            'jam_masuk' => $now->toTimeString(),
            'status' => $status,
            'foto_masuk' => $fotoPath,
            'lat_masuk' => $request->lat,
            'long_masuk' => $request->long,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Absen masuk berhasil. Status: ' . $status,
            'data' => $absen,
            'status' => $status,
        ]);
    }

    public function absenPulang(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $request->validate([
            'kelas_id' => 'required|exists:kelas_sensei,id',
            'foto' => 'nullable|string',
            'lat' => 'nullable|numeric',
            'long' => 'nullable|numeric',
        ]);

        $today = now()->toDateString();
        $now = now();

        // Validasi geolokasi jika ada koordinat
        if ($request->filled('lat') && $request->filled('long')) {
            $cabangs = $user->cabang;
            if ($cabangs && $cabangs->isNotEmpty()) {
                $inRadius = false;
                foreach ($cabangs as $cabang) {
                    if ($cabang->titikDalamJangkauan((float) $request->lat, (float) $request->long)) {
                        $inRadius = true;
                        break;
                    }
                }
                if (!$inRadius) {
                    return response()->json([
                        'success' => false,
                        'message' => 'Lokasi Anda di luar radius cabang yang ditentukan.',
                    ], 422);
                }
            }
        }

        $absen = AbsensiSensei::where('user_id', $user->id)
            ->where('kelas_sensei_id', $request->kelas_id)
            ->where('tanggal', $today)
            ->first();

        if (!$absen) {
            return response()->json([
                'success' => false,
                'message' => 'Anda belum absen masuk hari ini',
            ]);
        }

        if ($absen->jam_keluar) {
            return response()->json([
                'success' => false,
                'message' => 'Anda sudah absen pulang hari ini',
            ]);
        }

        // Tentukan jam pulang dari shift yang TERKUNCI saat absen masuk
        $jamPulangParse = null;
        $jamMasukParse = null;

        if ($absen->shift) {
            [, $jamPulangParse] = app(\App\Services\ShiftResolutionService::class)
                ->window($absen->shift, \Carbon\Carbon::parse($absen->tanggal));
        } elseif ($user->shifts->isNotEmpty()) {
            $defaultShift = $user->shifts->first();
            $jamPulangParse = \Carbon\Carbon::parse($defaultShift->jam_pulang);
            $jamMasukParse = \Carbon\Carbon::parse($defaultShift->jam_masuk);

            // Handle shift malam
            if ($jamPulangParse->lt($jamMasukParse)) {
                $jamPulangParse->addDay();
            }
        }

        // Tanpa shift sama sekali → default lama
        if (! $jamPulangParse) {
            $jamPulangParse = \Carbon\Carbon::parse('17:00:00');
        }

        // Batas akhir = jam pulang + 7 jam
        $batasAkhir = $jamPulangParse->copy()->addHours(7);

        $fotoPath = $absen->foto_pulang;
        if ($request->foto) {
            $fotoPath = AbsensiSensei::savePhoto($request->foto, 'pulang');
        }

        if ($now->greaterThan($batasAkhir)) {
            $absen->update([
                'jam_keluar' => $now->toTimeString(),
                'foto_pulang' => $fotoPath,
                'lat_pulang' => $request->lat,
                'long_pulang' => $request->long,
                'status' => 'TIDAK ABSEN PULANG',
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Waktu habis. Anda dianggap TIDAK ABSEN PULANG.',
            ], 400);
        }

        // Status: jika pulang sebelum jam shift dan bukan TERLAMBAT -> PULANG LEBIH AWAL
        $statusBaru = $absen->status;
        if ($now->lt($jamPulangParse) && $absen->status !== 'TERLAMBAT') {
            $statusBaru = 'PULANG LEBIH AWAL';
        }

        $absen->update([
            'jam_keluar' => $now->toTimeString(),
            'foto_pulang' => $fotoPath,
            'lat_pulang' => $request->lat,
            'long_pulang' => $request->long,
            'status' => $statusBaru,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Absen pulang berhasil. Status: ' . $statusBaru,
            'data' => $absen,
            'status' => $statusBaru,
        ]);
    }

    // ========== Guru LMS ==========

    private function courseOwnedByGuru($courseId, $user)
    {
        $course = Course::find($courseId);
        if (!$course || (int) $course->user_id !== (int) $user->id) {
            abort(403, 'Anda tidak memiliki akses untuk mengubah kursus ini');
        }
        return $course;
    }

    public function lmsCourses()
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $kelasList = KelasSensei::where('user_id', $user->id)
            ->with('batchRelasi')
            ->get();

        $batchIds = $kelasList->pluck('batch_id')->unique()->filter()->values();

        $courses = collect();
        if ($batchIds->isNotEmpty()) {
            $courses = Course::withCount(['lessons' => function ($q) {
                $q->where('status', 'aktif');
            }])
                ->withCount('files')
                ->whereIn('batch_id', $batchIds)
                ->orWhereNull('batch_id')
                ->orderBy('sort')
                ->get();
        }

        $kelasMap = $kelasList->keyBy('id');

        $fullAccess = \App\Models\LmsSetting::guruHasFullAccess($user->id);

        $courses->transform(function ($course) use ($user, $kelasMap, $fullAccess) {
            $course->can_manage = (int) $course->user_id === (int) $user->id;
            // Akses penuh dari admin: boleh monitor/nilai paket soal kursus ini
            // walau bukan pemiliknya (edit kursus tetap milik pemilik).
            $course->full_access = $fullAccess;
            $course->tanggal_mulai = null;
            $course->tanggal_selesai = null;
            $course->tanggal_mulai_formatted = null;
            $course->tanggal_selesai_formatted = null;
            $course->periode_status = $course->status === 'aktif' ? 'Aktif' : 'Nonaktif';
            if ($course->kelas_sensei_id) {
                $kelas = $kelasMap->get((int) $course->kelas_sensei_id);
                if ($kelas) {
                    $course->tanggal_mulai = $kelas->tanggal_mulai?->toDateString();
                    $course->tanggal_selesai = $kelas->tanggal_selesai?->toDateString();
                    $course->tanggal_mulai_formatted = $kelas->tanggal_mulai ? \Carbon\Carbon::parse($kelas->tanggal_mulai)->translatedFormat('d M Y') : null;
                    $course->tanggal_selesai_formatted = $kelas->tanggal_selesai ? \Carbon\Carbon::parse($kelas->tanggal_selesai)->translatedFormat('d M Y') : null;
                    if ($kelas->tanggal_mulai && $kelas->tanggal_selesai) {
                        $today = \Carbon\Carbon::today();
                        if ($today->gt($kelas->tanggal_selesai)) {
                            $course->periode_status = 'Selesai';
                        } elseif ($today->lt($kelas->tanggal_mulai)) {
                            $course->periode_status = 'Terkunci';
                        } else {
                            $course->periode_status = 'Sedang Berlangsung';
                        }
                    }
                }
            }
            // Kelas yang sedang diampu sensei ini. Kelas tanpa jadwal tanggal
            // tetap dianggap sedang berlangsung; yang sudah lewat tanggal
            // selesai tidak lagi ditandai.
            $course->is_berlangsung = $course->can_manage
                && $course->status === 'aktif'
                && $course->periode_status !== 'Selesai';
            return $course;
        });

        $batches = Batch::whereIn('id', $batchIds)->get(['id', 'nama_batch']);

        $batchLevels = [];
        foreach ($kelasList as $k) {
            if (!$k->batch_id) continue;
            $lvl = $k->level;
            $batchId = $k->batch_id;
            if ($lvl && !isset($batchLevels[$batchId])) {
                $batchLevels[$batchId] = [];
            }
            if ($lvl && !in_array($lvl, $batchLevels[$batchId])) {
                $batchLevels[$batchId][] = $lvl;
            }
        }

        return response()->json([
            'courses' => $courses,
            'batches' => $batches,
            'batch_levels' => $batchLevels,
        ]);
    }

    public function lmsSyncKelas()
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $kelasList = KelasSensei::where('user_id', $user->id)
            ->with('batchRelasi')
            ->orderBy('created_at', 'desc')
            ->get();

        $existingKelasIds = Course::whereNotNull('kelas_sensei_id')
            ->pluck('kelas_sensei_id')
            ->filter()
            ->all();

        $synced = [];
        $skipped = 0;

        foreach ($kelasList as $kelas) {
            if (in_array((int) $kelas->id, $existingKelasIds)) {
                $skipped++;
                continue;
            }

            $nextSort = (Course::where('user_id', $user->id)->max('sort') ?? 0) + 1;
            $nama = $kelas->nama_kelas
                ?: ($kelas->batchRelasi?->nama_batch
                    ?: ('Level ' . $kelas->level . ($kelas->batch_id ? ' (Batch #' . $kelas->batch_id . ')' : '')));

            $course = Course::create([
                'user_id' => $user->id,
                'batch_id' => $kelas->batch_id,
                'kelas_sensei_id' => $kelas->id,
                'title' => $nama,
                'description' => $kelas->catatan,
                'level' => $kelas->level,
                'sort' => $nextSort,
                'status' => $kelas->status ?? 'aktif',
            ]);

            $dates = $kelas->daftarPertemuan();
            $sort = 1;
            foreach ($dates as $date) {
                $label = Carbon::parse($date)->translatedFormat('d M Y');
                Lesson::create([
                    'course_id' => $course->id,
                    'title' => "Pertemuan {$sort}",
                    'content' => '<p><strong>Pertemuan ' . $sort . '</strong><br/>' . e($label) . '</p>',
                    'sort' => $sort,
                    'status' => 'aktif',
                ]);
                $sort++;
            }

            $synced[] = $course->id;
        }

        return response()->json([
            'success' => true,
            'message' => count($synced) > 0
                ? count($synced) . ' kelas berhasil disinkronkan ke LMS'
                : 'Semua kelas sudah sinkron dengan LMS',
            'synced' => count($synced),
            'skipped' => $skipped,
        ]);
    }

    /**
     * Sinkronkan kehadiran siswa ke pertemuan LMS.
     *
     * Untuk setiap kursus milik guru yang terhubung ke kelas (kelas_sensei_id),
     * pertemuan yang sesuai dengan tanggal kelas yang benar-benar dihadiri siswa
     * akan ditandai selesai pada lms_progress sehingga pertemuan tidak terkunci.
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function lmsSyncKehadiran()
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $courses = Course::with('lessons')
            ->where('user_id', $user->id)
            ->whereNotNull('kelas_sensei_id')
            ->where('status', 'aktif')
            ->get();

        $processedCourses = 0;
        $syncedStudents = 0;
        $unlockedMeetings = 0;
        $kelasIds = $courses->pluck('kelas_sensei_id')->filter()->unique()->values();

        $kelasMap = KelasSensei::whereIn('id', $kelasIds)->get()->keyBy('id');

        foreach ($courses as $course) {
            $kelas = $kelasMap->get((int) $course->kelas_sensei_id);
            if (!$kelas) continue;

            $meetingDates = $kelas->daftarPertemuan();
            if (count($meetingDates) === 0) continue;

            $lessons = $course->lessons
                ->where('status', 'aktif')
                ->sortBy('sort')
                ->values();
            if ($lessons->count() === 0) continue;

            $siswas = Siswa::where('batch_id', $kelas->batch_id)
                ->when($kelas->level !== null && $kelas->level !== '', fn ($q) => $q->where('level', $kelas->level))
                ->get();
            if ($siswas->count() === 0) continue;

            $processedCourses++;
            $courseUnlocked = 0;

            $presentDatesBySiswa = AbsensiSiswa::whereIn('siswa_id', $siswas->pluck('id'))
                ->whereRaw("LOWER(status) IN ('hadir', 'terlambat', 'pulang lebih awal', 'tidak absen pulang')")
                ->whereBetween('tanggal', [$kelas->tanggal_mulai, $kelas->tanggal_selesai])
                ->get()
                ->groupBy('siswa_id');

            foreach ($siswas as $siswa) {
                $presentDates = collect($presentDatesBySiswa->get($siswa->id, collect()))
                    ->map(fn ($a) => Carbon::parse($a->tanggal)->toDateString());

                $attendedCount = 0;
                foreach ($meetingDates as $i => $date) {
                    if ($presentDates->contains($date)) {
                        $attendedCount = $i + 1;
                    }
                }

                if ($attendedCount <= 0) continue;

                $studentUnlocked = 0;
                foreach ($lessons as $i => $lesson) {
                    if ($i + 1 > $attendedCount) break;

                    $progress = LmsProgress::firstOrNew([
                        'lesson_id' => $lesson->id,
                        'siswa_id' => $siswa->id,
                    ]);

                    if (!$progress->completed_at) {
                        $progress->completed_at = now();
                        $progress->save();
                        $courseUnlocked++;
                        $studentUnlocked++;
                    }
                }

                if ($studentUnlocked > 0) {
                    $syncedStudents++;
                }
            }

            $unlockedMeetings += $courseUnlocked;
        }

        return response()->json([
            'success' => true,
            'message' => $unlockedMeetings > 0
                ? $unlockedMeetings . ' pertemuan disinkronkan dari kehadiran siswa'
                : 'Semua kehadiran sudah sinkron dengan LMS',
            'courses' => $processedCourses,
            'students' => $syncedStudents,
            'unlocked' => $unlockedMeetings,
        ]);
    }

    public function lmsCourseDetail($id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $course = Course::with(['lessons' => function ($q) {
            $q->aktif()->orderBy('sort');
        }, 'files'])->findOrFail($id);

        return response()->json([
            'course' => $course,
        ]);
    }

    public function lmsStoreCourse(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $data = $request->validate([
            'kelas_sensei_id' => 'required|exists:kelas_sensei,id',
            'title' => 'nullable|string|max:255',
            'description' => 'nullable|string',
            'level' => 'nullable|string|max:50',
            'batch_id' => 'nullable|exists:batches,id',
            'sort' => 'nullable|integer|min:0',
            'status' => 'nullable|in:aktif,nonaktif',
            'image' => 'nullable|image|mimes:jpg,jpeg,png|max:2048',
        ]);

        $kelas = null;
        if (!empty($data['kelas_sensei_id'])) {
            $kelas = KelasSensei::where('id', $data['kelas_sensei_id'])
                ->where('user_id', $user->id)
                ->first();
            if (!$kelas) {
                return response()->json(['message' => 'Kelas tidak ditemukan atau bukan milik Anda'], 422);
            }
        }

        if (empty($data['level']) && $kelas) {
            $data['level'] = $kelas->level;
        }
        // Batch & level selalu mengikuti kelas yang dipilih — nilai dari form
        // diabaikan supaya kursus tidak bisa menyimpang ke batch/level lain.
        if ($kelas) {
            $data['batch_id'] = $kelas->batch_id;
            $data['level'] = $kelas->level;
        }
        if (empty($data['title'])) {
            $data['title'] = $kelas && $kelas->nama_kelas ? $kelas->nama_kelas : 'Kursus LMS';
        }

        // Buang nilai batch dari request supaya tidak menimpa kolom di atas.
        $data['batch_id'] = $kelas->batch_id ?? null;

        if ($request->hasFile('image')) {
            $data['image'] = $request->file('image')->store('lms/courses', 'public');
        }

        $data['user_id'] = $user->id;

        $course = Course::create($data);

        if ($kelas) {
            $dates = $kelas->daftarPertemuan();
            $sort = 1;
            foreach ($dates as $date) {
                $label = \Carbon\Carbon::parse($date)->translatedFormat('d M Y');
                Lesson::create([
                    'course_id' => $course->id,
                    'title' => "Pertemuan {$sort}",
                    'content' => '<p><strong>Pertemuan ' . $sort . '</strong><br/>' . e($label) . '</p>',
                    'sort' => $sort,
                    'status' => 'aktif',
                ]);
                $sort++;
            }
        }

        return response()->json(['course' => $course->loadCount('lessons')->loadCount('files')], 201);
    }

    public function lmsUpdateCourse(Request $request, $id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $course = $this->courseOwnedByGuru($id, $user);

        $data = $request->validate([
            'title' => 'sometimes|string|max:255',
            'description' => 'nullable|string',
            'level' => 'nullable|string|max:50',
            'batch_id' => 'nullable|exists:batches,id',
            'sort' => 'nullable|integer|min:0',
            'status' => 'nullable|in:aktif,nonaktif',
            'image' => 'nullable|image|mimes:jpg,jpeg,png|max:2048',
        ]);

        // Batch & level milik kelas, tidak boleh diubah lewat form edit.
        unset($data['batch_id'], $data['level']);

        if ($request->hasFile('image')) {
            if ($course->image) {
                Storage::disk('public')->delete($course->image);
            }
            $data['image'] = $request->file('image')->store('lms/courses', 'public');
        }

        $course->update($data);

        return response()->json(['course' => $course->fresh()->loadCount('lessons')->loadCount('files')]);
    }

    public function lmsDeleteCourse($id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $course = $this->courseOwnedByGuru($id, $user);
        if ($course->image) {
            Storage::disk('public')->delete($course->image);
        }
        $course->delete();

        return response()->json(['message' => 'Course deleted']);
    }

    public function lmsCourseFiles($courseId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $files = CourseFile::where('course_id', $courseId)->orderBy('created_at', 'desc')->get();

        return response()->json(['files' => $files]);
    }

    public function lmsStoreCourseFile(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $data = $request->validate([
            'course_id' => 'required|exists:lms_courses,id',
            'file' => 'required|file|mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,txt,jpg,jpeg,png|max:51200',
        ]);

        $this->courseOwnedByGuru($data['course_id'], $user);

        $file = $request->file('file');
        $path = $file->store('lms/course-files', 'public');

        $courseFile = CourseFile::create([
            'course_id' => $data['course_id'],
            'file_name' => $file->getClientOriginalName(),
            'file_path' => $path,
            'file_type' => $file->getMimeType(),
            'file_size' => $file->getSize(),
        ]);

        return response()->json(['file' => $courseFile], 201);
    }

    public function lmsDeleteCourseFile($id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $courseFile = CourseFile::findOrFail($id);
        $this->courseOwnedByGuru($courseFile->course_id, $user);
        Storage::disk('public')->delete($courseFile->file_path);
        $courseFile->delete();

        return response()->json(['message' => 'File deleted']);
    }

    // ========== Guru Lesson Management ==========

    public function guruLessons($courseId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $course = Course::withCount('lessons')->findOrFail($courseId);
        $course->can_manage = (int) $course->user_id === (int) $user->id;
        $lessons = $course->lessons()->with('paket', 'linkPakets', 'slides')->orderBy('sort')->get();

        // Tanggal & hari setiap pertemuan (berdasar jadwal kelas), selaras dengan dashboard siswa.
        $meetingDates = [];
        if ($course->kelas_sensei_id) {
            $kelas = KelasSensei::find($course->kelas_sensei_id);
            if ($kelas) {
                $meetingDates = $kelas->daftarPertemuan();
            }
        }

        $lessonList = $lessons->values();
        foreach ($lessonList as $i => $lesson) {
            $lesson->slides->transform(function ($s) {
                $s->url = asset('storage/' . $s->file_path);
                return $s;
            });
            // Sesuai index (sort) dengan tanggal pertemuan kelas, e.g. "Selasa, 01 Sep 2026".
            $date = $meetingDates[$i] ?? null;
            $lesson->pertemuan_date = $date;
            $lesson->pertemuan_date_label = $date ? \Carbon\Carbon::parse($date)->locale('id')->translatedFormat('l, d M Y') : null;
        }

        $pakets = QuizPaket::where('course_id', $courseId)
            ->with('course:id,title')
            ->withCount('questions')
            ->withCount('attempts')
            ->orderBy('id')
            ->get();

        return response()->json(['course' => $course, 'lessons' => $lessons, 'pakets' => $pakets]);
    }

    public function guruLessonDetail($id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $lesson = Lesson::with([
            'paket' => fn ($q) => $q->withCount('questions')->withCount('attempts'),
            'linkPakets' => fn ($q) => $q->withCount('questions')->withCount('attempts')->orderBy('id'),
            'linkMateris' => fn ($q) => $q->with('slides'),
            'slides',
            'recap',
            'course',
            'course.pakets' => fn ($q) => $q->withCount('questions')->withCount('attempts')->orderBy('id'),
        ])->findOrFail($id);

        if ($lesson->course) {
            $lesson->course->can_manage = (int) $lesson->course->user_id === (int) $user->id;
        }

        $lesson->pertemuan_date = $this->lessonPertemuanTanggal($lesson);
        $lesson->pertemuan_date_label = $lesson->pertemuan_date
            ? \Carbon\Carbon::parse($lesson->pertemuan_date)->locale('id')->translatedFormat('l, d M Y')
            : null;

        $lesson->slides->transform(function ($s) {
            $s->url = asset('storage/' . $s->file_path);
            return $s;
        });

        if ($lesson->recap && $lesson->recap->file_path) {
            $lesson->recap->url = asset('storage/' . $lesson->recap->file_path);
        }

        return response()->json(['lesson' => $lesson]);
    }

    public function guruLessonRekapNilai($id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $lesson = Lesson::with(['course', 'paket', 'linkPakets'])->findOrFail($id);

        $pakets = collect();
        if ($lesson->paket) $pakets->push($lesson->paket);
        if ($lesson->linkPakets) $pakets = $pakets->concat($lesson->linkPakets);
        $pakets = $pakets->unique('id')->values();

        $batchId = $lesson->course?->batch_id;

        $siswaList = collect();
        if ($batchId) {
            $siswaList = Siswa::where('batch_id', $batchId)
                ->where('status', 'AKTIF')
                ->orderBy('nama')
                ->get(['id', 'nama', 'level', 'batch_id']);
        }

        $paketIds = $pakets->pluck('id');
        $siswaIds = $siswaList->pluck('id');

        $attempts = collect();
        if ($paketIds->isNotEmpty() && $siswaIds->isNotEmpty()) {
            $attempts = QuizAttempt::where('status', 'submitted')
                ->where('source', 'paket')
                ->whereIn('quiz_paket_id', $paketIds)
                ->whereIn('siswa_id', $siswaIds)
                ->orderBy('attempt_number')
                ->get(['id', 'quiz_paket_id', 'siswa_id', 'attempt_number', 'score', 'correct_count', 'total_count']);
        }

        $attemptsGrouped = $attempts->groupBy(fn ($a) => $a->siswa_id . '-' . $a->quiz_paket_id);

        $siswa = $siswaList->map(function ($s) use ($pakets, $attemptsGrouped) {
            $scores = $pakets->map(function ($p) use ($s, $attemptsGrouped) {
                $rows = $attemptsGrouped->get($s->id . '-' . $p->id, collect());
                return [
                    'paket_id' => $p->id,
                    'attempts_count' => $rows->count(),
                    'best_score' => $rows->isEmpty() ? null : (int) $rows->max('score'),
                    'attempts' => $rows->values()->map(fn ($a) => [
                        'id' => $a->id,
                        'attempt_number' => $a->attempt_number,
                        'score' => $a->score,
                    ])->values(),
                ];
            })->values();

            return [
                'siswa_id' => $s->id,
                'nama' => $s->nama,
                'level' => $s->level,
                'batch_id' => $s->batch_id,
                'scores' => $scores,
            ];
        })->values();

        $paketData = $pakets->map(function ($p) {
            return [
                'id' => $p->id,
                'title' => $p->title,
                'questions_count' => (int) ($p->questions_count ?? $p->questions()->count()),
                'max_score' => (int) $p->questions()->sum('points'),
            ];
        })->values();

        return response()->json([
            'lesson_id' => $lesson->id,
            'course_title' => $lesson->course?->title,
            'batch_id' => $batchId,
            'pakets' => $paketData,
            'siswa' => $siswa,
        ]);
    }

    public function guruLessonPaketQuestions($id, $paketId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $lesson = Lesson::with(['paket', 'linkPakets'])->findOrFail($id);

        $isPaket = $lesson->paket && (int) $lesson->paket->id === (int) $paketId;
        $isLinked = $lesson->linkPakets->contains(fn ($p) => (int) $p->id === (int) $paketId);
        if (!$isPaket && !$isLinked) {
            abort(404);
        }

        $paket = QuizPaket::with('questions.section:id,name')->findOrFail($paketId);

        return response()->json([
            'paket' => $paket,
            'questions' => $paket->questions,
        ]);
    }

    public function guruCoursePaketQuestions($courseId, $paketId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $course = Course::findOrFail($courseId);
        $course->can_manage = (int) $course->user_id === (int) $user->id;

        $paket = QuizPaket::where('course_id', $courseId)
            ->with('questions.section:id,name')
            ->findOrFail($paketId);

        return response()->json([
            'course' => $course,
            'paket' => $paket,
            'questions' => $paket->questions,
        ]);
    }

    public function guruStoreLesson(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $data = $request->validate([
            'course_id' => 'required|exists:lms_courses,id',
            'title' => 'required|string|max:255',
            'content' => 'nullable|string',
            'video_url' => 'nullable|string|max:500',
            'file' => 'nullable|file|mimes:pdf|max:51200',
            'slides' => 'nullable|array|max:30',
            'slides.*' => 'file|image|mimes:jpg,jpeg,png,webp|max:10240',
            'paket_id' => 'nullable|exists:quiz_pakets,id',
            'sort' => 'nullable|integer|min:0',
            'status' => 'nullable|in:aktif,nonaktif',
        ]);

        $this->courseOwnedByGuru($data['course_id'], $user);

        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $data['file_path'] = $file->store('lms/lesson-files', 'public');
            $data['file_name'] = $file->getClientOriginalName();
            $data['file_type'] = $file->getMimeType();
            $data['file_size'] = $file->getSize();
        }

        unset($data['file']);
        $lesson = Lesson::create($data);

        if ($request->hasFile('slides')) {
            $this->guruSyncLessonSlides($lesson, $request);
        }

        $lesson->load('slides');
        $lesson->slides->transform(function ($s) {
            $s->url = asset('storage/' . $s->file_path);
            return $s;
        });

        return response()->json(['lesson' => $lesson], 201);
    }

    public function guruUpdateLesson(Request $request, $id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $lesson = Lesson::findOrFail($id);
        $this->courseOwnedByGuru($lesson->course_id, $user);

        $data = $request->validate([
            'title' => 'sometimes|string|max:255',
            'content' => 'nullable|string',
            'video_url' => 'nullable|string|max:500',
            'file' => 'nullable|file|mimes:pdf|max:51200',
            'slides' => 'nullable|array|max:30',
            'slides.*' => 'file|image|mimes:jpg,jpeg,png,webp|max:10240',
            'remove_slides' => 'nullable|array',
            'remove_slides.*' => 'integer|exists:lms_lesson_slides,id',
            'remove_file' => 'nullable|in:0,1',
            'paket_id' => 'nullable|exists:quiz_pakets,id',
            'sort' => 'nullable|integer|min:0',
            'status' => 'nullable|in:aktif,nonaktif',
        ]);

        if ($request->hasFile('file')) {
            if ($lesson->file_path) {
                Storage::disk('public')->delete($lesson->file_path);
            }
            $file = $request->file('file');
            $data['file_path'] = $file->store('lms/lesson-files', 'public');
            $data['file_name'] = $file->getClientOriginalName();
            $data['file_type'] = $file->getMimeType();
            $data['file_size'] = $file->getSize();
        } elseif ($request->input('remove_file') === '1' && $lesson->file_path) {
            Storage::disk('public')->delete($lesson->file_path);
            $data['file_path'] = null;
            $data['file_name'] = null;
            $data['file_type'] = null;
            $data['file_size'] = null;
        }

        unset($data['file']);
        $this->guruSyncLessonSlides($lesson, $request);
        $lesson->update($data);

        $lesson->load('slides');
        $lesson->slides->transform(function ($s) {
            $s->url = asset('storage/' . $s->file_path);
            return $s;
        });

        return response()->json(['lesson' => $lesson->fresh()]);
    }

    private function guruSyncLessonSlides(Lesson $lesson, Request $request)
    {
        if ($request->has('remove_slides')) {
            $removeIds = array_filter(array_map('intval', (array) $request->input('remove_slides')));
            $removes = $lesson->slides()->whereIn('id', $removeIds)->get();
            foreach ($removes as $slide) {
                Storage::disk('public')->delete($slide->file_path);
                $slide->delete();
            }
        }

        if ($request->hasFile('slides')) {
            $sort = $lesson->slides()->max('sort') ?? 0;
            foreach ($request->file('slides') as $file) {
                $sort++;
                LessonSlide::create([
                    'lesson_id' => $lesson->id,
                    'file_path' => $file->store('lms/lesson-slides', 'public'),
                    'file_name' => $file->getClientOriginalName(),
                    'file_type' => $file->getMimeType(),
                    'file_size' => $file->getSize(),
                    'sort' => $sort,
                ]);
            }
        }
    }

    public function guruDeleteLesson($id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $lesson = Lesson::findOrFail($id);
        $this->courseOwnedByGuru($lesson->course_id, $user);
        if ($lesson->file_path) {
            Storage::disk('public')->delete($lesson->file_path);
        }
        foreach ($lesson->slides()->get() as $slide) {
            Storage::disk('public')->delete($slide->file_path);
        }
        $lesson->delete();

        return response()->json(['message' => 'Lesson deleted']);
    }

    // ========== Guru Lesson Recap (Rekap Pertemuan) ==========

    public function guruStoreLessonRecap(Request $request, $id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $lesson = Lesson::findOrFail($id);
        $this->courseOwnedByGuru($lesson->course_id, $user);

        $data = $request->validate([
            'file' => 'nullable|file|mimes:jpg,jpeg,png,webp,gif,pdf|max:20480',
            'description' => 'nullable|string|max:2000',
        ]);

        $recap = LessonRecap::firstOrNew(['lesson_id' => $lesson->id]);
        $hasFile = $request->hasFile('file');
        $hasDescription = !empty($data['description']);

        if (!$hasFile && !$hasDescription && !$recap->exists) {
            return response()->json(['message' => 'Upload foto/PDF atau deskripsi wajib diisi'], 422);
        }

        if ($hasFile) {
            if ($recap->file_path) {
                Storage::disk('public')->delete($recap->file_path);
            }
            $file = $request->file('file');
            $recap->file_path = $file->store('lms/recaps', 'public');
            $recap->file_name = $file->getClientOriginalName();
            $recap->file_type = $file->getMimeType();
            $recap->file_size = $file->getSize();
            $recap->kind = str_starts_with((string) $recap->file_type, 'image/') ? 'image' : 'pdf';
        }

        $recap->description = $data['description'] ?? '';
        $recap->save();

        if ($recap->file_path) {
            $recap->url = asset('storage/' . $recap->file_path);
        } else {
            $recap->url = null;
        }

        return response()->json(['recap' => $recap]);
    }

    public function guruDeleteLessonRecap(Request $request, $id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $lesson = Lesson::findOrFail($id);
        $this->courseOwnedByGuru($lesson->course_id, $user);

        $recap = LessonRecap::where('lesson_id', $lesson->id)->first();
        if ($recap) {
            if ($recap->file_path) {
                Storage::disk('public')->delete($recap->file_path);
            }
            $recap->delete();
        }

        return response()->json(['message' => 'Rekap pertemuan dihapus']);
    }

    // ========== Guru Lesson Bank Pakets (multiple quiz per pertemuan) ==========

    public function guruAttachLessonPaket(Request $request, $id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $data = $request->validate([
            'quiz_paket_id' => 'required|exists:quiz_pakets,id',
            'is_pembahasan' => 'sometimes|boolean',
            'penilaian_ulangan' => 'sometimes|boolean',
        ]);

        $lesson = Lesson::findOrFail($id);
        $this->courseOwnedByGuru($lesson->course_id, $user);

        $paket = QuizPaket::find($data['quiz_paket_id']);
        if (!$paket) {
            return response()->json(['message' => 'Paket soal tidak ditemukan'], 422);
        }

        // Default "Masuk Penilaian" diambil dari pengaturan paket di bank soal,
        // guru tetap bisa mengubahnya per pertemuan lewat tombol Nilai Ulangan.
        $lesson->linkPakets()->syncWithoutDetaching([
            $paket->id => [
                'penilaian_ulangan' => array_key_exists('penilaian_ulangan', $data)
                    ? (bool) $data['penilaian_ulangan']
                    : (bool) $paket->penilaian_ulangan,
            ],
        ]);

        if (isset($data['is_pembahasan'])) {
            $lesson->linkPakets()->updateExistingPivot($paket->id, ['is_pembahasan' => (bool) $data['is_pembahasan']]);
        }

        return response()->json(['message' => 'Paket soal ditambahkan', 'quiz_paket_id' => $paket->id]);
    }

    public function guruDetachLessonPaket(Request $request, $id, $paketId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $lesson = Lesson::findOrFail($id);
        $this->courseOwnedByGuru($lesson->course_id, $user);

        $lesson->linkPakets()->detach($paketId);

        if ((int) $lesson->paket_id === (int) $paketId) {
            $lesson->paket_id = null;
            $lesson->save();
        }

        return response()->json(['message' => 'Paket soal dilepas dari pertemuan']);
    }

    public function guruSetLinkPaketStatus(Request $request, $id, $paketId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $data = $request->validate([
            'status' => 'required|in:aktif,nonaktif',
        ]);

        $lesson = Lesson::findOrFail($id);
        $this->courseOwnedByGuru($lesson->course_id, $user);

        $exists = $lesson->linkPakets()->where('quiz_paket_id', $paketId)->exists();
        if (!$exists) {
            return response()->json(['message' => 'Paket soal tidak terhubung ke pertemuan ini'], 422);
        }

        // Status hanya berlaku untuk pertemuan ini (pivot per pertemuan),
        // supaya menonaktifkan di satu sensei tidak memengaruhi sensei lain
        // yang juga menautkan paket yang sama pada pertemuannya.
        $lesson->linkPakets()->updateExistingPivot($paketId, ['status' => $data['status']]);

        return response()->json([
            'message' => $data['status'] === 'aktif' ? 'Quiz diaktifkan' : 'Quiz dinonaktifkan',
            'status' => $data['status'],
        ]);
    }

    public function guruSetPaketPembahasan(Request $request, $id, $paketId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $data = $request->validate([
            'is_pembahasan' => 'required|boolean',
        ]);

        $lesson = Lesson::findOrFail($id);
        $this->courseOwnedByGuru($lesson->course_id, $user);

        $exists = $lesson->linkPakets()->where('quiz_paket_id', $paketId)->exists();
        if (!$exists) {
            return response()->json(['message' => 'Paket soal tidak terhubung ke pertemuan ini'], 422);
        }

        $enabled = (bool) $data['is_pembahasan'];
        $lesson->linkPakets()->updateExistingPivot($paketId, ['is_pembahasan' => $enabled]);

        return response()->json([
            'message' => $enabled ? 'Mode pembahasan diaktifkan' : 'Mode pembahasan dimatikan',
            'is_pembahasan' => $enabled,
        ]);
    }

    public function guruSetPaketPenilaian(Request $request, $id, $paketId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $data = $request->validate([
            'penilaian_ulangan' => 'required|boolean',
        ]);

        $lesson = Lesson::findOrFail($id);
        $this->courseOwnedByGuru($lesson->course_id, $user);

        $paket = $lesson->linkPakets()->where('quiz_paket_id', $paketId)->first();
        if (!$paket) {
            return response()->json(['message' => 'Paket soal tidak terhubung ke pertemuan ini'], 422);
        }

        $enabled = (bool) $data['penilaian_ulangan'];
        $lesson->linkPakets()->updateExistingPivot($paketId, ['penilaian_ulangan' => $enabled]);

        $synced = 0;
        if ($enabled) {
            $synced = $this->syncLessonPaketPenilaian($lesson, $paket);
        }

        return response()->json([
            'message' => $enabled
                ? "Masuk penilaian ulangan diaktifkan ($synced nilai terisi/diperbarui)"
                : 'Masuk penilaian ulangan dimatikan',
            'penilaian_ulangan' => $enabled,
            'synced' => $synced,
        ]);
    }

    private function syncLessonPaketPenilaian($lesson, $paket): int
    {
        $pendaftar = \App\Models\QuizAttempt::where('quiz_paket_id', $paket->id)
            ->where('status', 'submitted')
            ->whereNotNull('score')
            ->get();

        $synced = 0;
        $sync = new \App\Services\QuizAssessmentSync();
        foreach ($pendaftar as $attempt) {
            $synced += $sync->syncAttemptFromLesson($attempt, $lesson);
        }

        return $synced;
    }

    // ========== Guru Assignment Management ==========

    /**
     * Tanggal pertemuan sebuah lesson — mengikuti jadwal kelas (daftarPertemuan)
     * sesuai posisi/urutan lesson pada kursus.
     */
    private function lessonPertemuanTanggal($lesson): ?string
    {
        return $lesson->pertemuanTanggal();
    }

    private function assertLessonBelongsToCourse($courseId, $lessonId)
    {
        if (!$lessonId) return;
        $lesson = Lesson::find($lessonId);
        if (!$lesson || (int) $lesson->course_id !== (int) $courseId) {
            abort(422, 'Pertemuan tidak sesuai dengan kursus tugas ini.');
        }
    }

    public function lmsAssignments(Request $request, $courseId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $course = Course::findOrFail($courseId);
        $course->can_manage = (int) $course->user_id === (int) $user->id;
        $assignments = LmsAssignment::where('course_id', $courseId)
            ->with('lesson')
            ->with('pakets')
            ->withCount('submissions')
            ->when($request->filled('lesson_id'), fn ($q) => $q->where('lesson_id', $request->integer('lesson_id')))
            ->orderBy('created_at', 'desc')
            ->get();

        $siswaList = collect();
        if ($course->batch_id) {
            $siswaList = Siswa::where('batch_id', $course->batch_id)
                ->where('status', 'AKTIF')
                ->get(['id', 'nama']);
        }

        // format due_date to date only
        $assignments->transform(function ($a) {
            if ($a->due_date) {
                $a->due_date = $a->due_date->format('Y-m-d');
            }
            if ($a->pakets) {
                $a->pakets = $a->pakets->map(fn ($p) => [
                    'id' => $p->id,
                    'title' => $p->title,
                    'questions_count' => $p->questions()->count(),
                    'time_limit_minutes' => $p->time_limit_minutes,
                    'max_attempts' => $p->max_attempts,
                    'passing_score' => (int) $p->passing_score,
                ])->values();
            }
            if ($a->lesson) {
                $a->lesson = ['id' => $a->lesson->id, 'title' => $a->lesson->title, 'sort' => $a->lesson->sort];
            }
            return $a;
        });
        return response()->json([
            'course' => $course,
            'assignments' => $assignments,
            'siswa_list' => $siswaList,
        ]);
    }

    public function lmsStoreAssignment(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $data = $request->validate([
            'course_id' => 'required|exists:lms_courses,id',
            'lesson_id' => 'nullable|exists:lms_lessons,id',
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'due_date' => 'nullable|date',
            'max_score' => 'nullable|integer|min:1|max:999',
            'status' => 'nullable|in:aktif,nonaktif',
            'pakets' => 'nullable|array',
            'pakets.*' => 'exists:quiz_pakets,id',
            'file' => 'nullable|file|mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,txt,jpg,jpeg,png,zip,rar|max:51200',
        ]);

        $this->courseOwnedByGuru($data['course_id'], $user);
        $this->assertLessonBelongsToCourse($data['course_id'], $data['lesson_id'] ?? null);

        if ($request->hasFile('file')) {
            $data['file_path'] = $request->file('file')->store('lms/assignments', 'public');
            $data['file_name'] = $request->file('file')->getClientOriginalName();
        }

        $assignment = LmsAssignment::create(collect($data)->except('pakets')->all());
        if (!empty($data['pakets'])) {
            $assignment->pakets()->attach(array_unique($data['pakets']));
        }
        return response()->json(['assignment' => $assignment->load('pakets')], 201);
    }

    public function lmsUpdateAssignment(Request $request, $id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $assignment = LmsAssignment::findOrFail($id);
        $this->courseOwnedByGuru($assignment->course_id, $user);

        $data = $request->validate([
            'title' => 'sometimes|string|max:255',
            'description' => 'nullable|string',
            'due_date' => 'nullable|date',
            'max_score' => 'nullable|integer|min:1|max:999',
            'status' => 'nullable|in:aktif,nonaktif',
            'lesson_id' => 'nullable|exists:lms_lessons,id',
            'pakets' => 'nullable|array',
            'pakets.*' => 'exists:quiz_pakets,id',
            'file' => 'nullable|file|mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,txt,jpg,jpeg,png,zip,rar|max:51200',
        ]);

        if (array_key_exists('lesson_id', $data)) {
            $this->assertLessonBelongsToCourse($assignment->course_id, $data['lesson_id']);
        }

        if ($request->hasFile('file')) {
            if ($assignment->file_path) {
                Storage::disk('public')->delete($assignment->file_path);
            }
            $data['file_path'] = $request->file('file')->store('lms/assignments', 'public');
            $data['file_name'] = $request->file('file')->getClientOriginalName();
        }

        $assignment->update(collect($data)->except('pakets')->all());
        if (array_key_exists('pakets', $data)) {
            $assignment->pakets()->sync($data['pakets'] ?? []);
        }
        return response()->json(['assignment' => $assignment->fresh()->load('pakets')]);
    }

    public function lmsDeleteAssignment($id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $assignment = LmsAssignment::findOrFail($id);
        $this->courseOwnedByGuru($assignment->course_id, $user);
        if ($assignment->file_path) {
            Storage::disk('public')->delete($assignment->file_path);
        }
        $assignment->delete();

        return response()->json(['message' => 'Assignment deleted']);
    }

    public function lmsAssignmentSubmissions($id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $assignment = LmsAssignment::with('course')->findOrFail($id);
        $submissions = LmsSubmission::where('assignment_id', $id)
            ->with('siswa')
            ->orderBy('created_at', 'desc')
            ->get();

        $siswaList = collect();
        if ($assignment->course->batch_id) {
            $siswaList = Siswa::where('batch_id', $assignment->course->batch_id)
                ->where('status', 'AKTIF')
                ->get(['id', 'nama']);
        }

        return response()->json([
            'assignment' => $assignment,
            'submissions' => $submissions,
            'siswa_list' => $siswaList,
        ]);
    }

    public function lmsGradeSubmission(Request $request, $id)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $data = $request->validate([
            'score' => 'required|numeric|min:0|max:999',
            'feedback' => 'nullable|string',
        ]);

        $submission = LmsSubmission::findOrFail($id);
        $submission->update([
            'score' => $data['score'],
            'feedback' => $data['feedback'] ?? null,
            'graded_at' => now(),
        ]);

        return response()->json(['submission' => $submission->fresh()->load('siswa')]);
    }

    // ========== Student Assignment (via Guru endpoint for now, or in LmsController) ==========

    public function dataSiswa($kelasId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $kelas = KelasSensei::with('batchRelasi')
            ->where('user_id', $user->id)
            ->findOrFail($kelasId);

        $siswa = Siswa::where('batch_id', $kelas->batch_id)
            ->where('status', 'AKTIF')
            ->orderBy('nama')
            ->get(['id', 'nama', 'level']);

        $startDate = Carbon::parse($kelas->tanggal_mulai);
        $endDate = Carbon::parse($kelas->tanggal_selesai);

        $dates = [];
        $current = $startDate->copy();
        while ($current->lte($endDate)) {
            if (!$current->isWeekend()) {
                $dates[] = $current->format('Y-m-d');
            }
            $current->addDay();
        }

        $siswaIds = $siswa->pluck('id');
        $absensiRecords = AbsensiSiswa::whereIn('siswa_id', $siswaIds)
            ->whereBetween('tanggal', [$startDate, $endDate])
            ->get(['siswa_id', 'tanggal', 'status']);

        $absensiMap = [];
        foreach ($absensiRecords as $a) {
            $absensiMap[$a->siswa_id][$a->tanggal->format('Y-m-d')] = $a->status;
        }

        $result = $siswa->map(function ($s) use ($absensiMap, $kelas) {
            return [
                'id' => $s->id,
                'nama' => $s->nama,
                'level' => $s->level ?: $kelas->level,
                'absensi' => $absensiMap[$s->id] ?? [],
            ];
        });

        return response()->json([
            'kelas' => $kelas,
            'siswa' => $result,
            'dates' => $dates,
        ]);
    }

    public function penilaianHarian($kelasId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $kelas = KelasSensei::with('batchRelasi')
            ->where('user_id', $user->id)
            ->findOrFail($kelasId);

        $siswaList = Siswa::where('batch_id', $kelas->batch_id)
            ->where('status', 'AKTIF')
            ->orderBy('nama')
            ->get(['id', 'nama', 'level']);

        $startDate = Carbon::parse($kelas->tanggal_mulai);
        $endDate = Carbon::parse($kelas->tanggal_selesai);

        $dates = [];
        $current = $startDate->copy();
        while ($current->lte($endDate)) {
            if (!$current->isWeekend()) {
                $dates[] = $current->format('Y-m-d');
            }
            $current->addDay();
        }

        $siswaIds = $siswaList->pluck('id');
        $statusRecords = DailyAssessmentStatus::whereIn('siswa_id', $siswaIds)
            ->whereBetween('tanggal', [$startDate, $endDate])
            ->get(['siswa_id', 'tanggal', 'is_terisi', 'user_id', 'catatan']);

        $statusMap = [];
        foreach ($statusRecords as $r) {
            $key = $r->siswa_id . '_' . $r->tanggal->format('Y-m-d');
            $statusMap[$key] = [
                'is_terisi' => $r->is_terisi,
                'catatan' => $r->catatan,
            ];
        }

        $siswaResult = $siswaList->map(function ($s) use ($statusMap, $dates, $kelas) {
            $dailyStatus = [];
            foreach ($dates as $d) {
                $key = $s->id . '_' . $d;
                $dailyStatus[$d] = $statusMap[$key] ?? ['is_terisi' => false, 'catatan' => null];
            }
            return [
                'id' => $s->id,
                'nama' => $s->nama,
                'level' => $s->level ?: $kelas->level,
                'daily_status' => $dailyStatus,
            ];
        });

        return response()->json([
            'kelas' => $kelas,
            'siswa' => $siswaResult,
            'dates' => $dates,
        ]);
    }

    public function penilaianRekap($kelasId, Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $kelas = KelasSensei::with('batchRelasi')
            ->where('user_id', $user->id)
            ->findOrFail($kelasId);

        $startDate = $request->date_from ? Carbon::parse($request->date_from) : Carbon::parse($kelas->tanggal_mulai);
        $endDate = $request->date_to ? Carbon::parse($request->date_to) : Carbon::parse($kelas->tanggal_selesai);

        $siswaList = Siswa::where('batch_id', $kelas->batch_id)
            ->where('status', 'AKTIF')
            ->orderBy('nama')
            ->get(['id', 'nama', 'level']);

        $siswaIds = $siswaList->pluck('id');

        $categories = AssessmentCategory::where('level', $kelas->level)
            ->with('components')
            ->orderBy('urutan')
            ->get();

        $componentIds = $categories->flatMap->components->pluck('id');

        $assessments = StudentAssessment::whereIn('siswa_id', $siswaIds)
            ->whereIn('component_id', $componentIds)
            ->whereBetween('tanggal', [$startDate, $endDate])
            ->whereNotNull('nilai')
            ->get();

        $dates = [];
        $current = $startDate->copy();
        while ($current->lte($endDate)) {
            if (!$current->isWeekend()) {
                $dates[] = $current->format('Y-m-d');
            }
            $current->addDay();
        }

        $siswaResult = $siswaList->map(function ($s) use ($assessments, $categories, $dates) {
            $siswaAssessments = $assessments->where('siswa_id', $s->id);

            $perKategori = [];
            $totalNilai = 0;
            $totalCount = 0;

            foreach ($categories as $cat) {
                $catComponents = [];
                $catTotal = 0;
                $catCount = 0;

                foreach ($cat->components as $comp) {
                    $compAssessments = $siswaAssessments->where('component_id', $comp->id);
                    $scores = $compAssessments->pluck('nilai')->map(fn($v) => (float) $v);

                    if ($scores->isNotEmpty()) {
                        $compAvg = round($scores->avg(), 1);
                        $catTotal += $scores->sum();
                        $catCount += $scores->count();
                    } else {
                        $compAvg = null;
                    }

                    $catComponents[] = [
                        'id' => $comp->id,
                        'nama' => $comp->sub_komponen,
                        'rata_rata' => $compAvg,
                        'total_nilai' => $scores->count(),
                    ];
                }

                $catAvg = $catCount > 0 ? round($catTotal / $catCount, 1) : null;
                $totalNilai += $catTotal;
                $totalCount += $catCount;

                $perKategori[] = [
                    'id' => $cat->id,
                    'nama' => $cat->nama_kategori,
                    'rata_rata' => $catAvg,
                    'total_nilai' => $catCount,
                    'components' => $catComponents,
                ];
            }

            $overallAvg = $totalCount > 0 ? round($totalNilai / $totalCount, 1) : null;

            return [
                'id' => $s->id,
                'nama' => $s->nama,
                'level' => $s->level,
                'rata_rata' => $overallAvg,
                'total_nilai' => $totalCount,
                'per_kategori' => $perKategori,
            ];
        });

        $sorted = $siswaResult->sortByDesc('rata_rata')->values();

        return response()->json([
            'kelas' => $kelas,
            'categories' => $categories->map(fn($c) => ['id' => $c->id, 'nama' => $c->nama_kategori, 'components' => $c->components->map(fn($co) => ['id' => $co->id, 'nama' => $co->sub_komponen])]),
            'siswa' => $sorted,
            'dates' => $dates,
            'date_from' => $startDate->format('Y-m-d'),
            'date_to' => $endDate->format('Y-m-d'),
        ]);
    }

    public function simpanPenilaianHarian(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $request->validate([
            'siswa_id' => 'required|exists:siswas,id',
            'kelas_sensei_id' => 'required|exists:kelas_sensei,id',
            'tanggal' => 'required|date',
            'is_terisi' => 'required|boolean',
            'catatan' => 'nullable|string',
        ]);

        $kelas = KelasSensei::findOrFail($request->kelas_sensei_id);
        if ($kelas->user_id !== $user->id) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        $status = DailyAssessmentStatus::updateOrCreate(
            [
                'siswa_id' => $request->siswa_id,
                'tanggal' => $request->tanggal,
            ],
            [
                'kelas_sensei_id' => $request->kelas_sensei_id,
                'is_terisi' => $request->is_terisi,
                'user_id' => $user->id,
                'catatan' => $request->catatan,
            ]
        );

        $siswa = Siswa::find($request->siswa_id);

        // Also sync with student_assessments if needed
        if ($request->is_terisi && $request->filled('scores')) {
            $batchId = $kelas->batch_id;
            foreach ($request->scores as $score) {
                \App\Models\StudentAssessment::updateOrCreate(
                    [
                        'component_id' => $score['component_id'],
                        'siswa_id' => $request->siswa_id,
                        'batch_id' => $batchId,
                        'tanggal' => $request->tanggal,
                    ],
                    [
                        'user_id' => $user->id,
                        'nilai' => $score['nilai'] ?? null,
                        'sumber' => 'manual',
                    ]
                );
            }
        }

        return response()->json([
            'success' => true,
            'message' => $request->is_terisi ? 'Penilaian terisi' : 'Penilaian dikosongkan',
            'data' => $status,
        ]);
    }

    public function profile()
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }
        $guru = Guru::where('user_id', $user->id)->first();

        $totalKelas = KelasSensei::where('user_id', $user->id)->count();

        return response()->json([
            'guru' => $guru,
            'user' => $user,
            'total_kelas' => $totalKelas,
        ]);
    }

    public function batchDanNilai()
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $today = now()->toDateString();

        $kelasList = KelasSensei::where('user_id', $user->id)
            ->with('batchRelasi')
            ->orderBy('created_at', 'desc')
            ->get();

        $batchMap = [];
        foreach ($kelasList as $k) {
            if (!$k->batch_id) continue;
            if (!isset($batchMap[$k->batch_id])) {
                $batchMap[$k->batch_id] = [
                    'id' => $k->batchRelasi->id ?? $k->batch_id,
                    'nama_batch' => $k->batchRelasi->nama_batch ?? 'Batch #' . $k->batch_id,
                    'levels' => [],
                ];
            }
            $lvl = $k->level;
            if ($lvl && !in_array($lvl, $batchMap[$k->batch_id]['levels'])) {
                $batchMap[$k->batch_id]['levels'][] = $lvl;
            }
        }

        $batchIds = array_keys($batchMap);
        $siswaPerBatch = Siswa::whereIn('batch_id', $batchIds)->count();

        $totalSiswaPerBatch = Siswa::whereIn('batch_id', $batchIds)
            ->selectRaw('batch_id, COUNT(*) as total')
            ->groupBy('batch_id')
            ->pluck('total', 'batch_id');

        $allLevels = ['1', '2', '3', '4'];

        $categoriesByLevel = \App\Models\AssessmentCategory::with('components')->get()->groupBy('level');

        $assessmentsByBatch = \App\Models\StudentAssessment::where('user_id', $user->id)
            ->whereIn('batch_id', $batchIds)
            ->whereNotNull('nilai')
            ->get()
            ->groupBy('batch_id');

        $results = [];
        foreach ($batchMap as $batchId => $batch) {
            $batchAssessments = $assessmentsByBatch[$batchId] ?? collect();
            $levelsData = [];

            foreach ($batch['levels'] as $lvl) {
                $categories = $categoriesByLevel[$lvl] ?? collect();
                $categoriesData = [];

                foreach ($categories as $cat) {
                    $componentIds = $cat->components->pluck('id');
                    $catAssessments = $batchAssessments->whereIn('component_id', $componentIds);

                    $componentsData = [];
                    foreach ($cat->components as $comp) {
                        $compScores = $catAssessments->where('component_id', $comp->id)->pluck('nilai')->filter()->values();
                        $componentsData[] = [
                            'nama' => $comp->sub_komponen,
                            'avg' => $compScores->isNotEmpty() ? round($compScores->avg(), 1) : null,
                            'total_penilaian' => $compScores->count(),
                        ];
                    }

                    $catScores = $catAssessments->pluck('nilai')->filter()->values();
                    $categoriesData[] = [
                        'nama' => $cat->nama_kategori,
                        'avg' => $catScores->isNotEmpty() ? round($catScores->avg(), 1) : null,
                        'total_penilaian' => $catScores->count(),
                        'components' => $componentsData,
                    ];
                }

                $levelScores = $batchAssessments->filter(function ($a) use ($lvl, $categoriesByLevel) {
                    $catIds = ($categoriesByLevel[$lvl] ?? collect())->pluck('components')->flatten()->pluck('id');
                    return $catIds->contains($a->component_id);
                })->pluck('nilai')->filter()->values();

                $levelsData[] = [
                    'level' => $lvl,
                    'avg' => $levelScores->isNotEmpty() ? round($levelScores->avg(), 1) : null,
                    'total_penilaian' => $levelScores->count(),
                    'categories' => $categoriesData,
                ];
            }

            $results[] = [
                'id' => $batch['id'],
                'nama_batch' => $batch['nama_batch'],
                'total_siswa' => $totalSiswaPerBatch[$batchId] ?? 0,
                'levels' => $levelsData,
            ];
        }

        return response()->json([
            'batches' => $results,
        ]);
    }

    public function rankingBatch($batchId)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $batch = \App\Models\Batch::find($batchId);
        if (!$batch) {
            return response()->json(['message' => 'Batch not found'], 404);
        }

        $siswaList = Siswa::where('batch_id', $batchId)
            ->where('status', 'AKTIF')
            ->orderBy('nama')
            ->get(['id', 'nama', 'level']);

        $siswaIds = $siswaList->pluck('id');

        $assessments = \App\Models\StudentAssessment::where('batch_id', $batchId)
            ->whereIn('siswa_id', $siswaIds)
            ->whereNotNull('nilai')
            ->with('component.category')
            ->get();

        $rankings = [];
        foreach ($siswaList as $siswa) {
            $siswaAssessments = $assessments->where('siswa_id', $siswa->id);
            $scores = $siswaAssessments->pluck('nilai')->map(fn($v) => (float) $v);
            $avg = $scores->isNotEmpty() ? round($scores->avg(), 1) : null;

            $levelGroups = $siswaAssessments->groupBy(fn($a) => $a->component->category->level ?? 'Umum');
            $levelScores = [];
            foreach ($levelGroups as $lvl => $items) {
                $lvlScores = $items->pluck('nilai')->map(fn($v) => (float) $v);
                $levelScores[] = [
                    'level' => $lvl,
                    'avg' => $lvlScores->isNotEmpty() ? round($lvlScores->avg(), 1) : null,
                    'total' => $lvlScores->count(),
                ];
            }

            $rankings[] = [
                'siswa_id' => $siswa->id,
                'nama' => $siswa->nama,
                'level' => $siswa->level,
                'rata_rata' => $avg,
                'total_nilai' => $scores->count(),
                'levels' => $levelScores,
            ];
        }

        usort($rankings, function ($a, $b) {
            if ($a['rata_rata'] === null && $b['rata_rata'] === null) return 0;
            if ($a['rata_rata'] === null) return 1;
            if ($b['rata_rata'] === null) return -1;
            return $b['rata_rata'] <=> $a['rata_rata'];
        });

        foreach ($rankings as $i => &$r) {
            $r['rank'] = $r['rata_rata'] !== null ? $i + 1 : null;
        }

        return response()->json([
            'batch' => [
                'id' => $batch->id,
                'nama_batch' => $batch->nama_batch,
            ],
            'rankings' => $rankings,
        ]);
    }

    public function storeLevelEvaluation(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $data = $request->validate([
            'siswa_id' => 'required|exists:siswas,id',
            'batch_id' => 'required|exists:batches,id',
            'level' => 'required|string',
            'evaluasi' => 'nullable|string|max:2000',
        ]);

        $evaluation = \App\Models\LevelEvaluation::updateOrCreate(
            [
                'siswa_id' => $data['siswa_id'],
                'batch_id' => $data['batch_id'],
                'level' => $data['level'],
            ],
            [
                'user_id' => $user->id,
                'evaluasi' => $data['evaluasi'],
            ]
        );

        return response()->json(['evaluation' => $evaluation], 201);
    }

    public function getLevelEvaluations(Request $request, $batchId, $level)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) return response()->json(['message' => 'Unauthenticated'], 401);

        $evaluations = \App\Models\LevelEvaluation::where('batch_id', $batchId)
            ->where('level', $level)
            ->get()
            ->keyBy('siswa_id');

        $result = [];
        foreach ($evaluations as $siswaId => $ev) {
            $result[$siswaId] = [
                'evaluasi' => $ev->evaluasi,
                'updated_at' => $ev->updated_at,
            ];
        }

        return response()->json(['evaluations' => $result]);
    }
}
