<?php

namespace App\Http\Controllers;

use App\Models\Izin;
use App\Models\IzinApproval;
use App\Models\WaIzinApproval;
use App\Services\IzinApprovalService;
use App\Services\WhatsAppService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class WaWebhookController extends Controller
{
    protected WhatsAppService $wa;

    public function __construct(WhatsAppService $wa)
    {
        $this->wa = $wa;
    }

    /**
     * Endpoint publik POST /api/wa-webhook (gateway eksternal, mis. StarSender).
     *
     * KEAMANAN: sebelumnya siapa pun bisa mengirim {"from": "<no manajer>",
     * "message": "IYA"} untuk menyetujui izin/pembayaran. Sekarang wajib
     * menyertakan secret (header X-Webhook-Secret atau query ?secret=) yang
     * cocok dengan WA_WEBHOOK_SECRET. Bila secret belum diatur, endpoint ditolak.
     */
    public function handle(Request $request)
    {
        $expected = (string) config('services.wa_gateway.incoming_webhook_secret', '');
        $given = (string) ($request->header('X-Webhook-Secret') ?? $request->query('secret', ''));

        if ($expected === '' || $given === '' || !hash_equals($expected, $given)) {
            Log::warning('WA Webhook: ditolak, secret tidak valid', ['ip' => $request->ip()]);
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        return $this->processIncoming($request->except('secret'));
    }

    /**
     * Proses pesan masuk yang SUDAH terverifikasi (dipanggil oleh handle()
     * atau oleh webhook gateway internal setelah cek X-Webhook-Secret).
     */
    public function processIncoming(array $payload)
    {
        Log::info('WA Webhook received:', $payload);

        // Robust extraction: berbagai gateway WA (StarSender dkk) membungkus
        // pesan di level berbeda (data.*, message.*, senderPn/remoteJid, dll).
        $message = $this->digPayload($payload, ['message', 'body', 'text', 'content', 'conversation', 'messageBody', 'message_body', 'messageText', 'message_text']);
        $from = $this->digPayload($payload, ['from', 'sender', 'phone', 'sender_number', 'sender_phone', 'senderPhone', 'phoneNumber', 'phone_number', 'wa_id', 'remoteJid', 'senderPn', 'cleanedSenderPn']);

        $from = $this->formatPhone($from);

        // 1) Proses balasan konfirmasi pembayaran dari admin mutasi
        if ($this->isPaymentAdmin($from)) {
            $result = $this->handlePaymentReply($from, $message);
            if ($result) {
                return response()->json($result);
            }
        }

        $managerPhone = $this->formatPhone('085773141623');

        if ($from !== $managerPhone) {
            Log::info("WA Webhook: ignored from non-manager number: {$from}");
            return response()->json(['status' => 'ignored']);
        }

        $reply = strtoupper(trim($message));
        if (!in_array($reply, ['IYA', 'YA', 'YES', 'TIDAK', 'NO', 'GAK'])) {
            Log::info("WA Webhook: unrecognized reply: {$reply}");
            return response()->json(['status' => 'unrecognized']);
        }

        $pending = WaIzinApproval::where('manager_phone', $managerPhone)
            ->where('status', 'PENDING')
            ->latest()
            ->first();

        if (!$pending) {
            Log::info("WA Webhook: no pending approval found for manager");
            $this->wa->sendMessage($managerPhone, "Tidak ada pengajuan izin yang menunggu persetujuan.");
            return response()->json(['status' => 'no_pending']);
        }

        $izin = Izin::with('user')->find($pending->izin_id);
        if (!$izin || $izin->status !== 'PENDING') {
            $pending->update(['status' => 'REJECTED', 'replied_at' => now()]);
            Log::info("WA Webhook: izin not found or already processed");
            return response()->json(['status' => 'not_found']);
        }

        $isApprove = in_array($reply, ['IYA', 'YA', 'YES']);

        $adminId = \App\Models\User::whereIn('role', ['HR', 'MANAGER'])
            ->where('status', 'AKTIF')
            ->orderBy('id')
            ->value('id');

        DB::transaction(function () use ($izin, $pending, $isApprove, $adminId) {
            if ($isApprove) {
                $izin->update([
                    'status' => 'APPROVED',
                    'approved_by' => $adminId,
                    'approved_at' => now(),
                ]);
                IzinApproval::create([
                    'izin_id' => $izin->id,
                    'approved_by' => $adminId,
                    'status' => 'APPROVED',
                    'approved_at' => now(),
                ]);
                IzinApprovalService::generateAbsensi($izin);
            } else {
                $izin->update([
                    'status' => 'REJECTED',
                    'approved_by' => $adminId,
                    'approved_at' => now(),
                ]);
                IzinApproval::create([
                    'izin_id' => $izin->id,
                    'approved_by' => $adminId,
                    'status' => 'REJECTED',
                    'approved_at' => now(),
                ]);
            }

            $pending->update([
                'status' => $isApprove ? 'APPROVED' : 'REJECTED',
                'replied_at' => now(),
            ]);
        });

        $statusText = $isApprove ? 'DISETUJUI ✅' : 'DITOLAK ❌';
        $waMessage = "Pengajuan izin atas nama *{$izin->user->name}* ({$izin->jenis_izin}) telah *{$statusText}*.";
        $this->wa->sendMessage($managerPhone, $waMessage);

        Log::info("WA Webhook: izin #{$izin->id} {$statusText}");

        return response()->json([
            'status' => 'success',
            'action' => $isApprove ? 'approved' : 'rejected',
            'izin_id' => $izin->id,
        ]);
    }

    private function formatPhone($number)
    {
        if (!$number) return '';
        $number = preg_replace('/[^0-9]/', '', $number);
        if (substr($number, 0, 1) === '0') {
            $number = '62' . substr($number, 1);
        }
        if (substr($number, 0, 2) !== '62') {
            $number = '62' . $number;
        }
        return $number;
    }

    /**
     * Cari nilai scalar pertama dari salah satu key (case-insensitive) di
     * seluruh struktur payload (termasuk bersarang data.* / message.*).
     */
    private function digPayload($node, array $keys): string
    {
        if (!is_array($node) && !is_object($node)) {
            return '';
        }

        $arr = (array) $node;
        $lower = [];
        foreach ($arr as $k => $v) {
            $lower[strtolower((string) $k)] = $v;
        }

        // 1) Cari di level saat ini (prioritas urutan key)
        foreach ($keys as $key) {
            $lk = strtolower($key);
            if (array_key_exists($lk, $lower)) {
                $v = $lower[$lk];
                if (is_scalar($v)) {
                    return (string) $v;
                }
                // Nilainya object/array (mis. message.conversation) -> turun ke dalamnya
                $nested = $this->digPayload($v, $keys);
                if ($nested !== '') {
                    return $nested;
                }
            }
        }

        // 2) Turun ke semua anak
        foreach ($arr as $v) {
            $r = $this->digPayload($v, $keys);
            if ($r !== '') {
                return $r;
            }
        }

        return '';
    }

    /**
     * Cek apakah nomor termasuk daftar admin mutasi pembayaran
     */
    private function isPaymentAdmin(string $phone): bool
    {
        $phones = \App\Models\NotificationSetting::getValue('wa_pembayaran_admin_phones');
        if (!$phones) return false;
        foreach (array_map('trim', explode(',', $phones)) as $p) {
            if ($p !== '' && $this->formatPhone($p) === $phone) {
                return true;
            }
        }
        return false;
    }

    /**
     * Proses balasan admin: KONFIRMASI => verifikasi pembayaran, BATAL => tolak
     */
    private function handlePaymentReply(string $from, string $message): ?array
    {
        $reply = strtoupper(trim($message));

        $approveWords = ['KONFIRMASI', 'CONFIRM', 'SETUJU', 'VERIFIKASI', 'VERIFY', 'BAYAR'];
        $rejectWords = ['BATAL', 'TOLAK', 'REJECT'];

        $isApprove = in_array($reply, $approveWords);
        $isReject = in_array($reply, $rejectWords);

        if (!$isApprove && !$isReject) {
            Log::info("WA Webhook: unrecognized payment reply: {$reply}");
            return ['status' => 'unrecognized_payment'];
        }

        $approval = \App\Models\WaPaymentApproval::where('admin_phone', $from)
            ->where('status', 'PENDING')
            ->latest()
            ->first();

        if (!$approval) {
            $this->wa->sendMessage($from, "Tidak ada konfirmasi pembayaran yang menunggu balasan. Silakan kirim bukti pembayaran via panel admin.");
            return ['status' => 'no_pending_payment'];
        }

        $pendaftar = \App\Models\Pendaftar::with('product')->find($approval->pendaftar_id);
        if (!$pendaftar) {
            $approval->update(['status' => 'REJECTED', 'replied_at' => now()]);
            return ['status' => 'not_found'];
        }

        $nama = $pendaftar->nama;
        $noReg = $pendaftar->no_registrasi ?? '-';

        try {
            if ($isApprove) {
                $this->approvePayment($pendaftar);
            } else {
                $this->rejectPendingPayment($pendaftar);
            }

            $approval->update([
                'status' => $isApprove ? 'APPROVED' : 'REJECTED',
                'replied_at' => now(),
            ]);

            $statusText = $isApprove ? 'KONFIRMASI ✅' : 'BATAL ❌';
            $message = "Pembayaran atas nama *{$nama}* (No. Registrasi: {$noReg}) telah *{$statusText}*.";

            if ($isApprove) {
                $message .= "\n\nStatus kandidat sekarang: *Pembayaran Dikonfirmasi*.";
            } else {
                $message .= "\n\nStatus pembayaran dikembalikan ke *Menunggu Pembayaran*.";
            }

            $this->wa->sendMessage($from, $message);

            Log::info("WA Webhook: payment #{$pendaftar->id} {$statusText} by {$from}");

            return [
                'status' => 'success',
                'action' => $isApprove ? 'approved' : 'rejected',
                'pendaftar_id' => $pendaftar->id,
            ];
        } catch (\Exception $e) {
            Log::error('WA Webhook: gagal proses pembayaran: ' . $e->getMessage());
            $this->wa->sendMessage($from, "Terjadi kesalahan saat memproses pembayaran *{$nama}*. Silakan proses lewat panel admin.");
            return ['status' => 'error', 'message' => $e->getMessage()];
        }
    }

    /**
     * Konfirmasi pembayaran: verifikasi semua pembayaran pending pendaftar
     */
    private function approvePayment($pendaftar)
    {
        $updateReq = Request::create(
            "/pendaftar/{$pendaftar->id}/update-status",
            'POST',
            ['status_pembayaran' => 'verified', 'status_pendaftaran' => 'disetujui']
        );

        (new PendaftaranController)->updateStatus($updateReq, $pendaftar->id);
    }

    /**
     * Batalkan pembayaran: tolak semua pembayaran pending pendaftar
     */
    private function rejectPendingPayment($pendaftar)
    {
        $pending = \App\Models\Pembayaran::where('pendaftar_id', $pendaftar->id)
            ->where('status', 'pending')
            ->get();

        foreach ($pending as $pembayaran) {
            try {
                (new PendaftaranController)->rejectPayment($pembayaran->id);
            } catch (\Exception $e) {
                Log::warning("WA Webhook: gagal tolak pembayaran #{$pembayaran->id}: " . $e->getMessage());
            }
        }

        $pendaftar->refresh();
        $sisaPending = \App\Models\Pembayaran::where('pendaftar_id', $pendaftar->id)
            ->where('status', 'pending')
            ->exists();

        if (!$sisaPending) {
            $pendaftar->status_pembayaran = 'unpaid';
            $pendaftar->save();
        }
    }

    public function sendTest(Request $request)
    {
        $request->validate([
            'izin_id' => 'required|exists:izins,id',
        ]);

        $izin = Izin::with('user')->findOrFail($request->izin_id);

        if ($izin->status !== 'PENDING') {
            return response()->json(['error' => 'Izin sudah diproses'], 400);
        }

        $result = $this->sendApprovalRequest($izin);

        return response()->json([
            'success' => $result,
            'message' => $result ? 'Pesan WA berhasil dikirim' : 'Gagal mengirim WA',
        ]);
    }

    public function sendApprovalRequest($izin)
    {
        $managerPhone = $this->formatPhone('085773141623');
        $userName = $izin->user->name;
        $tglMulai = \Carbon\Carbon::parse($izin->tgl_mulai)->translatedFormat('d F Y');
        $tglSelesai = \Carbon\Carbon::parse($izin->tgl_selesai)->translatedFormat('d F Y');
        $periode = $izin->tgl_mulai === $izin->tgl_selesai
            ? $tglMulai
            : "{$tglMulai} s/d {$tglSelesai}";

        WaIzinApproval::create([
            'izin_id' => $izin->id,
            'manager_phone' => $managerPhone,
            'status' => 'PENDING',
        ]);

        $message = "📋 *PENGAJUAN IZIN KARYAWAN*\n\n"
            . "Ada pengajuan izin baru:\n\n"
            . "👤 *Nama:* {$userName}\n"
            . "📋 *Jenis:* {$izin->jenis_izin}\n"
            . "📅 *Tanggal:* {$periode}\n"
            . "📝 *Alasan:* {$izin->alasan}\n\n"
            . "Apakah Anda menyetujui izin ini?\n\n"
            . "Balas: *IYA* untuk menyetujui ✅\n"
            . "Balas: *TIDAK* untuk menolak ❌";

        return $this->wa->sendMessage($managerPhone, $message);
    }

    /**
     * Uji webhook StarSender (dry-run default).
     * Mensimulasikan payload yang dikirim StarSender ke /api/wa-webhook,
     * lalu melaporkan hasil parsing & aksi yang akan dijalankan tanpa
     * mengubah data. Opsional: execute=true untuk eksekusi sungguhan.
     */
    public function simulate(Request $request)
    {
        $payloadRaw = $request->input('payload');
        $fromInput = $request->input('from');
        $messageInput = $request->input('message');

        if (is_string($payloadRaw) && trim($payloadRaw) !== '') {
            $decoded = json_decode($payloadRaw, true);
            if (json_last_error() !== JSON_ERROR_NONE || !is_array($decoded)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Payload JSON tidak valid: ' . json_last_error_msg(),
                ], 422);
            }
            $body = $decoded;
        } elseif (is_array($payloadRaw) && !empty($payloadRaw)) {
            $body = $payloadRaw;
        } else {
            $body = [
                'data' => [
                    'message' => [
                        'from' => $fromInput,
                        'conversation' => $messageInput,
                    ],
                ],
            ];
        }

        $message = $this->digPayload($body, ['message', 'body', 'text', 'content', 'conversation', 'messageBody', 'message_body', 'messageText', 'message_text']);
        $fromRaw = $this->digPayload($body, ['from', 'sender', 'phone', 'sender_number', 'sender_phone', 'senderPhone', 'phoneNumber', 'phone_number', 'wa_id', 'remoteJid', 'senderPn', 'cleanedSenderPn']);
        $from = $this->formatPhone($fromRaw);

        $reply = strtoupper(trim($message));
        $approveWords = ['KONFIRMASI', 'CONFIRM', 'SETUJU', 'VERIFIKASI', 'VERIFY', 'BAYAR'];
        $rejectWords = ['BATAL', 'TOLAK', 'REJECT'];

        $isPaymentAdmin = $this->isPaymentAdmin($from);
        $isApprove = in_array($reply, $approveWords);
        $isReject = in_array($reply, $rejectWords);
        $paymentReply = $isApprove ? 'approve' : ($isReject ? 'reject' : null);

        $pendingPayment = null;
        $pendingPaymentDetail = null;
        if ($isPaymentAdmin) {
            $pendingPayment = \App\Models\WaPaymentApproval::where('admin_phone', $from)
                ->where('status', 'PENDING')
                ->latest()
                ->first();
            if ($pendingPayment) {
                $pend = \App\Models\Pendaftar::find($pendingPayment->pendaftar_id);
                $pendingPaymentDetail = $pend ? [
                    'pendaftar_id' => $pend->id,
                    'nama' => $pend->nama,
                    'no_registrasi' => $pend->no_registrasi,
                    'status_pembayaran' => $pend->status_pembayaran,
                ] : null;
            }
        }

        $managerPhone = $this->formatPhone('085773141623');
        $isManager = $from === $managerPhone;
        $managerReply = in_array($reply, ['IYA', 'YA', 'YES', 'TIDAK', 'NO', 'GAK']) ? $reply : null;
        $hasPendingIzin = $isManager
            ? \App\Models\WaIzinApproval::where('manager_phone', $managerPhone)->where('status', 'PENDING')->latest()->exists()
            : false;

        // Eksekusi sungguhan: lewati ke handler webhook (bisa mengubah data)
        if ($request->boolean('execute')) {
            // Dipanggil dari panel admin yang sudah terautentikasi (route
            // dibatasi role admin), jadi langsung ke pemrosesan internal.
            $realResult = $this->processIncoming(is_array($body) ? $body : [])->getData(true);

            return response()->json([
                'success' => true,
                'executed' => true,
                'webhook_url' => url('/api/wa-webhook'),
                'parsed_from' => $from,
                'parsed_message' => $message,
                'is_payment_admin' => $isPaymentAdmin,
                'is_manager' => $isManager,
                'payment_reply' => $paymentReply,
                'has_pending_payment' => (bool) $pendingPayment,
                'pending_payment_detail' => $pendingPaymentDetail,
                'manager_reply' => $managerReply,
                'has_pending_izin' => $hasPendingIzin,
                'webhook_result' => $realResult,
            ]);
        }

        if ($paymentReply && $isPaymentAdmin) {
            $expected = $pendingPayment
                ? "Akan memproses {$paymentReply} pembayaran untuk *{$pendingPaymentDetail['nama']}* (No. Reg: {$pendingPaymentDetail['no_registrasi']}) dan membalas WhatsApp ke admin."
                : "Tidak ada konfirmasi pembayaran yang menunggu. Webhook akan membalas: 'Tidak ada konfirmasi pembayaran yang menunggu balasan'.";
            $expectedResult = $pendingPayment ? 'success' : 'no_pending_payment';
        } elseif ($managerReply && $isManager) {
            $expected = $hasPendingIzin
                ? "Akan memproses persetujuan izin sesuai balasan *{$managerReply}* dan membalas WhatsApp ke manager."
                : "Tidak ada pengajuan izin yang menunggu. Webhook akan membalas: 'Tidak ada pengajuan izin yang menunggu persetujuan'.";
            $expectedResult = $hasPendingIzin ? 'success' : 'no_pending';
        } elseif ($isPaymentAdmin || $isManager) {
            $expected = "Nomor terdaftar, tapi pesan '{$reply}' tidak dikenali. Webhook akan membalas status unrecognized.";
            $expectedResult = $isPaymentAdmin ? 'unrecognized_payment' : 'unrecognized';
        } else {
            $expected = "Nomor '{$from}' bukan admin mutasi / manager. Webhook akan mengabaikan pesan (status: ignored).";
            $expectedResult = 'ignored';
        }

        return response()->json([
            'success' => true,
            'executed' => false,
            'webhook_url' => url('/api/wa-webhook'),
            'parsed_from' => $from,
            'parsed_message' => $message,
            'is_payment_admin' => $isPaymentAdmin,
            'is_manager' => $isManager,
            'payment_reply' => $paymentReply,
            'has_pending_payment' => (bool) $pendingPayment,
            'pending_payment_detail' => $pendingPaymentDetail,
            'manager_reply' => $managerReply,
            'has_pending_izin' => $hasPendingIzin,
            'expected_result' => $expectedResult,
            'expected' => $expected,
        ]);
    }
}
