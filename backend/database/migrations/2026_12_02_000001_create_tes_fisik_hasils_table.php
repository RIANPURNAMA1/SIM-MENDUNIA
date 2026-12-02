<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lms_courses', function (Blueprint $table) {
            $table->boolean('tes_fisik_aktif')->default(false)->after('status');
        });

        Schema::create('tes_fisik_hasils', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('course_id');
            $table->unsignedBigInteger('batch_id')->nullable();
            $table->unsignedBigInteger('siswa_id');
            $table->unsignedBigInteger('diinput_oleh')->nullable();
            $table->enum('jk', ['L', 'P'])->nullable();
            $table->decimal('tinggi', 5, 1)->nullable();
            $table->decimal('berat', 5, 1)->nullable();
            $table->string('tangan_kanan', 30)->default('Normal');
            $table->string('tangan_kiri', 30)->default('Normal');
            $table->string('kaki_kanan', 30)->default('Normal');
            $table->string('kaki_kiri', 30)->default('Normal');
            $table->string('kelayakan', 30)->default('Layak');
            $table->unsignedSmallInteger('push_up')->nullable();
            $table->unsignedSmallInteger('squat_jump')->nullable();
            $table->decimal('angkat_beban', 5, 1)->nullable();
            $table->text('catatan')->nullable();
            $table->timestamps();

            $table->foreign('course_id')->references('id')->on('lms_courses')->cascadeOnDelete();
            $table->foreign('siswa_id')->references('id')->on('siswas')->cascadeOnDelete();
            $table->unique(['course_id', 'siswa_id']);
            $table->index(['course_id', 'batch_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tes_fisik_hasils');
        Schema::table('lms_courses', function (Blueprint $table) {
            $table->dropColumn('tes_fisik_aktif');
        });
    }
};
