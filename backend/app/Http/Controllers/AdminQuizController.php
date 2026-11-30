<?php

namespace App\Http\Controllers;

use App\Models\AbsensiSiswa;
use App\Models\Batch;
use App\Models\Course;
use App\Models\Guru;
use App\Models\KelasSensei;
use App\Models\Siswa;
use App\Models\Lesson;
use App\Models\LessonSlide;
use App\Models\QuizAnswer;
use App\Models\QuizAttempt;
use App\Models\QuizCategory;
use App\Models\QuizPaket;
use App\Models\QuizQuestion;
use App\Models\QuizSection;
use App\Models\QuizSertifikat;
use App\Models\User;
use App\Services\QuizSertifikatService;
use App\Services\QuizSectionScore;
use App\Traits\HandlesSertifikasiSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class AdminQuizController extends Controller
{
    use HandlesSertifikasiSetting;

    private function adminUser()
    {
        return Auth::guard('sanctum')->user();
    }

    private function isGlobal(): bool
    {
        $user = $this->adminUser();
        if (!$user) return false;
        return !in_array($user->role, ['ADMIN_CABANG'], true);
    }

    private function getBranchBatchIds(): array
    {
        $user = $this->adminUser();
        if (!$user) return [];

        if ($this->isGlobal()) {
            return Batch::pluck('id')->filter()->values()->all();
        }

        $branchIds = $user->cabang_ids ?? [];
        if (empty($branchIds)) return [];

        return Batch::whereIn('cabang_id', $branchIds)->pluck('id')->filter()->values()->all();
    }

    public function meta()
    {
        $batchIds = $this->getBranchBatchIds();
        $global = $this->isGlobal();

        if ($this->isGlobal()) {
            $batches = Batch::orderBy('nama_batch')->get(['id', 'nama_batch']);
            $batchLevelsAll = KelasSensei::get(['batch_id', 'level']);
        } else {
            $batches = Batch::whereIn('id', $batchIds)->orderBy('nama_batch')->get(['id', 'nama_batch']);
            $batchLevelsAll = KelasSensei::whereIn('batch_id', $batchIds)->get(['batch_id', 'level']);
        }

        $batchLevels = [];
        foreach ($batchLevelsAll as $k) {
            if (!$k->batch_id || !$k->level) continue;
            if (!isset($batchLevels[$k->batch_id])) $batchLevels[$k->batch_id] = [];
            if (!in_array($k->level, $batchLevels[$k->batch_id])) $batchLevels[$k->batch_id][] = $k->level;
        }

        $courses = Course::orderBy('title')
            ->get(['id', 'title', 'batch_id', 'level']);

        $guruNama = Guru::query()->pluck('nama', 'user_id');

        $gurus = User::where('role', 'GURU')
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(fn ($u) => ['id' => $u->id, 'name' => $guruNama[$u->id] ?? $u->name]);

        $paketScope = function ($q) use ($batchIds, $global) {
            if (!$global) {
                $q->where(function ($sub) use ($batchIds) {
                    $sub->whereIn('batch_id', $batchIds)->orWhereNull('batch_id');
                });
            }
        };

        $totalPaketsQuery = QuizPaket::query();
        $paketScope($totalPaketsQuery);

        return response()->json([
            'batches' => $batches,
            'batch_levels' => $batchLevels,
            'courses' => $courses,
            'gurus' => $gurus,
            'total_pakets' => $totalPaketsQuery->count(),
            'categories' => QuizCategory::orderBy('name')->get(['id', 'name'])->map(function ($c) use ($paketScope) {
                $countQuery = QuizPaket::where('category', $c->name);
                $paketScope($countQuery);
                $c->paket_count = $countQuery->count();
                return $c;
            }),
        ]);
    }

    public function index(Request $request)
    {
        $batchIds = $this->getBranchBatchIds();
        $global = $this->isGlobal();

        $query = QuizPaket::with(['batch:id,nama_batch', 'course:id,title', 'courses:id,title', 'user:id,name'])
            ->withCount(['questions', 'attempts']);

        // Mode Tempat Sampah: tampilkan paket yang dihapus (soft delete).
        if ($request->boolean('trash')) {
            $query->onlyTrashed();
        }

        if (!$global) {
            $query->where(function ($q) use ($batchIds) {
                $q->whereIn('batch_id', $batchIds)->orWhereNull('batch_id');
            });
        }

        if ($request->batch_id && ($global || in_array($request->batch_id, $batchIds))) {
            $query->where(function ($q) use ($request) {
                $q->where('batch_id', $request->batch_id)->orWhereNull('batch_id');
            });
        }

        if ($request->search && !empty($request->search)) {
            $query->where('title', 'like', '%' . $request->search . '%');
        }

        if ($request->category && !empty($request->category)) {
            $query->where('category', $request->category);
        }

        $guruNames = \App\Models\Guru::query()->pluck('nama', 'user_id');

        $decorate = function ($p) use ($guruNames) {
            $p->participants = QuizAttempt::where('quiz_paket_id', $p->id)->distinct('siswa_id')->count('siswa_id');
            $p->best_score = (int) QuizAttempt::where('quiz_paket_id', $p->id)
                ->where('status', 'submitted')
                ->max('score');
            $p->guru_name = $guruNames[$p->user_id] ?? $p->user?->name ?? '-';
            return $p;
        };

        if ($request->filled('per_page')) {
            $perPage = (int) $request->per_page;
            $paginated = $query->orderByDesc('created_at')->paginate($perPage)->through($decorate);
            return response()->json([
                'pakets' => $paginated->items(),
                'pagination' => [
                    'current_page' => $paginated->currentPage(),
                    'last_page' => $paginated->lastPage(),
                    'per_page' => $paginated->perPage(),
                    'total' => $paginated->total(),
                ],
            ]);
        }

        $pakets = $query->orderByDesc('created_at')->get()->map($decorate);

        return response()->json(['pakets' => $pakets]);
    }

    public function store(Request $request)
    {
        $data = $request->validate(array_merge([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'cover_image' => 'nullable|string|max:255',
            'course_id' => 'nullable|exists:lms_courses,id',
            'batch_id' => 'nullable|exists:batches,id',
            'level' => 'nullable|string|max:10',
            'category' => 'nullable|string|max:50',
            'time_limit_minutes' => 'required|integer|min:1|max:180',
            'max_attempts' => 'required|integer|min:0|max:10',
            'max_warnings' => 'required|integer|min:1|max:10',
            'passing_score' => 'nullable|integer|min:0|max:200',
            'shuffle_questions' => 'nullable|boolean',
            'quiz_template' => 'nullable|in:basic,jft',
            'camera_enabled' => 'nullable|boolean',
            'block_exit' => 'nullable|boolean',
            'penilaian_ulangan' => 'nullable|boolean',
            'status' => 'nullable|in:aktif,nonaktif',
            'user_id' => 'nullable|exists:users,id',
        ], $this->aturanSertifikasi()));

        $adminId = $this->adminUser()->id;
        $data['user_id'] = $data['user_id'] ?? $adminId;
        $data['shuffle_questions'] = $request->boolean('shuffle_questions');
        $data['camera_enabled'] = $request->boolean('camera_enabled', true);
        $data['block_exit'] = $request->boolean('block_exit', true);
        $data['penilaian_ulangan'] = $request->boolean('penilaian_ulangan');
        $data['passing_score'] = (int) ($data['passing_score'] ?? 0);
        $data['cover_image'] = $data['cover_image'] ?? null;
        $data['template'] = $data['quiz_template'] ?? 'basic';
        unset($data['quiz_template']);

        $paket = QuizPaket::create($this->normalisasiSertifikasi($data));

        return response()->json(['paket' => $paket->fresh()->load('batch:id,nama_batch', 'course:id,title', 'user:id,name')], 201);
    }

    public function update(Request $request, $id)
    {
        $paket = QuizPaket::findOrFail($id);

        $data = $request->validate(array_merge([
            'title' => 'sometimes|string|max:255',
            'description' => 'nullable|string',
            'cover_image' => 'nullable|string|max:255',
            'course_id' => 'nullable|exists:lms_courses,id',
            'batch_id' => 'nullable|exists:batches,id',
            'level' => 'nullable|string|max:10',
            'category' => 'nullable|string|max:50',
            'time_limit_minutes' => 'sometimes|integer|min:1|max:180',
            'max_attempts' => 'sometimes|integer|min:0|max:10',
            'max_warnings' => 'sometimes|integer|min:1|max:10',
            'passing_score' => 'nullable|integer|min:0|max:200',
            'shuffle_questions' => 'nullable|boolean',
            'quiz_template' => 'nullable|in:basic,jft',
            'camera_enabled' => 'nullable|boolean',
            'block_exit' => 'nullable|boolean',
            'penilaian_ulangan' => 'nullable|boolean',
            'status' => 'nullable|in:aktif,nonaktif',
            'user_id' => 'nullable|exists:users,id',
        ], $this->aturanSertifikasi()));

        if ($request->has('shuffle_questions')) {
            $data['shuffle_questions'] = $request->boolean('shuffle_questions');
        }
        if ($request->has('camera_enabled')) {
            $data['camera_enabled'] = $request->boolean('camera_enabled');
        }
        if ($request->has('block_exit')) {
            $data['block_exit'] = $request->boolean('block_exit');
        }
        if ($request->has('penilaian_ulangan')) {
            $data['penilaian_ulangan'] = $request->boolean('penilaian_ulangan');
        }
        if (array_key_exists('passing_score', $data)) {
            $data['passing_score'] = (int) ($data['passing_score'] ?? 0);
        }
        if (isset($data['quiz_template'])) {
            $data['template'] = $data['quiz_template'];
        }
        unset($data['quiz_template']);

        $paket->update($this->normalisasiSertifikasi($data));

        return response()->json(['paket' => $paket->fresh()->load('batch:id,nama_batch', 'course:id,title', 'user:id,name')]);
    }

    public function destroy($id)
    {
        QuizPaket::findOrFail($id)->delete();
        return response()->json(['message' => 'Paket soal dipindahkan ke tempat sampah']);
    }

    public function restore($id)
    {
        $paket = QuizPaket::onlyTrashed()->findOrFail($id);
        $paket->restore();

        return response()->json([
            'message' => 'Paket soal dipulihkan',
            'paket' => $paket->fresh()->load('batch:id,nama_batch', 'course:id,title', 'user:id,name'),
        ]);
    }

    public function uploadCover(Request $request)
    {
        $request->validate([
            'cover' => 'required|image|mimes:jpeg,png,jpg,webp,gif|max:2048',
        ]);

        $path = $request->file('cover')->store('quiz/covers', 'public');

        return response()->json([
            'cover_image' => $path,
            'url' => asset('storage/' . $path),
        ]);
    }

    public function uploadMedia(Request $request)
    {
        $request->validate(
            ['file' => 'required|file|max:51200'],
            ['file.max' => 'Ukuran file maksimal 50MB']
        );

        $allowedMime = [
            'image/jpeg', 'image/png', 'image/webp', 'image/gif',
            'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/ogg',
            'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'video/mp4',
        ];

        $file = $request->file('file');
        if (!$file->isValid()) {
            return response()->json(['message' => 'File gagal diunggah'], 422);
        }
        if (!in_array($file->getMimeType(), $allowedMime, true)) {
            return response()->json(['message' => 'File harus berupa gambar, audio, atau video MP4'], 422);
        }

        $path = $file->store('quiz/media', 'public');

        return response()->json([
            'path' => $path,
            'url' => asset('storage/' . $path),
        ], 201);
    }

    public function storeCategory(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:50',
        ]);

        $category = QuizCategory::firstOrCreate(
            ['name' => trim($data['name'])],
            ['name' => trim($data['name'])]
        );

        return response()->json(['category' => $category], $category->wasRecentlyCreated ? 201 : 200);
    }

    public function updateCategory(Request $request, $id)
    {
        $category = QuizCategory::findOrFail($id);

        $data = $request->validate([
            'name' => 'required|string|max:50',
        ]);

        $category->update(['name' => trim($data['name'])]);

        return response()->json(['category' => $category]);
    }

    public function destroyCategory($id)
    {
        QuizCategory::findOrFail($id)->delete();

        return response()->json(['message' => 'Kategori dihapus']);
    }

    public function toggle($id)
    {
        $paket = QuizPaket::findOrFail($id);
        $paket->status = $paket->status === 'aktif' ? 'nonaktif' : 'aktif';
        $paket->save();
        return response()->json(['paket' => $paket->fresh(), 'status' => $paket->status]);
    }

    public function questions($paketId)
    {
        $paket = QuizPaket::findOrFail($paketId);
        return response()->json([
            'paket' => $paket->load('batch:id,nama_batch', 'course:id,title', 'user:id,name'),
            'questions' => $paket->questions->load('section:id,name'),
        ]);
    }

    public function sections($paketId)
    {
        $paket = QuizPaket::findOrFail($paketId);
        return response()->json([
            'sections' => $paket->sections()->withCount('questions')->get(),
        ]);
    }

    public function storeSection(Request $request, $paketId)
    {
        $paket = QuizPaket::findOrFail($paketId);

        $data = $request->validate([
            'name' => 'required|string|max:100',
            'sort' => 'nullable|integer|min:0',
        ]);

        $sort = $data['sort'] ?? ((int) $paket->sections()->max('sort')) + 1;

        $section = QuizSection::create([
            'quiz_paket_id' => $paketId,
            'name' => trim($data['name']),
            'sort' => $sort,
        ]);

        return response()->json(['section' => $section->loadCount('questions')], 201);
    }

    public function updateSection(Request $request, $id)
    {
        $section = QuizSection::findOrFail($id);

        $data = $request->validate([
            'name' => 'required|string|max:100',
            'sort' => 'nullable|integer|min:0',
        ]);

        $section->update([
            'name' => trim($data['name']),
            'sort' => $data['sort'] ?? $section->sort,
        ]);

        return response()->json(['section' => $section->fresh()->loadCount('questions')]);
    }

    public function deleteSection($id)
    {
        $section = QuizSection::findOrFail($id);
        $section->delete();

        return response()->json(['message' => 'Bagian dihapus']);
    }

    public function storeQuestion(Request $request, $paketId)
    {
        QuizPaket::findOrFail($paketId);

$data = $request->validate([
            'question' => 'nullable|string',
            'section_id' => 'nullable|integer|exists:quiz_sections,id',
            'question_type' => 'sometimes|string|in:choice,multi,rating,essay',
            'rating_max' => 'nullable|integer|min:2|max:10',
            'options' => 'sometimes|array',
            'options.*' => 'required',
            'correct_index' => 'nullable|integer|min:0',
            'correct_indexes' => 'nullable|array',

            'image_path' => 'nullable|string',
            'audio_path' => 'nullable|string',
            'points' => 'nullable|numeric',
            'keyword' => 'nullable|string',
            'is_active' => 'sometimes|boolean',
        ]);

        $data['question'] = !empty(trim((string) ($data['question'] ?? ''))) ? trim((string) $data['question']) : null;

        if (!empty($data['section_id']) && !QuizSection::where('id', $data['section_id'])->where('quiz_paket_id', $paketId)->exists()) {
            return response()->json(['message' => 'Bagian tidak valid untuk paket ini'], 422);
        }

        $type = $data['question_type'] ?? 'choice';
        $options = $this->normalizeOptions($data['options'] ?? []);

        if ($type === 'essay') {
            $options = [];
            $data['correct_index'] = null;
            $data['correct_indexes'] = null;
            $data['rating_max'] = null;
            $data['keyword'] = !empty(trim((string) ($data['keyword'] ?? ''))) ? trim((string) $data['keyword']) : null;
        } elseif ($type === 'rating') {
            $ratingMax = (int) ($data['rating_max'] ?? count($options) ?: 9);
            $options = array_map('strval', range(1, $ratingMax));
            $data['correct_index'] = null;
            $data['correct_indexes'] = null;
            $data['rating_max'] = $ratingMax;
        } else {
            if ($error = $this->validateChoiceOptions($options)) {
                return response()->json(['message' => $error], 422);
            }
            if ($type === 'multi') {
                $keys = $this->normalizeCorrectIndexes($data['correct_indexes'] ?? null);
                if ($keys === []) {
                    return response()->json(['message' => 'Pilih minimal 1 jawaban benar'], 422);
                }
                if (max($keys) >= count($options)) {
                    return response()->json(['message' => 'Kunci jawaban melebihi jumlah opsi'], 422);
                }
                $data['correct_indexes'] = $keys;
                $data['correct_index'] = null;
            } else {
                $data['correct_indexes'] = null;
                if ((int) ($data['correct_index'] ?? -1) >= count($options)) {
                    return response()->json(['message' => 'correct_index melebihi jumlah opsi'], 422);
                }
            }
            $data['rating_max'] = null;
        }

        $data['quiz_paket_id'] = $paketId;
        $data['question_type'] = $type;
        $data['options'] = $options;
        $data['points'] = (int) ($data['points'] ?? 1);
        $data['sort'] = (int) ($data['sort'] ?? (QuizQuestion::where('quiz_paket_id', $paketId)->max('sort') + 1));

        $question = QuizQuestion::create($data);

        return response()->json(['question' => $question], 201);
    }

    public function storeQuestionsBulk(Request $request, $paketId)
    {
        QuizPaket::findOrFail($paketId);

        $request->validate([
            'questions' => 'required|array|min:1|max:500',
            'questions.*.question' => 'nullable|string',
            'questions.*.section' => 'nullable|string|max:100',
            'questions.*.section_id' => 'nullable|integer',
            'questions.*.question_type' => 'nullable|in:choice,multi,rating,essay',
            'questions.*.rating_max' => 'nullable|integer|min:2|max:10',
            'questions.*.options' => 'nullable|array',
            'questions.*.correct_index' => 'nullable|integer|min:0',
            'questions.*.correct_indexes' => 'nullable',
            'questions.*.keyword' => 'nullable|string',
            'questions.*.points' => 'nullable|numeric',
            'questions.*.image_path' => 'nullable|string',
            'questions.*.audio_path' => 'nullable|string',
            'questions.*.audio_max_plays' => 'nullable|integer|min:1|max:99',
        ]);

        $sort = (int) QuizQuestion::where('quiz_paket_id', $paketId)->max('sort') + 1;
        $created = 0;
        $errors = [];

        foreach ($request->questions as $q) {
            try {
                $type = $q['question_type'] ?? 'choice';
                $questionText = !empty(trim((string) ($q['question'] ?? ''))) ? trim((string) $q['question']) : null;

                $sectionId = null;
                if (!empty($q['section_id'])) {
                    $sectionId = (int) $q['section_id'];
                    if (!QuizSection::where('id', $sectionId)->where('quiz_paket_id', $paketId)->exists()) {
                        $sectionId = null;
                    }
                }
                if ($sectionId === null && !empty(trim((string) ($q['section'] ?? '')))) {
                    $name = trim((string) $q['section']);
                    $section = QuizSection::where('quiz_paket_id', $paketId)->where('name', $name)->first();
                    if (!$section) {
                        $section = QuizSection::create([
                            'quiz_paket_id' => $paketId,
                            'name' => $name,
                            'sort' => ((int) QuizSection::where('quiz_paket_id', $paketId)->max('sort')) + 1,
                        ]);
                    }
                    $sectionId = $section->id;
                }

                $options = $this->normalizeOptions($q['options'] ?? []);
                $data = [
                    'quiz_paket_id' => $paketId,
                    'question_type' => $type,
                    'section_id' => $sectionId,
                    'image_path' => !empty($q['image_path']) ? $q['image_path'] : null,
                    'audio_path' => !empty($q['audio_path']) ? $q['audio_path'] : null,
                    'audio_max_plays' => !empty($q['audio_path']) && !empty($q['audio_max_plays']) ? (int) $q['audio_max_plays'] : null,
                    'sort' => $sort++,
                ];

                if ($type === 'essay') {
                    $data['options'] = [];
                    $data['correct_index'] = null;
                    $data['correct_indexes'] = null;
                    $data['rating_max'] = null;
                    $data['keyword'] = !empty(trim((string) ($q['keyword'] ?? ''))) ? trim((string) $q['keyword']) : null;
                } elseif ($type === 'rating') {
                    $ratingMax = (int) ($q['rating_max'] ?? 9);
                    $ratingMax = max(2, min(10, $ratingMax));
                    $data['options'] = array_map('strval', range(1, $ratingMax));
                    $data['correct_index'] = null;
                    $data['correct_indexes'] = null;
                    $data['rating_max'] = $ratingMax;
                } else {
                    $options = array_values(array_filter($options, fn ($o) => $o['text'] !== '' || $o['image_path'] !== null));
                    if (count($options) < 2) {
                        $errors[] = 'Soal "' . mb_substr((string) ($questionText ?? '(tanpa teks)'), 0, 40) . '": minimal 2 opsi jawaban (dilewati)';
                        continue;
                    }
                    $data['options'] = array_slice($options, 0, 6);
                    $data['rating_max'] = null;
                    if ($type === 'multi') {
                        $keys = array_values(array_filter(
                            $this->normalizeCorrectIndexes($q['correct_indexes'] ?? null),
                            fn ($i) => $i < count($data['options'])
                        ));
                        $data['correct_indexes'] = $keys;
                        $data['correct_index'] = null;
                    } else {
                        $data['correct_indexes'] = null;
                        $data['correct_index'] = isset($q['correct_index']) && (int) $q['correct_index'] < count($data['options']) ? (int) $q['correct_index'] : null;
                    }
                }

                $data['question'] = $questionText;
                $data['points'] = max(0, (int) ($q['points'] ?? 1));

                QuizQuestion::create($data);
                $created++;
            } catch (\Throwable $e) {
                $errors[] = 'Gagal menyimpan: ' . $e->getMessage();
            }
        }

        return response()->json([
            'message' => $created . ' soal berhasil ditambahkan',
            'created' => $created,
            'errors' => $errors,
        ], 200);
    }

    public function updateQuestion(Request $request, $id)
    {
        $question = QuizQuestion::findOrFail($id);

        $data = $request->validate([
            'question' => 'sometimes|nullable|string',
            'section_id' => 'nullable|integer|exists:quiz_sections,id',
            'question_type' => 'sometimes|string|in:choice,multi,rating,essay',
            'rating_max' => 'nullable|integer|min:2|max:10',
            'options' => 'sometimes|array',
            'options.*' => 'required',
            'correct_index' => 'nullable|integer|min:0',
            'correct_indexes' => 'nullable|array',
            'keyword' => 'nullable|string|max:2000',
            'points' => 'nullable|integer|min:1',
            'sort' => 'nullable|integer|min:0',
            'image_path' => 'nullable|string',
            'audio_path' => 'nullable|string',
            'audio_max_plays' => 'nullable|integer|min:1|max:99',
        ]);

        if (isset($data['question'])) {
            $data['question'] = !empty(trim((string) $data['question'])) ? trim((string) $data['question']) : null;
        }

        if (!empty($data['section_id']) && !QuizSection::where('id', $data['section_id'])->where('quiz_paket_id', $question->quiz_paket_id)->exists()) {
            return response()->json(['message' => 'Bagian tidak valid untuk paket ini'], 422);
        }

        if (isset($data['question_type'])) {
            $type = $data['question_type'];
            if ($type === 'essay') {
                $data['options'] = [];
                $data['correct_index'] = null;
                $data['correct_indexes'] = null;
                $data['rating_max'] = null;
                $data['keyword'] = !empty(trim((string) ($data['keyword'] ?? ''))) ? trim((string) $data['keyword']) : null;
            } elseif ($type === 'rating') {
                $ratingMax = (int) ($data['rating_max'] ?? $question->rating_max ?? count($question->options ?? []));
                $data['options'] = array_map('strval', range(1, $ratingMax));
                $data['correct_index'] = null;
                $data['correct_indexes'] = null;
                $data['rating_max'] = $ratingMax;
            } else {
                $data['rating_max'] = null;
                $options = isset($data['options'])
                    ? $this->normalizeOptions($data['options'])
                    : ($question->options ?? []);

                if ($error = $this->validateChoiceOptions($options)) {
                    return response()->json(['message' => $error], 422);
                }

                if ($type === 'multi') {
                    $rawKeys = $data['correct_indexes'] ?? $question->correct_indexes;
                    $keys = $this->normalizeCorrectIndexes($rawKeys);
                    if ($keys === []) {
                        return response()->json(['message' => 'Pilih minimal 1 jawaban benar'], 422);
                    }
                    if (max($keys) >= count($options)) {
                        return response()->json(['message' => 'Kunci jawaban melebihi jumlah opsi'], 422);
                    }
                    $data['correct_indexes'] = $keys;
                    $data['correct_index'] = null;
                } else {
                    $data['correct_indexes'] = null;
                    if (isset($data['correct_index']) && $data['correct_index'] !== null && (int) $data['correct_index'] >= count($options)) {
                        return response()->json(['message' => 'correct_index melebihi jumlah opsi'], 422);
                    }
                }

                if (isset($data['options'])) {
                    $data['options'] = $options;
                }
            }
        } elseif (isset($data['options'])) {
            $options = $this->normalizeOptions($data['options']);
            if ($error = $this->validateChoiceOptions($options)) {
                return response()->json(['message' => $error], 422);
            }
            if ($question->question_type === 'multi') {
                if (array_key_exists('correct_indexes', $data)) {
                    $keys = $this->normalizeCorrectIndexes($data['correct_indexes']);
                    if ($keys === []) {
                        return response()->json(['message' => 'Pilih minimal 1 jawaban benar'], 422);
                    }
                    if (max($keys) >= count($options)) {
                        return response()->json(['message' => 'Kunci jawaban melebihi jumlah opsi'], 422);
                    }
                    $data['correct_indexes'] = $keys;
                } else {
                    $keys = $question->correctIndexList();
                    if ($keys === [] || max($keys) >= count($options)) {
                        $data['correct_indexes'] = [];
                    }
                }
            } elseif (isset($data['correct_index']) && $data['correct_index'] !== null && (int) $data['correct_index'] >= count($options)) {
                return response()->json(['message' => 'correct_index melebihi jumlah opsi'], 422);
            }
            $data['options'] = $options;
        }

        $question->update($data);
        return response()->json(['question' => $question->fresh()]);
    }

    public function deleteQuestion($id)
    {
        QuizQuestion::findOrFail($id)->delete();
        return response()->json(['message' => 'Soal dihapus']);
    }

    // ==================== MATERI (per-paket) ====================

    private function syncLessonSlides(Lesson $lesson, Request $request)
    {
        if ($request->has('remove_slides')) {
            $removeIds = array_filter(array_map('intval', (array) $request->input('remove_slides')));
            $removes = $lesson->slides()->whereIn('id', $removeIds)->get();
            foreach ($removes as $slide) {
                Storage::disk('public')->delete($slide->file_path);
                $slide->delete();
            }
        }

        if ($request->hasFile('slides')) {
            $sort = $lesson->slides()->max('sort') ?? 0;
            foreach ($request->file('slides') as $file) {
                $sort++;
                LessonSlide::create([
                    'lesson_id' => $lesson->id,
                    'file_path' => $file->store('lms/lesson-slides', 'public'),
                    'file_name' => $file->getClientOriginalName(),
                    'file_type' => $file->getMimeType(),
                    'file_size' => $file->getSize(),
                    'sort' => $sort,
                ]);
            }
        }
    }

    private function applyLessonFile(?Lesson $lesson, Request $request, array &$data)
    {
        if ($request->hasFile('file')) {
            if ($lesson && $lesson->file_path) {
                Storage::disk('public')->delete($lesson->file_path);
            }
            $file = $request->file('file');
            $data['file_path'] = $file->store('lms/lesson-files', 'public');
            $data['file_name'] = $file->getClientOriginalName();
            $data['file_type'] = $file->getMimeType();
            $data['file_size'] = $file->getSize();
        } elseif ($request->input('remove_file') === '1' && $lesson && $lesson->file_path) {
            Storage::disk('public')->delete($lesson->file_path);
            $data['file_path'] = null;
            $data['file_name'] = null;
            $data['file_type'] = null;
            $data['file_size'] = null;
        }
    }

    private function destroyLessonFiles(Lesson $lesson)
    {
        if ($lesson->file_path) {
            Storage::disk('public')->delete($lesson->file_path);
        }
        foreach ($lesson->slides()->get() as $slide) {
            Storage::disk('public')->delete($slide->file_path);
        }
    }

    public function materi($paketId)
    {
        $paket = QuizPaket::findOrFail($paketId);
        $lessons = Lesson::where('paket_id', $paket->id)
            ->with('slides')
            ->orderBy('sort')
            ->get();
        return response()->json(['paket' => $paket, 'lessons' => $lessons]);
    }

    public function storeMateri(Request $request, $paketId)
    {
        $paket = QuizPaket::findOrFail($paketId);

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'content' => 'nullable|string',
            'video_url' => 'nullable|string|max:500',
            'file' => 'nullable|file|mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,txt|max:51200',
            'slides' => 'nullable|array|max:30',
            'slides.*' => 'file|image|mimes:jpg,jpeg,png,webp|max:10240',
            'sort' => 'nullable|integer|min:0',
            'status' => 'nullable|in:aktif,nonaktif',
        ]);

        $this->applyLessonFile(null, $request, $data);
        unset($data['file']);

        $data['paket_id'] = $paket->id;
        $data['course_id'] = $paket->course_id;
        $data['sort'] = (int) ($data['sort'] ?? (Lesson::where('paket_id', $paket->id)->max('sort') + 1));

        $lesson = Lesson::create($data);
        if ($request->hasFile('slides')) {
            $this->syncLessonSlides($lesson, $request);
        }
        return response()->json(['lesson' => $lesson->fresh()->load('slides')], 201);
    }

    public function updateMateri(Request $request, $id)
    {
        $lesson = Lesson::findOrFail($id);

        $data = $request->validate([
            'title' => 'sometimes|string|max:255',
            'content' => 'nullable|string',
            'video_url' => 'nullable|string|max:500',
            'file' => 'nullable|file|mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,txt|max:51200',
            'slides' => 'nullable|array|max:30',
            'slides.*' => 'file|image|mimes:jpg,jpeg,png,webp|max:10240',
            'remove_slides' => 'nullable|array',
            'remove_slides.*' => 'integer|exists:lms_lesson_slides,id',
            'remove_file' => 'nullable|in:0,1',
            'sort' => 'nullable|integer|min:0',
            'status' => 'nullable|in:aktif,nonaktif',
        ]);

        $this->applyLessonFile($lesson, $request, $data);
        unset($data['file']);

        $this->syncLessonSlides($lesson, $request);

        $lesson->update($data);
        return response()->json(['lesson' => $lesson->fresh()->load('slides')]);
    }

    public function deleteMateri($id)
    {
        $lesson = Lesson::findOrFail($id);
        $this->destroyLessonFiles($lesson);
        $lesson->delete();
        return response()->json(['message' => 'Materi dihapus']);
    }

    /**
     * Level resmi paket. Satu paket terikat satu kelas / satu pasangan
     * batch+level, jadi semua pesertanya dijamin berlevel sama. Level dari
     * absensi siswa tidak boleh dipakai untuk pengelompokan hasil, karena
     * riwayat absensi bisa menunjuk kelas level lain sehingga kandidat
     * terbelah ke beberapa grup.
     */
    private function levelResmiPaket($paket): ?int
    {
        $level = $paket->level;
        if (($level === null || $level === '') && $paket->course) {
            $level = $paket->course->kelasSensei?->level ?? $paket->course->level;
        }

        return ($level === null || $level === '') ? null : (int) $level;
    }

    public function results($paketId)
    {
        $paket = QuizPaket::findOrFail($paketId);
        $paket->loadMissing(['course:id,level,kelas_sensei_id', 'course.kelasSensei:id,level']);
        $levelPaket = $this->levelResmiPaket($paket);

        $attempts = QuizAttempt::with(['siswa:id,nama,batch,level,batch_id', 'siswa.batchRelasi.cabang'])
            ->where('quiz_paket_id', $paket->id)
            ->orderByDesc('created_at')
            ->get();

        // Rincian jawaban per BAGIAN (section) untuk grafik persentase.
        // Logikanya dipusatkan di QuizSectionScore supaya sama persis dengan
        // angka yang tercetak di sertifikat.
        $sectionScores = QuizSectionScore::untukBanyakAttempt(
            $paket->id,
            $attempts->pluck('id')->all()
        );
        $buildSections = fn ($attemptId) => $sectionScores[(int) $attemptId] ?? [];

        $participants = $attempts->groupBy('siswa_id')->map(function ($rows) use ($buildSections, $levelPaket) {
            $siswa = $rows->first()->siswa;
            $levelSiswa = ($siswa?->level === null || $siswa?->level === '') ? null : (int) $siswa->level;
            return [
                'siswa_id' => (int) $rows->first()->siswa_id,
                'nama' => $siswa?->nama ?? 'Tanpa nama',
                'cabang' => $siswa?->batchRelasi?->cabang?->nama_cabang,
                'batch' => $siswa?->batchRelasi?->nama_batch,
                'level' => $levelPaket ?? $levelSiswa,
                'attempts_count' => $rows->count(),
                'best_score' => (int) $rows->where('status', 'submitted')->max('score'),
                'attempts' => $rows->map(fn ($a) => [
                    'attempt_id' => $a->id,
                    'attempt_number' => $a->attempt_number,
                    'status' => $a->status,
                    'score' => $a->score,
                    'correct_count' => $a->correct_count,
                    'total_count' => $a->total_count,
                    'warnings' => $a->warnings,
                    'auto_submitted' => $a->auto_submitted,
                    'sections' => $buildSections($a->id),
                    'started_at' => $a->started_at?->toIso8601String(),
                    'submitted_at' => $a->submitted_at?->toIso8601String(),
                    'webcam_photo' => $a->webcam_photo ? asset('storage/' . $a->webcam_photo) : null,
                ]),
            ];
        })->values();

        return response()->json([
            'paket' => $paket->loadCount('questions'),
            'participants' => $participants,
        ]);
    }

    // Live proctoring monitor untuk SATU KURSUS LMS, mencakup SEMUA batch.
    // Mirip GuruQuizController::monitor tetapi tidak dibatasi kelas sensei:
    // untuk ADMIN/MANAGER/HR global (semua cabang), untuk ADMIN_CABANG
    // dibatasi batch cabangnya. Dibangun untuk polling ~3s.
    public function courseMonitor(Request $request, $courseId)
    {
        $user = $this->adminUser();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $course = Course::with('batch:id,nama_batch')->findOrFail($courseId);

        $date = $request->query('date');
        $date = $date && preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) ? $date : now()->toDateString();

        $batchIds = null;
        if (!$this->isGlobal()) {
            $ids = $this->getBranchBatchIds();
            $batchIds = empty($ids) ? null : $ids;
        }

        // Paket kursus bisa tertaut lewat course_id, lessons.paket_id,
        // atau pivot lms_lesson_quiz_pakets. Gabungkan semuanya supaya paket
        // yang dibuat dari bank soal / ditautkan ke pertemuan tetap terpantau.
        $paketIds = QuizPaket::where('course_id', $course->id)->pluck('id');
        $paketIds = $paketIds->merge(
            DB::table('lms_course_quiz_pakets')->where('course_id', $course->id)->pluck('quiz_paket_id')
        );

        $lessonIds = $course->lessons()->pluck('id');
        if ($lessonIds->isNotEmpty()) {
            $linkedIds = DB::table('lms_lesson_quiz_pakets')
                ->whereIn('lesson_id', $lessonIds)
                ->pluck('quiz_paket_id');
            $paketIds = $paketIds->merge($linkedIds);
        }

        $directIds = $course->lessons()->whereNotNull('paket_id')->pluck('paket_id');
        $paketIds = $paketIds->merge($directIds)->map(fn ($id) => (int) $id)->unique()->values();

        // Kalau ada lesson_id, monitoring difokuskan ke paket milik pertemuan
        // itu saja supaya daftar di layar tidak tercampur paket pertemuan lain.
        $lesson = null;
        $lessonId = (int) $request->query('lesson_id');
        if ($lessonId > 0) {
            $lesson = $course->lessons()->where('id', $lessonId)->first();

            if ($lesson) {
                $lessonPaketIds = DB::table('lms_lesson_quiz_pakets')
                    ->where('lesson_id', $lesson->id)
                    ->pluck('quiz_paket_id')
                    ->map(fn ($id) => (int) $id);

                if ($lesson->paket_id) {
                    $lessonPaketIds->push((int) $lesson->paket_id);
                }

                $paketIds = $lessonPaketIds->unique()->values();
            }
        }

        $lessonPayload = $lesson ? [
            'id' => (int) $lesson->id,
            'title' => $lesson->title,
        ] : null;

        // Monitoring dari halaman pertemuan dibatasi ke batch + level milik pertemuan
        // itu. $lesson sudah divalidasi sebagai anak dari $course, jadi scope
        // diambil dari $course — bukan dari query string, supaya klien tidak
        // bisa mengarang batch lain. Monitoring per paket soal (tanpa lesson_id)
        // tetap lintas batch. Dihitung di sini karena juga dipakai respons kosong.
        $restrictBatchId = $lesson ? (int) ($course->batch_id ?? 0) : 0;
        $restrictLevel = $lesson ? ($course->level === null ? null : (string) $course->level) : null;

        $pakets = QuizPaket::whereIn('id', $paketIds)
            ->withCount('questions')
            ->orderBy('id')
            ->get();

        $selectedId = (int) $request->query('paket_id');
        $paket = $pakets->firstWhere('id', $selectedId) ?? $pakets->first();

        if (!$paket) {
            return response()->json([
                'course' => [
                    'id' => $course->id,
                    'title' => $course->title,
                    'level' => $course->level,
                    'batch_name' => $course->batch?->nama_batch,
                ],
                'lesson' => $lessonPayload,
                'scope' => [
                    'batch_id' => $restrictBatchId > 0 ? $restrictBatchId : null,
                    'level' => $restrictLevel,
                    'batch_name' => $restrictBatchId > 0
                        ? \App\Models\Batch::where('id', $restrictBatchId)->value('nama_batch')
                        : null,
                ],
                'pakets' => [],
                'paket' => null,
                'server_time' => now()->toIso8601String(),
                'date' => $date,
                'dates' => [],
                'attempts' => [],
            ]);
        }

        $paket->load('questions');
        $paket->loadMissing(['course:id,level,kelas_sensei_id', 'course.kelasSensei:id,level']);
        $levelPaket = $this->levelResmiPaket($paket);

        $scope = function ($q) use ($batchIds, $restrictBatchId, $restrictLevel) {
            $q->whereHas('siswa', function ($sq) use ($batchIds, $restrictBatchId, $restrictLevel) {
                if ($batchIds !== null) {
                    $sq->whereIn('batch_id', $batchIds);
                }
                if ($restrictBatchId > 0) {
                    $sq->where('batch_id', $restrictBatchId);
                }
                if ($restrictLevel !== null) {
                    $sq->where('level', $restrictLevel);
                }
            });
        };

        // Kalau tidak ada pembatasan lain, scope tidak perlu dijalankan sama sekali.
        $butuhScope = $batchIds !== null || $restrictBatchId > 0 || $restrictLevel !== null;

        $attempts = QuizAttempt::with(['siswa:id,nama,batch,level,batch_id', 'siswa.batchRelasi.cabang', 'answers:id,quiz_attempt_id,quiz_question_id,selected_index,selected_indexes,answer_text,is_correct,earned_points,updated_at'])
            ->where('quiz_paket_id', $paket->id)
            ->when($butuhScope, $scope)
            ->where(function ($q) use ($date) {
                $q->where(function ($q2) use ($date) {
                    $q2->where('status', 'in_progress')->whereDate('created_at', $date);
                })->orWhere(function ($q2) use ($date) {
                    $q2->whereNotNull('submitted_at')->whereDate('submitted_at', $date);
                });
            })
            ->orderByDesc('created_at')
            ->get();

        $dates = QuizAttempt::where('quiz_paket_id', $paket->id)
            ->when($butuhScope, $scope)
            ->selectRaw('DATE(COALESCE(submitted_at, created_at)) as day, COUNT(*) as cnt')
            ->groupBy('day')
            ->orderByDesc('day')
            ->get()
            ->map(fn ($r) => [
                'date' => (string) $r->day,
                'count' => (int) $r->cnt,
                'is_today' => (string) $r->day === now()->toDateString(),
            ]);

        $rows = $attempts->map(function ($a) use ($paket, $levelPaket) {
            $siswa = $a->siswa;
            $levelSiswa = ($siswa?->level === null || $siswa?->level === '') ? null : (int) $siswa->level;

            $statuses = $paket->questions->map(function ($q) use ($a) {
                $ans = $a->answers->firstWhere('quiz_question_id', $q->id);
                if (($q->question_type ?? 'choice') === 'essay') {
                    $text = trim((string) ($ans?->answer_text ?? ''));
                    if ($text === '') return 'kosong';
                    if ($ans?->is_correct === true) return 'benar';
                    if ($ans?->is_correct === false) return 'salah';
                    return 'pending';
                }
                if (($q->question_type ?? 'choice') === 'rating') {
                    return $ans?->selected_index !== null ? 'benar' : 'kosong';
                }
                if ($q->isMulti()) {
                    $sel = QuizQuestion::normalizeIndexes($ans?->selected_indexes);
                    if ($sel === []) return 'kosong';
                    return $q->isAnswerCorrect($sel) ? 'benar' : 'salah';
                }
                $sel = $ans?->selected_index;
                if ($sel === null) return 'kosong';
                return (int) $sel === (int) $q->correct_index ? 'benar' : 'salah';
            })->values();

            $answered = $a->answers->filter(function ($ans) {
                return ($ans->selected_index !== null && (int) $ans->selected_index >= 0)
                    || QuizQuestion::normalizeIndexes($ans->selected_indexes) !== []
                    || ($ans->answer_text !== null && trim($ans->answer_text) !== '');
            })->count();

            $remaining = null;
            if ($a->status === 'in_progress' && $a->started_at) {
                $end = $a->started_at->getTimestamp() + $a->time_limit_seconds;
                $remaining = max(0, $end - now()->getTimestamp());
            }

            $last = $a->answers->max('updated_at') ?? $a->updated_at;

            // Poin sementara: dijumlahkan dari questions->points untuk jawaban
            // yang sudah benar, supaya terlihat live meski attempt belum selesai.
            // Esai yang belum dinilai tidak ikut dihitung karena nilainya belum ada.
            $livePoints = 0;
            foreach ($paket->questions as $i => $q) {
                if (($statuses[$i] ?? 'kosong') === 'benar') {
                    $livePoints += (int) $q->points;
                }
            }

            return [
                'attempt_id' => $a->id,
                'attempt_number' => $a->attempt_number,
                'status' => $a->status,
                'auto_submitted' => (bool) $a->auto_submitted,
                'score' => $a->score,
                'live_points' => $livePoints,
                'max_points' => (int) $paket->questions->sum('points'),
                'warnings' => $a->warnings,
                'max_warnings' => (int) $paket->max_warnings,
                'time_limit_seconds' => $a->time_limit_seconds,
                'remaining_seconds' => $remaining,
                'started_at' => $a->started_at?->toIso8601String(),
                'submitted_at' => $a->submitted_at?->toIso8601String(),
                'answered_count' => $answered,
                'total_count' => (int) $paket->questions_count,
                'correct_count' => $statuses->filter(fn ($s) => $s === 'benar')->count(),
                'answers_status' => $statuses->all(),
                'last_activity' => $last?->toIso8601String(),
                'paket_id' => (int) $paket->id,
                'siswa' => [
                    'id' => (int) $a->siswa_id,
                    'nama' => $siswa?->nama ?? 'Tanpa nama',
                    'cabang' => $siswa?->batchRelasi?->cabang?->nama_cabang,
                    'batch' => $siswa?->batchRelasi?->nama_batch,
                    'level' => $levelPaket ?? $levelSiswa,
                ],
            ];
        })->values();

        // Peringkat live: poin sementara tertinggi di atas, lalu jumlah soal
        // terjawab, lalu yang mulai lebih dulu. Kandidat bisa saling menyalip
        // selama mengerjakan karena list diurutkan ulang tiap polling.
        $rows = $rows->sort(function ($x, $y) {
            if ($x['live_points'] !== $y['live_points']) {
                return $y['live_points'] <=> $x['live_points'];
            }
            if ($x['answered_count'] !== $y['answered_count']) {
                return $y['answered_count'] <=> $x['answered_count'];
            }

            return strcmp((string) $x['started_at'], (string) $y['started_at']);
        })->values()->map(function ($row, $i) {
            $row['rank'] = $i + 1;

            return $row;
        });

        // Daftar siswa yang belum mengerjakan (opsional, jika ada lesson_id)
        $roster = [];
        if ($lesson) {
            $attemptSiswaIds = $attempts->pluck('siswa_id')->map(fn ($id) => (int) $id)->all();
            $pertemuanDate = $lesson->pertemuanTanggal();
            $batchIdScope = (int) ($course->batch_id ?? 0);
            $levelScope = $course->level === null ? null : (string) $course->level;

            $absensiMap = [];
            if ($pertemuanDate && $batchIdScope > 0) {
                $absensiMap = AbsensiSiswa::whereHas('siswa', function ($sq) use ($batchIdScope, $levelScope) {
                    $sq->where('batch_id', $batchIdScope);
                    if ($levelScope !== null) {
                        $sq->where('level', $levelScope);
                    }
                })
                    ->whereDate('tanggal', $pertemuanDate)
                    ->pluck('status', 'siswa_id')
                    ->all();
            }

            $siswaQuery = Siswa::with('batchRelasi:id,nama_batch')
                ->where('status', 'AKTIF');
            if ($batchIdScope > 0) {
                $siswaQuery->where('batch_id', $batchIdScope);
            }
            if ($levelScope !== null) {
                $siswaQuery->where('level', $levelScope);
            }
            $roster = $siswaQuery->orderBy('nama')
                ->get(['id', 'nama', 'batch_id', 'level'])
                ->filter(function ($s) use ($attemptSiswaIds, $pertemuanDate, $absensiMap) {
                    if (in_array((int) $s->id, $attemptSiswaIds, true)) {
                        return false;
                    }
                    if ($pertemuanDate) {
                        $status = $absensiMap[$s->id] ?? null;
                        return in_array($status, ['HADIR', 'TERLAMBAT'], true);
                    }
                    return true;
                })
                ->map(function ($s) use ($absensiMap) {
                    return [
                        'id' => (int) $s->id,
                        'nama' => $s->nama,
                        'batch' => $s->batchRelasi?->nama_batch,
                        'level' => $s->level,
                        'attendance' => $absensiMap[$s->id] ?? null,
                    ];
                })
                ->values()
                ->all();
        }

        // Ringkasan live / kumpul hari ini per paket, untuk chip pemilih paket.
        $paketSummary = $pakets->map(function ($p) use ($butuhScope, $scope) {
            return [
                'id' => $p->id,
                'title' => $p->title,
                'template' => $p->template,
                'questions_count' => (int) $p->questions_count,
                'live_today' => (int) QuizAttempt::where('quiz_paket_id', $p->id)
                    ->where('status', 'in_progress')
                    ->whereDate('created_at', now()->toDateString())
                    ->when($butuhScope, $scope)
                    ->count(),
                'submitted_today' => (int) QuizAttempt::where('quiz_paket_id', $p->id)
                    ->whereNotNull('submitted_at')
                    ->whereDate('submitted_at', now()->toDateString())
                    ->when($butuhScope, $scope)
                    ->count(),
            ];
        })->values();

        return response()->json([
            'course' => [
                'id' => $course->id,
                'title' => $course->title,
                'level' => $course->level,
                'batch_name' => $course->batch?->nama_batch,
            ],
            'lesson' => $lessonPayload,
            'pakets' => $paketSummary,
            'paket' => [
                'id' => $paket->id,
                'title' => $paket->title,
                'template' => $paket->template,
                'time_limit_minutes' => $paket->time_limit_minutes,
                'max_warnings' => (int) $paket->max_warnings,
                'questions_count' => (int) $paket->questions_count,
            ],
            'server_time' => now()->toIso8601String(),
            'date' => $date,
            'dates' => $dates,
            'attempts' => $rows,
            'roster' => $roster,
        ]);
    }

    /**
     * Dashboard monitoring tingkat kursus: daftar pertemuan mana saja yang
     * punya paket soal, plus berapa kandidat yang sedang mengerjakan real-time.
     */
    public function courseMonitorOverview(Request $request, $courseId)
    {
        $user = $this->adminUser();
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated'], 401);
        }

        $course = Course::with('batch:id,nama_batch')->findOrFail($courseId);

        $date = $request->query('date');
        $date = $date && preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) ? $date : now()->toDateString();

        $batchIds = null;
        if (!$this->isGlobal()) {
            $ids = $this->getBranchBatchIds();
            $batchIds = empty($ids) ? null : $ids;
        }

        $lessons = $course->lessons()
            ->orderBy('sort')
            ->orderBy('id')
            ->get(['id', 'course_id', 'paket_id', 'title', 'status', 'sort']);

        // Kumpulkan paket yang tertaut ke setiap pertemuan.
        $lessonIds = $lessons->pluck('id')->all();
        $pivot = DB::table('lms_lesson_quiz_pakets')
            ->whereIn('lesson_id', $lessonIds)
            ->get(['lesson_id', 'quiz_paket_id', 'status']);

        $pivotByLesson = [];
        $allPaketIds = [];
        foreach ($pivot as $row) {
            $pivotByLesson[(int) $row->lesson_id][] = (int) $row->quiz_paket_id;
            $allPaketIds[] = (int) $row->quiz_paket_id;
        }

        // Paket yang ditautkan langsung lewat lessons.paket_id juga dihitung.
        $directIds = $lessons->pluck('paket_id')->filter()->map(fn ($id) => (int) $id)->all();
        foreach ($directIds as $id) {
            $allPaketIds[] = $id;
        }

        // Semua paket milik kursus ini (termasuk yang dipakai bersama lewat
        // pivot lms_course_quiz_pakets) ikut diambil agar paket yang belum
        // tertaut ke pertemuan mana pun tetap bisa dipantau.
        foreach (DB::table('lms_course_quiz_pakets')->where('course_id', $course->id)->pluck('quiz_paket_id') as $id) {
            $allPaketIds[] = (int) $id;
        }
        foreach (QuizPaket::where('course_id', $course->id)->pluck('id') as $id) {
            $allPaketIds[] = (int) $id;
        }

        $allPaketIds = array_values(array_unique(array_filter($allPaketIds)));
        $pakets = QuizPaket::whereIn('id', $allPaketIds)
            ->withCount('questions')
            ->get(['id', 'title', 'template', 'status', 'time_limit_minutes', 'questions_count', 'max_attempts'])
            ->keyBy('id');

        // Agregasi attempt sekali jalan untuk seluruh paket.
        $agg = [];
        if ($allPaketIds) {
            $rows = QuizAttempt::whereIn('quiz_paket_id', $allPaketIds)
                ->when($batchIds !== null, fn ($q) => $q->whereHas('siswa', fn ($sq) => $sq->whereIn('batch_id', $batchIds)))
                ->where(function ($q) use ($date) {
                    $q->where(fn ($q2) => $q2->where('status', 'in_progress')->whereDate('created_at', $date))
                        ->orWhere(fn ($q2) => $q2->whereNotNull('submitted_at')->whereDate('submitted_at', $date));
                })
                ->selectRaw('quiz_paket_id, status, COUNT(*) as cnt, SUM(warnings) as warn')
                ->groupBy('quiz_paket_id', 'status')
                ->get();

            foreach ($rows as $r) {
                $pid = (int) $r->quiz_paket_id;
                $agg[$pid] ??= ['live' => 0, 'submitted' => 0, 'warnings' => 0];
                if ($r->status === 'in_progress') {
                    $agg[$pid]['live'] = (int) $r->cnt;
                } else {
                    $agg[$pid]['submitted'] = (int) $r->cnt;
                }
                $agg[$pid]['warnings'] += (int) ($r->warn ?? 0);
            }
        }

        $lessonTanggal = [];
        if ($course->kelas_sensei_id) {
            $dates = (KelasSensei::find($course->kelas_sensei_id)?->daftarPertemuan()) ?? [];
            foreach ($lessons as $i => $l) {
                if (isset($dates[$i])) {
                    $lessonTanggal[(int) $l->id] = $dates[$i];
                }
            }
        }

        $paketRow = function ($paketId) use ($pakets, $agg) {
            $p = $pakets->get($paketId);
            if (!$p) {
                return null;
            }
            $a = $agg[$paketId] ?? ['live' => 0, 'submitted' => 0, 'warnings' => 0];

            return [
                'id' => (int) $p->id,
                'title' => $p->title,
                'template' => $p->template,
                'status' => $p->status,
                'time_limit_minutes' => (int) $p->time_limit_minutes,
                'questions_count' => (int) $p->questions_count,
                'max_attempts' => (int) $p->max_attempts,
                'live_count' => $a['live'],
                'submitted_count' => $a['submitted'],
                'warning_total' => $a['warnings'],
            ];
        };

        $lessonRows = [];
        $totalLive = 0;
        $totalSubmitted = 0;
        $totalWarnings = 0;
        $lessonWithQuiz = 0;

        foreach ($lessons as $i => $l) {
            $ids = $pivotByLesson[(int) $l->id] ?? [];
            if ($l->paket_id) {
                $ids[] = (int) $l->paket_id;
            }
            $ids = array_values(array_unique($ids));

            $paketRows = [];
            foreach ($ids as $pid) {
                $row = $paketRow($pid);
                if ($row) {
                    $paketRows[] = $row;
                }
            }

            if (empty($paketRows)) {
                continue;
            }

            $lessonWithQuiz++;
            $live = array_sum(array_column($paketRows, 'live_count'));
            $submitted = array_sum(array_column($paketRows, 'submitted_count'));
            $warn = array_sum(array_column($paketRows, 'warning_total'));

            $totalLive += $live;
            $totalSubmitted += $submitted;
            $totalWarnings += $warn;

            $lessonRows[] = [
                'id' => (int) $l->id,
                'pertemuan_ke' => $i + 1,
                'title' => $l->title,
                'status' => $l->status,
                'tanggal' => $lessonTanggal[(int) $l->id] ?? null,
                'paket_count' => count($paketRows),
                'live_count' => $live,
                'submitted_count' => $submitted,
                'warning_total' => $warn,
                'pakets' => $paketRows,
            ];
        }

        // Paket yang ada di kursus tapi belum tertaut ke pertemuan mana pun.
        $linked = [];
        foreach ($lessonRows as $lr) {
            foreach ($lr['pakets'] as $pr) {
                $linked[$pr['id']] = true;
            }
        }
        $orphanPakets = [];
        foreach (QuizPaket::whereIn('id', $allPaketIds)->withCount('questions')->get() as $p) {
            if (!isset($linked[(int) $p->id])) {
                $orphanPakets[] = $paketRow((int) $p->id);
            }
        }

        return response()->json([
            'course' => [
                'id' => (int) $course->id,
                'title' => $course->title,
                'level' => $course->level,
                'batch_name' => $course->batch?->nama_batch,
                'lesson_total' => $lessons->count(),
            ],
            'totals' => [
                'lesson_with_quiz' => $lessonWithQuiz + ($orphanPakets ? 1 : 0),
                'paket_count' => count($allPaketIds),
                'live_total' => $totalLive,
                'submitted_total' => $totalSubmitted,
                'warning_total' => $totalWarnings,
            ],
            'lessons' => $lessonRows,
            'orphan_pakets' => array_values(array_filter($orphanPakets)),
            'server_time' => now()->toIso8601String(),
            'date' => $date,
        ]);
    }

    public function resetAttempts(Request $request, $paketId)
    {
        $paket = QuizPaket::findOrFail($paketId);

        $data = $request->validate([
            'siswa_id' => 'nullable|integer',
        ]);

        $query = QuizAttempt::where('quiz_paket_id', $paket->id);
        if (!empty($data['siswa_id'])) {
            $query->where('siswa_id', (int) $data['siswa_id']);
        }

        $count = $query->count();
        $siswaNames = $query->get()->map(fn ($a) => $a->siswa?->nama)->unique()->values();

        $query->delete();

        return response()->json([
            'message' => "Berhasil mereset {$count} percobaan",
            'deleted' => $count,
            'siswa' => $siswaNames,
        ]);
    }

    public function attemptDetail($attemptId)
    {
        $attempt = QuizAttempt::with(['paket.user', 'siswa:id,nama'])
            ->where('id', $attemptId)
            ->firstOrFail();

        $answers = $attempt->answers->keyBy('quiz_question_id');
        $rows = $attempt->paket->questions->map(function ($q) use ($answers) {
            $a = $answers->get($q->id);
            return [
                'id' => $q->id,
                'question' => $q->question,
                'question_type' => $q->question_type ?? 'choice',
                'rating_max' => $q->rating_max,
                'options' => $q->options,
                'correct_index' => $q->correct_index,
                'correct_indexes' => $q->correct_indexes,
                'keyword' => $q->keyword,
                'points' => $q->points,
                'sort' => $q->sort,
                'image_url' => $q->image_url,
                'audio_url' => $q->audio_url,
                'audio_max_plays' => $q->audio_max_plays,
                'selected_index' => $a?->selected_index,
                'selected_indexes' => QuizQuestion::normalizeIndexes($a?->selected_indexes),
                'answer_text' => $a?->answer_text,
                'earned_points' => $a?->earned_points,
                'is_correct' => $a?->is_correct,
            ];
        });

        return response()->json([
            'attempt' => $attempt,
            'questions' => $rows,
            'siswa' => $attempt->siswa,
            'sertifikat' => $this->sertifikatUntukAttempt($attemptId),
        ]);
    }

    /**
     * Sertifikat milik satu percobaan untuk ditampilkan/ dicetak guru dan admin.
     * Null kalau paketnya tidak memakai fitur sertifikasi.
     */
    private function sertifikatUntukAttempt(int $attemptId): ?array
    {
        $sertifikat = QuizSertifikat::where('quiz_attempt_id', $attemptId)->first();

        return $sertifikat ? QuizSertifikatService::payload($sertifikat) : null;
    }

    public function gradeAttempt(Request $request, $attemptId)
    {
        $attempt = QuizAttempt::with('paket')->where('id', $attemptId)->firstOrFail();

        if ($attempt->status !== 'submitted') {
            return response()->json(['message' => 'Percobaan belum selesai, tidak bisa dinilai'], 422);
        }

        $data = $request->validate([
            'grades' => 'required|array',
            'grades.*.question_id' => 'required|integer',
            'grades.*.earned_points' => 'nullable|integer|min:0',
        ]);

        $questions = $attempt->paket->questions->keyBy('id');

        foreach ($data['grades'] as $g) {
            $question = $questions->get($g['question_id']);
            if (!$question || $question->question_type !== 'essay') {
                continue;
            }

            $answer = QuizAnswer::where('quiz_attempt_id', $attempt->id)
                ->where('quiz_question_id', $question->id)
                ->first();
            if (!$answer || trim((string) $answer->answer_text) === '') {
                continue;
            }

            $earned = max(0, (int) ($g['earned_points'] ?? 0));
            $points = (int) $question->points;

            $answer->update([
                'earned_points' => $earned,
                'is_correct' => $earned >= $points ? true : ($earned > 0 ? null : false),
            ]);
        }

        $attempt->recomputeScore();
        $attempt->refresh();

        // Koreksi nilai esai juga harus memperbarui kolom "Ulangan" di
        // Penilaian Siswa, bukan hanya jalur assessment harian.
        try {
            $sync = app(\App\Services\QuizAssessmentSync::class);
            $sync->syncAttempt($attempt);
            $sync->syncAttemptFromLesson($attempt);
        } catch (\Throwable $e) {
            // Sinkronisasi nilai opsional: penyimpanan nilai esai tetap berhasil.
            \Illuminate\Support\Facades\Log::error('QuizAssessmentSync gagal setelah koreksi esai: ' . $e->getMessage(), [
                'attempt_id' => $attempt->id,
                'trace' => $e->getTraceAsString(),
            ]);
        }

        return response()->json([
            'attempt' => $attempt,
            'message' => 'Nilai esai tersimpan',
        ]);
    }

    public function assignBank(Request $request)
    {
        $data = $request->validate([
            'course_id' => 'required|exists:lms_courses,id',
            'paket_ids' => 'required|array|min:1',
            'paket_ids.*' => 'integer|exists:quiz_pakets,id',
        ]);

        $courseId = (int) $data['course_id'];
        $paketIds = array_values(array_unique(array_map('intval', $data['paket_ids'])));

        // Paket di tempat sampah tidak boleh ditautkan ke kursus sebelum dipulihkan.
        if (QuizPaket::onlyTrashed()->whereIn('id', $paketIds)->exists()) {
            return response()->json([
                'message' => 'Sebagian paket masih berada di tempat sampah. Pulihkan terlebih dahulu.',
            ], 422);
        }

        // Paket yang belum punya kursus utama dijadikan milik kursus ini.
        // Paket yang sudah dipakai kursus lain tetap di kursus asalnya, lalu
        // ditautkan lewat pivot sehingga bisa dipakai di banyak kursus.
        QuizPaket::whereIn('id', $paketIds)
            ->whereNull('course_id')
            ->update(['course_id' => $courseId]);

        $existing = DB::table('lms_course_quiz_pakets')
            ->where('course_id', $courseId)
            ->whereIn('quiz_paket_id', $paketIds)
            ->pluck('quiz_paket_id')
            ->map(fn ($id) => (int) $id)
            ->all();

        $newIds = array_values(array_diff($paketIds, $existing));
        if ($newIds) {
            $now = now();
            $rows = array_map(fn ($id) => [
                'course_id' => $courseId,
                'quiz_paket_id' => $id,
                'created_at' => $now,
                'updated_at' => $now,
            ], $newIds);
            DB::table('lms_course_quiz_pakets')->insertOrIgnore($rows);
        }

        return response()->json([
            'attached' => count($newIds),
            'already_linked' => count($existing),
            'course_id' => $courseId,
        ]);
    }

    /**
     * Lepas paket dari satu kursus saja. Paket di bank (beserta soal dan
     * riwayat pengerjaannya) tidak dihapus, begitu juga tautannya di kursus lain.
     */
    public function detachBank($courseId, $paketId)
    {
        $courseId = (int) $courseId;
        $paketId = (int) $paketId;

        Course::findOrFail($courseId);
        $paket = QuizPaket::findOrFail($paketId);

        $detached = DB::table('lms_course_quiz_pakets')
            ->where('course_id', $courseId)
            ->where('quiz_paket_id', $paketId)
            ->delete();

        // course_id menyimpan kursus asal (kolom lama). Bila paket ini berasal
        // dari kursus yang dilepas, kosongkan supaya tidak tampil lagi di
        // daftar paket kursus tersebut. Data paket di bank tetap utuh.
        if ((int) $paket->course_id === $courseId) {
            $paket->course_id = null;
            $paket->save();
        }

        return response()->json([
            'message' => 'Paket soal dilepas dari kursus',
            'detached' => $detached,
            'course_id' => $courseId,
            'paket_id' => $paketId,
        ]);
    }

    private function normalizeOptions($options)
    {
        if (!is_array($options)) return [];
        $result = [];
        foreach ($options as $o) {
            if (is_array($o)) {
                $text = trim((string) ($o['text'] ?? ''));
                $imagePath = trim((string) ($o['image_path'] ?? ''));
                $result[] = ['text' => $text, 'image_path' => $imagePath ?: null];
            } else {
                $result[] = ['text' => (string) $o, 'image_path' => null];
            }
        }
        return $result;
    }

    /**
     * Validasi kumpulan opsi untuk tipe choice & multi. Mengembalikan pesan error
     * atau null bila valid.
     */
    private function validateChoiceOptions(array $options): ?string
    {
        if (count($options) < 2 || count($options) > 6) {
            return 'Opsi jawaban minimal 2 dan maksimal 6';
        }
        $searchable = array_map(fn ($o) => $o['text'] . '|' . ($o['image_path'] ?? ''), $options);
        if (count(array_unique($searchable)) !== count($searchable)) {
            return 'Opsi jawaban tidak boleh duplikat';
        }
        return null;
    }

    /**
     * Normalisasi kunci jawaban multi menjadi index int unik terurut.
     */
    private function normalizeCorrectIndexes($indexes): array
    {
        return QuizQuestion::normalizeIndexes($indexes);
    }
}