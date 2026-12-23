<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Pembayaran extends Model
{
    protected $table = 'pembayaran';

    protected $fillable = [
        'pendaftar_id',
        'jumlah',
        'bukti_pembayaran',
        'status',
        'kategori_id',
    ];

    /**
     * Samakan total riwayat 'verified' satu kategori dengan nominal yang tampil di tagihan.
     * Tanpa ini, nominal yang sudah dihapus admin ikut terjumlah lagi saat total dihitung ulang.
     */
    public static function samakanRiwayat(int $pendaftarId, int $kategoriId, int $target): void
    {
        $riwayat = static::where('pendaftar_id', $pendaftarId)
            ->where('kategori_id', $kategoriId)
            ->where('status', 'verified')
            ->orderByDesc('id')
            ->get();

        $selisih = $target - (int) $riwayat->sum('jumlah');

        if ($selisih > 0) {
            static::create([
                'pendaftar_id' => $pendaftarId,
                'kategori_id' => $kategoriId,
                'jumlah' => $selisih,
                'bukti_pembayaran' => 'manual',
                'status' => 'verified',
            ]);
            return;
        }

        // Kurangi mulai dari transaksi terbaru
        $kelebihan = -$selisih;
        foreach ($riwayat as $r) {
            if ($kelebihan <= 0) break;
            $jumlah = (int) $r->jumlah;

            if ($jumlah > $kelebihan) {
                $r->update(['jumlah' => $jumlah - $kelebihan]);
            } elseif (in_array($r->bukti_pembayaran, ['manual', 'auto', null], true)) {
                $r->delete();
            } else {
                // Ada bukti transfer: simpan datanya, tapi tidak lagi dihitung
                $r->update(['status' => 'ditolak']);
            }
            $kelebihan -= $jumlah;
        }
    }

    public function pendaftar()
    {
        return $this->belongsTo(Pendaftar::class, 'pendaftar_id');
    }

    public function kategori()
    {
        return $this->belongsTo(BiayaKategori::class, 'kategori_id');
    }
}
