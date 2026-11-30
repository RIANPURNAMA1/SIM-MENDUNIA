<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LmsSetting extends Model
{
    protected $table = 'lms_settings';

    protected $fillable = ['key', 'is_enabled', 'value'];

    protected $casts = [
        'is_enabled' => 'boolean',
    ];

    public static function getValue(string $key, $default = null)
    {
        $setting = static::where('key', $key)->first();
        return $setting ? $setting->value : $default;
    }

    public static function setValue(string $key, $value): void
    {
        $setting = static::where('key', $key)->first();
        if ($setting) {
            $setting->value = $value;
            $setting->save();
        } else {
            static::create(['key' => $key, 'is_enabled' => true, 'value' => $value]);
        }
    }

    public static function getWelcomeVideo()
    {
        return static::getValue('welcome_video');
    }

    public static function getWelcomeVideoUrl()
    {
        return static::getValue('welcome_video_url');
    }

    /**
     * ID user guru yang diberi "akses penuh" LMS oleh admin: boleh memonitor,
     * melihat hasil, menilai dan mengelola paket soal pada semua kursus,
     * termasuk kursus yang bagi guru lain berstatus "Hanya Baca".
     */
    public static function guruFullAccessIds(): array
    {
        $raw = static::getValue('guru_full_access_ids');
        $ids = is_string($raw) ? json_decode($raw, true) : null;

        return is_array($ids)
            ? array_values(array_unique(array_map('intval', $ids)))
            : [];
    }

    public static function guruHasFullAccess($userId): bool
    {
        return $userId !== null && in_array((int) $userId, static::guruFullAccessIds(), true);
    }

    public static function setGuruFullAccessIds(array $ids): void
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
        static::setValue('guru_full_access_ids', json_encode($ids));
    }
}