<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TesFisikHasil extends Model
{
    protected $table = 'tes_fisik_hasils';

    protected $fillable = [
        'course_id', 'batch_id', 'siswa_id', 'diinput_oleh', 'jk', 'tinggi', 'berat',
        'tangan_kanan', 'tangan_kiri', 'kaki_kanan', 'kaki_kiri', 'kelayakan',
        'push_up', 'squat_jump', 'angkat_beban', 'catatan',
    ];

    protected $casts = [
        'tinggi' => 'float',
        'berat' => 'float',
        'angkat_beban' => 'float',
        'push_up' => 'integer',
        'squat_jump' => 'integer',
    ];

    public function siswa()
    {
        return $this->belongsTo(Siswa::class, 'siswa_id');
    }
}
