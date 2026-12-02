<?php

namespace App\Services;

/**
 * Perhitungan Tes Fisik calon kandidat (IMT, kategori, skor, hasil, peringkat).
 *
 * CATATAN: batas nilai "Sangat Baik" (skor 100) diambil dari contoh spreadsheet.
 * Tingkat di bawahnya (Baik/Cukup/Kurang) adalah perkiraan berupa persentase dari
 * batas Sangat Baik dan HARUS disesuaikan dengan sheet "Acuan" resmi.
 */
class TesFisikScoring
{
    /** Batas minimal nilai untuk kategori "Sangat Baik" per jenis kelamin dan tes. */
    public const BATAS_SANGAT_BAIK = [
        'L' => ['push_up' => 20, 'squat_jump' => 25, 'angkat_beban' => 6],
        'P' => ['push_up' => 15, 'squat_jump' => 20, 'angkat_beban' => 4],
    ];

    /** [rasio minimal terhadap batas Sangat Baik, kategori, skor], urut dari tertinggi. */
    public const TINGKAT = [
        [1.00, 'Sangat Baik', 100],
        [0.80, 'Baik', 85],
        [0.60, 'Cukup', 70],
        [0.00, 'Kurang', 50],
    ];

    /** Rata-rata skor minimal untuk LULUS. */
    public const RATA_RATA_LULUS = 70;

    public static function imt(?float $tinggi, ?float $berat): ?float
    {
        if (!$tinggi || !$berat || $tinggi <= 0) {
            return null;
        }
        $m = $tinggi / 100;
        return round($berat / ($m * $m), 1);
    }

    public static function kategoriImt(?float $imt): ?string
    {
        if ($imt === null) {
            return null;
        }
        if ($imt < 18.5) {
            return 'Kurang';
        }
        return $imt < 25 ? 'Normal' : 'Berlebih';
    }

    /** @return array{kategori: ?string, skor: ?int} */
    public static function nilaiTes(?string $jk, string $tes, $nilai): array
    {
        if ($nilai === null || $nilai === '' || !isset(self::BATAS_SANGAT_BAIK[$jk][$tes])) {
            return ['kategori' => null, 'skor' => null];
        }
        $rasio = (float) $nilai / self::BATAS_SANGAT_BAIK[$jk][$tes];
        foreach (self::TINGKAT as [$min, $kategori, $skor]) {
            if ($rasio >= $min) {
                return ['kategori' => $kategori, 'skor' => $skor];
            }
        }
        return ['kategori' => null, 'skor' => null];
    }

    /** Hitung semua kolom turunan dari satu baris hasil. */
    public static function hitung(array $r): array
    {
        $imt = self::imt(
            isset($r['tinggi']) ? (float) $r['tinggi'] : null,
            isset($r['berat']) ? (float) $r['berat'] : null
        );
        $jk = $r['jk'] ?? null;

        $tes = [];
        foreach (['push_up', 'squat_jump', 'angkat_beban'] as $k) {
            $tes[$k] = self::nilaiTes($jk, $k, $r[$k] ?? null);
        }

        $lengkap = $jk && collect($tes)->every(fn ($t) => $t['skor'] !== null);
        $total = $lengkap ? array_sum(array_column($tes, 'skor')) : null;
        $rata = $lengkap ? round($total / 3, 1) : null;

        $layak = ($r['kelayakan'] ?? 'Layak') === 'Layak';
        $hasil = null;
        if (!$layak) {
            $hasil = 'TIDAK LAYAK';
        } elseif ($lengkap) {
            $hasil = $rata >= self::RATA_RATA_LULUS ? 'LULUS' : 'TIDAK LULUS';
        }

        return [
            'imt' => $imt,
            'kategori_imt' => self::kategoriImt($imt),
            'tes' => $tes,
            'total_skor' => $total,
            'rata_rata' => $rata,
            'hasil' => $hasil,
            'lengkap' => (bool) $lengkap,
        ];
    }

    /** Peringkat gaya kompetisi: nilai sama = peringkat sama, berikutnya melompat. */
    public static function peringkat(array $totals): array
    {
        $sorted = array_values(array_filter($totals, fn ($t) => $t !== null));
        rsort($sorted);
        $out = [];
        foreach ($totals as $key => $t) {
            $out[$key] = $t === null ? null : array_search($t, $sorted, true) + 1;
        }
        return $out;
    }
}
