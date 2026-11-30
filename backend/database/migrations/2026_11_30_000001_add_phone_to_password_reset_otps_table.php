<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Lupa password kini memakai OTP WhatsApp: OTP dikenali lewat nomor
 * WhatsApp (format 62xxxx), bukan email. Kolom email dibuat nullable.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('password_reset_otps', function (Blueprint $table) {
            if (!Schema::hasColumn('password_reset_otps', 'phone')) {
                $table->string('phone', 20)->nullable()->after('email')->index();
            }
            $table->string('email', 191)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('password_reset_otps', function (Blueprint $table) {
            if (Schema::hasColumn('password_reset_otps', 'phone')) {
                $table->dropIndex(['phone']);
                $table->dropColumn('phone');
            }
        });
    }
};
