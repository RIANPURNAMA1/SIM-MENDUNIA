<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lms_course_materials', function (Blueprint $table) {
            $table->id();
            $table->foreignId('course_id')->constrained('lms_courses')->cascadeOnDelete();
            $table->foreignId('lms_material_id')->constrained('lms_materials')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['course_id', 'lms_material_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('lms_course_materials');
    }
};
