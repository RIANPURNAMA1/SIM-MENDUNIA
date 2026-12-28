<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Auth;
use App\Http\Controllers\TaskController;
use App\Http\Controllers\ProjectListsController;
use App\Http\Controllers\WaWebhookController;
use App\Http\Controllers\WaGatewayController;
use App\Http\Controllers\KaryawanController;
use App\Http\Controllers\DivisiController;
use App\Http\Controllers\CabangController;
use App\Http\Controllers\ShiftController;
use App\Http\Controllers\ShiftJadwalController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\Absensi\AbsensiController;
use App\Http\Controllers\Absensi\KehadiranController;
use App\Http\Controllers\Absensi\KehadiranKhususController;
use App\Http\Controllers\Absensi\RekapController;
use App\Http\Controllers\Absensi\RekapJadwalShiftController;
use App\Http\Controllers\Absensi\RekapKehadiranSenseiController;
use App\Http\Controllers\Absensi\KehadiranSenseiController;
use App\Http\Controllers\IzinController;
use App\Http\Controllers\IzinSenseiController;
use App\Http\Controllers\LemburController;
use App\Http\Controllers\HariLiburController;
use App\Http\Controllers\MonitoringController;
use App\Http\Controllers\GuruController;
use App\Http\Controllers\PengajuanGajiController;
use App\Http\Controllers\Admin\AgendaController as AdminAgendaController;
use App\Http\Controllers\Absensi\JadwalLevelController;
use App\Http\Controllers\SiswaController;
use App\Http\Controllers\BatchController;
use App\Http\Controllers\PenilaianController;
use App\Http\Controllers\AiChatController;
use App\Http\Controllers\Absensi\AbsensiSiswaController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\PengaturanController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\ProductCategoryController;
use App\Http\Controllers\AffiliateLinkController;
use App\Http\Controllers\PendaftaranController;
use App\Http\Controllers\AffiliateDashboardController;
use App\Http\Controllers\BiayaController;
use App\Http\Controllers\SiswaDashboardController;
use App\Http\Controllers\GuruDashboardController;
use App\Http\Controllers\GuruMateriController;
use App\Http\Controllers\PertemuanController;
use App\Http\Controllers\Api\CouponController;
use App\Http\Controllers\CompanyProfileController;
use App\Http\Controllers\AdminCabangController;
use App\Http\Controllers\ManagerCabangController;
use App\Http\Controllers\AdminMutasiController;
use App\Http\Controllers\PengeluaranController;
use App\Http\Controllers\LmsController;
use App\Http\Controllers\QuizController;
use App\Http\Controllers\QuizReferenceController;
use App\Http\Controllers\GuruQuizController;
use App\Http\Controllers\AdminQuizController;
use App\Http\Controllers\AdminMateriController;
use App\Http\Controllers\Api\LoginLogController;
use App\Http\Controllers\RaportController;
use App\Http\Controllers\BlogController;
use App\Http\Controllers\VisitorController;

// ========== API Auth (Sanctum) ==========
// KEAMANAN: batasi percobaan (anti brute-force password / OTP).
Route::middleware('throttle:10,1')->group(function () {
    Route::post('/auth/login',    [AuthController::class, 'loginApi']);
    Route::post('/auth/register', [AuthController::class, 'registerApi']);
    Route::post('/auth/forgot-password', [AuthController::class, 'forgotPasswordApi']);
    Route::post('/auth/verify-otp',      [AuthController::class, 'verifyOtpApi']);
    Route::post('/auth/reset-password',  [AuthController::class, 'resetPasswordApi']);
});

// Verifikasi sertifikat: sengaja DI LUAR auth:sanctum supaya penerima
// sertifikat (yang belum punya akun) tetap bisa memeriksa keasliannya.
Route::get('/sertifikat/verify/{kode}', [QuizController::class, 'verifikasiSertifikat']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/user',   [AuthController::class, 'userApi']);
    Route::post('/auth/logout',[AuthController::class, 'logoutApi']);
    Route::post('/profile/update', [ProfileController::class, 'apiUpdate']);
    Route::post('/profile/password', [ProfileController::class, 'apiChangePassword']);
    Route::get('/login-logs', [LoginLogController::class, 'index']);
});

Route::post('/auth/register-affiliate', [AuthController::class, 'registerAffiliate'])->middleware('throttle:10,1');

Route::post('/logout', function (Request $request) {
    if (Auth::check()) {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
    }
    return response()->json(['message' => 'Logout berhasil']);
});

// Webhook WhatsApp (StarSender) — diverifikasi di controller via secret.
Route::post('/wa-webhook', [WaWebhookController::class, 'handle']);

// Webhook dari service WhatsApp Gateway internal (Baileys) — diverifikasi via X-Webhook-Secret
Route::post('/wa-gateway/webhook', [WaGatewayController::class, 'webhook']);

// Absensi Karyawan (mobile-friendly)
Route::prefix('absensi-karyawan')->middleware('auth:sanctum')->group(function () {
    Route::get('/cek', [AbsensiController::class, 'apiCek']);
    Route::post('/masuk', [AbsensiController::class, 'apiMasuk']);
    Route::post('/pulang', [AbsensiController::class, 'apiPulang']);
    Route::get('/riwayat', [AbsensiController::class, 'apiRiwayat']);
    Route::get('/stats-hari-ini', [AbsensiController::class, 'apiStatsHariIni']);
    Route::get('/grafik-mingguan', [AbsensiController::class, 'apiGrafikMingguan']);
    Route::get('/shift-saya', [AbsensiController::class, 'apiShiftSaya']);
    Route::post('/scan-qr', [AbsensiController::class, 'scanQrApi']);
});

// Referensi cabang: dipakai juga oleh form kandidat, cukup wajib login.
Route::get('/cabang', [CabangController::class, 'apiList'])->middleware('auth:sanctum');

// KEAMANAN: sebelumnya grup ini terbuka tanpa login ("tanpa auth untuk
// development"). Sekarang wajib login sebagai pengguna internal.
Route::middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::get('/tasks', [TaskController::class, 'index']);
    Route::post('/tasks/store', [TaskController::class, 'store']);

    // API Karyawan
    Route::prefix('karyawan')->group(function () {
        Route::get('/', [KaryawanController::class, 'apiIndex']);
        Route::get('/{id}', [KaryawanController::class, 'apiShow']);
        Route::post('/', [KaryawanController::class, 'store']);
        Route::post('/{id}', [KaryawanController::class, 'update']);
        Route::delete('/{id}', [KaryawanController::class, 'destroy']);
        Route::patch('/{id}/toggle-status', [KaryawanController::class, 'toggleStatus']);
        Route::patch('/{id}/toggle-khusus', [KaryawanController::class, 'toggleKhusus']);
    });

    // CRUD Divisi
    Route::get('/divisi', [DivisiController::class, 'apiList']);
    Route::post('/divisi', [DivisiController::class, 'store']);
    Route::put('/divisi/{id}', [DivisiController::class, 'update']);
    Route::delete('/divisi/{id}', [DivisiController::class, 'destroy']);

    // CRUD Cabang
    Route::post('/cabang', [CabangController::class, 'apiStore']);
    Route::put('/cabang/{id}', [CabangController::class, 'apiUpdate']);
    Route::delete('/cabang/{id}', [CabangController::class, 'apiDestroy']);
    Route::post('/cabang/{id}/sync-penempatan', [CabangController::class, 'syncPenempatan']);

    // CRUD Shift
    Route::get('/shift', [ShiftController::class, 'apiIndex']);
    Route::post('/shift', [ShiftController::class, 'store']);
    Route::get('/shift/{id}', [ShiftController::class, 'show']);
    Route::put('/shift/{id}', [ShiftController::class, 'update']);
    Route::delete('/shift/{id}', [ShiftController::class, 'destroy']);

    // CRUD ShiftJadwal
    Route::prefix('shift-jadwal')->group(function () {
        Route::get('/{userId}', [ShiftJadwalController::class, 'getJadwalKaryawan']);
        Route::post('/', [ShiftJadwalController::class, 'store']);
        Route::post('/multiple', [ShiftJadwalController::class, 'createMultiple']);
        Route::delete('/{id}', [ShiftJadwalController::class, 'destroy']);
    });

    // User management
    Route::prefix('user')->middleware('role:HR,MANAGER,ADMIN,ADMIN_PUSAT')->group(function () {
        Route::get('/', [UserController::class, 'apiIndex']);
        Route::post('/', [UserController::class, 'apiStore']);
        Route::put('/{id}', [UserController::class, 'apiUpdate']);
        Route::patch('/{id}/toggle-status', [KaryawanController::class, 'toggleStatus']);
        Route::delete('/{id}', [UserController::class, 'destroy']);
    });
});

// Kehadiran
Route::prefix('kehadiran')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::get('/', [KehadiranController::class, 'apiIndex']);
    Route::post('/update-status', [KehadiranController::class, 'updateStatusApi']);
});

// Kehadiran Khusus
Route::prefix('kehadiran-khusus')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::get('/', [KehadiranKhususController::class, 'apiIndex']);
    Route::post('/update-status', [KehadiranKhususController::class, 'updateStatusApi']);
});

// Izin & Cuti
// List/approve/reject sebelumnya terbuka tanpa autentikasi — siapa pun bisa
// menyetujui pengajuan. Sekarang wajib login, dan approve/reject dibatasi
// ke peran pengelola (HR/Manager/Guru/Admin).
Route::prefix('izin')->middleware('auth:sanctum')->group(function () {
    Route::get('/', [IzinController::class, 'apiIndex']);
    Route::post('/', [IzinController::class, 'apiStore']);
    Route::post('/{id}/approve', [IzinController::class, 'apiApprove'])->middleware('internal');
    Route::post('/{id}/reject', [IzinController::class, 'apiReject'])->middleware('internal');
});

// Izin Sensei (pengajuan izin mengajar & pengganti sementara)
Route::prefix('izin-sensei')->middleware('auth:sanctum')->group(function () {
    Route::get('/meta', [IzinSenseiController::class, 'meta']);
    Route::get('/jadwal', [IzinSenseiController::class, 'jadwal']);
    Route::get('/pengganti', [IzinSenseiController::class, 'pengganti']);
    Route::get('/', [IzinSenseiController::class, 'index']);
    Route::post('/', [IzinSenseiController::class, 'store']);

    Route::middleware('role:HR,MANAGER,ADMIN,ADMIN_CABANG,MANAGER_CABANG,ADMIN_PUSAT')->group(function () {
        Route::post('/{id}/approve', [IzinSenseiController::class, 'approve']);
        Route::post('/{id}/reject', [IzinSenseiController::class, 'reject']);
    });
});

// Lembur
Route::prefix('lembur')->group(function () {
    Route::get('/', [LemburController::class, 'apiIndex'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/store', [LemburController::class, 'apiStore'])->middleware('auth:sanctum');
    Route::get('/aktif', [LemburController::class, 'apiAktif'])->middleware('auth:sanctum');
    Route::get('/saya', [LemburController::class, 'apiSaya'])->middleware('auth:sanctum');
    Route::post('/{id}/status', [LemburController::class, 'apiUpdateStatus'])->middleware(['auth:sanctum', 'internal']);
});

// Hari Libur
Route::prefix('hari-libur')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::get('/', [HariLiburController::class, 'apiIndex']);
    Route::post('/', [HariLiburController::class, 'apiStore']);
    Route::delete('/{id}', [HariLiburController::class, 'apiDestroy']);
});

// Rekap Absensi
Route::get('/rekap-absensi', [RekapController::class, 'apiRekap'])->middleware(['auth:sanctum', 'internal']);

// Rekap Jadwal Shift
Route::prefix('rekap-jadwal-shift')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::get('/{userId}', [RekapJadwalShiftController::class, 'getData']);
    Route::post('/update-status', [RekapJadwalShiftController::class, 'updateStatus']);
});

// Monitoring Lokasi
Route::get('/monitoring-lokasi', [MonitoringController::class, 'apiMonitoring'])->middleware('auth:sanctum');

// Data Agenda
Route::get('/data-agenda', [AdminAgendaController::class, 'apiIndex'])->middleware(['auth:sanctum', 'internal']);

// Rekap Kehadiran Sensei
Route::prefix('rekap-kehadiran-sensei')->middleware('auth:sanctum')->group(function () {
    Route::get('/', [RekapKehadiranSenseiController::class, 'apiIndex']);
    Route::get('/table-data', [RekapKehadiranSenseiController::class, 'tableData']);
    Route::get('/riwayat/{userId}', [RekapKehadiranSenseiController::class, 'riwayatKelas']);
    Route::get('/{userId}', [RekapKehadiranSenseiController::class, 'getData']);
    Route::post('/update-status', [RekapKehadiranSenseiController::class, 'updateStatus']);
});

// Kehadiran Sensei
Route::prefix('kehadiran-sensei')->middleware('auth:sanctum')->group(function () {
    Route::get('/', [KehadiranSenseiController::class, 'apiIndex']);
    Route::get('/kelas/{userId}', [KehadiranSenseiController::class, 'getKelasByUser']);
    Route::post('/update-status', [KehadiranSenseiController::class, 'apiUpdateStatus']);
    Route::get('/riwayat/{userId}/{kelasId}', [KehadiranSenseiController::class, 'getRiwayat']);
});

// Guru
Route::prefix('guru')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::get('/', [GuruController::class, 'apiIndex']);
    Route::post('/', [GuruController::class, 'store']);
    Route::delete('/{id}', [GuruController::class, 'destroy']);
});

// Pengajuan Gaji
Route::get('/guru/gaji/eligibility', [PengajuanGajiController::class, 'eligibility'])->middleware('auth:sanctum');
Route::post('/guru/gaji', [PengajuanGajiController::class, 'store'])->middleware('auth:sanctum');
Route::prefix('gaji')->middleware('auth:sanctum')->group(function () {
    Route::get('/', [PengajuanGajiController::class, 'index']);
    Route::post('/{id}/status', [PengajuanGajiController::class, 'updateStatus'])
        ->middleware('role:HR,MANAGER,ACCOUNTING,ADMIN_CABANG,MANAGER_CABANG,ADMIN_PUSAT');
});

// Kelas Sensei
Route::prefix('kelas-sensei')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::get('/', [KehadiranSenseiController::class, 'apiKelasIndex']);
    Route::post('/', [KehadiranSenseiController::class, 'apiKelasStore']);
    Route::put('/{id}', [KehadiranSenseiController::class, 'apiKelasUpdate']);
    Route::delete('/{id}', [KehadiranSenseiController::class, 'apiKelasDestroy']);
});

// Jadwal Level
Route::prefix('jadwal-level')->group(function () {
    Route::get('/', [JadwalLevelController::class, 'apiIndex'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/', [JadwalLevelController::class, 'store'])->middleware(['auth:sanctum', 'internal']);
    Route::delete('/{batchId}/{level}', [JadwalLevelController::class, 'destroy'])->middleware(['auth:sanctum', 'internal']);

    // Approval jadwal level (MANAGER/HR/ADMIN)
    Route::middleware(['role:MANAGER,HR,ADMIN'])->group(function () {
        Route::get('/pending-count', [JadwalLevelController::class, 'pendingCount']);
        Route::post('/{batchId}/{level}/approve', [JadwalLevelController::class, 'approve']);
        Route::post('/{batchId}/{level}/reject', [JadwalLevelController::class, 'reject']);
    });
});

// Siswa
Route::prefix('siswa')->group(function () {
    Route::get('/', [SiswaController::class, 'apiIndex'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/', [SiswaController::class, 'store'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/bulk-delete', [SiswaController::class, 'bulkDelete'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/bulk-update-shift', [SiswaController::class, 'bulkUpdateShift'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/import', [SiswaController::class, 'import'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/import-ai', [SiswaController::class, 'importAi'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/profile', [SiswaDashboardController::class, 'updateProfile'])->middleware('auth:sanctum');
    Route::post('/data-diri', [SiswaDashboardController::class, 'storeDataDiri'])->middleware('auth:sanctum');
    Route::post('/data-diri/dokumen', [SiswaDashboardController::class, 'uploadDokumenDataDiri'])->middleware('auth:sanctum');
    Route::get('/absensi-saya', [SiswaDashboardController::class, 'absensiSaya'])->middleware('auth:sanctum');
    Route::get('/siswa-batches', [SiswaDashboardController::class, 'siswaBatches'])->middleware('auth:sanctum');
    Route::get('/nilai-saya/{batchId}', [SiswaDashboardController::class, 'nilaiSaya'])->middleware('auth:sanctum');
    Route::get('/nilai-lms', [SiswaDashboardController::class, 'nilaiLms'])->middleware('auth:sanctum');
    Route::get('/evaluations', [SiswaDashboardController::class, 'evaluations'])->middleware('auth:sanctum');
    Route::post('/evaluasi-guru', [SiswaDashboardController::class, 'storeStudentEvaluation'])->middleware('auth:sanctum');
    Route::get('/evaluasi-guru', [SiswaDashboardController::class, 'getStudentEvaluations'])->middleware('auth:sanctum');
    Route::post('/scan-qr', [AbsensiController::class, 'scanQrSiswa'])->middleware('auth:sanctum');
    Route::get('/kontrak', [\App\Http\Controllers\KontrakController::class, 'siswaIndex'])->middleware('auth:sanctum');
    Route::post('/kontrak/{id}/upload', [\App\Http\Controllers\KontrakController::class, 'uploadTandaTangan'])->middleware('auth:sanctum');
    Route::post('/{id}', [SiswaController::class, 'update'])->middleware(['auth:sanctum', 'internal']);
    Route::delete('/{id}', [SiswaController::class, 'destroy'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/{id}/toggle-status', [SiswaController::class, 'toggleStatus'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/{id}/buatkan-akun', [SiswaController::class, 'buatkanAkun'])->middleware(['auth:sanctum', 'role:HR,MANAGER,ADMIN,ADMIN_PUSAT']);
    Route::post('/{id}/level-status', [SiswaController::class, 'updateLevelStatus'])->middleware(['auth:sanctum', 'internal']);
    Route::post('/{id}/auto-level-status', [SiswaController::class, 'autoLevelStatus'])->middleware(['auth:sanctum', 'internal']);
});

// Batch
Route::get('/batches', [BatchController::class, 'apiIndex'])->middleware('auth:sanctum');
Route::prefix('batches')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::post('/', [BatchController::class, 'store']);
    Route::post('/bulk', [BatchController::class, 'bulkStore']);
    Route::put('/{id}', [BatchController::class, 'update']);
    Route::delete('/{id}', [BatchController::class, 'destroy']);
    Route::post('/{id}/toggle-status', [BatchController::class, 'toggleStatus']);
    Route::post('/{id}/toggle-penuh', [BatchController::class, 'togglePenuh']);
});

// Kontrak Kandidat (upload per cabang)
Route::prefix('kontrak')->middleware('auth:sanctum')->group(function () {
    Route::get('/', [\App\Http\Controllers\KontrakController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\KontrakController::class, 'store']);
    Route::delete('/{id}', [\App\Http\Controllers\KontrakController::class, 'destroy']);
});

// Raport Siswa
Route::prefix('raport')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::get('/{batchId}/levels', [RaportController::class, 'levels']);
    Route::get('/{batchId}/{level}', [RaportController::class, 'students']);
});

// Absensi Siswa
Route::prefix('absensi-siswa')->middleware('auth:sanctum')->group(function () {
    Route::get('/', [AbsensiSiswaController::class, 'apiIndex']);
    Route::post('/', [AbsensiSiswaController::class, 'store']);
    Route::post('/mass', [AbsensiSiswaController::class, 'massStore']);
    Route::put('/{id}', [AbsensiSiswaController::class, 'update']);
    Route::get('/siswa-by-kelas', [AbsensiSiswaController::class, 'dataSiswaByKelas']);
    Route::get('/rekap', [AbsensiSiswaController::class, 'apiRekap']);
    Route::get('/rekap/export-excel', [AbsensiSiswaController::class, 'exportExcel']);
    Route::get('/rekap/export-pdf', [AbsensiSiswaController::class, 'exportPdf']);
    Route::get('/cek', [AbsensiSiswaController::class, 'cekAbsensiSiswa']);
    Route::get('/{siswa}/kalender', [AbsensiSiswaController::class, 'kalenderJson']);
});

// Penilaian
Route::prefix('penilaian')->middleware('auth:sanctum')->group(function () {
    Route::get('/', [PenilaianController::class, 'apiIndex']);
    Route::get('/matrix', [PenilaianController::class, 'apiMatrixIndex']);
    Route::get('/day-detail', [PenilaianController::class, 'dayDetail']);
    Route::post('/', [PenilaianController::class, 'apiStore']);
    Route::get('/rekap', [PenilaianController::class, 'apiRekapPenilaian']);
    Route::post('/student-assessment/store', [PenilaianController::class, 'apiStoreStudentAssessment']);
    Route::post('/student-assessment/delete', [PenilaianController::class, 'apiDeleteStudentAssessment']);
    Route::put('/{id}', [PenilaianController::class, 'apiUpdate']);
    Route::delete('/{id}', [PenilaianController::class, 'apiDestroy']);
});

// Pengaturan WA
Route::prefix('pengaturan-wa')->middleware(['auth:sanctum', 'role:HR,MANAGER,ADMIN,ADMIN_PUSAT'])->group(function () {
    Route::get('/', [PengaturanController::class, 'apiIndex']);
    Route::post('/', [PengaturanController::class, 'apiUpdate']);
});

// Company Profile
Route::prefix('company-profile')->group(function () {
    Route::get('/', [CompanyProfileController::class, 'show']);
    Route::post('/', [CompanyProfileController::class, 'update'])->middleware(['auth:sanctum', 'role:HR,MANAGER,ADMIN,ADMIN_PUSAT']);
});

// AI Chat
Route::prefix('ai-chat')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::post('/send', [AiChatController::class, 'send']);
    Route::post('/ask', [AiChatController::class, 'ask']);
});

// Data referensi
Route::get('/shift-aktif', [ShiftController::class, 'apiAktif'])->middleware('auth:sanctum');

// ========== Affiliate & Program ==========
Route::prefix('products')->group(function () {
    Route::get('/', [ProductController::class, 'index'])->middleware('auth:sanctum');
    Route::get('/public/{slug}', [ProductController::class, 'showBySlug']);
    Route::post('/', [ProductController::class, 'store'])->middleware(['auth:sanctum', 'internal']);
    Route::get('/{id}', [ProductController::class, 'show'])->middleware('auth:sanctum');
    Route::put('/{id}', [ProductController::class, 'update'])->middleware(['auth:sanctum', 'internal']);
    Route::delete('/{id}', [ProductController::class, 'destroy'])->middleware(['auth:sanctum', 'internal']);
});

Route::prefix('product-categories')->group(function () {
    Route::get('/', [ProductCategoryController::class, 'index'])->middleware('auth:sanctum');
    Route::post('/', [ProductCategoryController::class, 'store'])->middleware(['auth:sanctum', 'internal']);
    Route::put('/{id}', [ProductCategoryController::class, 'update'])->middleware(['auth:sanctum', 'internal']);
    Route::delete('/{id}', [ProductCategoryController::class, 'destroy'])->middleware(['auth:sanctum', 'internal']);
});

Route::prefix('affiliate-links')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::get('/', [AffiliateLinkController::class, 'index']);
    Route::post('/', [AffiliateLinkController::class, 'store']);
    Route::get('/{id}', [AffiliateLinkController::class, 'show']);
    Route::put('/{id}', [AffiliateLinkController::class, 'update']);
    Route::delete('/{id}', [AffiliateLinkController::class, 'destroy']);
});

Route::get('/affiliates/list', [AffiliateLinkController::class, 'listAffiliates'])->middleware(['auth:sanctum', 'internal']);
Route::get('/affiliates/stats', [AffiliateLinkController::class, 'affiliateStats'])->middleware(['auth:sanctum', 'internal']);
Route::get('/affiliates/{id}/detail', [AffiliateLinkController::class, 'detailAffiliate'])->middleware(['auth:sanctum', 'internal']);
// Public - daftar via affiliate link
Route::post('/pendaftaran/daftar', [PendaftaranController::class, 'daftar']);
Route::get('/affiliate-link/{kode}', [AffiliateLinkController::class, 'showByKode']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/kandidat', [PendaftaranController::class, 'kandidat'])->middleware('internal');
    Route::post('/kandidat', [PendaftaranController::class, 'storeKandidat'])->middleware('internal');
    Route::post('/kandidat/import', [PendaftaranController::class, 'importKandidat'])->middleware('internal');
    Route::post('/kandidat/bulk-delete', [PendaftaranController::class, 'bulkDeleteKandidat'])->middleware('internal');
    Route::post('/kandidat/bulk-update-batch', [PendaftaranController::class, 'bulkUpdateBatchKandidat'])->middleware('internal');
    Route::post('/kandidat/bulk-update-product', [PendaftaranController::class, 'bulkUpdateProductKandidat'])->middleware('internal');
    Route::delete('/kandidat/{id}', [PendaftaranController::class, 'deleteKandidat'])->middleware('internal');
    Route::put('/kandidat/{id}', [PendaftaranController::class, 'updateKandidat'])->middleware('internal');
    Route::post('/kandidat/{id}/toggle-status', [PendaftaranController::class, 'toggleKandidatStatus'])->middleware('internal');
    Route::post('/kandidat/{id}/toggle-cuti', [PendaftaranController::class, 'toggleCuti'])->middleware('internal');
    Route::post('/kandidat/{id}/merge-job', [PendaftaranController::class, 'mergeJob'])->middleware('internal');
    Route::get('/kandidat/{id}/matching-job', [PendaftaranController::class, 'matchingJobForm']);
    Route::post('/kandidat/{id}/matching-job', [PendaftaranController::class, 'saveMatchingJob']);

    Route::prefix('pendaftar')->group(function () {
        Route::get('/', [PendaftaranController::class, 'index'])->middleware('internal');
        Route::get('/pending-count', [PendaftaranController::class, 'pendingCount'])->middleware('internal');
        Route::get('/{id}', [PendaftaranController::class, 'show'])->middleware('internal');
        Route::get('/{id}/invoice', [PendaftaranController::class, 'invoice']);
        Route::post('/{id}/approve', [PendaftaranController::class, 'approve'])->middleware('internal');
        Route::post('/{id}/reject', [PendaftaranController::class, 'reject'])->middleware('internal');
        Route::post('/{id}/verify-payment', [PendaftaranController::class, 'verifyPayment'])->middleware('internal');
        Route::post('/pembayaran/{pembayaranId}/reject-payment', [PendaftaranController::class, 'rejectPayment'])->middleware('internal');
        Route::post('/{id}/bayar-all', [PendaftaranController::class, 'bayarAll']);
        Route::post('/{id}/bayar-manual', [PendaftaranController::class, 'bayarManual'])->middleware('internal');
        Route::post('/{id}/update-status', [PendaftaranController::class, 'updateStatus'])->middleware('internal');
        Route::get('/pending-count', [PendaftaranController::class, 'pendingCount'])->middleware('internal');
        Route::get('/{id}/riwayat-pembayaran', [PendaftaranController::class, 'riwayatPembayaran']);
        Route::delete('/{id}', [PendaftaranController::class, 'destroy'])->middleware('internal');
    });

    // Tagihan: ringkasan per batch + kandidat per batch (server-side pagination)
    Route::get('/tagihan/groups', [PendaftaranController::class, 'tagihanGroups'])->middleware('internal');
    Route::get('/tagihan/batch/{batchId}', [PendaftaranController::class, 'tagihanBatch'])->middleware('internal');

    Route::get('/closing-pasukan', [PendaftaranController::class, 'closingPasukan'])->middleware('internal');
    Route::post('/closing-pasukan/{id}/toggle-cair', [PendaftaranController::class, 'toggleCair'])->middleware('internal');
    Route::get('/komisi-affiliate', [PendaftaranController::class, 'komisiAffiliate'])->middleware('internal');
    Route::post('/komisi-affiliate/{affiliateId}/bayar', [PendaftaranController::class, 'bayarKomisiAffiliate'])->middleware('internal');
    Route::post('/recalculate-all-komisi', [PendaftaranController::class, 'recalculateAllKomisi'])->middleware('internal');
    Route::post('/sync-no-registrasi', [PendaftaranController::class, 'syncNoRegistrasi'])->middleware('internal');

    Route::get('/pembayaran', [PendaftaranController::class, 'allPembayaran'])->middleware('internal');
    Route::get('/pembayaran-pending', [PendaftaranController::class, 'pendingPembayaran'])->middleware('internal');
    Route::get('/rekap-per-batch', [PendaftaranController::class, 'rekapPerBatch'])->middleware('internal');
    Route::get('/biaya-kategori', [BiayaController::class, 'kategoriIndex'])->middleware('internal');
    Route::post('/biaya-kategori', [BiayaController::class, 'kategoriStore'])->middleware('internal');
    Route::put('/biaya-kategori/{id}', [BiayaController::class, 'kategoriUpdate'])->middleware('internal');
    Route::delete('/biaya-kategori/{id}', [BiayaController::class, 'kategoriDestroy'])->middleware('internal');
    Route::get('/batch-biaya/{batchId}', [BiayaController::class, 'batchBiayaIndex']);
    Route::post('/batch-biaya/{batchId}', [BiayaController::class, 'batchBiayaStore'])->middleware('internal');
    Route::get('/pembayaran-item/{pendaftarId}', [BiayaController::class, 'pembayaranItemIndex']);
    Route::post('/pembayaran-item/{pendaftarId}', [BiayaController::class, 'pembayaranItemStore'])->middleware('internal');
    Route::post('/pembayaran-item/{pendaftarId}/set-lunas', [BiayaController::class, 'setLunas'])->middleware('internal');
    Route::post('/pembayaran-item/{pendaftarId}/batal-lunas', [BiayaController::class, 'setBatalLunas'])->middleware('internal');
    Route::get('/affiliate-dashboard', [AffiliateDashboardController::class, 'index']);
    Route::post('/affiliates/import', [AffiliateLinkController::class, 'importAffiliates'])->middleware('internal');
    Route::post('/affiliate/my-links', [AffiliateLinkController::class, 'myLinks']);
    Route::get('/affiliate/my-links', [AffiliateLinkController::class, 'myLinksIndex']);
    Route::get('/affiliate/products-aktif', [AffiliateLinkController::class, 'availableProducts']);
    Route::get('/siswa-dashboard', [SiswaDashboardController::class, 'index']);
    Route::get('/siswa-dashboard/quiz-leaderboard', [SiswaDashboardController::class, 'quizLeaderboardApi']);
    Route::get('/guru-dashboard', [GuruDashboardController::class, 'index']);
    Route::get('/guru/kelas-saya', [GuruDashboardController::class, 'kelasSaya']);
    Route::post('/guru/kelas-saya', [GuruDashboardController::class, 'storeKelas']);
    Route::get('/guru/absen-cek', [GuruDashboardController::class, 'cekAbsen']);
    Route::post('/guru/absen-masuk', [GuruDashboardController::class, 'absenMasuk']);
    Route::post('/guru/absen-pulang', [GuruDashboardController::class, 'absenPulang']);
    Route::get('/guru/data-siswa/{kelasId}', [GuruDashboardController::class, 'dataSiswa']);
    Route::get('/guru/penilaian-harian/{kelasId}', [GuruDashboardController::class, 'penilaianHarian']);
    Route::post('/guru/penilaian-harian', [GuruDashboardController::class, 'simpanPenilaianHarian']);
    Route::get('/guru/profile', [GuruDashboardController::class, 'profile']);
    Route::get('/guru/batch-dan-nilai', [GuruDashboardController::class, 'batchDanNilai']);
    Route::get('/guru/ranking/{batchId}', [GuruDashboardController::class, 'rankingBatch']);
Route::get('/guru/penilaian-rekap/{kelasId}', [GuruDashboardController::class, 'penilaianRekap']);
    Route::post('/guru/level-evaluation', [GuruDashboardController::class, 'storeLevelEvaluation']);
    Route::get('/guru/level-evaluations/{batchId}/{level}', [GuruDashboardController::class, 'getLevelEvaluations']);

    // Riwayat Pertemuan (per pertemuan berdasarkan jadwal kelas)
    Route::get('/guru/pertemuan/kelas/{kelasId}', [PertemuanController::class, 'index']);
    Route::get('/guru/pertemuan/kelas/{kelasId}/detail/{tanggal}', [PertemuanController::class, 'detailTanggal']);
    Route::post('/guru/pertemuan/kelas/{kelasId}', [PertemuanController::class, 'store']);
    Route::post('/guru/pertemuan/kelas/{kelasId}/sync-nilai', [PertemuanController::class, 'syncNilai']);
    Route::get('/guru/pertemuan/ringkasan', [PertemuanController::class, 'ringkasan']);
    Route::get('/admin/pertemuan/kelas', [PertemuanController::class, 'adminIndex'])->middleware('role:MANAGER,HR,ADMIN');
    Route::get('/admin-cabang/pertemuan/kelas', [PertemuanController::class, 'adminCabangIndex'])->middleware('role:ADMIN_CABANG');

    // Test Fisik kandidat (diinput sensei / admin pada kursus LMS)
    Route::prefix('tes-fisik')->group(function () {
        Route::get('/courses/{courseId}/status', [\App\Http\Controllers\TesFisikController::class, 'status']);
        Route::post('/courses/{courseId}/toggle', [\App\Http\Controllers\TesFisikController::class, 'toggle']);
        Route::get('/courses/{courseId}/batches', [\App\Http\Controllers\TesFisikController::class, 'batches']);
        Route::get('/courses/{courseId}/batches/{batchId}/rows', [\App\Http\Controllers\TesFisikController::class, 'rows']);
        Route::post('/courses/{courseId}/siswa/{siswaId}', [\App\Http\Controllers\TesFisikController::class, 'save']);
    });

    // Guru LMS (static routes BEFORE wildcard routes)
    Route::get('/guru/lms-courses', [GuruDashboardController::class, 'lmsCourses']);
    Route::post('/guru/lms-sync-kelas', [GuruDashboardController::class, 'lmsSyncKelas']);
    Route::post('/guru/lms-sync-kehadiran', [GuruDashboardController::class, 'lmsSyncKehadiran']);
    Route::post('/guru/lms-courses', [GuruDashboardController::class, 'lmsStoreCourse']);
    Route::post('/guru/lms-courses/files', [GuruDashboardController::class, 'lmsStoreCourseFile']);
    Route::delete('/guru/lms-courses/files/{id}', [GuruDashboardController::class, 'lmsDeleteCourseFile']);
    Route::post('/guru/lms-lessons', [GuruDashboardController::class, 'guruStoreLesson']);
    Route::get('/guru/lms-lessons/{id}', [GuruDashboardController::class, 'guruLessonDetail']);
    Route::get('/guru/lms-lessons/{id}/rekap-nilai', [GuruDashboardController::class, 'guruLessonRekapNilai']);
    Route::post('/guru/lms-lessons/{id}', [GuruDashboardController::class, 'guruUpdateLesson']);
    Route::delete('/guru/lms-lessons/{id}', [GuruDashboardController::class, 'guruDeleteLesson']);
    Route::post('/guru/lms-lessons/{id}/recap', [GuruDashboardController::class, 'guruStoreLessonRecap']);
    Route::delete('/guru/lms-lessons/{id}/recap', [GuruDashboardController::class, 'guruDeleteLessonRecap']);
    Route::post('/guru/lms-lessons/{id}/pakets', [GuruDashboardController::class, 'guruAttachLessonPaket']);
    Route::patch('/guru/lms-lessons/{id}/pakets/{paketId}/status', [GuruDashboardController::class, 'guruSetLinkPaketStatus']);
    Route::post('/guru/lms-lessons/{id}/pakets/{paketId}/penilaian', [GuruDashboardController::class, 'guruSetPaketPenilaian']);
    Route::post('/guru/lms-lessons/{id}/pakets/{paketId}/pembahasan', [GuruDashboardController::class, 'guruSetPaketPembahasan']);
    Route::get('/guru/lms-lessons/{id}/pakets/{paketId}/questions', [GuruDashboardController::class, 'guruLessonPaketQuestions']);
    Route::delete('/guru/lms-lessons/{id}/pakets/{paketId}', [GuruDashboardController::class, 'guruDetachLessonPaket']);

    // Guru Quiz References (referensi soal)
    Route::get('/guru/quiz-references/meta', [QuizReferenceController::class, 'guruMeta']);
    Route::get('/guru/quiz-references', [QuizReferenceController::class, 'guruIndex']);
    Route::post('/guru/quiz-references', [QuizReferenceController::class, 'guruStore']);
    Route::delete('/guru/quiz-references/{id}', [QuizReferenceController::class, 'guruDestroy']);

    // Guru LMS Materi (bank materi)
    Route::get('/guru/lms/materi-bank', [GuruMateriController::class, 'bank']);
    Route::post('/guru/lms/materi-bank', [GuruMateriController::class, 'store']);
    Route::post('/guru/lms/materi-bank/{id}', [GuruMateriController::class, 'update']);
    Route::delete('/guru/lms/materi-bank/{id}', [GuruMateriController::class, 'destroy']);
    Route::post('/guru/lms-lessons/{id}/materis', [GuruMateriController::class, 'attachLesson']);
    Route::delete('/guru/lms-lessons/{id}/materis/{materialId}', [GuruMateriController::class, 'detachLesson']);
    Route::get('/guru/lms-courses/{courseId}/files', [GuruDashboardController::class, 'lmsCourseFiles']);
    Route::get('/guru/lms-courses/{courseId}/lessons', [GuruDashboardController::class, 'guruLessons']);
    Route::get('/guru/lms-courses/{courseId}/pakets/{paketId}/questions', [GuruDashboardController::class, 'guruCoursePaketQuestions']);
    Route::get('/guru/lms-courses/{id}', [GuruDashboardController::class, 'lmsCourseDetail']);
    Route::post('/guru/lms-courses/{id}', [GuruDashboardController::class, 'lmsUpdateCourse']);
    Route::delete('/guru/lms-courses/{id}', [GuruDashboardController::class, 'lmsDeleteCourse']);

    // Guru Assignments
    Route::get('/guru/assignments/{courseId}', [GuruDashboardController::class, 'lmsAssignments']);
    Route::post('/guru/assignments', [GuruDashboardController::class, 'lmsStoreAssignment']);
    Route::post('/guru/assignments/{id}', [GuruDashboardController::class, 'lmsUpdateAssignment']);
    Route::delete('/guru/assignments/{id}', [GuruDashboardController::class, 'lmsDeleteAssignment']);
    Route::get('/guru/assignments/{id}/submissions', [GuruDashboardController::class, 'lmsAssignmentSubmissions']);
    Route::post('/guru/assignments/{id}/grade', [GuruDashboardController::class, 'lmsGradeSubmission']);

    // LMS
    Route::prefix('lms')->group(function () {
        Route::get('/welcome', [LmsController::class, 'welcome']);
        Route::get('/courses', [LmsController::class, 'courses']);
        Route::get('/courses/{id}', [LmsController::class, 'courseDetail']);
        Route::get('/lessons/{id}', [LmsController::class, 'lessonDetail']);
        Route::get('/lessons/{id}/pakets/{paketId}/pembahasan', [LmsController::class, 'pembahasan']);
        Route::post('/lessons/{id}/video-progress', [LmsController::class, 'lessonVideoProgress']);
        Route::post('/lessons/{id}/read-progress', [LmsController::class, 'lessonReadProgress']);
        Route::post('/lessons/{id}/read-complete', [LmsController::class, 'lessonReadComplete']);
        Route::post('/lessons/{id}/complete', [LmsController::class, 'completeLesson']);
        Route::delete('/lessons/{id}/complete', [LmsController::class, 'uncompleteLesson']);

        // Student Assignments
        Route::get('/courses/{courseId}/assignments', [LmsController::class, 'courseAssignments']);
        Route::post('/assignments/{assignmentId}/submit', [LmsController::class, 'submitAssignment']);
    });

    // Quiz Kandidat
    Route::prefix('quiz')->group(function () {
        Route::get('/pakets', [QuizController::class, 'index']);
        Route::get('/pakets/{id}', [QuizController::class, 'paketDetail']);
        Route::post('/pakets/{id}/start', [QuizController::class, 'start']);
        Route::get('/attempts/{id}/review', [QuizController::class, 'review']);
        Route::get('/attempts/{id}', [QuizController::class, 'show']);
        Route::post('/attempts/{id}/answer', [QuizController::class, 'answer']);
        Route::post('/attempts/{id}/warn', [QuizController::class, 'warn']);
        Route::post('/attempts/{id}/submit', [QuizController::class, 'submit']);
        Route::post('/attempts/{id}/webcam', [QuizController::class, 'uploadWebcam']);
        Route::post('/attempts/{id}/audio-play/{questionId}', [QuizController::class, 'recordAudioPlay']);
        Route::get('/attempts/{id}/sertifikat', [QuizController::class, 'sertifikat']);
        Route::post('/pakets/{id}/sertifikasi/foto', [QuizController::class, 'uploadFotoSertifikat']);
    });

    // Guru Quiz (paket soal + hasil)
    Route::prefix('guru/quiz')->group(function () {
        Route::get('/meta', [GuruQuizController::class, 'meta']);
        Route::get('/pakets', [GuruQuizController::class, 'index']);
        Route::get('/bank-pakets', [GuruQuizController::class, 'bank']);
        Route::post('/pakets', [GuruQuizController::class, 'store']);
        Route::post('/pakets/{id}', [GuruQuizController::class, 'update']);
        Route::delete('/pakets/{id}', [GuruQuizController::class, 'destroy']);
        Route::post('/pakets/{id}/toggle', [GuruQuizController::class, 'toggle']);
        Route::get('/pakets/{id}/questions', [GuruQuizController::class, 'questions']);
        Route::post('/pakets/{id}/questions', [GuruQuizController::class, 'storeQuestion']);
        Route::get('/pakets/{id}/sections', [GuruQuizController::class, 'sections']);
        Route::post('/pakets/{id}/sections', [GuruQuizController::class, 'storeSection']);
        Route::post('/sections/{id}', [GuruQuizController::class, 'updateSection']);
        Route::delete('/sections/{id}', [GuruQuizController::class, 'deleteSection']);
        Route::post('/questions/{id}', [GuruQuizController::class, 'updateQuestion']);
        Route::delete('/questions/{id}', [GuruQuizController::class, 'deleteQuestion']);
        Route::get('/leaderboard', [GuruQuizController::class, 'leaderboard']);
        Route::get('/pakets/{id}/results', [GuruQuizController::class, 'results']);
        Route::get('/pakets/{id}/monitor', [GuruQuizController::class, 'monitor']);
        Route::post('/pakets/{id}/reset-attempts', [GuruQuizController::class, 'resetAttempts']);
        Route::get('/attempts/{id}', [GuruQuizController::class, 'attemptDetail']);
        Route::post('/attempts/{id}/grade', [GuruQuizController::class, 'gradeAttempt']);
        Route::post('/upload-cover', [GuruQuizController::class, 'uploadCover']);
        Route::post('/upload-media', [GuruQuizController::class, 'uploadMedia']);
        Route::post('/categories', [GuruQuizController::class, 'storeCategory']);
        Route::post('/categories/{id}', [GuruQuizController::class, 'updateCategory']);
        Route::delete('/categories/{id}', [GuruQuizController::class, 'destroyCategory']);
    });

    // LMS Admin
    Route::prefix('admin/lms')->group(function () {
        Route::get('/courses', [LmsController::class, 'adminCourses']);
        Route::post('/courses', [LmsController::class, 'storeCourse']);
        Route::post('/courses/{id}', [LmsController::class, 'updateCourse']);
        Route::delete('/courses/{id}', [LmsController::class, 'deleteCourse']);
        Route::get('/courses/{courseId}/lessons', [LmsController::class, 'adminLessons']);
        Route::get('/lessons/{id}/kehadiran', [LmsController::class, 'lessonKehadiran']);
        Route::get('/courses/{courseId}/files', [LmsController::class, 'adminCourseFiles']);
        Route::post('/lessons', [LmsController::class, 'storeLesson']);
        Route::post('/lessons/{id}', [LmsController::class, 'updateLesson']);
        Route::delete('/lessons/{id}', [LmsController::class, 'deleteLesson']);
        Route::post('/upload', [LmsController::class, 'upload']);
        Route::post('/files', [LmsController::class, 'storeCourseFile']);
        Route::delete('/files/{id}', [LmsController::class, 'deleteCourseFile']);
        Route::get('/categories', [LmsController::class, 'categories']);
        Route::post('/categories', [LmsController::class, 'storeCategory']);
        Route::put('/categories/{id}', [LmsController::class, 'updateCategory']);
        Route::delete('/categories/{id}', [LmsController::class, 'destroyCategory']);
        // Bank Materi (Manager / HR / Admin)
        Route::get('/materi-bank', [AdminMateriController::class, 'bank']);
        Route::post('/materi-bank', [AdminMateriController::class, 'store']);
        Route::post('/materi-bank/{id}', [AdminMateriController::class, 'update']);
        Route::delete('/materi-bank/{id}', [AdminMateriController::class, 'destroy']);
        // Materi bank yang dipasang di tingkat kursus
        Route::get('/courses/{courseId}/materis', [AdminMateriController::class, 'courseMateris'])->middleware('role:HR,MANAGER,ADMIN,ADMIN_PUSAT,ADMIN_CABANG,MANAGER_CABANG');
        Route::post('/courses/{courseId}/materis', [AdminMateriController::class, 'attachCourse'])->middleware('role:HR,MANAGER,ADMIN,ADMIN_PUSAT');
        Route::delete('/courses/{courseId}/materis/{materialId}', [AdminMateriController::class, 'detachCourse'])->middleware('role:HR,MANAGER,ADMIN,ADMIN_PUSAT');
        // Welcome video setting (Manager / HR / Admin)
        Route::get('/welcome', [LmsController::class, 'welcome'])->middleware('role:MANAGER,HR,ADMIN');
        Route::post('/welcome-video', [LmsController::class, 'updateWelcomeVideo'])->middleware('role:MANAGER,HR,ADMIN');
        Route::post('/welcome-video-url', [LmsController::class, 'updateWelcomeVideoUrl'])->middleware('role:MANAGER,HR,ADMIN');
        Route::delete('/welcome-video', [LmsController::class, 'deleteWelcomeVideo'])->middleware('role:MANAGER,HR,ADMIN');
        // Guru dengan akses penuh LMS (Manager / HR / Admin)
        Route::get('/guru-access', [LmsController::class, 'guruAccess'])->middleware('role:MANAGER,HR,ADMIN');
        Route::post('/guru-access', [LmsController::class, 'updateGuruAccess'])->middleware('role:MANAGER,HR,ADMIN');
        // Rekap nilai kandidat (kategori paket + batch + level)
        Route::get('/rekap-nilai', [\App\Http\Controllers\Admin\RekapNilaiController::class, 'index']);
        // Quiz References (Manager): urutan statis sebelum /{id}
        Route::get('/quiz-references/pending-count', [QuizReferenceController::class, 'adminPendingCount']);
        Route::post('/quiz-references/categories', [QuizReferenceController::class, 'adminCategoryStore']);
        Route::post('/quiz-references/categories/{id}', [QuizReferenceController::class, 'adminCategoryUpdate']);
        Route::delete('/quiz-references/categories/{id}', [QuizReferenceController::class, 'adminCategoryDestroy']);
        Route::get('/quiz-references', [QuizReferenceController::class, 'adminIndex']);
        Route::post('/quiz-references/{id}/status', [QuizReferenceController::class, 'adminUpdateStatus']);
        Route::delete('/quiz-references/{id}', [QuizReferenceController::class, 'adminDestroy']);
    });
});

// Public — daftar langsung tanpa affiliate
Route::post('/pendaftaran/daftar-langsung', [PendaftaranController::class, 'daftarLangsung']);
Route::get('/pendaftaran/cek-email', [PendaftaranController::class, 'cekEmail']);
Route::get('/pendaftaran/bayar/{id}', [PendaftaranController::class, 'bayarInfo']);
Route::get('/pendaftaran/bayar/token/{token}', [PendaftaranController::class, 'bayarInfoByToken']);
Route::post('/pendaftar/{id}/bayar', [PendaftaranController::class, 'bayar']);
Route::get('/banks', [PendaftaranController::class, 'banks']);

// Public — biaya kategori flat for registration page
Route::get('/biaya-kategori-flat', [BiayaController::class, 'kategoriIndexFlat']);

// ========== Coupon / Diskon ==========
Route::prefix('coupons')->middleware(['auth:sanctum', 'internal'])->group(function () {
    Route::get('/', [CouponController::class, 'index']);
    Route::post('/', [CouponController::class, 'store']);
    Route::get('/{id}', [CouponController::class, 'show']);
    Route::put('/{id}', [CouponController::class, 'update']);
    Route::delete('/{id}', [CouponController::class, 'destroy']);
});
Route::post('/coupons/validate', [CouponController::class, 'validate'])->middleware('throttle:30,1');

Route::middleware('auth')->group(function () {
    Route::post('/wa-izin-send-test', [WaWebhookController::class, 'sendTest']);
});

// ========== Admin Cabang Routes ==========
Route::prefix('admin-cabang')->middleware(['auth:sanctum', 'role:ADMIN_CABANG,MANAGER_CABANG'])->group(function () {
    Route::get('/dashboard', [AdminCabangController::class, 'dashboard']);
    Route::get('/pendaftar', [AdminCabangController::class, 'pendaftar']);
    Route::get('/tagihan', [AdminCabangController::class, 'tagihan']);
    Route::get('/tagihan/groups', [AdminCabangController::class, 'tagihanGroups']);
    Route::get('/tagihan/batch/{batchId}', [AdminCabangController::class, 'tagihanBatch']);
    Route::get('/kandidat', [AdminCabangController::class, 'kandidat']);
    Route::get('/siswa', [AdminCabangController::class, 'siswa']);
    Route::get('/batches', [AdminCabangController::class, 'batches']);
    Route::post('/batches', [AdminCabangController::class, 'batchStore']);
    Route::post('/batches/bulk', [AdminCabangController::class, 'batchBulkStore']);
    Route::put('/batches/{id}', [AdminCabangController::class, 'batchUpdate']);
    Route::delete('/batches/{id}', [AdminCabangController::class, 'batchDestroy']);
    Route::post('/batches/{id}/toggle-status', [AdminCabangController::class, 'batchToggleStatus']);
    Route::post('/batches/{id}/toggle-penuh', [AdminCabangController::class, 'batchTogglePenuh']);
    Route::get('/pending-count', [AdminCabangController::class, 'pendingCount']);
    Route::get('/pending-pembayaran', [AdminCabangController::class, 'pendingPembayaran']);
    Route::get('/rekap-per-batch', [AdminCabangController::class, 'rekapPerBatch']);
    Route::get('/my-branches', [AdminCabangController::class, 'myBranches']);

    // Akademik
    Route::get('/guru', [AdminCabangController::class, 'guru']);
    Route::get('/kelas-sensei', [AdminCabangController::class, 'kelasSensei']);
    Route::get('/jadwal-level', [AdminCabangController::class, 'jadwalLevel']);
    Route::get('/rekap-siswa', [AdminCabangController::class, 'rekapSiswa']);
    Route::get('/penilaian', [AdminCabangController::class, 'penilaian']);
    Route::get('/evaluasi-instruktur', [AdminCabangController::class, 'evaluasiInstruktur']);
    Route::get('/lms', [AdminCabangController::class, 'lms']);

    // Reuse existing endpoints for payment operations
    Route::get('/pembayaran-item/{pendaftarId}', [BiayaController::class, 'pembayaranItemIndex']);
    Route::post('/pembayaran-item/{pendaftarId}', [BiayaController::class, 'pembayaranItemStore']);
    Route::post('/pembayaran-item/{pendaftarId}/set-lunas', [BiayaController::class, 'setLunas']);
    Route::post('/pembayaran-item/{pendaftarId}/batal-lunas', [BiayaController::class, 'setBatalLunas']);
    Route::post('/pendaftar/{id}/verify-payment', [PendaftaranController::class, 'verifyPayment']);
    Route::post('/pendaftar/pembayaran/{pembayaranId}/reject-payment', [PendaftaranController::class, 'rejectPayment']);
    Route::get('/pendaftar/{id}/invoice', [PendaftaranController::class, 'invoice']);
    Route::get('/pendaftar/{id}/riwayat-pembayaran', [PendaftaranController::class, 'riwayatPembayaran']);
    Route::post('/pendaftar/{id}/bayar-manual', [PendaftaranController::class, 'bayarManual']);
    Route::post('/pendaftar/{id}/bayar-all', [PendaftaranController::class, 'bayarAll']);
    Route::post('/pendaftar/{id}/update-status', [PendaftaranController::class, 'updateStatus']);
    Route::post('/pendaftar/{id}/update-kandidat', [PendaftaranController::class, 'updateKandidat']);

    // Biaya & Batch Biaya
    Route::get('/biaya-kategori', [BiayaController::class, 'kategoriIndexFlat']);
    Route::get('/batch-biaya/{batchId}', [BiayaController::class, 'batchBiayaIndex']);
});

// ========== Quiz / Bank Paket Soal (Admin Pusat & Admin Cabang) ==========
// Prefix tetap /admin-cabang/quiz karena dipakai bersama oleh halaman LMS pusat (/lms/*)
// dan halaman LMS admin cabang (/admin-cabang/lms/*). Scoping per cabang ditangani di
// AdminQuizController (isGlobal/getBranchBatchIds), jadi role pusat juga harus bisa masuk.
Route::prefix('admin-cabang/quiz')
    ->middleware(['auth:sanctum', 'role:HR,MANAGER,ADMIN,ADMIN_PUSAT,ADMIN_CABANG,MANAGER_CABANG'])
    ->group(function () {
        Route::get('/meta', [AdminQuizController::class, 'meta']);
        Route::get('/pakets', [AdminQuizController::class, 'index']);
        Route::post('/pakets', [AdminQuizController::class, 'store']);
        Route::post('/pakets/{id}', [AdminQuizController::class, 'update']);
        Route::delete('/pakets/{id}', [AdminQuizController::class, 'destroy']);
        Route::post('/pakets/{id}/restore', [AdminQuizController::class, 'restore']);
        Route::post('/pakets/{id}/toggle', [AdminQuizController::class, 'toggle']);
        Route::post('/assign-bank', [AdminQuizController::class, 'assignBank']);
        Route::delete('/courses/{courseId}/pakets/{paketId}', [AdminQuizController::class, 'detachBank']);
        Route::get('/pakets/{id}/questions', [AdminQuizController::class, 'questions']);
        Route::post('/pakets/{id}/questions', [AdminQuizController::class, 'storeQuestion']);
        Route::post('/pakets/{id}/questions-bulk', [AdminQuizController::class, 'storeQuestionsBulk']);
        Route::post('/pakets/{id}/ai-parse', [\App\Http\Controllers\AiQuestionImportController::class, 'parse'])->middleware('throttle:20,1');
        Route::get('/pakets/{id}/sections', [AdminQuizController::class, 'sections']);
        Route::post('/pakets/{id}/sections', [AdminQuizController::class, 'storeSection']);
        Route::post('/sections/{id}', [AdminQuizController::class, 'updateSection']);
        Route::delete('/sections/{id}', [AdminQuizController::class, 'deleteSection']);
        Route::post('/questions/{id}', [AdminQuizController::class, 'updateQuestion']);
        Route::delete('/questions/{id}', [AdminQuizController::class, 'deleteQuestion']);
        Route::get('/pakets/{id}/materi', [AdminQuizController::class, 'materi']);
        Route::post('/pakets/{id}/materi', [AdminQuizController::class, 'storeMateri']);
        Route::post('/materi/{id}', [AdminQuizController::class, 'updateMateri']);
        Route::delete('/materi/{id}', [AdminQuizController::class, 'deleteMateri']);
        Route::get('/pakets/{id}/results', [AdminQuizController::class, 'results']);
        Route::get('/courses/{courseId}/monitor', [AdminQuizController::class, 'courseMonitor']);
        Route::get('/courses/{courseId}/monitor/overview', [AdminQuizController::class, 'courseMonitorOverview']);
        Route::post('/pakets/{id}/reset-attempts', [AdminQuizController::class, 'resetAttempts']);
        Route::get('/attempts/{id}', [AdminQuizController::class, 'attemptDetail']);
        Route::post('/attempts/{id}/grade', [AdminQuizController::class, 'gradeAttempt']);
        Route::post('/upload-cover', [AdminQuizController::class, 'uploadCover']);
        Route::post('/upload-media', [AdminQuizController::class, 'uploadMedia']);
        Route::post('/categories', [AdminQuizController::class, 'storeCategory']);
        Route::post('/categories/{id}', [AdminQuizController::class, 'updateCategory']);
        Route::delete('/categories/{id}', [AdminQuizController::class, 'destroyCategory']);
    });

// ========== Manager Cabang Routes ==========
// Manager cabang berfokus pada monitoring data & operasional lingkup cabang.
Route::prefix('manager-cabang')->middleware(['auth:sanctum', 'role:MANAGER_CABANG'])->group(function () {
    Route::get('/dashboard', [ManagerCabangController::class, 'dashboard']);
    Route::get('/keuangan', [ManagerCabangController::class, 'keuangan']);

    // Monitoring pengeluaran cabang (read-only)
    Route::get('/pengeluaran', [PengeluaranController::class, 'index']);
    Route::get('/pengeluaran/dashboard', [PengeluaranController::class, 'dashboard']);
    Route::get('/pengeluaran/rekap', [PengeluaranController::class, 'rekap']);
    Route::get('/kategori-pengeluaran', [PengeluaranController::class, 'kategoriIndex']);
});

// ========== Admin Mutasi Routes ==========
Route::prefix('admin-mutasi')->middleware(['auth:sanctum', 'role:ADMIN_MUTASI'])->group(function () {
    Route::get('/dashboard', [AdminMutasiController::class, 'dashboard']);
});

// ========== Admin Pusat Routes ==========
Route::prefix('admin-pusat')->middleware(['auth:sanctum', 'role:ADMIN_PUSAT'])->group(function () {
    Route::get('/dashboard', [\App\Http\Controllers\AdminPusatController::class, 'dashboard']);
});

// ========== Evaluasi Instruktur (MANAGER/HR/ADMIN/ACCOUNTING) ==========
Route::middleware(['auth:sanctum'])->get('/evaluasi-instruktur', [AdminCabangController::class, 'evaluasiInstrukturAll']);

// ========== Pengeluaran (HR, MANAGER, ACCOUNTING, ADMIN CABANG & MANAGER CABANG) ==========
Route::middleware(['auth:sanctum', 'role:HR,MANAGER,ACCOUNTING,ADMIN_CABANG,MANAGER_CABANG'])->prefix('pengeluaran')->group(function () {
    Route::get('/kategori', [PengeluaranController::class, 'kategoriIndex']);
    Route::post('/kategori', [PengeluaranController::class, 'kategoriStore']);
    Route::put('/kategori/{id}', [PengeluaranController::class, 'kategoriUpdate']);
    Route::delete('/kategori/{id}', [PengeluaranController::class, 'kategoriDestroy']);

    Route::get('/', [PengeluaranController::class, 'index']);
    Route::post('/', [PengeluaranController::class, 'store']);
    Route::get('/dashboard', [PengeluaranController::class, 'dashboard']);
    Route::get('/rekap', [PengeluaranController::class, 'rekap']);
    Route::get('/{id}', [PengeluaranController::class, 'show']);
    Route::put('/{id}', [PengeluaranController::class, 'update']);
    Route::delete('/{id}', [PengeluaranController::class, 'destroy']);
});

// ========== WhatsApp Gateway (Baileys) — manajemen device & QR ==========
Route::middleware(['auth:sanctum'])->prefix('wa-gateway')->group(function () {
    Route::get('/', [WaGatewayController::class, 'status']);
    Route::get('/devices', [WaGatewayController::class, 'devices']);
    Route::post('/devices', [WaGatewayController::class, 'store']);
    Route::get('/devices/{slug}', [WaGatewayController::class, 'show']);
    Route::get('/devices/{slug}/qr', [WaGatewayController::class, 'qr']);
    Route::patch('/devices/{slug}', [WaGatewayController::class, 'rename']);
    Route::post('/devices/{slug}/send', [WaGatewayController::class, 'send']);
    Route::post('/devices/{slug}/logout', [WaGatewayController::class, 'logout']);
    Route::post('/devices/{slug}/reconnect', [WaGatewayController::class, 'reconnect']);
    Route::delete('/devices/{slug}', [WaGatewayController::class, 'destroy']);
});

// ========== WhatsApp Notification Log ==========
Route::middleware(['auth:sanctum'])->prefix('wa-notifications')->group(function () {
    Route::get('/', [\App\Http\Controllers\WaNotificationController::class, 'index']);
    Route::get('/stats', [\App\Http\Controllers\WaNotificationController::class, 'stats']);
    Route::post('/send-reminder/{pendaftarId}', [\App\Http\Controllers\WaNotificationController::class, 'sendReminder']);
});

// ========== WhatsApp Notification Settings ==========
Route::middleware(['auth:sanctum'])->prefix('wa-settings')->group(function () {
    Route::get('/reminder', [\App\Http\Controllers\WaSettingController::class, 'reminderIndex']);
    Route::put('/reminder', [\App\Http\Controllers\WaSettingController::class, 'reminderUpdate']);
    Route::get('/global', [\App\Http\Controllers\WaSettingController::class, 'globalIndex']);
    Route::put('/global', [\App\Http\Controllers\WaSettingController::class, 'globalUpdate']);
    Route::get('/mail', [\App\Http\Controllers\WaSettingController::class, 'mailIndex']);
    Route::put('/mail', [\App\Http\Controllers\WaSettingController::class, 'mailUpdate']);

    // Batch + kategori deadline CRUD
    Route::get('/batch-kategoris', [\App\Http\Controllers\WaSettingController::class, 'batchKategoris']);
    Route::get('/batch-deadlines', [\App\Http\Controllers\WaSettingController::class, 'batchDeadlineIndex']);
    Route::put('/batch-deadlines', [\App\Http\Controllers\WaSettingController::class, 'batchDeadlineBulkUpdate']);
    Route::delete('/batch-deadlines/{id}', [\App\Http\Controllers\WaSettingController::class, 'batchDeadlineDestroy']);

    // Email notification log
    Route::get('/email-log', [\App\Http\Controllers\WaSettingController::class, 'emailLog']);
    Route::get('/email-stats', [\App\Http\Controllers\WaSettingController::class, 'emailStats']);
    Route::post('/test-email', [\App\Http\Controllers\WaSettingController::class, 'testEmail']);
    Route::post('/test-wa', [\App\Http\Controllers\WaSettingController::class, 'testWa']);
    // KEAMANAN: mode execute bisa menyetujui izin/pembayaran atas nama manajer.
    Route::post('/test-webhook', [\App\Http\Controllers\WaWebhookController::class, 'simulate'])->middleware('role:HR,MANAGER,ADMIN,ADMIN_PUSAT');
});

// ========== Notification Templates ==========
Route::middleware(['auth:sanctum'])->prefix('notification-templates')->group(function () {
    Route::get('/', [\App\Http\Controllers\NotificationTemplateController::class, 'index']);
    Route::get('/{key}', [\App\Http\Controllers\NotificationTemplateController::class, 'show']);
    Route::put('/{id}', [\App\Http\Controllers\NotificationTemplateController::class, 'update']);
    Route::post('/{id}/reset', [\App\Http\Controllers\NotificationTemplateController::class, 'reset']);
    Route::delete('/{id}', [\App\Http\Controllers\NotificationTemplateController::class, 'destroy']);
});

// Public — batch deadlines untuk countdown frontend
Route::get('/wa-settings/batch-deadlines-public', [\App\Http\Controllers\WaSettingController::class, 'batchDeadlinePublic']);

// ========== Blog (public) ==========
Route::get('/blogs', [BlogController::class, 'index']);
Route::get('/blogs/{slugOrId}', [BlogController::class, 'show']);

// ========== Website Visitor Counter (public) ==========
Route::get('/visitors', [VisitorController::class, 'stats']);
Route::post('/visitors', [VisitorController::class, 'record']);

// ========== Blog (admin) ==========
Route::middleware(['auth:sanctum'])->prefix('admin/blogs')->group(function () {
    Route::get('/', [BlogController::class, 'adminIndex']);

    // Category CRUD (BEFORE wildcard {id})
    Route::get('/categories', [BlogController::class, 'categories']);
    Route::post('/categories', [BlogController::class, 'storeCategory']);
    Route::post('/categories/{id}', [BlogController::class, 'updateCategory']);
    Route::delete('/categories/{id}', [BlogController::class, 'destroyCategory']);

    Route::post('/', [BlogController::class, 'store']);
    Route::post('/upload-image', [BlogController::class, 'uploadImage']);
    Route::post('/{id}', [BlogController::class, 'update']);
    Route::delete('/{id}', [BlogController::class, 'destroy']);
});

// ========== Payment Settings & Bank Accounts ==========
Route::middleware(['auth:sanctum'])->prefix('payment-settings')->group(function () {
    Route::get('/', [\App\Http\Controllers\PaymentController::class, 'settingsIndex']);
    Route::put('/', [\App\Http\Controllers\PaymentController::class, 'settingsUpdate']);
});

Route::middleware(['auth:sanctum'])->prefix('bank-accounts')->group(function () {
    Route::get('/', [\App\Http\Controllers\PaymentController::class, 'bankAccountIndex']);
    Route::post('/', [\App\Http\Controllers\PaymentController::class, 'bankAccountStore']);
    Route::put('/{id}', [\App\Http\Controllers\PaymentController::class, 'bankAccountUpdate']);
    Route::delete('/{id}', [\App\Http\Controllers\PaymentController::class, 'bankAccountDestroy']);
});

// Public — bank accounts for candidates
Route::get('/bank-accounts-public', [\App\Http\Controllers\PaymentController::class, 'bankAccountsPublic']);

// Public — payment settings for registration forms
Route::get('/payment-settings-public', [\App\Http\Controllers\PaymentController::class, 'paymentSettingsPublic']);

// Public — status halaman landing (untuk on/off website publik)
Route::get('/site/landing-status', function () {
    return response()->json([
        'landing_enabled' => \App\Models\NotificationSetting::isEnabled('landing_page'),
    ]);
});

// ========== AI Settings (admin) ==========
Route::middleware(['auth:sanctum'])->prefix('ai-settings')->group(function () {
    Route::get('/', [\App\Http\Controllers\AiSettingsController::class, 'index']);
    Route::put('/', [\App\Http\Controllers\AiSettingsController::class, 'update']);
    Route::post('/test', [\App\Http\Controllers\AiSettingsController::class, 'test']);
});

// Redis test endpoint
Route::middleware(['auth:sanctum', 'role:HR,MANAGER,ADMIN,ADMIN_PUSAT'])->get('/redis-test', function () {
    try {
        $key = 'redis_test_' . uniqid();
        $value = 'Redis is working at ' . now()->toDateTimeString();

        Redis::set($key, $value, 'EX', 60);
        $retrieved = Redis::get($key);

        return response()->json([
            'status' => 'success',
            'message' => 'Redis connection successful',
            'data' => [
                'key' => $key,
                'stored' => $value,
                'retrieved' => $retrieved,
                'match' => $value === $retrieved,
            ],
            'cache_test' => [
                'cache_store' => config('cache.default'),
                'queue_connection' => config('queue.default'),
                'session_driver' => config('session.driver'),
            ],
        ]);
    } catch (\Exception $e) {
        return response()->json([
            'status' => 'error',
            'message' => 'Redis connection failed',
            'error' => $e->getMessage(),
        ], 500);
    }
});

// ========== Public: Verifikasi Invoice (no auth) ==========
Route::get('/verifikasi', [PendaftaranController::class, 'verifikasiByQuery']);
Route::get('/verifikasi/{noInvoice}', [PendaftaranController::class, 'verifikasi']);

// ========== Integrasi Sistem Penempatan (proxy) ==========
// KEAMANAN: hanya staf internal. Sebelumnya cukup login, sehingga akun SISWA/KANDIDAT
// bisa melihat data pribadi semua kandidat dan mengubah kandidat lain. Siswa
// menyimpan datanya sendiri lewat /siswa/data-diri.
Route::middleware(['auth:sanctum', 'internal'])->prefix('penempatan')->group(function () {
    Route::get('/kandidat', [\App\Http\Controllers\PenempatanKandidatController::class, 'index']);
    Route::post('/kandidat', [\App\Http\Controllers\PenempatanKandidatController::class, 'store']);
    Route::get('/kandidat/{id}', [\App\Http\Controllers\PenempatanKandidatController::class, 'show']);
    Route::put('/kandidat/{id}', [\App\Http\Controllers\PenempatanKandidatController::class, 'update']);
    Route::post('/kandidat/{id}/upload-dokumen', [\App\Http\Controllers\PenempatanKandidatController::class, 'uploadDokumen']);
    Route::get('/cabang', [\App\Http\Controllers\PenempatanKandidatController::class, 'cabangIndex']);
    Route::get('/dashboard', [\App\Http\Controllers\PenempatanKandidatController::class, 'dashboard']);
});

// ========== Integrasi SSO Sistem Miraigo ==========
Route::middleware(['auth:sanctum'])->post('/miraigo/sso', [\App\Http\Controllers\MiraigoSsoController::class, 'sso']);