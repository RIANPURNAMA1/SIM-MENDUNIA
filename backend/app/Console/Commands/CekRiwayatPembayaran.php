<?php

namespace App\Console\Commands;

use App\Models\Pembayaran;
use App\Models\PembayaranItem;
use App\Models\Pendaftar;
use Illuminate\Console\Command;

/**
 * Cari nominal tagihan yang tidak sama dengan total riwayat 'verified'.
 * Hanya membaca data, tidak mengubah apa pun.
 */
class CekRiwayatPembayaran extends Command
{
    protected $signature = 'tagihan:cek-riwayat {--csv= : Simpan hasil lengkap ke file CSV}';

    protected $description = 'Cek data tagihan yang tidak sinkron dengan riwayat pembayaran (hanya membaca)';

    public function handle(): int
    {
        $tabel = PembayaranItem::selectRaw('pendaftar_id, kategori_id, SUM(jumlah) as total')
            ->groupBy('pendaftar_id', 'kategori_id')
            ->get()
            ->keyBy(fn ($r) => "{$r->pendaftar_id}_{$r->kategori_id}");

        $riwayat = Pembayaran::where('status', 'verified')
            ->whereNotNull('kategori_id')
            ->selectRaw('pendaftar_id, kategori_id, SUM(jumlah) as total')
            ->groupBy('pendaftar_id', 'kategori_id')
            ->get()
            ->keyBy(fn ($r) => "{$r->pendaftar_id}_{$r->kategori_id}");

        $beda = [];
        foreach ($tabel->keys()->merge($riwayat->keys())->unique() as $kunci) {
            $diTabel = (int) ($tabel->get($kunci)->total ?? 0);
            $diRiwayat = (int) ($riwayat->get($kunci)->total ?? 0);
            if ($diTabel !== $diRiwayat) {
                [$pendaftarId, $kategoriId] = array_map('intval', explode('_', $kunci));
                $beda[] = compact('pendaftarId', 'kategoriId', 'diTabel', 'diRiwayat');
            }
        }

        if (!$beda) {
            $this->info('Semua data sinkron.');
            return self::SUCCESS;
        }

        $pendaftar = Pendaftar::with('batch')
            ->whereIn('id', array_column($beda, 'pendaftarId'))
            ->get()
            ->keyBy('id');
        $kategori = \App\Models\BiayaKategori::pluck('nama', 'id');

        $baris = collect($beda)->map(function ($b) use ($pendaftar, $kategori) {
            $p = $pendaftar->get($b['pendaftarId']);

            return [
                // Riwayat lebih besar = nominal yang sudah dihapus/dikurangi bisa muncul lagi
                'jenis' => $b['diRiwayat'] > $b['diTabel'] ? 'RIWAYAT LEBIH BESAR' : 'riwayat kurang',
                'id' => $b['pendaftarId'],
                'nama' => $p?->nama ?? '(tidak ditemukan)',
                'batch' => $p?->batch?->nama_batch ?? 'Tanpa Batch',
                'kategori' => $kategori[$b['kategoriId']] ?? $b['kategoriId'],
                'di_tabel' => $b['diTabel'],
                'di_riwayat' => $b['diRiwayat'],
            ];
        })->sortBy([['jenis', 'asc'], ['batch', 'asc'], ['nama', 'asc']])->values();

        $this->table(array_keys($baris->first()), $baris->all());

        foreach ($baris->groupBy('jenis') as $jenis => $grup) {
            $selisih = $grup->sum(fn ($r) => abs($r['di_riwayat'] - $r['di_tabel']));
            $this->line(sprintf(
                '%s: %d baris, %d kandidat, selisih Rp %s',
                $jenis,
                $grup->count(),
                $grup->pluck('id')->unique()->count(),
                number_format($selisih, 0, ',', '.')
            ));
        }

        if ($file = $this->option('csv')) {
            $f = fopen($file, 'w');
            fputcsv($f, array_keys($baris->first()));
            foreach ($baris as $r) {
                fputcsv($f, $r);
            }
            fclose($f);
            $this->info("Tersimpan di {$file}");
        }

        return self::SUCCESS;
    }
}
