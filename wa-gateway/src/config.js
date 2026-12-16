import 'dotenv/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

function int(value, fallback) {
  const n = Number.parseInt(value ?? '', 10)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

export const config = {
  port: int(process.env.PORT, 4300),
  // Default hanya localhost: gateway tidak perlu diakses dari luar server.
  host: process.env.HOST || '127.0.0.1',
  // KEAMANAN: tidak ada nilai default. Nilai lama ('mendunia-gateway-*')
  // sudah terpublikasi di repo sehingga tidak boleh dipakai.
  gatewayToken: process.env.GATEWAY_TOKEN || '',
  backendBaseUrl: (process.env.BACKEND_BASE_URL || 'http://localhost:8000').replace(/\/+$/, ''),
  backendWebhookSecret: process.env.BACKEND_WEBHOOK_SECRET || '',
  // Override manual versi WhatsApp Web, format "2.3000.1056643362". Kosongkan = otomatis.
  waVersion: (process.env.WA_VERSION || '')
    .split('.')
    .map((n) => Number.parseInt(n, 10))
    .filter(Number.isFinite)
    .slice(0, 3)
    .length === 3
    ? process.env.WA_VERSION.split('.').map((n) => Number.parseInt(n, 10))
    : null,
  sessionDir: path.resolve(rootDir, process.env.SESSION_DIR || './sessions'),
  maxPayload: int(process.env.MAX_PAYLOAD, 1024 * 1024),
  send: {
    // Jarak minimum antar pesan (ms). Semakin besar, semakin aman dari flag WhatsApp.
    minIntervalMs: int(process.env.SEND_MIN_INTERVAL_MS, 3000),
    // Jitter acak tambahan (ms) agar pola kirim tidak terdeteksi sebagai bot.
    jitterMs: int(process.env.SEND_JITTER_MS, 1000),
    // Batas per device per periode waktu. Jika tercapai, pesan ditunda hingga jendela reset.
    maxPerMinute: int(process.env.SEND_MAX_PER_MINUTE, 20),
    maxPerHour: int(process.env.SEND_MAX_PER_HOUR, 200),
    maxPerDay: int(process.env.SEND_MAX_PER_DAY, 1000),
  },
}

export default config