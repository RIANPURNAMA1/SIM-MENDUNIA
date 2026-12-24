<?php

namespace App\Console\Commands;

use App\Models\AbsensiSiswa;
use Carbon\Carbon;
use Illuminate\Console\Command;

class CekAbsenPulangSiswa extends Command
{
    protected $signature = 'app:cek-absen-pulang-siswa';
    protected $description = 'Menandai absensi siswa yang tidak absen pulang lewat 7 jam dari jam pulang shift';

    public function handle()
    {
        $now = Carbon::now('Asia/Jakarta');

        // Batas terjauh (shift malam + 7 jam) jatuh sehari setelah tanggal absensi, jadi
        // 2 hari ke belakang sudah cukup dan riwayat lama tidak ikut berubah.
        // IZIN/SAKIT/ALPA/LIBUR yang diinput manual tidak boleh tertimpa.
        $absensis = AbsensiSiswa::with('siswa.shift')
            ->where('tanggal', '>=', $now->copy()->subDays(2)->toDateString())
            ->whereIn('status', ['HADIR', 'TERLAMBAT'])
            ->whereNotNull('jam_masuk')
            ->whereNull('jam_keluar')
            ->get();

        foreach ($absensis as $absen) {
            $siswa = $absen->siswa;
            if (!$siswa) continue;

            // Jam di DB tidak menyimpan tanggal, jadi pasangkan dengan tanggal absensinya
            $jamMasuk = Carbon::parse($absen->jam_masuk, 'Asia/Jakarta')->setDateFrom($absen->tanggal);

            $shift = $siswa->shift;
            if ($shift && $shift->jam_pulang) {
                $jamPulang = Carbon::parse($shift->jam_pulang, 'Asia/Jakarta')->setDateFrom($absen->tanggal);
                if ($jamPulang->lt($jamMasuk)) {
                    $jamPulang->addDay();
                }
                $batasAkhir = $jamPulang->copy()->addHours(7);
            } elseif ($absen->kelas_sensei_id) {
                // Presensi kelas oleh sensei memang tidak punya jam pulang
                continue;
            } else {
                // Tanpa jam pulang shift: 7 jam dari jam masuk, tapi tunggu harinya selesai
                // karena siswa masih bisa scan pulang sampai akhir hari
                $batasAkhir = $jamMasuk->copy()->addHours(7)->max($jamMasuk->copy()->endOfDay());
            }

            if ($now->greaterThan($batasAkhir)) {
                $absen->update([
                    'status' => 'TIDAK ABSEN PULANG',
                    'keterangan' => 'Sistem otomatis: Lupa absen pulang.',
                ]);
                $this->info("Siswa {$siswa->id} → TIDAK ABSEN PULANG");
            }
        }

        $this->info('Selesai cek absen pulang siswa.');
    }
}
