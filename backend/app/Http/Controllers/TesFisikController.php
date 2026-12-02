<?php

namespace App\Http\Controllers;

use App\Models\Batch;
use App\Models\Course;
use App\Models\KelasSensei;
use App\Models\Siswa;
use App\Models\TesFisikHasil;
use App\Services\TesFisikScoring;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class TesFisikController extends Controller
{
    private function user()
    {
        $user = Auth::guard('sanctum')->user();
        // Kandidat/siswa tidak boleh mengakses input tes fisik.
        abort_if(!$user || Siswa::where('user_id', $user->id)->exists(), 403, 'Tidak diizinkan.');
        return $user;
    }

    private function adminRoles(): array
    {
        return ['HR', 'MANAGER', 'ADMIN', 'ADMIN_PUSAT', 'ADMIN_CABANG', 'MANAGER_CABANG'];
    }

    private function siswaAktifQuery($batchId)
    {
        return Siswa::where('batch_id', $batchId)
            ->where(fn ($s) => $s->whereNull('status_kandidat')->orWhere('status_kandidat', '!=', 'Mengundurkan Diri'));
    }

    /** Status Test Fisik pada kursus + jumlah kandidat yang sudah dinilai. */
    public function status($courseId)
    {
        $this->user();
        $course = Course::findOrFail($courseId);

        return response()->json([
            'aktif' => (bool) $course->tes_fisik_aktif,
            'dinilai' => TesFisikHasil::where('course_id', $course->id)->count(),
        ]);
    }

    /** Tambah / lepas Test Fisik dari kursus (pemilik kursus atau admin). */
    public function toggle(Request $request, $courseId)
    {
        $user = $this->user();
        $course = Course::findOrFail($courseId);
        $isAdmin = in_array($user->role, $this->adminRoles(), true);
        abort_unless($isAdmin || (int) $course->user_id === (int) $user->id, 403, 'Hanya pemilik kursus atau admin.');

        $course->tes_fisik_aktif = $request->boolean('aktif');
        $course->save();

        return response()->json(['aktif' => (bool) $course->tes_fisik_aktif]);
    }

    /** Daftar batch yang bisa dipilih untuk dinilai pada kursus ini. */
    public function batches($courseId)
    {
        $user = $this->user();
        $course = Course::findOrFail($courseId);

        $q = Batch::where('status', 'AKTIF')->orderBy('nama_batch');
        if ($course->batch_id) {
            $q->where('id', $course->batch_id);
        } elseif (!in_array($user->role, $this->adminRoles(), true)) {
            // Sensei: semua batch di cabang miliknya (bukan hanya batch yang diajar).
            $cabangIds = collect($user->cabang_ids ?? [])->filter()->values();
            if ($cabangIds->isEmpty()) {
                // Cadangan bila cabang sensei belum diisi: batch yang diajarnya.
                $ids = KelasSensei::where('user_id', $user->id)->pluck('batch_id')->filter()->unique();
                $q->whereIn('id', $ids);
            } else {
                $q->whereIn('cabang_id', $cabangIds);
            }
        }

        return response()->json($q->get(['id', 'nama_batch'])->map(fn ($b) => [
            'id' => $b->id,
            'nama_batch' => $b->nama_batch,
            'dinilai' => TesFisikHasil::where('course_id', $course->id)->where('batch_id', $b->id)->count(),
            'total' => $this->siswaAktifQuery($b->id)->count(),
        ]));
    }

    /** Baris kandidat di satu batch beserta hasil yang sudah diinput. */
    public function rows($courseId, $batchId)
    {
        $this->user();
        $course = Course::findOrFail($courseId);

        $siswas = $this->siswaAktifQuery($batchId)
            ->orderBy('nama')
            ->get(['id', 'nama', 'jenis_kelamin', 'tinggi_badan', 'berat_badan']);

        $hasils = TesFisikHasil::where('course_id', $course->id)
            ->whereIn('siswa_id', $siswas->pluck('id'))
            ->get()
            ->keyBy('siswa_id');

        $rows = $siswas->map(function ($s) use ($hasils) {
            $h = $hasils->get($s->id);
            $data = [
                'jk' => $h?->jk ?? $s->jenis_kelamin,
                'tinggi' => $h?->tinggi ?? (is_numeric($s->tinggi_badan) ? (float) $s->tinggi_badan : null),
                'berat' => $h?->berat ?? (is_numeric($s->berat_badan) ? (float) $s->berat_badan : null),
                'tangan_kanan' => $h?->tangan_kanan ?? 'Normal',
                'tangan_kiri' => $h?->tangan_kiri ?? 'Normal',
                'kaki_kanan' => $h?->kaki_kanan ?? 'Normal',
                'kaki_kiri' => $h?->kaki_kiri ?? 'Normal',
                'kelayakan' => $h?->kelayakan ?? 'Layak',
                'push_up' => $h?->push_up,
                'squat_jump' => $h?->squat_jump,
                'angkat_beban' => $h?->angkat_beban,
                'catatan' => $h?->catatan,
            ];

            return ['siswa_id' => $s->id, 'nama' => $s->nama, 'tersimpan' => (bool) $h]
                + $data
                + ['hitung' => TesFisikScoring::hitung($data)];
        })->values();

        $peringkat = TesFisikScoring::peringkat($rows->pluck('hitung.total_skor', 'siswa_id')->all());
        $rows = $rows->map(fn ($r) => $r + ['peringkat' => $peringkat[$r['siswa_id']] ?? null]);

        return response()->json([
            'rows' => $rows,
            'acuan' => [
                'batas' => TesFisikScoring::BATAS_SANGAT_BAIK,
                'tingkat' => TesFisikScoring::TINGKAT,
                'rata_rata_lulus' => TesFisikScoring::RATA_RATA_LULUS,
            ],
        ]);
    }

    /** Simpan (upsert) hasil satu kandidat. */
    public function save(Request $request, $courseId, $siswaId)
    {
        $user = $this->user();
        $course = Course::findOrFail($courseId);
        abort_unless($course->tes_fisik_aktif, 422, 'Test Fisik belum ditambahkan pada kursus ini.');
        $siswa = Siswa::findOrFail($siswaId);

        $v = $request->validate([
            'jk' => 'required|in:L,P',
            'tinggi' => 'nullable|numeric|min:50|max:250',
            'berat' => 'nullable|numeric|min:20|max:250',
            'tangan_kanan' => 'required|string|max:30',
            'tangan_kiri' => 'required|string|max:30',
            'kaki_kanan' => 'required|string|max:30',
            'kaki_kiri' => 'required|string|max:30',
            'kelayakan' => 'required|in:Layak,Tidak Layak',
            'push_up' => 'nullable|integer|min:0|max:500',
            'squat_jump' => 'nullable|integer|min:0|max:500',
            'angkat_beban' => 'nullable|numeric|min:0|max:100',
            'catatan' => 'nullable|string|max:1000',
        ]);

        TesFisikHasil::updateOrCreate(
            ['course_id' => $course->id, 'siswa_id' => $siswa->id],
            $v + ['batch_id' => $siswa->batch_id, 'diinput_oleh' => $user->id]
        );

        return response()->json(['message' => 'Tersimpan', 'hitung' => TesFisikScoring::hitung($v)]);
    }
}
