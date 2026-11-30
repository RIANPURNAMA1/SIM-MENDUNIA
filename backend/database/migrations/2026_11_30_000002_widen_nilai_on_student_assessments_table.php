<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Nilai penilaian siswa (PR, Hafalan, Kanji, dst.) tidak lagi dibatasi 0-200.
 * decimal(5,2) hanya muat sampai 999.99, jadi kolom diperlebar ke decimal(12,2).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('student_assessments', function (Blueprint $table) {
            $table->decimal('nilai', 12, 2)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('student_assessments', function (Blueprint $table) {
            $table->decimal('nilai', 5, 2)->nullable()->change();
        });
    }
};
