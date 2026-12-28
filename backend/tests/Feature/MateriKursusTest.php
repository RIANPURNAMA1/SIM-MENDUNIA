<?php

namespace Tests\Feature;

use App\Models\Batch;
use App\Models\Cabang;
use App\Models\Course;
use App\Models\KelasSensei;
use App\Models\LmsMaterial;
use App\Models\QuizPaket;
use App\Models\Siswa;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Materi bank yang dipasang di tingkat kursus.
 *
 * Sama seperti QuizMonitoringTest: berjalan di MySQL lokal yang sudah
 * dimigrasi, dalam satu transaksi yang selalu di-rollback di tearDown.
 */
class MateriKursusTest extends TestCase
{
    private User $admin;
    private User $kandidat;
    private Batch $batch;
    private bool $transaksiMulai = false;

    protected function setUp(): void
    {
        parent::setUp();

        $database = env('SERTIFIKASI_TEST_DB') ?: $this->databaseDariEnv();
        if (!$database) {
            $this->markTestSkipped('Butuh database MySQL yang sudah dimigrasi.');
        }
        config(['database.default' => 'mysql', 'database.connections.mysql.database' => $database]);
        DB::purge('mysql');
        DB::connection('mysql')->beginTransaction();
        $this->transaksiMulai = true;

        $this->admin = $this->buatUser('MANAGER');
        $this->kandidat = $this->buatUser('KANDIDAT');
        $this->batch = Batch::create([
            'nama_batch' => 'Batch Materi Uji', 'cabang_id' => Cabang::first()->id, 'status' => 'aktif',
        ]);
        Siswa::create([
            'user_id' => $this->kandidat->id, 'nama' => 'Kandidat Materi', 'nik' => '3273011501990077',
            'no_registrasi' => 'REG/UJI/0077', 'batch_id' => $this->batch->id, 'level' => '2', 'status' => 'aktif',
        ]);
    }

    protected function tearDown(): void
    {
        if ($this->transaksiMulai) {
            DB::connection('mysql')->rollBack();
        }
        parent::tearDown();
    }

    private function databaseDariEnv(): ?string
    {
        $isi = is_readable(base_path('.env')) ? file_get_contents(base_path('.env')) : '';

        return preg_match('/^DB_DATABASE=["\']?([^"\'\s]+)/m', $isi, $m) ? $m[1] : null;
    }

    private function buatUser(string $role): User
    {
        return User::create([
            'name' => "Uji Materi $role", 'email' => 'materi.' . strtolower($role) . '@mendunia.test',
            'password' => bcrypt('rahasia'), 'role' => $role,
        ]);
    }

    private function buatKursus(array $extra = []): Course
    {
        return Course::create($extra + ['title' => 'Kursus Materi Uji', 'sort' => 0, 'status' => 'aktif']);
    }

    private function buatMateri(array $extra = []): LmsMaterial
    {
        return LmsMaterial::create($extra + ['title' => 'Materi Uji', 'content' => '<p>isi</p>', 'status' => 'aktif']);
    }

    private function idMateriKandidat(Course $course): array
    {
        Sanctum::actingAs($this->kandidat);

        return array_column($this->getJson("/api/lms/courses/{$course->id}")->assertOk()->json('materis'), 'id');
    }

    public function test_materi_bank_bisa_dipasang_di_banyak_kursus_dan_dilepas_satu_per_satu(): void
    {
        $a = $this->buatKursus();
        $b = $this->buatKursus(['title' => 'Kursus B']);
        $materi = $this->buatMateri();

        Sanctum::actingAs($this->admin);
        $url = "/api/admin/lms/courses/{$a->id}/materis";
        $this->postJson($url, ['material_ids' => [$materi->id]])->assertOk()->assertJson(['attached' => 1, 'already_linked' => 0]);
        $this->postJson($url, ['material_ids' => [$materi->id]])->assertOk()->assertJson(['attached' => 0, 'already_linked' => 1]);
        $this->postJson("/api/admin/lms/courses/{$b->id}/materis", ['material_ids' => [$materi->id]])->assertOk();
        $this->getJson($url)->assertOk()->assertJsonCount(1, 'materials');
        $this->assertSame([$materi->id], $this->idMateriKandidat($a));

        Sanctum::actingAs($this->admin);
        $this->deleteJson("$url/{$materi->id}")->assertOk();
        $this->getJson($url)->assertJsonCount(0, 'materials');
        $this->assertSame([], $this->idMateriKandidat($a));
        $this->assertSame([$materi->id], $this->idMateriKandidat($b));
        $this->assertNotNull($materi->fresh());
    }

    public function test_tautan_ke_kursus_di_form_materi_ikut_tampil_dan_bisa_dilepas(): void
    {
        $kursus = $this->buatKursus();
        $materi = $this->buatMateri(['course_id' => $kursus->id]);
        $this->assertSame([$materi->id], $this->idMateriKandidat($kursus));

        Sanctum::actingAs($this->admin);
        $this->deleteJson("/api/admin/lms/courses/{$kursus->id}/materis/{$materi->id}")->assertOk();
        $this->assertNull($materi->fresh()->course_id);
        $this->assertSame([], $this->idMateriKandidat($kursus));
    }

    public function test_materi_nonaktif_tidak_tampil_di_kandidat(): void
    {
        $kursus = $this->buatKursus();
        $this->buatMateri(['course_id' => $kursus->id, 'status' => 'nonaktif']);
        $this->assertSame([], $this->idMateriKandidat($kursus));
    }

    public function test_materi_sensei_tidak_bocor_ke_tingkat_kursus_kelas(): void
    {
        $kelas = KelasSensei::create([
            'user_id' => $this->admin->id, 'batch_id' => $this->batch->id, 'nama_kelas' => 'Kelas Uji', 'level' => '2',
            'tanggal_mulai' => '2026-12-01', 'tanggal_selesai' => '2026-12-31', 'status' => 'aktif',
        ]);
        $kursus = $this->buatKursus(['kelas_sensei_id' => $kelas->id]);
        $this->buatMateri(['course_id' => $kursus->id]);
        $this->assertSame([], $this->idMateriKandidat($kursus));
    }

    public function test_kandidat_tidak_boleh_mengubah_materi_kursus(): void
    {
        $kursus = $this->buatKursus();
        $materi = $this->buatMateri();
        Sanctum::actingAs($this->kandidat);
        $url = "/api/admin/lms/courses/{$kursus->id}/materis";
        $this->getJson($url)->assertForbidden();
        $this->postJson($url, ['material_ids' => [$materi->id]])->assertForbidden();
        $this->deleteJson("$url/{$materi->id}")->assertForbidden();
    }

    public function test_paket_bank_di_dua_kursus_terdaftar_di_keduanya_untuk_kandidat(): void
    {
        $a = $this->buatKursus();
        $b = $this->buatKursus(['title' => 'Kursus B']);
        $paket = QuizPaket::create([
            'user_id' => $this->admin->id, 'title' => 'Paket Bersama Uji', 'time_limit_minutes' => 30,
            'max_attempts' => 1, 'max_warnings' => 3, 'passing_score' => 70, 'shuffle_questions' => false,
            'quiz_template' => 'basic', 'status' => 'aktif',
        ]);
        $kursusPaket = function () use ($paket) {
            Sanctum::actingAs($this->kandidat);
            $baris = collect($this->getJson('/api/quiz/pakets')->assertOk()->json('pakets'))->firstWhere('id', $paket->id);

            return collect($baris['courses'])->pluck('id')->sort()->values()->all();
        };

        foreach ([$a, $b] as $kursus) {
            Sanctum::actingAs($this->admin);
            $this->postJson('/api/admin-cabang/quiz/assign-bank', ['course_id' => $kursus->id, 'paket_ids' => [$paket->id]])->assertOk();
        }
        $this->assertSame([$a->id, $b->id], $kursusPaket());

        Sanctum::actingAs($this->admin);
        $this->deleteJson("/api/admin-cabang/quiz/courses/{$b->id}/pakets/{$paket->id}")->assertOk();
        $this->assertSame([$a->id], $kursusPaket());
    }
}
