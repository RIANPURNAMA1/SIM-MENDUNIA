<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Course extends Model
{
    protected $table = 'lms_courses';

    protected $fillable = [
        'user_id',
        'batch_id',
        'level',
        'title',
        'description',
        'image',
        'category_id',
        'kelas_sensei_id',
        'sort',
        'status',
        'alert',
        'alert_active',
        'password_course',
    ];

    protected $hidden = [
        'password_course',
    ];

    public function category()
    {
        return $this->belongsTo(LmsCategory::class, 'category_id');
    }

    public function kelasSensei()
    {
        return $this->belongsTo(KelasSensei::class, 'kelas_sensei_id');
    }

    public function lessons()
    {
        return $this->hasMany(Lesson::class, 'course_id')->orderBy('sort');
    }

    public function files()
    {
        return $this->hasMany(CourseFile::class, 'course_id');
    }

    public function pakets()
    {
        return $this->hasMany(QuizPaket::class, 'course_id');
    }

    /**
     * Materi bank yang tampil di tingkat kursus: yang ditautkan lewat pivot,
     * ditambah materi yang kolom "Tautan ke Kursus"-nya menunjuk ke kursus ini.
     *
     * course_id hanya dihitung untuk kursus manual. Pada kursus kelas sensei,
     * materi dibuka per pertemuan sesuai kehadiran, jadi materi milik sensei
     * tidak boleh ikut terbuka di tingkat kursus tanpa ditautkan langsung.
     */
    public function materiKursus()
    {
        return LmsMaterial::query()
            ->where(function ($q) {
                $q->whereHas('courses', fn ($c) => $c->where('lms_courses.id', $this->id));
                if (!$this->kelas_sensei_id) {
                    $q->orWhere('course_id', $this->id);
                }
            })
            ->orderBy('sort')
            ->orderBy('id');
    }

    public function batch()
    {
        return $this->belongsTo(Batch::class);
    }

    public function scopeAktif($query)
    {
        return $query->where('status', 'aktif');
    }
}
