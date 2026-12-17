import { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ClipboardList, ChevronLeft, ChevronRight, Save, Send, Upload, Plus, Trash2, Loader2, FileText,
  LayoutDashboard, Wallet, CalendarCheck, BookOpen, User, X, ShieldCheck, CheckCircle2, Lock, AlertCircle,
} from 'lucide-react'
import Swal from 'sweetalert2'
import api from '../../services/api'

const steps = [
  { label: 'Data Diri', desc: 'Isi data pribadi Anda sesuai KTP.' },
  { label: 'Kesehatan', desc: 'Isi kondisi kesehatan Anda dengan jujur.' },
  { label: 'Pendidikan', desc: 'Isi riwayat sekolah Anda dan upload ijazahnya.' },
  { label: 'Pengalaman', desc: 'Isi riwayat pekerjaan Anda (jika ada).' },
  { label: 'Kemampuan', desc: 'Isi kemampuan bahasa Jepang dan keahlian Anda.' },
  { label: 'Keluarga', desc: 'Isi data keluarga inti Anda.' },
  { label: 'Jepang', desc: 'Isi pengalaman dan keterkaitan Anda dengan Jepang.' },
  { label: 'Motivasi', desc: 'Ceritakan tujuan dan kelebihan Anda.' },
  { label: 'Dokumen', desc: 'Upload dokumen pendukung. Pastikan foto jelas dan terbaca.' },
]

const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const years = Array.from({ length: 47 }, (_, i) => String(1980 + i))

const sswFields = [
  'Pengolahan Makanan', 'Pertanian', 'Peternakan', 'Gaishoku', 'Kaigo (perawat)', 'Building Cleaning',
  'Restoran', 'Driver', 'Perhotelan', 'Perikanan', 'Perbaikan dan Perawatan Mobil', 'Konstruksi',
]

const keahlianOptions = [
  'Bahasa Jepang', 'Bahasa Inggris', 'Bahasa Korea', 'Komputer / IT', 'Microsoft Office', 'Administrasi',
  'Akuntansi / Keuangan', 'Desain Grafis', 'Digital Marketing', 'Fotografi / Videografi', 'Customer Service',
  'Sales / Penjualan', 'Marketing', 'Memasak / Tata Boga', 'Tata Busana / Menjahit', 'Las', 'Mekanik',
  'Teknik Listrik', 'Teknik Mesin', 'Operator Mesin', 'Pengelasan', 'Konstruksi / Bangunan', 'Pertanian',
  'Peternakan', 'Perikanan', 'Mengemudi', 'Logistik / Pergudangan', 'Lainnya',
]
const tingkatKeahlianOptions = ['Pemula', 'Menengah', 'Mahir']

// Pilihan dropdown — dipakai bersama oleh tampilan dan validasi, agar nilai lama
// yang tidak ada di daftar (mis. data dari sistem lama) ketahuan sebelum disimpan.
const OPT = {
  jenisKelamin: ['Laki-laki', 'Perempuan'],
  statusPernikahan: ['Belum Menikah', 'Menikah', 'Cerai Hidup', 'Cerai Mati'],
  agama: ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'],
  golonganDarah: ['A', 'B', 'AB', 'O'],
  tanganDominan: ['Kanan', 'Kiri'],
  ukuranBaju: ['S', 'M', 'L', 'XL', 'XXL'],
  sim: ['SIM A', 'SIM B1', 'SIM B2', 'SIM C', 'SIM D', 'SIM Internasional', 'Tidak Punya SIM'],
  kondisiKesehatan: ['Sehat', 'Sehat dengan catatan'],
  jenisButaWarna: ['Parsial', 'Total'],
  pendidikanTerakhir: [
    'SD / Sederajat', 'SMP / Sederajat', 'SMA / SMK / MA / Sederajat', 'Paket A / B / C',
    'Diploma I / II / III / IV (D1–D4)', 'Sarjana (S1)', 'Magister (S2)', 'Doktor (S3)',
  ],
  levelJlpt: ['N5', 'N4', 'N3', 'N2', 'N1'],
  levelJft: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
  levelBahasaJepang: ['Dasar', 'Menengah', 'Lancar'],
  lamaTinggalJepang: ['2-3 tahun', '3-5 tahun'],
  lamaKerjaPerusahaan: ['1-2 tahun', '2-3 tahun', '3-5 tahun'],
  rencanaPulang: ['1-2 kali', '3-4 kali', 'Lainnya'],
  // Nilai harus sama persis dengan ENUM kolom sumber_biaya di Sistem Penempatan.
  sumberBiaya: ['Dana Pribadi', 'Dana Talang LPK'],
  biayaDisiapkan: ['5-10 Juta', '10-20 Juta', '20-30 Juta', '40-50 Juta', 'Lainnya'],
}

// ---------- Aturan validasi (dipakai langsung saat mengisi) ----------
const NAME_RE = /^[\p{L}\s.'`-]+$/u
const PLACE_RE = /^[\p{L}\s.,'()-]+$/u
const KATAKANA_RE = /^[゠-ヿ　\s・ー]+$/
const JAPANESE_RE = /[぀-ヿ㐀-鿿]/
const PHONE_RE = /^(\+62|62|0)8\d{7,12}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const normPhone = (s: string) => (s || '').replace(/[\s()-]/g, '')
const ym = (bulan: string, tahun: string) => (bulan && tahun ? Number(tahun) * 12 + months.indexOf(bulan) : null)
const nowYm = () => { const d = new Date(); return d.getFullYear() * 12 + d.getMonth() }
const onlyDigits = (s: string) => (s || '').replace(/\D/g, '')

// Format & ukuran berkas yang diterima server (lihat uploadDokumenDataDiri).
const DOC_EXT = ['jpg', 'jpeg', 'png', 'webp', 'pdf']
const IMG_EXT = ['jpg', 'jpeg', 'png', 'webp']
const fmtSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.ceil(bytes / 1024)}KB`)
const fmtLimit = (kb: number) => (kb >= 1000 ? `${Math.round(kb / 1000)}MB` : `${kb}KB`)
function checkFile(f: File, maxKB: number, kind: 'doc' | 'image'): string | null {
  const ext = (f.name.split('.').pop() || '').toLowerCase()
  const allowed = kind === 'image' ? IMG_EXT : DOC_EXT
  if (!allowed.includes(ext)) {
    return kind === 'image'
      ? `Format .${ext || '?'} tidak diterima. Gunakan foto JPG, PNG, atau WEBP.`
      : `Format .${ext || '?'} tidak diterima. Gunakan JPG, PNG, WEBP, atau PDF.`
  }
  if (f.size === 0) return 'File kosong atau rusak. Pilih file lain.'
  if (f.size > maxKB * 1024) {
    return `Ukuran file ${fmtSize(f.size)} melebihi batas ${fmtLimit(maxKB)}. Perkecil/kompres file lalu upload ulang.`
  }
  return null
}

// Contoh pada langkah Motivasi — jawaban yang sama persis dengan contoh ditolak.
const JP_EXAMPLE: Partial<Record<string, string>> = {
  tujuanKeJepang: '日本の製造業で働き、日本の経済発展に貢献したいと思っています。',
  alasanKeJepang: '日本の先端技術と高い品質に惹かれ、技術を磨きたいと考えています。',
  citaCitaSetelahJepang: '帰国後は母国の発展に貢献し、教育分野で後輩の育成に尽力したいと考えています。',
  kelebihanDiri: '責任感が強く、チームワークを大切にする性格です。',
  kekuranganDiri: '自分の意見をうまく伝えられないことがあります。',
  hobi: '読書、ジョギング、料理',
  keahlian: '野菜栽培と収穫、トラック運転、清掃作業',
  promosiDiri: '農作業に熱意と責任をもって取り組み、個々の作物の生育を丁寧に確認します。',
  catatanTambahan: '健康状態は良好で、定期的な健康診断の結果も良好です。',
}

// Isian per langkah, untuk menentukan langkah mana yang berisi error (mis. error dari server).
const STEP_FIELDS: string[][] = [
  ['cabang', 'nik', 'namaKatakana', 'namaRomaji', 'tempatLahir', 'tanggalLahir', 'umur', 'jenisKelamin', 'statusPernikahan', 'agama', 'tinggiBadan', 'beratBadan', 'golonganDarah', 'tanganDominan', 'ukuranBaju', 'lingkarPinggang', 'panjangTelapakKaki', 'sim', 'noHp', 'email', 'namaOrtu', 'noHpOrtu', 'alamatLengkap', 'alamatProvinsi', 'alamatKabupaten', 'alamatKecamatan', 'alamatDesa'],
  ['sudahVaksin', 'kondisiKesehatan', 'catatanKesehatan', 'penglihatanKanan', 'penglihatanKiri', 'berkacamata', 'lensaKontak', 'butaWarna', 'jenisButaWarna', 'bertato', 'merokok', 'minumAlkohol', 'riwayatPenyakit'],
  ['pendidikanTerakhir', 'tahunLulus'],
  [],
  ['levelJlpt', 'levelJft', 'lamaBelajarJepang', 'levelBahasaJepang', 'idPrometric', 'passwordPrometric', 'keahlianPilihan', 'sertifikatSsw'],
  ['penghasilanKeluarga'],
  ['pernahKeJepang', 'keluargaDiJepang', 'hubunganKeluargaJepang', 'statusKerabatJepang', 'kontakKeluargaJepang', 'kenalanDiJepang', 'detailKenalan'],
  ['tujuanKeJepang', 'alasanKeJepang', 'citaCitaSetelahJepang', 'rencanaPengirimanUang', 'kelebihanDiri', 'kekuranganDiri', 'hobi', 'keahlian', 'promosiDiri', 'catatanTambahan', 'bersediaShift', 'bersediaLembur', 'bersediaHariLibur', 'lamaTinggalJepang', 'lamaKerjaPerusahaan', 'rencanaPulang', 'sumberBiaya', 'biayaDisiapkan'],
  [],
]
const STEP_PREFIX: [string, number][] = [
  ['SD.', 2], ['SMP.', 2], ['SMA/SMK.', 2], ['Perguruan Tinggi.', 2], ['pengalaman.', 3], ['keahlian.', 4],
  ['Ayah.', 5], ['Ibu.', 5], ['Suami.', 5], ['Istri.', 5], ['Kakak.', 5], ['Adik.', 5], ['dokumen.', 8],
]
function stepOfKey(k: string): number {
  const i = STEP_FIELDS.findIndex(list => list.includes(k))
  if (i >= 0) return i
  return STEP_PREFIX.find(([pre]) => k.startsWith(pre))?.[1] ?? -1
}
// Nama field di server (snake_case) -> nama isian di form.
const SERVER_KEY_MAP: Record<string, string> = {
  nomor_hp: 'noHp', email_kontak: 'email', kontak_ortu_nama: 'namaOrtu', kontak_ortu_hp: 'noHpOrtu',
  sim_dimiliki: 'sim', cabang_sim_nama: 'cabang', nama_cabang: 'cabang', cabang_id: 'cabang',
  sertifikat_ssw: 'sertifikatSsw', keahlian_dimiliki: 'keahlianPilihan', alamat_lengkap: 'alamatLengkap',
}
const snakeToCamel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())

// true = tampilkan semua error di langkah ini (setelah klik Lanjut/Kirim atau ada error dari server).
const ShowAllErrorsCtx = createContext(false)

// Error baru tampil setelah isian disentuh (keluar dari kolom / memilih dropdown),
// supaya siswa tidak langsung "dimarahi" saat baru mulai mengetik.
function useTouched() {
  const forced = useContext(ShowAllErrorsCtx)
  const [touched, setTouched] = useState(false)
  const handlers = {
    onBlur: () => setTouched(true),
    onChange: (e: React.FormEvent<HTMLDivElement>) => {
      const t = e.target as HTMLInputElement
      if (t.tagName === 'SELECT' || t.type === 'date' || t.type === 'checkbox') setTouched(true)
    },
  }
  return [touched || forced, handlers] as const
}

const invalidCls = '[&_input]:border-red-500 [&_select]:border-red-500 [&_textarea]:border-red-500 [&_input]:bg-red-50/40 [&_select]:bg-red-50/40 [&_textarea]:bg-red-50/40'

function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-600">
      <AlertCircle size={14} className="mt-px shrink-0" />
      <span>{children}</span>
    </p>
  )
}

function currentLearningLevel(jadwalLevels: Record<string, { tanggal_mulai: string; tanggal_selesai: string }>): number {
  const today = new Date().toISOString().slice(0, 10)
  let seen = 0
  for (const lv of ['1', '2', '3', '4']) {
    const j = jadwalLevels[lv]
    if (!j) break
    seen = Number(lv)
    if (today >= j.tanggal_mulai && today <= j.tanggal_selesai) return seen
  }
  return seen
}

// Ukuran teks 16px di HP (mencegah layar otomatis ter-zoom di iPhone) dan tinggi minimal 44px
// agar mudah disentuh; di layar besar kembali ke ukuran ringkas.
const inputCls = 'w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-800 outline-none transition sm:min-h-[40px] sm:py-2 sm:text-sm focus:border-[#0E6187] focus:ring-2 focus:ring-[#0E6187]/20 placeholder:text-slate-400 disabled:bg-slate-100 disabled:text-slate-400'

// Sumber data wilayah. Beberapa mirror CDN dicoba berurutan: bila satu host
// terblokir/gagal di jaringan pengguna, dropdown tidak kosong sehingga pilihan
// tersimpan tetap dapat dicocokkan saat halaman dimuat ulang.
const WILAYAH_HOSTS = [
  'https://cdn.jsdelivr.net',
  'https://fastly.jsdelivr.net',
  'https://gcore.jsdelivr.net',
]
const WILAYAH_PATH = '/gh/izzulabadi/api-wilayah-indonesia-2026@v1.0.4/api'
const wilayahCache = new Map<string, Wilayah[]>()

async function fetchWilayah(file: string): Promise<Wilayah[]> {
  const cached = wilayahCache.get(file)
  if (cached) return cached
  let lastErr: unknown
  for (const host of WILAYAH_HOSTS) {
    try {
      const res = await fetch(`${host}${WILAYAH_PATH}/${file}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (!Array.isArray(data)) throw new Error('format tidak valid')
      wilayahCache.set(file, data)
      return data
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr
}

interface Wilayah {
  id: string
  name: string
}

function Field({ label, required, error, hint, children }: { label: string; required?: boolean; error?: string; hint?: string; children: React.ReactNode }) {
  const [touched, handlers] = useTouched()
  const shown = touched ? error : undefined
  return (
    <div {...handlers}>
      <label className="mb-1.5 block text-[13px] font-semibold text-slate-700 sm:text-xs">
        {label} {required && <span className="text-red-500" title="Wajib diisi">*</span>}
      </label>
      <div data-invalid={shown ? 'true' : undefined} className={shown ? invalidCls : ''}>{children}</div>
      {hint && !shown && (
        <p className="mt-1.5 text-xs text-slate-500">Contoh: 「{hint}」</p>
      )}
      {shown && <ErrorText>{shown}</ErrorText>}
    </div>
  )
}

function YesNo({ label, required, value, onChange, error }: { label: string; required?: boolean; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <Field label={label} required={required} error={error}>
      <select className={inputCls} value={value} onChange={e => onChange(e.target.value)}>
        <option value="">Pilih...</option>
        <option value="Ya">Ya</option>
        <option value="Tidak">Tidak</option>
      </select>
    </Field>
  )
}

function MonthYear({ required, bulan, tahun, onBulan, onTahun, error, disabled }: { required?: boolean; bulan: string; tahun: string; onBulan: (v: string) => void; onTahun: (v: string) => void; error?: string; disabled?: boolean }) {
  const [touched, handlers] = useTouched()
  const shown = touched ? error : undefined
  return (
    <div {...handlers}>
      <div data-invalid={shown ? 'true' : undefined} className={`grid grid-cols-2 gap-2 ${shown ? invalidCls : ''}`}>
        <select className={inputCls} value={bulan} disabled={disabled} onChange={e => onBulan(e.target.value)}>
          <option value="">Bulan{required ? ' *' : ''}</option>
          {months.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        <select className={inputCls} value={tahun} disabled={disabled} onChange={e => onTahun(e.target.value)}>
          <option value="">Tahun{required ? ' *' : ''}</option>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      {shown && <ErrorText>{shown}</ErrorText>}
    </div>
  )
}

function FilePreview({ file }: { file: File | null }) {
  const [url, setUrl] = useState<string | null>(null)
  const isImg = !!file?.type?.startsWith('image/')
  useEffect(() => {
    if (!file || !isImg) {
      setUrl(null)
      return
    }
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file, isImg])

  if (!file) return null
  return (
    <div className="mt-3">
      {isImg && url ? (
        <div className="relative inline-block overflow-hidden rounded-md border border-slate-200 bg-white">
          <img src={url} alt={`Preview ${file.name}`} className="h-24 w-32 object-contain" />
        </div>
      ) : (
        <div className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-500">
          <FileText size={16} />
          <span className="text-xs font-medium">{file.name}</span>
        </div>
      )}
    </div>
  )
}

function UploadRow({ label, required, note, file, onFileChange, maxKB, error, saved, kind = 'doc', uploading, uploadError }: { label: string; required?: boolean; note?: string; file: File | null; onFileChange: (f: File | null) => void; maxKB?: number; error?: string; saved?: { url?: string; nama_file?: string } | null; kind?: 'doc' | 'image'; uploading?: boolean; uploadError?: string }) {
  const limit = maxKB || 500
  const forced = useContext(ShowAllErrorsCtx)
  // Error format/ukuran dicek SAAT memilih file, jadi tidak baru ketahuan ketika Simpan/Kirim.
  const [pickError, setPickError] = useState<string | null>(null)
  const savedFile = saved && !file ? saved : null
  const savedIsImg = !!savedFile?.url && /\.(jpe?g|png|gif|webp|bmp)(\?|#|$)/i.test(savedFile.url)
  const shownError = pickError || uploadError || (forced ? error : undefined)
  const accept = kind === 'image' ? '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp' : '.jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf'
  return (
    <div data-invalid={shownError ? 'true' : undefined} className={`rounded-lg border p-3 ${shownError ? 'border-red-400 bg-red-50/50' : 'border-slate-200 bg-slate-50/60'}`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-700">
            {label} {required && <span className="text-red-500">*</span>}
          </p>
          <p className="text-[11px] text-slate-400">
            {note ? `${note} · ` : ''}{kind === 'image' ? 'Foto JPG/PNG/WEBP' : 'JPG/PNG/WEBP/PDF'}, maks {fmtLimit(limit)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {uploading ? (
            <span className="flex items-center gap-1 text-xs font-medium text-[#0E6187]">
              <Loader2 size={12} className="animate-spin" /> Mengunggah...
            </span>
          ) : file ? (
            <span className="max-w-[180px] truncate text-xs text-slate-500">{file.name}</span>
          ) : savedFile ? (
            <span className="flex max-w-[180px] items-center gap-1 truncate text-xs font-medium text-emerald-600">
              <CheckCircle2 size={12} className="shrink-0" />
              <span className="truncate">{savedFile.nama_file || 'Sudah diupload'}</span>
            </span>
          ) : (
            <span className="text-xs text-slate-400">Belum ada file</span>
          )}
          <label className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-[#0E6187]/40 bg-white px-4 py-2 text-sm font-medium text-[#0E6187] transition sm:min-h-0 sm:py-1.5 sm:text-xs ${uploading ? 'cursor-wait opacity-50' : 'cursor-pointer hover:bg-[#0E6187]/5'}`}>
            <Upload size={13} />
            {file || savedFile ? 'Ganti' : 'Upload'}
            <input
              type="file"
              accept={accept}
              className="hidden"
              disabled={uploading}
              onChange={e => {
                const f = e.target.files?.[0] || null
                e.target.value = ''
                if (!f) return
                const err = checkFile(f, limit, kind)
                setPickError(err)
                if (err) return
                onFileChange(f)
              }}
            />
          </label>
        </div>
      </div>
      <div className="mt-3">
        {file ? (
          <FilePreview file={file} />
        ) : savedFile ? (
          <div className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white p-1.5">
            {savedIsImg ? (
              <a href={savedFile.url} target="_blank" rel="noreferrer">
                <img src={savedFile.url} alt={savedFile.nama_file} className="h-24 w-32 object-contain" />
              </a>
            ) : (
              <a href={savedFile.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-2 py-2 text-slate-500 hover:text-[#0E6187]">
                <FileText size={16} />
                <span className="max-w-[160px] truncate text-xs font-medium">{savedFile.nama_file || 'Lihat file'}</span>
              </a>
            )}
          </div>
        ) : null}
      </div>
      {shownError && <ErrorText>{shownError}</ErrorText>}
    </div>
  )
}

// Daftar sertifikat SSW: yang sudah tersimpan + yang sedang/gagal diunggah.
function SswSection({ saved, pending, jenisOf, uploadState, required, error, onAdd, onRemove }: {
  saved: { url: string; nama_file: string }[]
  pending: File[]
  jenisOf: (f: File) => string | undefined
  uploadState: Record<string, UploadStatus>
  required: boolean
  error?: string
  onAdd: (f: File) => void
  onRemove: (f: File) => void
}) {
  const [pickError, setPickError] = useState<string | null>(null)
  return (
    <div className="mt-6" data-invalid={error || pickError ? 'true' : undefined}>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-600">
          Sertifikat SSW {required ? <span className="text-red-500">*</span> : <span className="font-normal text-slate-400">(opsional)</span>}
        </p>
        <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50">
          <Plus size={13} />
          Tambah
          <input
            type="file"
            className="hidden"
            accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
            onChange={e => {
              const f = e.target.files?.[0] || null
              e.target.value = ''
              if (!f) return
              const err = checkFile(f, 500, 'doc')
              setPickError(err)
              if (!err) onAdd(f)
            }}
          />
        </label>
      </div>
      <p className="mb-2 text-[11px] text-slate-400">JPG/PNG/WEBP/PDF, maks 500KB per file.</p>
      <div className="space-y-3">
        {saved.map((sv, i) => (
          <div key={`ssw-saved-${i}`} className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-xs font-semibold text-emerald-700">Sertifikat SSW #{i + 1} (sudah diupload)</p>
            <a href={sv.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#0E6187] hover:underline">
              <FileText size={13} />
              <span className="max-w-[220px] truncate">{sv.nama_file || 'Lihat file'}</span>
            </a>
          </div>
        ))}
        {pending.map((file, i) => {
          const st = uploadState[jenisOf(file) || ''] || {}
          return (
            <div key={`ssw-pending-${i}`} className={`rounded-lg border p-3 ${st.error ? 'border-red-400 bg-red-50/50' : 'border-slate-200 bg-slate-50/60'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="max-w-[220px] truncate text-xs text-slate-600">{file.name}</span>
                {st.uploading ? (
                  <span className="flex items-center gap-1 text-xs font-medium text-[#0E6187]"><Loader2 size={12} className="animate-spin" /> Mengunggah...</span>
                ) : (
                  <button onClick={() => onRemove(file)} className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-100">
                    <Trash2 size={12} />
                    Hapus
                  </button>
                )}
              </div>
              {st.error && <ErrorText>{st.error} Klik Hapus lalu Tambah lagi, atau klik Simpan untuk mencoba ulang.</ErrorText>}
            </div>
          )
        })}
        {saved.length === 0 && pending.length === 0 && (
          <p className={`rounded-lg border border-dashed py-4 text-center text-xs ${error ? 'border-red-300 text-red-500' : 'border-slate-200 text-slate-400'}`}>
            Belum ada sertifikat SSW
          </p>
        )}
      </div>
      {(pickError || error) && <ErrorText>{pickError || error}</ErrorText>}
    </div>
  )
}

interface Pengalaman {
  nama_perusahaan: string
  alamat_perusahaan: string
  posisi: string
  bulan_masuk: string
  tahun_masuk: string
  bulan_keluar: string
  tahun_keluar: string
  masih_bekerja: boolean
  deskripsi_pekerjaan: string
  alasan_keluar: string
}

type UploadStatus = { uploading?: boolean; error?: string }

function ExperienceCard({ value, onChange, onRemove, getError, paklaring, onPaklaring, savedPaklaring, paklaringStatus }: { value: Pengalaman; onChange: (v: Pengalaman) => void; onRemove: () => void; getError?: (k: string) => string | undefined; paklaring?: File | null; onPaklaring?: (f: File | null) => void; savedPaklaring?: { url: string; nama_file: string } | null; paklaringStatus?: UploadStatus }) {
  const set = (k: keyof Pengalaman) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange({ ...value, [k]: e.target.value })
  const setBulan = (k: 'bulan_masuk' | 'tahun_masuk' | 'bulan_keluar' | 'tahun_keluar') => (v: string) => onChange({ ...value, [k]: v })
  const err = (k: string) => (getError ? getError(k) : undefined)
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700">Pengalaman Kerja</p>
        <button onClick={onRemove} className="inline-flex items-center gap-1 text-xs font-medium text-red-500 hover:text-red-600">
          <Trash2 size={13} />
          Hapus
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nama Perusahaan" required error={err('nama_perusahaan')}><input className={inputCls} maxLength={150} placeholder="Nama perusahaan" value={value.nama_perusahaan} onChange={set('nama_perusahaan')} /></Field>
        <Field label="Posisi / Jabatan" required error={err('posisi')}><input className={inputCls} maxLength={100} placeholder="Posisi" value={value.posisi} onChange={set('posisi')} /></Field>
        <Field label="Periode Masuk" required><MonthYear required bulan={value.bulan_masuk} tahun={value.tahun_masuk} onBulan={setBulan('bulan_masuk')} onTahun={setBulan('tahun_masuk')} error={err('bulan_masuk') || err('tahun_masuk')} /></Field>
        <Field label="Periode Keluar" required={!value.masih_bekerja}>
          <MonthYear required={!value.masih_bekerja} disabled={value.masih_bekerja} bulan={value.bulan_keluar} tahun={value.tahun_keluar} onBulan={setBulan('bulan_keluar')} onTahun={setBulan('tahun_keluar')} error={err('bulan_keluar') || err('tahun_keluar')} />
          <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#0E6187]"
              checked={value.masih_bekerja}
              onChange={e => onChange({ ...value, masih_bekerja: e.target.checked, ...(e.target.checked ? { bulan_keluar: '', tahun_keluar: '', alasan_keluar: '' } : {}) })}
            />
            Masih bekerja di sini
          </label>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Deskripsi Pekerjaan" error={err('deskripsi_pekerjaan')}>
            <textarea className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="Tugas dan tanggung jawab..." value={value.deskripsi_pekerjaan} onChange={set('deskripsi_pekerjaan')} />
          </Field>
        </div>
        {!value.masih_bekerja && (
          <div className="sm:col-span-2">
            <Field label="Alasan Keluar" error={err('alasan_keluar')}>
              <textarea className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="Alasan berhenti / keluar dari perusahaan..." value={value.alasan_keluar} onChange={set('alasan_keluar')} />
            </Field>
          </div>
        )}
        {onPaklaring && (
          <div className="sm:col-span-2">
            <UploadRow label="Sertifikasi / Paklaring" note="Opsional" maxKB={500} file={paklaring || null} onFileChange={onPaklaring} saved={savedPaklaring} uploading={paklaringStatus?.uploading} uploadError={paklaringStatus?.error} />
          </div>
        )}
      </div>
    </div>
  )
}

interface Keluarga {
  hubungan: string
  nama: string
  usia: string
  pekerjaan: string
  penghasilan: string
}

function FamilyMemberCard({ title, hubungan, value, onChange, required, getError }: { title: string; hubungan: string; value: Keluarga; onChange: (v: Keluarga) => void; required?: boolean; getError?: (k: string) => string | undefined }) {
  const err = (k: string) => (getError ? getError(k) : undefined)
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <p className="mb-3 text-sm font-semibold text-slate-700">{title}</p>
      <FamilyFields value={value} onChange={onChange} required={required} err={err} />
      <input type="hidden" value={hubungan} onChange={() => {}} />
    </div>
  )
}

// Isian satu anggota keluarga. Usia & penghasilan hanya menerima angka.
function FamilyFields({ value, onChange, required, err }: { value: Keluarga; onChange: (v: Keluarga) => void; required?: boolean; err: (k: string) => string | undefined }) {
  const set = (k: keyof Keluarga, digits = false) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onChange({ ...value, [k]: digits ? onlyDigits(e.target.value) : e.target.value })
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Nama" required error={err('nama')}><input className={inputCls} maxLength={100} placeholder="Nama" value={value.nama} onChange={set('nama')} /></Field>
      <Field label="Usia (tahun)" required={required} error={err('usia')}><input className={inputCls} inputMode="numeric" maxLength={3} placeholder="Usia" value={value.usia} onChange={set('usia', true)} /></Field>
      <Field label="Pekerjaan" required={required} error={err('pekerjaan')}><input className={inputCls} maxLength={100} placeholder="Pekerjaan" value={value.pekerjaan} onChange={set('pekerjaan')} /></Field>
      <Field label="Penghasilan/Bulan" required={required} error={err('penghasilan')}>
        <div className="flex">
          <span className="inline-flex items-center rounded-l-md border border-r-0 border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-500">Rp</span>
          <input className={`${inputCls} rounded-l-none`} inputMode="numeric" maxLength={12} placeholder="0 (isi 0 jika tidak bekerja)" value={value.penghasilan} onChange={set('penghasilan', true)} />
        </div>
      </Field>
    </div>
  )
}

function MultiFamily({ title, addLabel, values, onChange, getError }: { title: string; addLabel: string; values: Keluarga[]; onChange: (v: Keluarga[]) => void; getError?: (k: string) => string | undefined }) {
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700">{title}</p>
        <button
          onClick={() => onChange([...values, { hubungan: title, nama: '', usia: '', pekerjaan: '', penghasilan: '' }])}
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
        >
          <Plus size={13} />
          {addLabel}
        </button>
      </div>
      {values.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-200 py-4 text-center text-xs text-slate-400">
          Belum ada. Klik tombol untuk menambah.
        </p>
      ) : (
        <div className="space-y-3">
          {values.map((v, i) => (
            <div key={i} className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-600">{title} #{i + 1}</p>
                <button
                  onClick={() => onChange(values.filter((_, x) => x !== i))}
                  className="inline-flex items-center gap-1 text-xs font-medium text-red-500 hover:text-red-600"
                >
                  <Trash2 size={12} />
                  Hapus
                </button>
              </div>
              <FamilyFields
                value={v}
                onChange={nv => onChange(values.map((x, xi) => (xi === i ? nv : x)))}
                err={k => (getError ? getError(`${i}.${k}`) : undefined)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

interface Pendidikan {
  nama_sekolah: string
  jurusan: string
  bulan_masuk: string
  tahun_masuk: string
  bulan_lulus: string
  tahun_lulus: string
}

interface KeahlianDetail {
  skill: string
  tingkat: string
  lama_pengalaman: string
  deskripsi: string
  sertifikat: File | null
}

function EducationBlock({ title, value, onChange, required, getError, ijazah, onIjazah, savedIjazah, ijazahStatus, ijazahRequired }: { title: string; value: Pendidikan; onChange: (v: Pendidikan) => void; required?: boolean; getError?: (k: string) => string | undefined; ijazah?: File | null; onIjazah?: (f: File | null) => void; savedIjazah?: { url: string; nama_file: string } | null; ijazahStatus?: UploadStatus; ijazahRequired?: boolean }) {
  const set = (k: keyof Pendidikan) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value })
  const setBulan = (k: 'bulan_masuk' | 'tahun_masuk' | 'bulan_lulus' | 'tahun_lulus') => (v: string) => onChange({ ...value, [k]: v })
  const err = (k: string) => (getError ? getError(k) : undefined)
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <p className="mb-3 text-sm font-semibold text-slate-700">{title}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Nama Sekolah / Universitas" required={required} error={err('nama_sekolah')}>
            <input className={inputCls} maxLength={150} placeholder={title} value={value.nama_sekolah} onChange={set('nama_sekolah')} />
          </Field>
        </div>
        {title === 'SMA/SMK' || title === 'Perguruan Tinggi' ? (
          <div className="sm:col-span-2">
            <Field label="Jurusan" error={err('jurusan')}>
              <input className={inputCls} maxLength={100} placeholder="Jurusan / Prodi" value={value.jurusan} onChange={set('jurusan')} />
            </Field>
          </div>
        ) : null}
        <Field label="Bulan & Tahun Masuk" required={required}>
          <MonthYear required={required} bulan={value.bulan_masuk} tahun={value.tahun_masuk} onBulan={setBulan('bulan_masuk')} onTahun={setBulan('tahun_masuk')} error={err('bulan_masuk') || err('tahun_masuk')} />
        </Field>
        <Field label="Bulan & Tahun Lulus" required={required}>
          <MonthYear required={required} bulan={value.bulan_lulus} tahun={value.tahun_lulus} onBulan={setBulan('bulan_lulus')} onTahun={setBulan('tahun_lulus')} error={err('bulan_lulus') || err('tahun_lulus')} />
        </Field>
      </div>
      {onIjazah && (
        <div className="mt-3">
          <UploadRow label={`Ijazah ${title}`} required={ijazahRequired ?? required} maxKB={500} file={ijazah || null} onFileChange={onIjazah} error={err('ijazah')} saved={savedIjazah} uploading={ijazahStatus?.uploading} uploadError={ijazahStatus?.error} />
        </div>
      )}
    </div>
  )
}

const emptyPendidikan = (): Pendidikan => ({ nama_sekolah: '', jurusan: '', bulan_masuk: '', tahun_masuk: '', bulan_lulus: '', tahun_lulus: '' })
const emptyPengalaman = (): Pengalaman => ({ nama_perusahaan: '', alamat_perusahaan: '', posisi: '', bulan_masuk: '', tahun_masuk: '', bulan_keluar: '', tahun_keluar: '', masih_bekerja: false, deskripsi_pekerjaan: '', alasan_keluar: '' })
const emptyKeluarga = (hubungan: string): Keluarga => ({ hubungan, nama: '', usia: '', pekerjaan: '', penghasilan: '' })

const boolToStr = (v: any): string =>
  v === 1 || v === true ? 'Ya' : v === 0 || v === false ? 'Tidak' : ''


const dokumenList: { jenis: string; label: string; required: boolean; maxKB: number; level2?: boolean; kind?: 'doc' | 'image' }[] = [
  { jenis: 'sertifikat_jft', label: 'Sertifikat JFT', required: true, maxKB: 500, level2: true },
  { jenis: 'pas_foto', label: 'Pas Foto', required: true, maxKB: 500, kind: 'image' },
  { jenis: 'foto_full_body', label: 'Foto Full Body', required: true, maxKB: 3000, kind: 'image' },
  { jenis: 'kk', label: 'Kartu Keluarga (KK)', required: true, maxKB: 500 },
  { jenis: 'ktp', label: 'KTP', required: true, maxKB: 500 },
  { jenis: 'ijazah', label: 'Ijazah', required: true, maxKB: 500, level2: true },
  { jenis: 'akte', label: 'Akte Kelahiran', required: true, maxKB: 500 },
]

export default function MatchingJobForm({ adminKandidatId, onClose }: { adminKandidatId?: number; onClose?: () => void } = {}) {
  const [activeStep, setActiveStep] = useState(0)
  // Error dari server (422) yang dipetakan ke isian; error biasa dihitung langsung dari isi form.
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  // Langkah yang sudah pernah dicoba Lanjut/Kirim -> semua error di langkah itu ditampilkan.
  const [attempted, setAttempted] = useState<Set<number>>(new Set())
  // Pesan status simpan, tampil di bilah bawah (bukan popup).
  const [saveStatus, setSaveStatus] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null)
  // Status unggah per jenis dokumen (berkas diunggah langsung saat dipilih).
  const [uploadState, setUploadState] = useState<Record<string, UploadStatus>>({})
  const [keahlianLimitMsg, setKeahlianLimitMsg] = useState(false)
  const [draftRestored, setDraftRestored] = useState(false)
  const lastPayloadRef = useRef<any>(null)
  const [, setStatusFormulir] = useState('draft')
  const [kandidatId, setKandidatId] = useState<number | null>(null)
  const studentIdentity = useRef<{ email: string; nama: string }>({ email: '', nama: '' })
  const hydratedRef = useRef(false)
  // File yang sudah sukses diunggah, agar tidak diunggah ulang tiap kali formulir disimpan.
  const uploadedFilesRef = useRef(new WeakSet<File>())
  // Tanda isi form saat terakhir berhasil disimpan (null = belum pernah disimpan).
  // Dipakai agar siswa wajib menekan Simpan sebelum Lanjut / Kirim.
  const savedSigRef = useRef<string | null>(null)
  // Saat true, tanda isi form berikutnya (setelah data lama selesai dimuat) menjadi acuan "sudah tersimpan".
  const baselinePendingRef = useRef(true)
  const [sending, setSending] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [pengalaman, setPengalaman] = useState<Pengalaman[]>([])
  const [pengalamanPaklaring, setPengalamanPaklaring] = useState<Record<number, File | null>>({})
  const [sswSelected, setSswSelected] = useState<Set<string>>(new Set())
  const [sswCert, setSswCert] = useState<File[]>([])
  const [keahlian, setKeahlian] = useState<KeahlianDetail[]>([])
  const [learningLevel, setLearningLevel] = useState(0)
  const kemampuanEnabled = !!adminKandidatId || learningLevel >= 2
  const [loading, setLoading] = useState(true)
  const [provinsiList, setProvinsiList] = useState<Wilayah[]>([])
  const [kabupatenList, setKabupatenList] = useState<Wilayah[]>([])
  const [kecamatanList, setKecamatanList] = useState<Wilayah[]>([])
  const [desaList, setDesaList] = useState<Wilayah[]>([])
  const [wilayahLoading, setWilayahLoading] = useState({ provinsi: false, kabupaten: false, kecamatan: false, desa: false })
  const [dokumen, setDokumen] = useState<Record<string, File | null>>({})
  const [cabangList, setCabangList] = useState<{
    id: number
    kode_cabang?: string
    nama_cabang: string
    penempatan_cabang_id?: number | null
    penempatan_cabang_nama?: string | null
    penempatan_cabang_kode?: string | null
  }[]>([])
  const [cabangLocked, setCabangLocked] = useState(false)
  const location = useLocation()

  const [form, setForm] = useState({
    cabang: '',
    nik: '',
    namaKatakana: '',
    namaRomaji: '',
    tempatLahir: '',
    tanggalLahir: '',
    umur: '',
    jenisKelamin: '',
    statusPernikahan: '',
    agama: '',
    tinggiBadan: '',
    beratBadan: '',
    golonganDarah: '',
    tanganDominan: '',
    ukuranBaju: '',
    lingkarPinggang: '',
    panjangTelapakKaki: '',
    sim: '',
    noHp: '',
    email: '',
    namaOrtu: '',
    noHpOrtu: '',
    alamatLengkap: '',
    alamatProvinsi: '',
    alamatKabupaten: '',
    alamatKecamatan: '',
    alamatDesa: '',
    pendidikanTerakhir: '',
    tahunLulus: '',
    sudahVaksin: '',
    kondisiKesehatan: '',
    catatanKesehatan: '',
    penglihatanKanan: '',
    penglihatanKiri: '',
    berkacamata: '',
    lensaKontak: '',
    butaWarna: '',
    jenisButaWarna: '',
    bertato: '',
    merokok: '',
    minumAlkohol: '',
    riwayatPenyakit: '',
    levelJlpt: '',
    levelJft: '',
    lamaBelajarJepang: '',
    levelBahasaJepang: '',
    idPrometric: '',
    passwordPrometric: '',
    penghasilanKeluarga: '',
    pernahKeJepang: '',
    keluargaDiJepang: '',
    hubunganKeluargaJepang: '',
    statusKerabatJepang: '',
    kontakKeluargaJepang: '',
    kenalanDiJepang: '',
    detailKenalan: '',
    tujuanKeJepang: '',
    alasanKeJepang: '',
    citaCitaSetelahJepang: '',
    rencanaPengirimanUang: '',
    kelebihanDiri: '',
    kekuranganDiri: '',
    hobi: '',
    keahlian: '',
    promosiDiri: '',
    catatanTambahan: '',
    bersediaShift: '',
    bersediaLembur: '',
    bersediaHariLibur: '',
    lamaTinggalJepang: '',
    lamaKerjaPerusahaan: '',
    rencanaPulang: '',
    sumberBiaya: '',
    biayaDisiapkan: '',
  })

  const [pendidikan, setPendidikan] = useState<Record<string, Pendidikan>>({
    SD: emptyPendidikan(),
    SMP: emptyPendidikan(),
    'SMA/SMK': emptyPendidikan(),
    'Perguruan Tinggi': emptyPendidikan(),
  })
  const [pendidikanIjazah, setPendidikanIjazah] = useState<Record<string, File | null>>({})
  const [localDokumen, setLocalDokumen] = useState<Record<string, { url: string; nama_file: string }>>({})
  const sswSaved = useMemo(() =>
    Object.entries(localDokumen)
      .filter(([k]) => /^ssw_\d+$/.test(k))
      .sort(([a], [b]) => Number(a.match(/\d+/)?.[0] ?? 0) - Number(b.match(/\d+/)?.[0] ?? 0))
      .map(([, v]) => v),
    [localDokumen],
  )
  const [ayah, setAyah] = useState<Keluarga>(emptyKeluarga('Ayah'))
  const [ibu, setIbu] = useState<Keluarga>(emptyKeluarga('Ibu'))
  const [suami, setSuami] = useState<Keluarga[]>([])
  const [istri, setIstri] = useState<Keluarga[]>([])
  const [kakak, setKakak] = useState<Keluarga[]>([])
  const [adik, setAdik] = useState<Keluarga[]>([])

  const hitungUmur = (tanggalLahir: string) => {
    const birth = new Date(tanggalLahir)
    if (!tanggalLahir || isNaN(birth.getTime())) return ''
    return String(Math.max(0, Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 3600 * 1000))))
  }

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    let val = e.target.value
    // Saring karakter yang tidak mungkin benar sejak diketik.
    if (key === 'nik') val = onlyDigits(val).slice(0, 16)
    else if (key === 'penghasilanKeluarga' || key === 'rencanaPengirimanUang') val = onlyDigits(val).slice(0, 12)
    else if (key === 'noHp' || key === 'noHpOrtu') val = val.replace(/[^\d+\s()-]/g, '').slice(0, 20)
    setForm(f => {
      const next = { ...f, [key]: val }
      if (key === 'tanggalLahir') next.umur = hitungUmur(val)
      return next
    })
    clearErrors(key === 'tanggalLahir' ? [key, 'umur'] : [key])
  }

  const mapServerKey = (k: string): string => {
    const parts = k.split('.')
    const p = lastPayloadRef.current || {}
    const idx = Number(parts[1])
    if (parts[0] === 'pendidikan' && parts.length === 3) {
      const j = p.pendidikan?.[idx]?.jenjang
      return j ? `${j}.${parts[2] === 'bulan_masuk' ? 'tahun_masuk' : parts[2] === 'bulan_lulus' ? 'tahun_lulus' : parts[2]}` : 'pendidikanTerakhir'
    }
    if (parts[0] === 'pengalaman' && parts.length === 3) return `pengalaman.${idx}.${parts[2] === 'bulan_masuk' ? 'tahun_masuk' : parts[2] === 'bulan_keluar' ? 'tahun_keluar' : parts[2]}`
    if (parts[0] === 'keluarga' && parts.length === 3) {
      const list: any[] = p.keluarga || []
      const item = list[idx]
      if (!item) return 'penghasilanKeluarga'
      if (item.hubungan === 'Ayah' || item.hubungan === 'Ibu') return `${item.hubungan}.${parts[2]}`
      const n = list.slice(0, idx).filter(x => x.hubungan === item.hubungan).length
      return `${item.hubungan}.${n}.${parts[2]}`
    }
    if (parts[0] === 'keahlian_dimiliki' && parts.length === 3) {
      const sk = p.keahlian_dimiliki?.[idx]?.keahlian
      return sk ? `keahlian.${sk}.${parts[2] === 'lama_pengalaman' ? 'lama' : parts[2]}` : 'keahlianPilihan'
    }
    return SERVER_KEY_MAP[parts[0]] || snakeToCamel(parts[0])
  }

  const fetchKabupaten = useCallback((provId: string) => {
    setKabupatenList([])
    setKecamatanList([])
    setDesaList([])
    if (!provId) return
    setWilayahLoading(p => ({ ...p, kabupaten: true }))
    fetchWilayah(`regencies/${provId}.json`)
      .then((data: Wilayah[]) => setKabupatenList(data))
      .catch(() => {})
      .finally(() => setWilayahLoading(p => ({ ...p, kabupaten: false })))
  }, [])

  const fetchKecamatan = useCallback((kabId: string) => {
    setKecamatanList([])
    setDesaList([])
    if (!kabId) return
    setWilayahLoading(p => ({ ...p, kecamatan: true }))
    fetchWilayah(`districts/${kabId}.json`)
      .then((data: Wilayah[]) => setKecamatanList(data))
      .catch(() => {})
      .finally(() => setWilayahLoading(p => ({ ...p, kecamatan: false })))
  }, [])

  const fetchDesa = useCallback((kecId: string) => {
    setDesaList([])
    if (!kecId) return
    setWilayahLoading(p => ({ ...p, desa: true }))
    fetchWilayah(`villages/${kecId}.json`)
      .then((data: Wilayah[]) => setDesaList(data))
      .catch(() => {})
      .finally(() => setWilayahLoading(p => ({ ...p, desa: false })))
  }, [])

  useEffect(() => {
    setWilayahLoading(p => ({ ...p, provinsi: true }))
    fetchWilayah('provinces.json')
      .then((data: Wilayah[]) => setProvinsiList(data))
      .catch(() => {})
      .finally(() => setWilayahLoading(p => ({ ...p, provinsi: false })))
  }, [])

  useEffect(() => {
    if (!provinsiList.length || !form.alamatProvinsi) return
    const found = pickWilayah(provinsiList, form.alamatProvinsi)
    if (found) fetchKabupaten(found.id)
  }, [provinsiList, form.alamatProvinsi, fetchKabupaten])

  useEffect(() => {
    if (!kabupatenList.length || !form.alamatKabupaten) return
    const found = pickWilayah(kabupatenList, form.alamatKabupaten)
    if (found) fetchKecamatan(found.id)
  }, [kabupatenList, form.alamatKabupaten, fetchKecamatan])

  useEffect(() => {
    if (!kecamatanList.length || !form.alamatKecamatan) return
    const found = pickWilayah(kecamatanList, form.alamatKecamatan)
    if (found) fetchDesa(found.id)
  }, [kecamatanList, form.alamatKecamatan, fetchDesa])

  // Cocokkan nama persis lebih dulu. Pencocokan longgar membuang awalan "Kota/Kabupaten",
  // sehingga "Kota Bandung" dan "Kabupaten Bandung" (juga Bogor, Cirebon, Bekasi, dst.)
  // dianggap sama dan salah satunya bisa terpilih keliru / tidak cocok sama sekali.
  const pickWilayah = (list: Wilayah[], name: string) => {
    if (!list.length || !name) return undefined
    const exact = (s: string) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ')
    return list.find(w => exact(w.name) === exact(name)) || list.find(w => matchWilayahName(w.name, name))
  }

  const findIdByName = (list: Wilayah[], name: string) => pickWilayah(list, name)?.id || ''

  const matchWilayahName = (a: string, b: string) => {
    const norm = (s: string) => (s || '').toLowerCase().replace(/^(kabupaten|kab\.|kota|kotamadya)\s+/i, '').replace(/[^a-z0-9]+/g, ' ').trim()
    const x = norm(a)
    const y = norm(b)
    if (!x || !y) return false
    if (x === y) return true
    const tx = x.split(' ')
    const ty = y.split(' ')
    return tx.length === ty.length && tx.every(t => ty.includes(t))
  }

  const clearErrors = (keys: string[]) => {
    setServerErrors(prev => {
      if (!keys.some(k => prev[k])) return prev
      const next = { ...prev }
      keys.forEach(k => { delete next[k] })
      return next
    })
  }

  // Hapus error dari server milik satu langkah (dipanggil saat isian di langkah itu diubah).
  const clearStepErrors = (step: number) => {
    setServerErrors(prev => {
      const keys = Object.keys(prev).filter(k => stepOfKey(k) === step)
      if (!keys.length) return prev
      const next = { ...prev }
      keys.forEach(k => { delete next[k] })
      return next
    })
  }

  type Errs = Record<string, string>
  const isBlank = (v: any) => v === '' || v === null || v === undefined || (typeof v === 'string' && !v.trim())
  const req = (errs: Errs, key: string, v: any, label: string, extra?: string) => {
    if (isBlank(v)) errs[key] = extra || `${label} wajib diisi.`
  }
  const maxLen = (errs: Errs, key: string, v: any, n: number, label: string) => {
    const len = v ? String(v).length : 0
    if (!errs[key] && len > n) errs[key] = `${label} maksimal ${n} karakter (sekarang ${len}).`
  }
  const oneOf = (errs: Errs, key: string, v: any, list: string[], label: string) => {
    if (!errs[key] && !isBlank(v) && !list.includes(v)) errs[key] = `Pilihan ${label} tidak valid. Silakan pilih ulang.`
  }
  const range = (errs: Errs, key: string, v: any, min: number, max: number, label: string, unit = '') => {
    if (errs[key] || isBlank(v)) return
    const n = Number(v)
    if (!Number.isFinite(n)) errs[key] = `${label} harus berupa angka.`
    else if (n < min || n > max) errs[key] = `${label} harus antara ${min.toLocaleString('id-ID')}–${max.toLocaleString('id-ID')}${unit}.`
  }
  const phone = (errs: Errs, key: string, v: string, label: string) => {
    if (!errs[key] && v && !PHONE_RE.test(normPhone(v))) errs[key] = `${label} tidak valid. Gunakan nomor HP aktif, contoh 081234567890.`
  }
  const japanese = (errs: Errs, key: string, v: string, label: string, example?: string) => {
    if (errs[key] || isBlank(v)) return
    if (!JAPANESE_RE.test(v)) errs[key] = `${label} wajib ditulis dalam bahasa Jepang (hiragana/katakana/kanji).`
    else if (example && v.replace(/^例[：:]/, '').trim() === example) errs[key] = `Jangan menyalin contoh — tulis ${label.toLowerCase()} Anda sendiri.`
    maxLen(errs, key, v, 1000, label)
  }

  const ijazahJenis: Record<string, string> = { SD: 'ijazah_sd', SMP: 'ijazah_smp', 'SMA/SMK': 'ijazah_sma', 'Perguruan Tinggi': 'ijazah_pt' }
  const eduLevel = OPT.pendidikanTerakhir.indexOf(form.pendidikanTerakhir)
  // Pendidikan terakhir menentukan blok yang wajib: SMA (atau lebih tinggi) -> SMA wajib, Diploma ke atas -> PT wajib.
  const eduRequired: Record<string, boolean> = {
    SD: true,
    SMP: true,
    'SMA/SMK': eduLevel === 2 || eduLevel >= 4,
    'Perguruan Tinggi': eduLevel >= 4,
  }

  const validatePerson = (errs: Errs, prefix: string, m: Keluarga, required: boolean, label: string) => {
    const k = (f: string) => `${prefix}.${f}`
    const nama = String(m.nama || '').trim()
    if (!nama) errs[k('nama')] = `Nama ${label} wajib diisi.`
    else if (!NAME_RE.test(nama)) errs[k('nama')] = `Nama ${label} hanya boleh berisi huruf.`
    maxLen(errs, k('nama'), nama, 100, `Nama ${label}`)
    if (required) req(errs, k('usia'), m.usia, `Usia ${label}`)
    range(errs, k('usia'), m.usia, 1, 120, `Usia ${label}`, ' tahun')
    if (required) req(errs, k('pekerjaan'), m.pekerjaan, `Pekerjaan ${label}`)
    maxLen(errs, k('pekerjaan'), m.pekerjaan, 100, `Pekerjaan ${label}`)
    if (required) req(errs, k('penghasilan'), m.penghasilan, '', `Penghasilan ${label} wajib diisi (isi 0 jika tidak bekerja).`)
    if (!errs[k('penghasilan')] && m.penghasilan && !/^\d+$/.test(String(m.penghasilan))) errs[k('penghasilan')] = 'Penghasilan hanya boleh berisi angka.'
  }

  const validateStep = (step: number): Errs => {
    const errs: Errs = {}
    if (step === 0) {
      req(errs, 'cabang', form.cabang, 'Cabang Mendunia')
      req(errs, 'nik', form.nik, 'NIK')
      if (!errs.nik && !/^\d{16}$/.test(String(form.nik))) errs.nik = `NIK harus 16 digit angka (sekarang ${String(form.nik).length} digit).`
      if (kemampuanEnabled) {
        req(errs, 'namaKatakana', form.namaKatakana, 'Nama (Katakana)')
        if (!errs.namaKatakana && !KATAKANA_RE.test(form.namaKatakana.trim())) errs.namaKatakana = 'Nama harus ditulis dengan huruf Katakana, contoh: ブディ・サントソ.'
        maxLen(errs, 'namaKatakana', form.namaKatakana, 100, 'Nama (Katakana)')
      }
      req(errs, 'namaRomaji', form.namaRomaji, 'Nama Lengkap')
      if (!errs.namaRomaji && !NAME_RE.test(form.namaRomaji.trim())) errs.namaRomaji = 'Nama hanya boleh berisi huruf, spasi, titik, dan tanda petik.'
      maxLen(errs, 'namaRomaji', form.namaRomaji, 100, 'Nama Lengkap')
      req(errs, 'tempatLahir', form.tempatLahir, 'Tempat Lahir')
      if (!errs.tempatLahir && !PLACE_RE.test(form.tempatLahir.trim())) errs.tempatLahir = 'Tempat lahir hanya boleh berisi huruf (nama kota/kabupaten).'
      maxLen(errs, 'tempatLahir', form.tempatLahir, 100, 'Tempat Lahir')
      req(errs, 'tanggalLahir', form.tanggalLahir, 'Tanggal Lahir')
      if (!errs.tanggalLahir) {
        const d = new Date(form.tanggalLahir)
        const age = Number(hitungUmur(form.tanggalLahir))
        if (isNaN(d.getTime())) errs.tanggalLahir = 'Tanggal lahir tidak valid.'
        else if (d.getTime() > Date.now()) errs.tanggalLahir = 'Tanggal lahir tidak boleh di masa depan.'
        else if (age < 15 || age > 60) errs.tanggalLahir = `Usia Anda ${age} tahun, sedangkan usia peserta harus 15–60 tahun. Periksa kembali tanggal lahir.`
      }
      req(errs, 'jenisKelamin', form.jenisKelamin, 'Jenis Kelamin')
      oneOf(errs, 'jenisKelamin', form.jenisKelamin, OPT.jenisKelamin, 'Jenis Kelamin')
      req(errs, 'statusPernikahan', form.statusPernikahan, 'Status Pernikahan')
      oneOf(errs, 'statusPernikahan', form.statusPernikahan, OPT.statusPernikahan, 'Status Pernikahan')
      req(errs, 'agama', form.agama, 'Agama')
      oneOf(errs, 'agama', form.agama, OPT.agama, 'Agama')
      req(errs, 'tinggiBadan', form.tinggiBadan, 'Tinggi Badan')
      range(errs, 'tinggiBadan', form.tinggiBadan, 100, 250, 'Tinggi badan', ' cm')
      req(errs, 'beratBadan', form.beratBadan, 'Berat Badan')
      range(errs, 'beratBadan', form.beratBadan, 30, 200, 'Berat badan', ' kg')
      req(errs, 'golonganDarah', form.golonganDarah, 'Golongan Darah')
      oneOf(errs, 'golonganDarah', form.golonganDarah, OPT.golonganDarah, 'Golongan Darah')
      req(errs, 'tanganDominan', form.tanganDominan, 'Tangan Dominan')
      oneOf(errs, 'tanganDominan', form.tanganDominan, OPT.tanganDominan, 'Tangan Dominan')
      req(errs, 'ukuranBaju', form.ukuranBaju, 'Ukuran Baju')
      oneOf(errs, 'ukuranBaju', form.ukuranBaju, OPT.ukuranBaju, 'Ukuran Baju')
      range(errs, 'lingkarPinggang', form.lingkarPinggang, 40, 200, 'Lingkar pinggang', ' cm')
      range(errs, 'panjangTelapakKaki', form.panjangTelapakKaki, 15, 35, 'Panjang telapak kaki', ' cm')
      oneOf(errs, 'sim', form.sim, OPT.sim, 'SIM')
      req(errs, 'noHp', form.noHp, 'Nomor HP')
      phone(errs, 'noHp', form.noHp, 'Nomor HP')
      req(errs, 'email', form.email, 'Email Kontak')
      if (!errs.email && !EMAIL_RE.test(form.email.trim())) errs.email = 'Format email tidak valid, contoh: nama@gmail.com.'
      maxLen(errs, 'email', form.email, 100, 'Email')
      req(errs, 'namaOrtu', form.namaOrtu, 'Nama Orang Tua / Wali')
      if (!errs.namaOrtu && !NAME_RE.test(form.namaOrtu.trim())) errs.namaOrtu = 'Nama hanya boleh berisi huruf.'
      maxLen(errs, 'namaOrtu', form.namaOrtu, 100, 'Nama Orang Tua / Wali')
      req(errs, 'noHpOrtu', form.noHpOrtu, 'No. HP Orang Tua')
      phone(errs, 'noHpOrtu', form.noHpOrtu, 'No. HP Orang Tua')
      if (!errs.noHpOrtu && form.noHp && normPhone(form.noHpOrtu) === normPhone(form.noHp)) errs.noHpOrtu = 'No. HP orang tua tidak boleh sama dengan nomor HP Anda.'
      req(errs, 'alamatLengkap', form.alamatLengkap, 'Alamat Lengkap')
      if (!errs.alamatLengkap && form.alamatLengkap.trim().length < 10) errs.alamatLengkap = 'Alamat terlalu singkat. Tulis nama jalan/kampung, RT/RW, dan nomor rumah.'
      maxLen(errs, 'alamatLengkap', form.alamatLengkap, 500, 'Alamat Lengkap')
    } else if (step === 1) {
      req(errs, 'sudahVaksin', form.sudahVaksin, 'Sudah Vaksin')
      req(errs, 'kondisiKesehatan', form.kondisiKesehatan, 'Kondisi Kesehatan')
      oneOf(errs, 'kondisiKesehatan', form.kondisiKesehatan, OPT.kondisiKesehatan, 'Kondisi Kesehatan')
      if (form.kondisiKesehatan === 'Sehat dengan catatan') req(errs, 'catatanKesehatan', form.catatanKesehatan, '', 'Catatan kondisi kesehatan wajib diisi saat memilih "Sehat dengan catatan".')
      maxLen(errs, 'catatanKesehatan', form.catatanKesehatan, 1000, 'Catatan Kesehatan')
      maxLen(errs, 'penglihatanKanan', form.penglihatanKanan, 50, 'Penglihatan Kanan')
      maxLen(errs, 'penglihatanKiri', form.penglihatanKiri, 50, 'Penglihatan Kiri')
      req(errs, 'berkacamata', form.berkacamata, 'Berkacamata')
      req(errs, 'lensaKontak', form.lensaKontak, 'Lensa Kontak')
      req(errs, 'butaWarna', form.butaWarna, 'Buta Warna')
      if (form.butaWarna === 'Ya') {
        req(errs, 'jenisButaWarna', form.jenisButaWarna, 'Jenis Buta Warna')
        oneOf(errs, 'jenisButaWarna', form.jenisButaWarna, OPT.jenisButaWarna, 'Jenis Buta Warna')
      }
      req(errs, 'bertato', form.bertato, 'Bertato')
      req(errs, 'merokok', form.merokok, 'Merokok')
      req(errs, 'minumAlkohol', form.minumAlkohol, 'Minum Alkohol')
      req(errs, 'riwayatPenyakit', form.riwayatPenyakit, '', "Riwayat penyakit / cedera wajib diisi. Tulis 'Tidak ada' jika tidak ada.")
      maxLen(errs, 'riwayatPenyakit', form.riwayatPenyakit, 1000, 'Riwayat Penyakit')
    } else if (step === 2) {
      req(errs, 'pendidikanTerakhir', form.pendidikanTerakhir, 'Pendidikan Terakhir')
      oneOf(errs, 'pendidikanTerakhir', form.pendidikanTerakhir, OPT.pendidikanTerakhir, 'Pendidikan Terakhir')
      ;(['SD', 'SMP', 'SMA/SMK', 'Perguruan Tinggi'] as const).forEach(j => {
        const b = pendidikan[j]
        const k = (f: string) => `${j}.${f}`
        const hasIjazah = !!pendidikanIjazah[j] || !!localDokumen[ijazahJenis[j]]
        const must = eduRequired[j]
        const started = !!(String(b.nama_sekolah || '').trim() || String(b.jurusan || '').trim() || b.bulan_masuk || b.tahun_masuk || b.bulan_lulus || b.tahun_lulus || hasIjazah)
        if (!must && !started) return
        if (!String(b.nama_sekolah || '').trim()) {
          errs[k('nama_sekolah')] = must
            ? `Nama sekolah ${j} wajib diisi${j === 'SD' || j === 'SMP' ? '' : ` (pendidikan terakhir Anda: ${form.pendidikanTerakhir})`}.`
            : `Nama sekolah ${j} wajib diisi karena bagian ini sudah mulai diisi. Kosongkan semua isian ${j} jika tidak ada.`
        }
        maxLen(errs, k('nama_sekolah'), b.nama_sekolah, 150, `Nama sekolah ${j}`)
        maxLen(errs, k('jurusan'), b.jurusan, 100, 'Jurusan')
        if (!b.bulan_masuk || !b.tahun_masuk) errs[k('tahun_masuk')] = `Bulan & tahun masuk ${j} wajib diisi.`
        if (!b.bulan_lulus || !b.tahun_lulus) errs[k('tahun_lulus')] = `Bulan & tahun lulus ${j} wajib diisi.`
        const m = ym(b.bulan_masuk, String(b.tahun_masuk))
        const l = ym(b.bulan_lulus, String(b.tahun_lulus))
        if (m !== null && m > nowYm()) errs[k('tahun_masuk')] = `Tanggal masuk ${j} tidak boleh di masa depan.`
        if (m !== null && l !== null && l <= m) errs[k('tahun_lulus')] = `Tanggal lulus ${j} harus setelah tanggal masuk.`
        if ((j === 'SD' || j === 'SMP') && !hasIjazah) errs[k('ijazah')] = `Ijazah ${j} wajib diupload.`
      })
      // Urutan jenjang: masuk jenjang berikutnya tidak boleh sebelum lulus jenjang sebelumnya.
      const order = ['SD', 'SMP', 'SMA/SMK', 'Perguruan Tinggi']
      for (let i = 1; i < order.length; i++) {
        const prev = pendidikan[order[i - 1]]
        const cur = pendidikan[order[i]]
        const lulusPrev = ym(prev.bulan_lulus, String(prev.tahun_lulus))
        const masukCur = ym(cur.bulan_masuk, String(cur.tahun_masuk))
        const key = `${order[i]}.tahun_masuk`
        if (!errs[key] && lulusPrev !== null && masukCur !== null && masukCur < lulusPrev) errs[key] = `Masuk ${order[i]} tidak boleh sebelum lulus ${order[i - 1]}.`
      }
      const birthYear = form.tanggalLahir ? new Date(form.tanggalLahir).getFullYear() : NaN
      if (!errs['SD.tahun_masuk'] && pendidikan.SD.tahun_masuk && Number.isFinite(birthYear) && Number(pendidikan.SD.tahun_masuk) - birthYear < 4) {
        errs['SD.tahun_masuk'] = `Tahun masuk SD (${pendidikan.SD.tahun_masuk}) terlalu dekat dengan tahun lahir Anda (${birthYear}). Periksa kembali.`
      }
    } else if (step === 3) {
      pengalaman.forEach((p, i) => {
        const k = (f: string) => `pengalaman.${i}.${f}`
        req(errs, k('nama_perusahaan'), p.nama_perusahaan, 'Nama perusahaan')
        maxLen(errs, k('nama_perusahaan'), p.nama_perusahaan, 150, 'Nama perusahaan')
        req(errs, k('posisi'), p.posisi, 'Posisi / Jabatan')
        maxLen(errs, k('posisi'), p.posisi, 100, 'Posisi / Jabatan')
        if (!p.bulan_masuk || !p.tahun_masuk) errs[k('tahun_masuk')] = 'Bulan & tahun masuk wajib diisi.'
        if (!p.masih_bekerja && (!p.bulan_keluar || !p.tahun_keluar)) errs[k('tahun_keluar')] = 'Bulan & tahun keluar wajib diisi (atau centang "Masih bekerja di sini").'
        const m = ym(p.bulan_masuk, String(p.tahun_masuk))
        const out = p.masih_bekerja ? null : ym(p.bulan_keluar, String(p.tahun_keluar))
        if (m !== null && m > nowYm()) errs[k('tahun_masuk')] = 'Tanggal masuk tidak boleh di masa depan.'
        if (out !== null && out > nowYm()) errs[k('tahun_keluar')] = 'Tanggal keluar tidak boleh di masa depan. Centang "Masih bekerja di sini" jika masih bekerja.'
        else if (m !== null && out !== null && out < m) errs[k('tahun_keluar')] = 'Tanggal keluar tidak boleh sebelum tanggal masuk.'
        maxLen(errs, k('deskripsi_pekerjaan'), p.deskripsi_pekerjaan, 1000, 'Deskripsi pekerjaan')
        maxLen(errs, k('alasan_keluar'), p.alasan_keluar, 1000, 'Alasan keluar')
      })
    } else if (step === 4) {
      if (kemampuanEnabled) {
        req(errs, 'levelJlpt', form.levelJlpt, 'Level JLPT')
        oneOf(errs, 'levelJlpt', form.levelJlpt, OPT.levelJlpt, 'Level JLPT')
        oneOf(errs, 'levelJft', form.levelJft, OPT.levelJft, 'Level JFT')
        req(errs, 'lamaBelajarJepang', form.lamaBelajarJepang, 'Lama Belajar Bahasa Jepang')
        maxLen(errs, 'lamaBelajarJepang', form.lamaBelajarJepang, 50, 'Lama Belajar Bahasa Jepang')
        req(errs, 'levelBahasaJepang', form.levelBahasaJepang, 'Level Bahasa Jepang')
        oneOf(errs, 'levelBahasaJepang', form.levelBahasaJepang, OPT.levelBahasaJepang, 'Level Bahasa Jepang')
        maxLen(errs, 'idPrometric', form.idPrometric, 50, 'ID Prometric')
        maxLen(errs, 'passwordPrometric', form.passwordPrometric, 100, 'Password Prometric')
      }
      if (keahlian.length === 0) errs.keahlianPilihan = 'Pilih minimal 1 keahlian.'
      keahlian.forEach(k => {
        const kk = (f: string) => `keahlian.${k.skill}.${f}`
        req(errs, kk('tingkat'), k.tingkat, 'Tingkat kemampuan')
        oneOf(errs, kk('tingkat'), k.tingkat, tingkatKeahlianOptions, 'Tingkat kemampuan')
        req(errs, kk('lama'), k.lama_pengalaman, '', 'Lama pengalaman wajib diisi (isi 0 jika belum berpengalaman).')
        range(errs, kk('lama'), k.lama_pengalaman, 0, 50, 'Lama pengalaman', ' tahun')
        req(errs, kk('deskripsi'), k.deskripsi, 'Deskripsi keahlian')
        maxLen(errs, kk('deskripsi'), k.deskripsi, 500, 'Deskripsi keahlian')
      })
    } else if (step === 5) {
      req(errs, 'penghasilanKeluarga', form.penghasilanKeluarga, 'Penghasilan Keluarga')
      range(errs, 'penghasilanKeluarga', form.penghasilanKeluarga, 0, 999_999_999_999, 'Penghasilan keluarga')
      validatePerson(errs, 'Ayah', ayah, true, 'Ayah')
      validatePerson(errs, 'Ibu', ibu, true, 'Ibu')
      ;([['Suami', suami], ['Istri', istri], ['Kakak', kakak], ['Adik', adik]] as const).forEach(([label, list]) => {
        list.forEach((m, i) => validatePerson(errs, `${label}.${i}`, m, false, `${label} #${i + 1}`))
      })
    } else if (step === 6) {
      req(errs, 'pernahKeJepang', form.pernahKeJepang, 'Pernah ke Jepang')
      req(errs, 'keluargaDiJepang', form.keluargaDiJepang, 'Keluarga di Jepang')
      req(errs, 'kenalanDiJepang', form.kenalanDiJepang, 'Kenalan di Jepang')
      maxLen(errs, 'hubunganKeluargaJepang', form.hubunganKeluargaJepang, 100, 'Hubungan')
      maxLen(errs, 'statusKerabatJepang', form.statusKerabatJepang, 100, 'Status kerabat')
      maxLen(errs, 'kontakKeluargaJepang', form.kontakKeluargaJepang, 100, 'Kontak keluarga')
      maxLen(errs, 'detailKenalan', form.detailKenalan, 1000, 'Detail kenalan')
    } else if (step === 7) {
      ;([
        ['tujuanKeJepang', 'Tujuan ke Jepang', true],
        ['alasanKeJepang', 'Alasan ke Jepang', true],
        ['citaCitaSetelahJepang', 'Cita-cita setelah dari Jepang', true],
        ['kelebihanDiri', 'Kelebihan diri', true],
        ['kekuranganDiri', 'Kekurangan diri', true],
        ['hobi', 'Hobi', true],
        ['keahlian', 'Keahlian', true],
        ['promosiDiri', 'Promosi diri', false],
        ['catatanTambahan', 'Catatan tambahan', false],
      ] as const).forEach(([key, label, required]) => {
        if (required) req(errs, key, form[key], label)
        japanese(errs, key, form[key], label, JP_EXAMPLE[key])
      })
      req(errs, 'rencanaPengirimanUang', form.rencanaPengirimanUang, 'Rencana Pengiriman Uang')
      range(errs, 'rencanaPengirimanUang', form.rencanaPengirimanUang, 0, 999_999_999_999, 'Rencana pengiriman uang')
      req(errs, 'bersediaShift', form.bersediaShift, 'Bersedia Shift')
      req(errs, 'bersediaLembur', form.bersediaLembur, 'Bersedia Lembur')
      req(errs, 'bersediaHariLibur', form.bersediaHariLibur, 'Bersedia Kerja Hari Libur')
      ;(['lamaTinggalJepang', 'lamaKerjaPerusahaan', 'rencanaPulang', 'sumberBiaya', 'biayaDisiapkan'] as const).forEach(key => {
        const label = { lamaTinggalJepang: 'Lama Tinggal di Jepang', lamaKerjaPerusahaan: 'Lama Kerja di Perusahaan', rencanaPulang: 'Rencana Pulang', sumberBiaya: 'Sumber Biaya', biayaDisiapkan: 'Biaya Disiapkan' }[key]
        req(errs, key, form[key], label)
        oneOf(errs, key, form[key], OPT[key], label)
      })
    } else if (step === 8) {
      dokumenList.forEach(d => {
        if (d.level2 && !kemampuanEnabled) return
        if (d.required && !dokumen[d.jenis] && !localDokumen[d.jenis]) errs[`dokumen.${d.jenis}`] = `${d.label} wajib diupload.`
      })
      // Sertifikat SSW wajib diupload hanya jika siswa mencentang punya sertifikat SSW di langkah Kemampuan.
      if (kemampuanEnabled && sswSelected.size > 0 && sswCert.length === 0 && sswSaved.length === 0) {
        errs['dokumen.ssw'] = `Anda mencentang memiliki sertifikat SSW (${Array.from(sswSelected).join(', ')}). Upload minimal 1 sertifikat SSW.`
      }
    }
    return errs
  }

  // Arahkan layar ke isian pertama yang bermasalah, supaya siswa langsung tahu bagian mana yang harus diperbaiki.
  const scrollToFirstError = () => {
    setTimeout(() => {
      const el = document.querySelector('#dataForm [data-invalid="true"]') as HTMLElement | null
      const target = el || document.getElementById('dataForm')
      target?.scrollIntoView({ behavior: 'smooth', block: el ? 'center' : 'start' })
      el?.querySelector<HTMLElement>('input:not([type=file]),select,textarea')?.focus({ preventScroll: true })
    }, 150)
  }

  const markAttempted = (list: number[]) =>
    setAttempted(prev => {
      if (list.every(s => prev.has(s))) return prev
      const next = new Set(prev)
      list.forEach(s => next.add(s))
      return next
    })

  const anyUploading = Object.values(uploadState).some(s => s.uploading)

  // Lanjut / pindah langkah: periksa isian langkah ini, simpan otomatis, lalu pindah.
  // Tidak ada popup — kesalahan langsung ditandai merah di isiannya.
  const goToStep = async (target: number) => {
    if (sending) return
    if (target <= activeStep) {
      setActiveStep(target)
      return
    }
    const errs = validateStep(activeStep)
    const n = Object.keys(errs).length
    if (n > 0) {
      markAttempted([activeStep])
      setSaveStatus({ type: 'error', message: `Masih ada ${n} isian yang perlu diperbaiki (ditandai merah) sebelum lanjut.` })
      scrollToFirstError()
      return
    }
    if (anyUploading) {
      setSaveStatus({ type: 'warning', message: 'Tunggu sebentar, berkas masih diunggah.' })
      return
    }
    if (!isSavedNow()) {
      const ok = await kirim(false)
      if (!ok) return
    }
    setActiveStep(Math.min(steps.length - 1, target))
  }

  const handleKirim = async () => {
    if (sending) return
    const failing: number[] = []
    let total = 0
    for (let s = 0; s < steps.length; s++) {
      const n = Object.keys(validateStep(s)).length
      if (n > 0) { failing.push(s); total += n }
    }
    if (failing.length > 0) {
      markAttempted(failing)
      setActiveStep(failing[0])
      setSaveStatus({
        type: 'error',
        message: `Formulir belum bisa dikirim: ${total} isian perlu diperbaiki di langkah ${failing.map(s => `${s + 1} (${steps[s].label})`).join(', ')}. Isian yang salah ditandai merah.`,
      })
      scrollToFirstError()
      return
    }
    if (anyUploading) {
      setSaveStatus({ type: 'warning', message: 'Tunggu sebentar, berkas masih diunggah.' })
      return
    }
    await kirim(true)
  }

  // ---------- Unggah berkas ----------
  // Siswa: berkas LANGSUNG diunggah saat dipilih, jadi tidak hilang bila simpan data gagal.
  // Admin: diunggah saat Simpan (butuh ID kandidat di Sistem Penempatan).
  const uploadOne = async (jenis: string, file: File): Promise<boolean> => {
    setUploadState(p => ({ ...p, [jenis]: { uploading: true } }))
    try {
      const fd = new FormData()
      fd.append('file', file)
      const up = await api.post(`/siswa/data-diri/dokumen?jenis_dokumen=${encodeURIComponent(jenis)}`, fd)
      if (up.data?.success) {
        uploadedFilesRef.current.add(file)
        const d = up.data?.data
        if (d?.url) setLocalDokumen(prev => ({ ...prev, [jenis]: { url: d.url, nama_file: d.nama_file || file.name } }))
        setUploadState(p => { const n = { ...p }; delete n[jenis]; return n })
        return true
      }
      setUploadState(p => ({ ...p, [jenis]: { error: up.data?.message || 'Upload gagal. Silakan pilih file lagi.' } }))
    } catch (e: any) {
      const data = e?.response?.data
      const msg = data?.errors?.file?.[0] || data?.message
        || (e?.response?.status === 413 ? 'Ukuran file terlalu besar untuk server. Perkecil file lalu upload ulang.' : null)
        || (e?.response ? 'Upload gagal. Silakan pilih file lagi.' : 'Gagal terhubung ke server. Periksa koneksi internet lalu pilih file lagi.')
      setUploadState(p => ({ ...p, [jenis]: { error: String(msg) } }))
    }
    return false
  }

  // Setelah berkas tersimpan di server, berkas lokal dilepas (tampilan beralih ke berkas tersimpan).
  const clearPickedFile = (f: File) => {
    const dropFrom = <T extends Record<string, File | null>>(p: T): T => {
      const k = Object.keys(p).find(x => p[x] === f)
      return k !== undefined ? { ...p, [k]: null } : p
    }
    setDokumen(dropFrom)
    setPendidikanIjazah(dropFrom)
    setPengalamanPaklaring(p => dropFrom(p as unknown as Record<string, File | null>) as unknown as Record<number, File | null>)
    setKeahlian(p => (p.some(k => k.sertifikat === f) ? p.map(k => (k.sertifikat === f ? { ...k, sertifikat: null } : k)) : p))
    setSswCert(p => (p.includes(f) ? p.filter(x => x !== f) : p))
  }

  const pickFile = (jenis: string, f: File | null, put: (f: File | null) => void) => {
    put(f)
    setUploadState(p => { if (!p[jenis]) return p; const n = { ...p }; delete n[jenis]; return n })
    if (!f || adminKandidatId) return
    uploadOne(jenis, f).then(ok => { if (ok) clearPickedFile(f) })
  }

  const sswJenisRef = useRef(new WeakMap<File, string>())
  const addSswFile = (f: File) => {
    const used = [
      ...Object.keys(localDokumen),
      ...sswCert.map(x => sswJenisRef.current.get(x) || ''),
    ].map(k => Number(k.match(/^ssw_(\d+)$/)?.[1] || 0))
    const jenis = `ssw_${Math.max(0, ...used) + 1}`
    sswJenisRef.current.set(f, jenis)
    clearStepErrors(8)
    pickFile(jenis, f, nf => { if (nf) setSswCert(p => [...p, nf]) })
  }

  useEffect(() => {
    const fillFromIdentity = (u: any, s: any, p: any) => {
      const batch: any = s.batch_relasi || p.batch || null

      const mapGender = (v: string) => (v === 'L' ? 'Laki-laki' : v === 'P' ? 'Perempuan' : v || '')
      const mapStatus = (v: string) =>
        v === 'Belum Nikah' ? 'Belum Menikah' : v === 'Nikah' ? 'Menikah' : v || ''
      const mapBaju = (v: string) => (v === 'XS' ? 'S' : v || '')
      const mapPendidikan = (v: string) =>
        v === 'SD/Sederajat' || v === 'SD' ? 'SD / Sederajat' : v === 'SMP/Sederajat' || v === 'SMP' ? 'SMP / Sederajat' : v === 'SMA/Sederajat' || v === 'SMA/SMK' ? 'SMA / SMK / MA / Sederajat' : v === 'D1-D3' || v === 'D3' ? 'Diploma I / II / III / IV (D1–D4)' : v === 'S1' ? 'Sarjana (S1)' : v || ''

      const tanggalLahir = s.tanggal_lahir || u.tanggal_lahir || ''
      const umur = tanggalLahir
        ? String(Math.max(0, Math.floor((Date.now() - new Date(tanggalLahir).getTime()) / (365.25 * 24 * 3600 * 1000))))
        : ''

      const batchCabangNama = batch?.cabang?.nama_cabang || ''
      setCabangLocked(!!batchCabangNama)

      setForm(f => ({
        ...f,
        cabang: batchCabangNama,
        nik: s.nik || u.nik || p.nik || '',
        namaRomaji: s.nama || u.name || '',
        tempatLahir: s.tempat_lahir || u.tempat_lahir || '',
        tanggalLahir: tanggalLahir,
        umur,
        jenisKelamin: mapGender(s.jenis_kelamin || u.jenis_kelamin || ''),
        statusPernikahan: mapStatus(s.status_pernikahan || ''),
        agama: s.agama || u.agama || '',
        tinggiBadan: s.tinggi_badan || '',
        beratBadan: s.berat_badan || '',
        golonganDarah: s.goldar || '',
        ukuranBaju: mapBaju(s.ukuran_baju || ''),
        noHp: s.no_hp || u.no_hp || p.telepon || '',
        email: u.email || '',
        namaOrtu: s.nama_ortu || '',
        noHpOrtu: s.no_hp_ortu || '',
        alamatLengkap: s.alamat || u.alamat || p.alamat || '',
        alamatProvinsi: s.provinsi || p.provinsi || '',
        alamatKabupaten: s.kabupaten || p.kabupaten || '',
        alamatKecamatan: s.kecamatan || p.kecamatan || '',
        alamatDesa: s.desa || p.desa || '',
        pendidikanTerakhir: mapPendidikan(s.pendidikan_terakhir || u.pendidikan_terakhir || ''),
        tahunLulus: s.tahun_lulus || '',
      }))

      studentIdentity.current = {
        email: (u.email || '').trim(),
        nama: (s.nama || u.name || '').trim(),
      }
    }

    if (adminKandidatId) {
      api.get(`/kandidat/${adminKandidatId}/matching-job`)
        .then(res => {
          const d: any = res.data?.data || res.data || {}
          const u: any = d.user || {}
          const s: any = d.siswa || {}
          const p: any = d.pendaftar || {}
          const mj: any = d.matching_job || {}
          fillFromIdentity(u, s, p)
          if (mj?.penempatan_kandidat_id) {
            setKandidatId(mj.penempatan_kandidat_id)
            if (mj.status_formulir) setStatusFormulir(mj.status_formulir)
            if (!hydratedRef.current && mj.data && Object.keys(mj.data).length > 0) {
              hydratedRef.current = true
              hydrateFromV2(mj.data)
            }
          } else {
            syncStatus()
          }
        })
        .catch(() => setLoadError(true))
        .finally(() => setLoading(false))
    } else {
      api.get('/siswa-dashboard')
        .then(res => {
          const u: any = res.data?.user || {}
          const s: any = res.data?.siswa || {}
          const p: any = res.data?.pendaftar || {}
          const mj: any = res.data?.matching_job || null
          fillFromIdentity(u, s, p)
          setLearningLevel(currentLearningLevel(res.data?.jadwal_levels || {}))
          if (mj?.penempatan_kandidat_id) setKandidatId(mj.penempatan_kandidat_id)
          if (mj?.status_formulir) setStatusFormulir(mj.status_formulir)
          // Data siswa diambil dari salinan formulirnya sendiri di SIM (tidak lagi mencari
          // ke daftar kandidat Sistem Penempatan, yang kini khusus staf).
          if (!hydratedRef.current && mj?.data && Object.keys(mj.data).length > 0) {
            hydratedRef.current = true
            hydrateFromV2(mj.data)
          }
        })
        .catch(() => setLoadError(true))
        .finally(() => setLoading(false))
    }

    api.get('/cabang')
      .then(res => {
        const list = Array.isArray(res.data?.data) ? res.data.data : []
        setCabangList(list.map((c: any) => ({
          id: c.id,
          kode_cabang: c.kode_cabang || '',
          nama_cabang: c.nama_cabang,
          penempatan_cabang_id: c.penempatan_cabang_id ?? null,
          penempatan_cabang_nama: c.penempatan_cabang_nama || null,
          penempatan_cabang_kode: c.penempatan_cabang_kode || null,
        })))
      })
      .catch(() => {})
  }, [adminKandidatId])

  const syncStatus = () => {
    const { email, nama } = studentIdentity.current
    const query = nama || email
    if (!query) return
    api.get('/penempatan/kandidat', { params: { search: query, limit: 20 } })
      .then(res2 => {
        const list: any[] = Array.isArray(res2.data?.data) ? res2.data.data : []
        const rec = list.find((k: any) =>
          email && (k.email_kontak || '').toLowerCase() === email.toLowerCase()
        ) || list.find((k: any) =>
          nama && (k.nama_romaji || '').toLowerCase() === nama.toLowerCase()
        )
        if (rec?.id) {
          setKandidatId(rec.id)
          if (rec.status_formulir) setStatusFormulir(rec.status_formulir)
          if (!hydratedRef.current) {
            hydratedRef.current = true
            loadKandidatData(rec.id)
          }
        }
      })
      .catch(() => {})
  }

  const hydrateFromV2 = (src: any) => {
    const v: any = src
    if (!v) return
    // Data yang dimuat dari server sudah tersimpan -> jadikan acuan setelah render berikutnya.
    baselinePendingRef.current = true

      setSswSelected(new Set(
        Array.isArray(v.sertifikat_ssw)
          ? v.sertifikat_ssw
          : typeof v.sertifikat_ssw === 'string' && v.sertifikat_ssw
            ? v.sertifikat_ssw.split(',').map((s: string) => s.trim()).filter(Boolean)
            : []
      ))

      setForm(f => ({
        ...f,
        cabang: v.cabang_sim_nama || v.nama_cabang || f.cabang,
        nik: v.nik || f.nik,
        namaKatakana: v.nama_katakana || '',
        namaRomaji: v.nama_romaji || f.namaRomaji,
        tempatLahir: v.tempat_lahir || '',
        tanggalLahir: v.tanggal_lahir || '',
        umur: v.umur ?? '',
        jenisKelamin: v.jenis_kelamin || '',
        statusPernikahan: v.status_pernikahan || '',
        agama: v.agama || '',
        tinggiBadan: v.tinggi_badan ?? '',
        beratBadan: v.berat_badan ?? '',
        golonganDarah: v.golongan_darah || '',
        tanganDominan: v.tangan_dominan || '',
        ukuranBaju: v.ukuran_baju || '',
        lingkarPinggang: v.lingkar_pinggang ?? '',
        panjangTelapakKaki: v.panjang_telapak_kaki ?? '',
        sim: v.sim_dimiliki || '',
        noHp: v.nomor_hp || '',
        email: v.email_kontak || v.email || f.email,
        namaOrtu: v.kontak_ortu_nama || '',
        noHpOrtu: v.kontak_ortu_hp || '',
        alamatLengkap: v.alamat_lengkap || f.alamatLengkap,
        alamatProvinsi: v.alamat_provinsi || f.alamatProvinsi,
        alamatKabupaten: v.alamat_kabupaten || f.alamatKabupaten,
        alamatKecamatan: v.alamat_kecamatan || f.alamatKecamatan,
        alamatDesa: v.alamat_desa || f.alamatDesa,
        pendidikanTerakhir: v.pendidikan_terakhir || '',
        tahunLulus: v.tahun_lulus ?? '',
        sudahVaksin: boolToStr(v.sudah_vaksin),
        kondisiKesehatan: v.kondisi_kesehatan || '',
        catatanKesehatan: v.catatan_kesehatan || '',
        penglihatanKanan: v.penglihatan_kanan || '',
        penglihatanKiri: v.penglihatan_kiri || '',
        berkacamata: boolToStr(v.berkacamata),
        lensaKontak: boolToStr(v.lensa_kontak),
        butaWarna: boolToStr(v.buta_warna),
        jenisButaWarna: v.jenis_buta_warna || '',
        bertato: boolToStr(v.bertato),
        merokok: boolToStr(v.merokok),
        minumAlkohol: boolToStr(v.minum_alkohol),
        riwayatPenyakit: v.riwayat_penyakit || '',
        levelJlpt: v.level_jlpt || '',
        levelJft: v.level_jft || '',
        lamaBelajarJepang: v.lama_belajar_jepang || '',
        levelBahasaJepang: v.level_bahasa_jepang || '',
        idPrometric: v.id_prometric || '',
        passwordPrometric: v.password_prometric || '',
        penghasilanKeluarga: v.penghasilan_keluarga ?? '',
        pernahKeJepang: boolToStr(v.pernah_ke_jepang),
        keluargaDiJepang: boolToStr(v.keluarga_di_jepang),
        hubunganKeluargaJepang: v.hubungan_keluarga_jepang || '',
        statusKerabatJepang: v.status_kerabat_jepang || '',
        kontakKeluargaJepang: v.kontak_keluarga_jepang || '',
        kenalanDiJepang: boolToStr(v.kenalan_di_jepang),
        detailKenalan: v.detail_kenalan || '',
        tujuanKeJepang: v.tujuan_ke_jepang || '',
        alasanKeJepang: v.alasan_ke_jepang || '',
        citaCitaSetelahJepang: v.cita_cita_setelah_jepang || '',
        rencanaPengirimanUang: v.rencana_pengiriman_uang ?? '',
        kelebihanDiri: v.kelebihan_diri || '',
        kekuranganDiri: v.kekurangan_diri || '',
        hobi: v.hobi || '',
        keahlian: v.keahlian || '',
        promosiDiri: v.promosi_diri || '',
        catatanTambahan: v.catatan_tambahan || '',
        bersediaShift: boolToStr(v.bersedia_shift),
        bersediaLembur: boolToStr(v.bersedia_lembur),
        bersediaHariLibur: boolToStr(v.bersedia_hari_libur),
        lamaTinggalJepang: v.lama_tinggal_jepang || '',
        lamaKerjaPerusahaan: v.lama_kerja_perusahaan || '',
        rencanaPulang: v.rencana_pulang || '',
        sumberBiaya: v.sumber_biaya === 'Dana Talang' ? 'Dana Talang LPK' : (v.sumber_biaya || ''),
        biayaDisiapkan: v.biaya_disiapkan || '',
      }))

      if (Array.isArray(v.pendidikan)) {
        const pd: Record<string, Pendidikan> = {
          SD: emptyPendidikan(),
          SMP: emptyPendidikan(),
          'SMA/SMK': emptyPendidikan(),
          'Perguruan Tinggi': emptyPendidikan(),
        }
        v.pendidikan.forEach((p: any) => {
          if (pd[p.jenjang]) {
            pd[p.jenjang] = {
              nama_sekolah: p.nama_sekolah || '',
              jurusan: p.jurusan || '',
              bulan_masuk: p.bulan_masuk || '',
              tahun_masuk: p.tahun_masuk ?? '',
              bulan_lulus: p.bulan_lulus || '',
              tahun_lulus: p.tahun_lulus ?? '',
            }
          }
        })
        setPendidikan(pd)
      }

      if (Array.isArray(v.pengalaman)) {
        setPengalaman(v.pengalaman.map((p: any) => ({
          nama_perusahaan: p.nama_perusahaan || '',
          alamat_perusahaan: p.alamat_perusahaan || '',
          posisi: p.posisi || '',
          bulan_masuk: p.bulan_masuk || '',
          tahun_masuk: p.tahun_masuk ?? '',
          bulan_keluar: p.bulan_keluar || '',
          tahun_keluar: p.tahun_keluar ?? '',
          masih_bekerja: !!p.masih_bekerja,
          deskripsi_pekerjaan: p.deskripsi_pekerjaan || '',
          alasan_keluar: p.alasan_keluar || '',
        })))
      }

      if (Array.isArray(v.keluarga)) {
        const by = (hub: string) => v.keluarga.filter((k: any) => k.hubungan === hub)
        const toK = (k: any): Keluarga => ({
          hubungan: k.hubungan || '',
          nama: k.nama || '',
          usia: k.usia ?? '',
          pekerjaan: k.pekerjaan || '',
          // Tersimpan sebagai "Rp 5000000 / bulan" -> ambil angkanya saja agar tidak
          // menjadi "Rp Rp ... / bulan / bulan" saat disimpan ulang.
          penghasilan: k.penghasilan ? onlyDigits(String(k.penghasilan)) : '',
        })
        setAyah(by('Ayah')[0] ? toK(by('Ayah')[0]) : emptyKeluarga('Ayah'))
        setIbu(by('Ibu')[0] ? toK(by('Ibu')[0]) : emptyKeluarga('Ibu'))
        setSuami(by('Suami').map(toK))
        setIstri(by('Istri').map(toK))
        setKakak(by('Kakak').map(toK))
        setAdik(by('Adik').map(toK))
    }

      if (Array.isArray(v.dokumen)) {
        // Gabungkan (bukan timpa): data dari Sistem Penempatan memakai key
        // jenis_dokumen/file_url sehingga sebelumnya bisa mengosongkan ijazah yang sudah ada.
        const map: Record<string, { url: string; nama_file: string }> = {}
        v.dokumen.forEach((d: any) => {
          const jenis = d?.jenis || d?.jenis_dokumen
          const url = d?.url || d?.file_url
          if (jenis && url) {
            map[jenis] = { url, nama_file: d.nama_file || d.file_name || '' }
          }
        })
        setLocalDokumen(prev => ({ ...map, ...prev }))
      }

      if (Array.isArray(v.keahlian_dimiliki)) {
        setKeahlian(v.keahlian_dimiliki.map((k: any) => ({
          skill: k.keahlian || '',
          tingkat: k.tingkat || '',
          lama_pengalaman: k.lama_pengalaman ?? '',
          deskripsi: k.deskripsi || '',
          sertifikat: null,
        })))
      }
  }

  const loadKandidatData = async (id: number) => {
    try {
      const res = await api.get(`/penempatan/kandidat/${id}`)
      hydrateFromV2(res.data?.data)
    } catch {
      // abaikan jika gagal mengambil detail
    }
  }

  const toggleSsw = (f: string) => {
    setSswSelected(prev => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })
  }

  const toggleKeahlian = (skill: string) => {
    const exists = keahlian.some(k => k.skill === skill)
    if (exists) {
      setKeahlian(prev => prev.filter(k => k.skill !== skill))
      setKeahlianLimitMsg(false)
    } else {
      if (keahlian.length >= 3) {
        setKeahlianLimitMsg(true)
        return
      }
      setKeahlian(prev => [...prev, { skill, tingkat: '', lama_pengalaman: '', deskripsi: '', sertifikat: null }])
    }
    clearStepErrors(4)
  }

  const setKeahlianField = (skill: string, key: 'tingkat' | 'lama_pengalaman' | 'deskripsi', val: string) => {
    setKeahlian(prev => prev.map(k => k.skill === skill ? { ...k, [key]: val } : k))
    clearStepErrors(4)
  }

  const setKeahlianSertifikat = (skill: string, f: File | null) => {
    setKeahlian(prev => prev.map(k => k.skill === skill ? { ...k, sertifikat: f } : k))
    clearStepErrors(4)
  }

  const toBool = (v: string) => (v === 'Ya' ? 1 : v === 'Tidak' ? 0 : null)
  const toNum = (v: string) => (v === '' ? null : Number(v))

  const buildPayload = (final = false) => {
    const keluarga: Array<{
      hubungan: string
      nama: string | null
      usia: number | null
      pekerjaan: string | null
      penghasilan: string | null
    }> = [ayah, ibu, ...suami, ...istri, ...kakak, ...adik].filter(k =>
      k.nama || k.pekerjaan || k.usia
    ).map(k => ({
      hubungan: k.hubungan,
      nama: k.nama || null,
      usia: k.usia ? Number(k.usia) : null,
      pekerjaan: k.pekerjaan || null,
      penghasilan: k.penghasilan ? `Rp ${k.penghasilan} / bulan` : null,
    }))

    const pendidikanArr = Object.entries(pendidikan)
      .filter(([, v]) => v.nama_sekolah)
      .map(([jenjang, v]) => ({
        jenjang,
        nama_sekolah: v.nama_sekolah || null,
        jurusan: v.jurusan || null,
        bulan_masuk: v.bulan_masuk || null,
        tahun_masuk: v.tahun_masuk ? Number(v.tahun_masuk) : null,
        bulan_lulus: v.bulan_lulus || null,
        tahun_lulus: v.tahun_lulus ? Number(v.tahun_lulus) : null,
        ijazah_file: pendidikanIjazah[jenjang]?.name || localDokumen[ijazahJenis[jenjang]]?.nama_file || null,
      }))

    const pengalamanArr = pengalaman.map(p => ({
      nama_perusahaan: p.nama_perusahaan || null,
      alamat_perusahaan: p.alamat_perusahaan || null,
      posisi: p.posisi || null,
      bulan_masuk: p.bulan_masuk || null,
      tahun_masuk: p.tahun_masuk ? Number(p.tahun_masuk) : null,
      bulan_keluar: p.bulan_keluar || null,
      tahun_keluar: p.tahun_keluar ? Number(p.tahun_keluar) : null,
      masih_bekerja: p.masih_bekerja,
      deskripsi_pekerjaan: p.deskripsi_pekerjaan || null,
      alasan_keluar: p.alasan_keluar || null,
    }))

    const simCabang = cabangList.find(c => c.nama_cabang === form.cabang) || null

    return {
      nama_romaji: form.namaRomaji || null,
      nik: form.nik || null,
      nama_katakana: form.namaKatakana || null,
      email: form.email || null,
      cabang_id: simCabang?.penempatan_cabang_id || null,
      nama_cabang: simCabang?.penempatan_cabang_nama || form.cabang || null,
      cabang_sim_nama: form.cabang || null,
      tempat_lahir: form.tempatLahir || null,
      tanggal_lahir: form.tanggalLahir || null,
      umur: toNum(form.umur),
      jenis_kelamin: form.jenisKelamin || null,
      status_pernikahan: form.statusPernikahan || null,
      agama: form.agama || null,
      tinggi_badan: toNum(form.tinggiBadan),
      berat_badan: toNum(form.beratBadan),
      golongan_darah: form.golonganDarah || null,
      tangan_dominan: form.tanganDominan || null,
      ukuran_baju: form.ukuranBaju || null,
      lingkar_pinggang: toNum(form.lingkarPinggang),
      panjang_telapak_kaki: toNum(form.panjangTelapakKaki),
      sim_dimiliki: form.sim || null,
      nomor_hp: form.noHp || null,
      email_kontak: form.email || null,
      kontak_ortu_nama: form.namaOrtu || null,
      kontak_ortu_hp: form.noHpOrtu || null,
      alamat_lengkap: form.alamatLengkap || null,
      alamat_provinsi: form.alamatProvinsi || null,
      alamat_kabupaten: form.alamatKabupaten || null,
      alamat_kecamatan: form.alamatKecamatan || null,
      alamat_desa: form.alamatDesa || null,
      pendidikan_terakhir: form.pendidikanTerakhir || null,
      sudah_vaksin: toBool(form.sudahVaksin),
      kondisi_kesehatan: form.kondisiKesehatan || null,
      catatan_kesehatan: form.catatanKesehatan || null,
      penglihatan_kanan: form.penglihatanKanan || null,
      penglihatan_kiri: form.penglihatanKiri || null,
      berkacamata: toBool(form.berkacamata),
      lensa_kontak: toBool(form.lensaKontak),
      buta_warna: toBool(form.butaWarna),
      jenis_buta_warna: form.jenisButaWarna || null,
      bertato: toBool(form.bertato),
      merokok: toBool(form.merokok),
      minum_alkohol: toBool(form.minumAlkohol),
      riwayat_penyakit: form.riwayatPenyakit || null,
      level_jlpt: form.levelJlpt || null,
      level_jft: form.levelJft || null,
      lama_belajar_jepang: form.lamaBelajarJepang || null,
      level_bahasa_jepang: form.levelBahasaJepang || null,
      id_prometric: form.idPrometric || null,
      password_prometric: form.passwordPrometric || null,
      sertifikat_ssw: Array.from(sswSelected),
      penghasilan_keluarga: toNum(form.penghasilanKeluarga),
      pernah_ke_jepang: toBool(form.pernahKeJepang),
      keluarga_di_jepang: toBool(form.keluargaDiJepang),
      hubungan_keluarga_jepang: form.hubunganKeluargaJepang || null,
      status_kerabat_jepang: form.statusKerabatJepang || null,
      kontak_keluarga_jepang: form.kontakKeluargaJepang || null,
      kenalan_di_jepang: toBool(form.kenalanDiJepang),
      detail_kenalan: form.detailKenalan || null,
      tujuan_ke_jepang: form.tujuanKeJepang || null,
      alasan_ke_jepang: form.alasanKeJepang || null,
      cita_cita_setelah_jepang: form.citaCitaSetelahJepang || null,
      rencana_pengiriman_uang: toNum(form.rencanaPengirimanUang),
      kelebihan_diri: form.kelebihanDiri || null,
      kekurangan_diri: form.kekuranganDiri || null,
      hobi: form.hobi || null,
      keahlian: form.keahlian || null,
      promosi_diri: form.promosiDiri || null,
      catatan_tambahan: form.catatanTambahan || null,
      bersedia_shift: toBool(form.bersediaShift),
      bersedia_lembur: toBool(form.bersediaLembur),
      bersedia_hari_libur: toBool(form.bersediaHariLibur),
      lama_tinggal_jepang: form.lamaTinggalJepang || null,
      lama_kerja_perusahaan: form.lamaKerjaPerusahaan || null,
      rencana_pulang: form.rencanaPulang || null,
      sumber_biaya: form.sumberBiaya || null,
      biaya_disiapkan: form.biayaDisiapkan || null,
      status_formulir: final ? 'submitted' : 'draft',
      status_progres: 'Pending',
      keahlian_dimiliki: keahlian.map((k, i) => ({
        keahlian: k.skill,
        tingkat: k.tingkat || null,
        lama_pengalaman: k.lama_pengalaman ? Number(k.lama_pengalaman) : null,
        deskripsi: k.deskripsi || null,
        sertifikat_file: k.sertifikat?.name || localDokumen[`keahlian_sertifikat_${i + 1}`]?.nama_file || null,
      })),
      pendidikan: pendidikanArr,
      pengalaman: pengalamanArr,
      keluarga,
    }
  }

  // Tanda isi form saat ini (data + nama/ukuran berkas terpilih), tanpa status_formulir.
  const getSig = () => {
    // Berkas yang sudah tersimpan di server tidak dihitung sebagai perubahan.
    const fsig = (f?: File | null) => (f && !uploadedFilesRef.current.has(f) ? `${f.name}:${f.size}:${f.lastModified}` : '')
    const fmap = (r: Record<string, File | null | undefined>) =>
      Object.keys(r).sort().filter(k => fsig(r[k])).map(k => `${k}=${fsig(r[k])}`)
    return JSON.stringify({
      p: { ...buildPayload(false), status_formulir: undefined },
      f: [...fmap(dokumen), ...fmap(pendidikanIjazah), ...fmap(pengalamanPaklaring as Record<string, File | null>), ...sswCert.map(fsig).filter(Boolean), ...keahlian.map(k => fsig(k.sertifikat)).filter(Boolean)],
    })
  }
  const isSavedNow = () => savedSigRef.current !== null && savedSigRef.current === getSig()
  // Tanda isi form saat pertama dibuka (untuk siswa yang belum pernah menyimpan).
  const initialSigRef = useRef<string | null>(null)
  const isDirty = () => getSig() !== (savedSigRef.current ?? initialSigRef.current)

  // Saat pindah langkah: pill langkah aktif terlihat di tengah, dan layar kembali ke awal form.
  const stepMountedRef = useRef(false)
  useEffect(() => {
    document.getElementById(`step-pill-${activeStep}`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    if (!stepMountedRef.current) { stepMountedRef.current = true; return }
    document.getElementById('dataForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [activeStep])

  useEffect(() => {
    if (loading || !baselinePendingRef.current) return
    baselinePendingRef.current = false
    const sig = getSig()
    if (initialSigRef.current === null) initialSigRef.current = sig
    // Hanya data yang berasal dari server yang dianggap sudah tersimpan.
    if (hydratedRef.current) savedSigRef.current = sig
  })

  // ---------- Cadangan isian (anti data hilang) ----------
  // Isian yang belum tersimpan dicadangkan di sessionStorage (tab ini saja, tanpa berkas &
  // password), sehingga tidak hilang bila halaman ter-refresh, koneksi putus, atau sesi
  // login habis lalu siswa login ulang.
  const draftKeyOf = () => (adminKandidatId
    ? `mjf-draft:admin:${adminKandidatId}`
    : `mjf-draft:siswa:${(studentIdentity.current.email || 'me').toLowerCase()}`)
  const clearDraft = () => { try { sessionStorage.removeItem(draftKeyOf()) } catch { /* abaikan */ } }
  const restoreDoneRef = useRef(false)
  const dirtyRef = useRef(false)

  useEffect(() => {
    if (loading || loadError || !restoreDoneRef.current) return
    const t = setTimeout(() => {
      dirtyRef.current = isDirty()
      try {
        if (!dirtyRef.current) { sessionStorage.removeItem(draftKeyOf()); return }
        const { passwordPrometric: _pw, ...formTanpaPassword } = form
        sessionStorage.setItem(draftKeyOf(), JSON.stringify({
          v: 1,
          at: Date.now(),
          form: formTanpaPassword,
          pendidikan, pengalaman, ayah, ibu, suami, istri, kakak, adik,
          keahlian: keahlian.map(k => ({ ...k, sertifikat: null })),
          ssw: Array.from(sswSelected),
          step: activeStep,
        }))
      } catch { /* penyimpanan penuh / diblokir: abaikan */ }
    }, 500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, form, pendidikan, pengalaman, ayah, ibu, suami, istri, kakak, adik, keahlian, sswSelected, activeStep, dokumen, pendidikanIjazah, pengalamanPaklaring, sswCert, localDokumen])

  useEffect(() => {
    if (loading || restoreDoneRef.current) return
    restoreDoneRef.current = true
    if (loadError) return
    try {
      const raw = sessionStorage.getItem(draftKeyOf())
      if (!raw) return
      const d = JSON.parse(raw)
      if (!d || d.v !== 1 || Date.now() - Number(d.at || 0) > 7 * 24 * 3600 * 1000) return
      if (d.form) setForm(f => ({ ...f, ...d.form, passwordPrometric: f.passwordPrometric }))
      if (d.pendidikan) setPendidikan(d.pendidikan)
      if (Array.isArray(d.pengalaman)) setPengalaman(d.pengalaman)
      if (d.ayah) setAyah(d.ayah)
      if (d.ibu) setIbu(d.ibu)
      if (Array.isArray(d.suami)) setSuami(d.suami)
      if (Array.isArray(d.istri)) setIstri(d.istri)
      if (Array.isArray(d.kakak)) setKakak(d.kakak)
      if (Array.isArray(d.adik)) setAdik(d.adik)
      if (Array.isArray(d.keahlian)) setKeahlian(d.keahlian)
      if (Array.isArray(d.ssw)) setSswSelected(new Set(d.ssw))
      if (typeof d.step === 'number') setActiveStep(Math.min(steps.length - 1, Math.max(0, d.step)))
      setDraftRestored(true)
    } catch { /* cadangan rusak: abaikan */ }
  })

  // Peringatkan bila menutup / me-refresh halaman saat ada isian yang belum tersimpan.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  const kirim = async (final = false): Promise<boolean> => {
    if (loadError) {
      setSaveStatus({ type: 'error', message: 'Data lama Anda gagal dimuat, jadi penyimpanan ditahan agar data lama tidak tertimpa. Muat ulang halaman lalu coba lagi.' })
      return false
    }
    if (!form.namaRomaji.trim() || !form.email.trim()) {
      markAttempted([0])
      setActiveStep(0)
      setSaveStatus({ type: 'error', message: 'Isi Nama Lengkap dan Email Kontak di langkah 1 terlebih dahulu agar data bisa disimpan.' })
      scrollToFirstError()
      return false
    }
    setSending(true)
    setSaveStatus(null)
    try {
      const payload = { ...buildPayload(final), penempatan_kandidat_id: kandidatId ?? undefined }
      lastPayloadRef.current = payload
      const res = adminKandidatId
        ? await api.post(`/kandidat/${adminKandidatId}/matching-job`, payload)
        : await api.post('/siswa/data-diri', payload)
      if (!res.data?.success) {
        setSaveStatus({ type: 'error', message: `Gagal menyimpan: ${res.data?.message || 'terjadi kesalahan pada Sistem Penempatan.'} Isian Anda tidak hilang, silakan coba lagi.` })
        return false
      }
      hydratedRef.current = true

      const savedId: number | undefined = kandidatId ?? res.data?.data?.id
      if (savedId) setKandidatId(savedId)
      setStatusFormulir(res.data?.data?.status_formulir || (final ? 'submitted' : 'draft'))
      const uploads: { jenis: string; file: File }[] = []

      dokumenList.forEach(d => {
        if (d.level2 && !kemampuanEnabled) return
        const f = dokumen[d.jenis]
        if (f) uploads.push({ jenis: d.jenis, file: f })
      })
      if (kemampuanEnabled) sswCert.forEach((f, i) => uploads.push({ jenis: sswJenisRef.current.get(f) || `ssw_${sswSaved.length + i + 1}`, file: f }))

      ;(['SD', 'SMP', 'SMA/SMK', 'Perguruan Tinggi'] as const).forEach(lv => {
        const f = pendidikanIjazah[lv]
        if (f) uploads.push({ jenis: ijazahJenis[lv], file: f })
      })

      Object.entries(pengalamanPaklaring).forEach(([idx, f]) => {
        if (f) uploads.push({ jenis: `paklaring_${Number(idx) + 1}`, file: f })
      })

      keahlian.forEach((k, i) => {
        if (k.sertifikat) uploads.push({ jenis: `keahlian_sertifikat_${i + 1}`, file: k.sertifikat })
      })

      // Berkas yang belum berhasil terunggah (mis. gagal saat dipilih) dicoba lagi di sini.
      // Kegagalan ditampilkan di baris berkasnya masing-masing.
      let failed = 0
      const pending = uploads.filter(u => !uploadedFilesRef.current.has(u.file) && !uploadState[u.jenis]?.uploading)
      if (pending.length > 0 && (adminKandidatId ? !!savedId : true)) {
        for (const u of pending) {
          if (!adminKandidatId) {
            const ok = await uploadOne(u.jenis, u.file)
            if (ok) clearPickedFile(u.file)
            else failed++
            continue
          }
          try {
            const fd = new FormData()
            fd.append('file', u.file)
            const up = await api.post(`/penempatan/kandidat/${savedId}/upload-dokumen?jenis_dokumen=${encodeURIComponent(u.jenis)}`, fd)
            if (up.data?.success) {
              uploadedFilesRef.current.add(u.file)
              setUploadState(p => { const n = { ...p }; delete n[u.jenis]; return n })
            } else {
              failed++
              setUploadState(p => ({ ...p, [u.jenis]: { error: up.data?.message || 'Upload gagal.' } }))
            }
          } catch (e: any) {
            failed++
            const data = e?.response?.data
            setUploadState(p => ({ ...p, [u.jenis]: { error: data?.errors?.file?.[0] || data?.message || 'Gagal terhubung ke server.' } }))
          }
        }
      }

      // "Sudah tersimpan" = isi form saat tombol ditekan (berkas yang sudah terunggah tidak dihitung).
      if (failed === 0) {
        savedSigRef.current = getSig()
        dirtyRef.current = false
        clearDraft()
        setServerErrors({})
      }

      const partial = !!res.data?.partial
      const jam = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      if (failed > 0) {
        setSaveStatus({ type: 'warning', message: `Data tersimpan, tetapi ${failed} berkas gagal diunggah (ditandai merah). Pilih ulang berkasnya, lalu klik Simpan.` })
        return false
      }
      if (final) {
        if (partial) {
          setSaveStatus({ type: 'warning', message: 'Data sudah tersimpan, tetapi belum terkirim ke Sistem Penempatan. Klik Kirim Formulir lagi beberapa saat lagi.' })
        } else {
          setSaveStatus({ type: 'success', message: `Formulir berhasil terkirim (${jam}).` })
          Swal.fire({
            icon: 'success',
            title: 'Formulir Berhasil Terkirim',
            text: 'Terima kasih sudah mengisi formulir. Data Anda sudah berhasil terkirim dan akan segera kami proses.',
            confirmButtonColor: '#0E6187',
          })
        }
      } else {
        setSaveStatus({ type: 'success', message: partial ? `Tersimpan di SIM Mendunia pukul ${jam}.` : `Tersimpan pukul ${jam}.` })
      }
      return true
    } catch (err: any) {
      const data = err?.response?.data
      const fieldErrors: Record<string, string[] | string> | undefined =
        err?.response?.status === 422 && data?.errors && typeof data.errors === 'object' ? data.errors : undefined

      if (fieldErrors && Object.keys(fieldErrors).length > 0) {
        // Error dari server ditampilkan langsung di isiannya masing-masing (bukan popup).
        const mapped: Record<string, string> = {}
        const lainnya: string[] = []
        Object.entries(fieldErrors).forEach(([k, msgs]) => {
          const msg = String((Array.isArray(msgs) ? msgs[0] : msgs) || 'Isian tidak valid.')
          const fk = mapServerKey(k)
          if (stepOfKey(fk) >= 0) mapped[fk] = msg
          else lainnya.push(msg)
        })
        setServerErrors(prev => ({ ...prev, ...mapped }))
        const errSteps = [...new Set(Object.keys(mapped).map(stepOfKey))].sort((a, b) => a - b)
        if (errSteps.length > 0) {
          markAttempted(errSteps)
          if (!errSteps.includes(activeStep)) setActiveStep(errSteps[0])
          scrollToFirstError()
        }
        const jumlah = Object.keys(mapped).length + lainnya.length
        setSaveStatus({
          type: 'error',
          message: `Belum tersimpan: ${jumlah} isian tidak sesuai${errSteps.length ? ` di langkah ${errSteps.map(s => s + 1).join(', ')}` : ''} (ditandai merah).${lainnya.length ? ' ' + lainnya.join(' ') : ''} Isian Anda tidak hilang.`,
        })
      } else {
        setSaveStatus({
          type: 'error',
          message: `${err?.response ? 'Gagal menyimpan' : 'Gagal terhubung ke server'}: ${data?.message || 'periksa koneksi internet Anda lalu klik Simpan lagi.'} Isian Anda tidak hilang.`,
        })
      }
      return false
    } finally {
      setSending(false)
    }
  }

  const bottomNav = [
    { label: 'Dashboard', to: '/siswa-dashboard', icon: LayoutDashboard },
    { label: 'Kelas Mendunia', to: '/siswa-dashboard/lms', icon: BookOpen },
    { label: 'Absensi', to: '/siswa-dashboard/absensi', icon: CalendarCheck },
    { label: 'Pembayaran', to: '/siswa-dashboard/pembayaran', icon: Wallet },
    { label: 'Profil', to: '/siswa-dashboard/profil', icon: User },
  ]

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f0f2f5] flex items-center justify-center">
        <div className="relative w-14 h-14 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-[#0E6187]/10 border-t-[#0E6187] animate-spin" />
          <img src="/logo-sm.png" alt="Mendunia" className="w-7 h-7" />
        </div>
      </div>
    )
  }

  const progressPct = Math.round(((activeStep + 1) / steps.length) * 100)
  // Error langkah aktif dihitung langsung dari isian (+ error dari server).
  const errors: Record<string, string> = { ...validateStep(activeStep), ...serverErrors }
  const showAllErrors = attempted.has(activeStep)
  const visibleErrorCount = showAllErrors ? Object.keys(errors).length : 0
  const stepHasError = (i: number) =>
    attempted.has(i) && (Object.keys(validateStep(i)).length > 0 || Object.keys(serverErrors).some(k => stepOfKey(k) === i))

  return (
    <div className={`min-h-screen bg-[#f0f2f5] ${adminKandidatId ? 'pb-8' : 'pb-24 lg:pb-8'}`}>
      {/* ============ Top App Bar ============ */}
      {adminKandidatId ? (
      <header className="border-b border-slate-200 bg-white px-4 pb-6 pt-5">
        <div className="mx-auto max-w-3xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0E6187]/10">
              <ClipboardList size={20} className="text-[#0E6187]" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-800">Data Job Matching Kandidat</h1>
              <p className="mt-0.5 text-xs text-slate-500">Lengkapi data job matching untuk kandidat ini (diisi admin)</p>
            </div>
          </div>
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500">
              <span>Langkah {activeStep + 1} dari {steps.length}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-1.5 rounded-full bg-[#0E6187] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </header>
      ) : (
      <header className="bg-[#0E6187] px-4 pb-9 pt-5 text-white">
        <div className="mx-auto max-w-lg md:max-w-3xl lg:max-w-4xl">
          <div className="flex items-center justify-between">
            <Link
              to="/siswa-dashboard"
              aria-label="Kembali ke dashboard"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
            >
              <ChevronLeft size={18} />
            </Link>
            <div className="flex items-center gap-2">
              <img src="/logo-sm1.png" alt="Kelas Mendunia" className="h-8 w-auto" />
            </div>
            <div className="w-9" />
          </div>
          <div className="mt-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
              <ClipboardList size={20} />
            </div>
            <div>
              <h1 className="text-xl font-bold">Data Diri</h1>
              <p className="mt-0.5 text-[13px] text-teal-100">Lengkapi Data Diri Anda untuk persiapan kerja ke Jepang</p>
            </div>
          </div>
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-teal-100">
              <span>Langkah {activeStep + 1} dari {steps.length}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-1.5 rounded-full bg-white transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </header>
      )}

      <div className={`mx-auto space-y-4 px-4 ${adminKandidatId ? 'max-w-3xl pt-5' : '-mt-5 max-w-lg md:max-w-3xl lg:max-w-4xl'}`}>
        {/* ============ Info Pengisian Data ============ */}
        {!adminKandidatId && (
        <details className="group overflow-hidden rounded-xl border border-[#0E6187]/15 bg-white shadow-sm">
          <summary className="flex cursor-pointer list-none items-center gap-3 bg-gradient-to-r from-[#0E6187]/10 to-white px-4 py-3 [&::-webkit-details-marker]:hidden">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0E6187] text-white">
              <ShieldCheck size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#0E6187]">Panduan Pengisian</p>
              <p className="text-xs text-slate-500">Ketuk untuk membaca sebelum mengisi</p>
            </div>
            <ChevronRight size={18} className="shrink-0 text-[#0E6187] transition-transform group-open:rotate-90" />
          </summary>
          <div className="space-y-2.5 px-4 py-3.5">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 size={11} />
              </span>
              <p className="text-[13px] leading-relaxed text-slate-600 sm:text-xs">
                Seluruh data Anda aman dan dilindungi, bersifat rahasia, serta hanya digunakan untuk
                keperluan penempatan kerja di Jepang.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 size={11} />
              </span>
              <p className="text-[13px] leading-relaxed text-slate-600 sm:text-xs">
                Lengkapi seluruh data secara akurat agar proses verifikasi berjalan lancar dan
                tidak menghambat keberangkatan Anda.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 size={11} />
              </span>
              <p className="text-[13px] leading-relaxed text-slate-600 sm:text-xs">
                Anda dapat menyimpan data sebagai draft dan melanjutkan pengisian kembali kapan saja.
              </p>
            </div>
          </div>
          <div className="bg-emerald-50/70 px-4 py-2">
            <p className="flex items-center gap-1.5 text-[10px] font-medium text-emerald-700">
              <Lock size={11} />
              Informasi pribadi Anda terlindungi dan tidak akan disalahgunakan.
            </p>
          </div>
        </details>
        )}

        {/* ============ Step Pills ============ */}
        <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <div className="flex min-w-max items-stretch gap-2">
            {steps.map((s, i) => {
              const active = activeStep === i
              const done = i < activeStep
              const bad = stepHasError(i)
              return (
                <button
                  key={s.label}
                  id={`step-pill-${i}`}
                  onClick={() => goToStep(i)}
                  aria-current={active ? 'step' : undefined}
                  title={bad ? 'Ada isian yang perlu diperbaiki' : undefined}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-medium transition sm:text-xs ${
                    active ? 'bg-[#0E6187] text-white shadow-sm'
                      : bad ? 'bg-white text-red-600 shadow-sm ring-2 ring-red-300 hover:bg-red-50'
                        : done ? 'bg-white text-[#0E6187] shadow-sm hover:bg-[#0E6187]/5'
                          : 'bg-white/70 text-slate-500 hover:bg-white'
                  }`}
                >
                  <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                    active ? (bad ? 'bg-red-500 text-white' : 'bg-white/20') : bad ? 'bg-red-100 text-red-600' : done ? 'bg-[#0E6187]/10' : 'bg-slate-100'
                  }`}>
                    {bad ? '!' : done ? '✓' : i + 1}
                  </span>
                  {s.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* ============ Form Card ============ */}
        <ShowAllErrorsCtx.Provider value={showAllErrors}>
        <div id="dataForm" className="scroll-mt-4 rounded-xl bg-white p-4 shadow-sm sm:p-6">
        {/* Penunjuk langkah: di mana posisi Anda & apa yang harus diisi */}
        <div className="mb-5 flex items-start gap-3 rounded-xl bg-[#0E6187]/5 p-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0E6187] text-sm font-bold text-white">
            {activeStep + 1}
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0E6187]/70">
              Langkah {activeStep + 1} dari {steps.length}
            </p>
            <p className="text-base font-bold leading-tight text-slate-800">{steps[activeStep].label}</p>
            <p className="mt-0.5 text-[13px] text-slate-600 sm:text-xs">{steps[activeStep].desc}</p>
            <p className="mt-1.5 text-xs text-slate-500">
              Tanda <span className="font-bold text-red-500">*</span> berarti wajib diisi. Isian yang salah langsung ditandai merah. Data otomatis disimpan saat Anda klik <b>Lanjut</b>.
            </p>
          </div>
        </div>
        {loadError && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700 sm:text-xs">
            <AlertCircle size={16} className="mt-px shrink-0" />
            <span>Data Anda gagal dimuat dari server. Agar data lama tidak tertimpa, penyimpanan ditahan. <button type="button" className="font-semibold underline" onClick={() => window.location.reload()}>Muat ulang halaman</button></span>
          </div>
        )}
        {draftRestored && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800 sm:text-xs">
            <ShieldCheck size={16} className="mt-px shrink-0" />
            <span className="flex-1">
              Isian Anda yang belum sempat tersimpan telah <b>dipulihkan</b>. Klik <b>Simpan</b> atau <b>Lanjut</b> untuk menyimpannya.
              {' '}<b>Berkas</b> yang belum terunggah perlu dipilih ulang.
            </span>
            <button type="button" aria-label="Tutup" onClick={() => setDraftRestored(false)} className="shrink-0 text-amber-700 hover:text-amber-900"><X size={14} /></button>
          </div>
        )}
        {visibleErrorCount > 0 && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700 sm:text-xs" role="alert">
            <AlertCircle size={16} className="mt-px shrink-0" />
            <span>Ada <b>{visibleErrorCount}</b> isian di langkah ini yang perlu diperbaiki. Lihat keterangan merah di bawah setiap isian.</span>
          </div>
        )}
        {activeStep === 0 && (
          <div className="space-y-6">
            <div>
              <h2 className="mb-1 text-sm font-bold text-slate-800">{adminKandidatId ? '1. Data Diri' : 'DATA DIRI（個人情報）'}</h2>
              <p className="mb-4 text-xs text-slate-400">Informasi pribadi kandidat</p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Cabang Mendunia" required error={errors.cabang}>
                  {cabangLocked ? (
                    <input
                      className={`${inputCls} bg-slate-100 text-slate-500 cursor-not-allowed`}
                      value={(() => {
                        const linked = cabangList.find(c => c.nama_cabang === form.cabang)
                        return linked?.penempatan_cabang_nama ? `${form.cabang} (${linked.penempatan_cabang_nama})` : form.cabang
                      })()}
                      readOnly
                      tabIndex={-1}
                    />
                  ) : (
                    <select className={inputCls} value={form.cabang} onChange={set('cabang')}>
                      <option value="">Pilih cabang...</option>
                      {!cabangList.some(c => c.nama_cabang === form.cabang) && form.cabang && (
                        <option value={form.cabang}>{form.cabang}</option>
                      )}
                      {cabangList.map(c => <option key={c.id} value={c.nama_cabang}>{c.nama_cabang}</option>)}
                    </select>
                  )}
                </Field>
                <Field label="NIK" required error={errors.nik}><input className={inputCls} inputMode="numeric" autoComplete="off" placeholder="16 digit NIK (sesuai KTP)" maxLength={16} value={form.nik} onChange={set('nik')} /></Field>
                {!adminKandidatId && learningLevel < 2 ? null : (
                  <Field label="Nama (Katakana)" required error={errors.namaKatakana}><input className={inputCls} maxLength={100} placeholder="カタカナ" value={form.namaKatakana} onChange={set('namaKatakana')} /></Field>
                )}
                <Field label="Nama Lengkap" required error={errors.namaRomaji}><input className={inputCls} maxLength={100} autoComplete="name" placeholder="Nama lengkap sesuai KTP" value={form.namaRomaji} onChange={set('namaRomaji')} /></Field>
                <Field label="Tempat Lahir (Sesuai KTP)" required error={errors.tempatLahir}><input className={inputCls} maxLength={100} placeholder="Kota lahir sesuai KTP" value={form.tempatLahir} onChange={set('tempatLahir')} /></Field>
                <Field label="Tanggal Lahir (Sesuai KTP)" required error={errors.tanggalLahir}><input type="date" className={inputCls} min="1950-01-01" max={new Date().toISOString().slice(0, 10)} value={form.tanggalLahir} onChange={set('tanggalLahir')} /></Field>
                <Field label="Umur (otomatis dari tanggal lahir)" error={errors.umur}><input className={`${inputCls} cursor-not-allowed bg-slate-100 text-slate-600`} placeholder="Isi tanggal lahir" value={form.umur ? `${form.umur} tahun` : ''} readOnly tabIndex={-1} /></Field>
                <Field label="Jenis Kelamin" required error={errors.jenisKelamin}>
                  <select className={inputCls} value={form.jenisKelamin} onChange={set('jenisKelamin')}><option value="">Pilih...</option>{OPT.jenisKelamin.map(o => <option key={o}>{o}</option>)}</select>
                </Field>
                <Field label="Status Pernikahan" required error={errors.statusPernikahan}>
                  <select className={inputCls} value={form.statusPernikahan} onChange={set('statusPernikahan')}><option value="">Pilih...</option>{OPT.statusPernikahan.map(o => <option key={o}>{o}</option>)}</select>
                </Field>
                <Field label="Agama" required error={errors.agama}>
                  <select className={inputCls} value={form.agama} onChange={set('agama')}><option value="">Pilih...</option>{OPT.agama.map(o => <option key={o}>{o}</option>)}</select>
                </Field>
                <Field label="Tinggi Badan (cm)" required error={errors.tinggiBadan}><input type="number" inputMode="decimal" min={100} max={250} className={inputCls} placeholder="165" value={form.tinggiBadan} onChange={set('tinggiBadan')} /></Field>
                <Field label="Berat Badan (kg)" required error={errors.beratBadan}><input type="number" inputMode="decimal" min={30} max={200} className={inputCls} placeholder="60" value={form.beratBadan} onChange={set('beratBadan')} /></Field>
                <Field label="Golongan Darah" required error={errors.golonganDarah}>
                  <select className={inputCls} value={form.golonganDarah} onChange={set('golonganDarah')}><option value="">Pilih...</option>{OPT.golonganDarah.map(o => <option key={o}>{o}</option>)}</select>
                </Field>
                <Field label="Tangan Dominan" required error={errors.tanganDominan}>
                  <select className={inputCls} value={form.tanganDominan} onChange={set('tanganDominan')}><option value="">Pilih...</option>{OPT.tanganDominan.map(o => <option key={o}>{o}</option>)}</select>
                </Field>
                <Field label="Ukuran Baju" required error={errors.ukuranBaju}>
                  <select className={inputCls} value={form.ukuranBaju} onChange={set('ukuranBaju')}><option value="">Pilih...</option>{OPT.ukuranBaju.map(o => <option key={o}>{o}</option>)}</select>
                </Field>
                <Field label="Lingkar Pinggang (cm)" error={errors.lingkarPinggang}><input type="number" inputMode="decimal" min={40} max={200} className={inputCls} placeholder="80" value={form.lingkarPinggang} onChange={set('lingkarPinggang')} /></Field>
                <Field label="Panjang Telapak Kaki (cm)" error={errors.panjangTelapakKaki}><input type="number" inputMode="decimal" step="0.5" min={15} max={35} className={inputCls} placeholder="25.5" value={form.panjangTelapakKaki} onChange={set('panjangTelapakKaki')} /></Field>
                <Field label="SIM yang Dimiliki" error={errors.sim}>
                  <select className={inputCls} value={form.sim} onChange={set('sim')}>
                    <option value="">Pilih...</option>
                    {OPT.sim.map(o => <option key={o}>{o}</option>)}
                  </select>
                </Field>
              </div>
            </div>

            <div>
              <h2 className="mb-4 text-sm font-bold text-slate-800">{adminKandidatId ? 'Kontak & Alamat' : '📍 KONTAK & ALAMAT'}</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Nomor HP" required error={errors.noHp}><input type="tel" inputMode="tel" autoComplete="tel" className={inputCls} placeholder="Contoh: 081234567890" value={form.noHp} onChange={set('noHp')} /></Field>
                <Field label="Email Kontak" required error={errors.email}><input type="email" inputMode="email" autoComplete="email" maxLength={100} className={inputCls} placeholder="nama@email.com" value={form.email} onChange={set('email')} /></Field>
                <Field label="Nama Orang Tua / Wali" required error={errors.namaOrtu}><input className={inputCls} maxLength={100} placeholder="Nama" value={form.namaOrtu} onChange={set('namaOrtu')} /></Field>
                <Field label="No. HP Orang Tua" required error={errors.noHpOrtu}><input type="tel" inputMode="tel" className={inputCls} placeholder="Contoh: 081234567890" value={form.noHpOrtu} onChange={set('noHpOrtu')} /></Field>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Provinsi" error={errors.alamatProvinsi}>
                  <select
                    className={inputCls}
                    value={findIdByName(provinsiList, form.alamatProvinsi)}
                    disabled={wilayahLoading.provinsi}
                    onChange={e => {
                      const id = e.target.value
                      const found = provinsiList.find(p => p.id === id)
                      setForm(f => ({ ...f, alamatProvinsi: found?.name || '', alamatKabupaten: '', alamatKecamatan: '', alamatDesa: '' }))
                    }}
                  >
                    <option value="">{wilayahLoading.provinsi ? 'Memuat...' : 'Pilih Provinsi'}</option>
                    {provinsiList.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Field>
                <Field label="Kab./Kota" error={errors.alamatKabupaten}>
                  <select
                    className={inputCls}
                    value={findIdByName(kabupatenList, form.alamatKabupaten)}
                    disabled={!findIdByName(provinsiList, form.alamatProvinsi) || wilayahLoading.kabupaten}
                    onChange={e => {
                      const id = e.target.value
                      const found = kabupatenList.find(k => k.id === id)
                      setForm(f => ({ ...f, alamatKabupaten: found?.name || '', alamatKecamatan: '', alamatDesa: '' }))
                    }}
                  >
                    <option value="">{!findIdByName(provinsiList, form.alamatProvinsi) ? 'Pilih Provinsi dulu' : wilayahLoading.kabupaten ? 'Memuat...' : 'Pilih Kab./Kota'}</option>
                    {kabupatenList.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                  </select>
                </Field>
                <Field label="Kecamatan" error={errors.alamatKecamatan}>
                  <select
                    className={inputCls}
                    value={findIdByName(kecamatanList, form.alamatKecamatan)}
                    disabled={!findIdByName(kabupatenList, form.alamatKabupaten) || wilayahLoading.kecamatan}
                    onChange={e => {
                      const id = e.target.value
                      const found = kecamatanList.find(k => k.id === id)
                      setForm(f => ({ ...f, alamatKecamatan: found?.name || '', alamatDesa: '' }))
                    }}
                  >
                    <option value="">{!findIdByName(kabupatenList, form.alamatKabupaten) ? 'Pilih Kab./Kota dulu' : wilayahLoading.kecamatan ? 'Memuat...' : 'Pilih Kecamatan'}</option>
                    {kecamatanList.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                  </select>
                </Field>
                <Field label="Desa" error={errors.alamatDesa}>
                  <select
                    className={inputCls}
                    value={findIdByName(desaList, form.alamatDesa)}
                    disabled={!findIdByName(kecamatanList, form.alamatKecamatan) || wilayahLoading.desa}
                    onChange={e => {
                      const id = e.target.value
                      const found = desaList.find(d => d.id === id)
                      setForm(f => ({ ...f, alamatDesa: found?.name || '' }))
                    }}
                  >
                    <option value="">{!findIdByName(kecamatanList, form.alamatKecamatan) ? 'Pilih Kecamatan dulu' : wilayahLoading.desa ? 'Memuat...' : 'Pilih Desa'}</option>
                    {desaList.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </Field>
              </div>
              <div className="mt-4">
                <Field label="Alamat Lengkap (detail, RT/RW & no. rumah)" required error={errors.alamatLengkap}>
                  <textarea className={`${inputCls} min-h-[70px]`} maxLength={500} placeholder="Jl. ..., RT/RW ..." value={form.alamatLengkap} onChange={set('alamatLengkap')} />
                </Field>
                </div>
              </div>
            </div>
        )}

        {activeStep === 1 && (
          <div>
            <h2 className="mb-4 text-sm font-bold text-slate-800">{adminKandidatId ? '2. Kondisi Fisik & Kesehatan' : 'KONDISI FISIK & KESEHATAN'}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <YesNo label="Sudah Vaksin?" required value={form.sudahVaksin} error={errors.sudahVaksin} onChange={v => { setForm(f => ({ ...f, sudahVaksin: v })); clearErrors(['sudahVaksin', 'kondisiKesehatan', 'berkacamata', 'lensaKontak', 'butaWarna', 'bertato', 'merokok', 'minumAlkohol', 'riwayatPenyakit']) }} />
              <Field label="Kondisi Kesehatan Saat Ini" required error={errors.kondisiKesehatan}>
                <select className={inputCls} value={form.kondisiKesehatan} onChange={e => { set('kondisiKesehatan')(e); clearErrors(['catatanKesehatan']) }}><option value="">Pilih...</option>{OPT.kondisiKesehatan.map(o => <option key={o}>{o}</option>)}</select>
              </Field>
              {form.kondisiKesehatan === 'Sehat dengan catatan' && (
                <div className="sm:col-span-3">
                  <Field label="Catatan Kondisi Kesehatan" required error={errors.catatanKesehatan}>
                    <textarea className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="Jelaskan catatan kondisi kesehatan Anda..." value={form.catatanKesehatan} onChange={set('catatanKesehatan')} />
                  </Field>
                </div>
              )}
              <Field label="Penglihatan Kanan" error={errors.penglihatanKanan}><input className={inputCls} maxLength={50} placeholder="Normal / Minus -2.5" value={form.penglihatanKanan} onChange={set('penglihatanKanan')} /></Field>
              <Field label="Penglihatan Kiri" error={errors.penglihatanKiri}><input className={inputCls} maxLength={50} placeholder="Normal / Minus -1.5" value={form.penglihatanKiri} onChange={set('penglihatanKiri')} /></Field>
              <YesNo label="Berkacamata?" required value={form.berkacamata} error={errors.berkacamata} onChange={v => setForm(f => ({ ...f, berkacamata: v }))} />
              <YesNo label="Menggunakan Lensa Kontak?" required value={form.lensaKontak} error={errors.lensaKontak} onChange={v => setForm(f => ({ ...f, lensaKontak: v }))} />
              <YesNo label="Buta Warna?" required value={form.butaWarna} error={errors.butaWarna} onChange={v => { setForm(f => ({ ...f, butaWarna: v, jenisButaWarna: '' })); clearErrors(['jenisButaWarna']) }} />
              {form.butaWarna === 'Ya' && (
                <Field label="Jenis Buta Warna" required error={errors.jenisButaWarna}>
                  <select className={inputCls} value={form.jenisButaWarna} onChange={set('jenisButaWarna')}>
                    <option value="">Pilih...</option>
                    {OPT.jenisButaWarna.map(o => <option key={o}>{o}</option>)}
                  </select>
                </Field>
              )}
              <YesNo label="Bertato?" required value={form.bertato} error={errors.bertato} onChange={v => setForm(f => ({ ...f, bertato: v }))} />
              <YesNo label="Merokok?" required value={form.merokok} error={errors.merokok} onChange={v => setForm(f => ({ ...f, merokok: v }))} />
              <YesNo label="Minum Alkohol?" required value={form.minumAlkohol} error={errors.minumAlkohol} onChange={v => setForm(f => ({ ...f, minumAlkohol: v }))} />
              <div className="sm:col-span-3">
                <Field label="Riwayat Penyakit / Cedera" required error={errors.riwayatPenyakit}>
                  <textarea className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="Cedera, patah tulang, penyakit kronis, dll. Isi 'Tidak ada' jika tidak ada." value={form.riwayatPenyakit} onChange={set('riwayatPenyakit')} />
                </Field>
              </div>
            </div>
          </div>
        )}

        {activeStep === 2 && (
          <div>
            <h2 className="mb-4 text-sm font-bold text-slate-800">{adminKandidatId ? '3. Pendidikan' : 'PENDIDIKAN（学歴）'}</h2>
            <div className="mb-5 max-w-sm">
              <Field label="Pendidikan Terakhir" required error={errors.pendidikanTerakhir}>
                  <select className={inputCls} value={form.pendidikanTerakhir} onChange={set('pendidikanTerakhir')}>
                    <option value="">Pilih pendidikan terakhir...</option>
                    {OPT.pendidikanTerakhir.map(o => <option key={o}>{o}</option>)}
                  </select>
                </Field>
            </div>
            <div className="space-y-4">
              {(['SD', 'SMP', 'SMA/SMK', 'Perguruan Tinggi'] as const).map(j => (
                <EducationBlock
                  key={j}
                  title={j}
                  required={eduRequired[j]}
                  ijazahRequired={j === 'SD' || j === 'SMP'}
                  value={pendidikan[j]}
                  onChange={v => { setPendidikan(p => ({ ...p, [j]: v })); clearStepErrors(2) }}
                  getError={k => errors[`${j}.${k}`]}
                  ijazah={pendidikanIjazah[j]}
                  onIjazah={f => { pickFile(ijazahJenis[j], f, nf => setPendidikanIjazah(p => ({ ...p, [j]: nf }))); clearStepErrors(2) }}
                  savedIjazah={localDokumen[ijazahJenis[j]] || null}
                  ijazahStatus={uploadState[ijazahJenis[j]]}
                />
              ))}
            </div>
          </div>
        )}

        {activeStep === 3 && (
          <div>
            <h2 className="mb-4 text-sm font-bold text-slate-800">{adminKandidatId ? '4. Pengalaman Kerja' : 'PENGALAMAN KERJA（職歴）'}</h2>
            <button
              onClick={() => setPengalaman(prev => [...prev, emptyPengalaman()])}
              className="mb-4 inline-flex items-center gap-1.5 rounded-md bg-[#0E6187] px-3 py-2 text-xs font-medium text-white transition hover:bg-[#0a4a6a]"
            >
              <Plus size={14} />
              Tambah
            </button>
            {pengalaman.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">
                Belum ada pengalaman kerja
              </p>
            ) : (
              <div className="space-y-4">
                {pengalaman.map((p, i) => (
                  <ExperienceCard key={i} value={p} onChange={v => { setPengalaman(prev => prev.map((x, xI) => xI === i ? v : x)); clearStepErrors(3) }} onRemove={() => { setPengalaman(prev => prev.filter((_, xI) => xI !== i)); clearStepErrors(3) }} getError={k => errors[`pengalaman.${i}.${k}`]} paklaring={pengalamanPaklaring[i] || null} onPaklaring={f => { pickFile(`paklaring_${i + 1}`, f, nf => setPengalamanPaklaring(prev => ({ ...prev, [i]: nf }))); clearStepErrors(3) }} savedPaklaring={localDokumen[`paklaring_${i + 1}`] || null} paklaringStatus={uploadState[`paklaring_${i + 1}`]} />
                ))}
              </div>
            )}
          </div>
        )}

        {activeStep === 4 && (
          <div>
            <h2 className="mb-4 text-sm font-bold text-slate-800">{adminKandidatId ? '5. Kemampuan & Sertifikat' : 'KEMAMPUAN & SERTIFIKAT'}</h2>
            {kemampuanEnabled ? (
              <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Level JLPT" required error={errors.levelJlpt}>
                <select className={inputCls} value={form.levelJlpt} onChange={set('levelJlpt')}><option value="">Pilih level...</option>{OPT.levelJlpt.map(o => <option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Level JFT (opsional)" error={errors.levelJft}>
                <select className={inputCls} value={form.levelJft} onChange={set('levelJft')}><option value="">Pilih level...</option>{OPT.levelJft.map(o => <option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Lama Belajar Bahasa Jepang" required error={errors.lamaBelajarJepang}><input className={inputCls} maxLength={50} placeholder="6 bulan, 1 tahun, dll." value={form.lamaBelajarJepang} onChange={set('lamaBelajarJepang')} /></Field>
              <Field label="Level Bahasa Jepang" required error={errors.levelBahasaJepang}>
                <select className={inputCls} value={form.levelBahasaJepang} onChange={set('levelBahasaJepang')}><option value="">Pilih...</option>{OPT.levelBahasaJepang.map(o => <option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="ID Prometric (opsional)" error={errors.idPrometric}><input className={inputCls} maxLength={50} autoComplete="off" placeholder="ID Prometric" value={form.idPrometric} onChange={set('idPrometric')} /></Field>
              <Field label="Password Prometric (opsional)" error={errors.passwordPrometric}><input type="password" className={inputCls} maxLength={100} autoComplete="new-password" placeholder="Password" value={form.passwordPrometric} onChange={set('passwordPrometric')} /></Field>
            </div>

            <div className="mt-6">
              <p className="mb-2 text-xs font-semibold text-slate-600">Sertifikat SSW yang Dimiliki (opsional)</p>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {sswFields.map(f => {
                  const on = sswSelected.has(f)
                  return (
                    <label
                      key={f}
                      onClick={() => { toggleSsw(f); clearErrors(['sertifikatSsw']) }}
                      className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition ${
                        on ? 'border-[#0E6187] bg-[#0E6187]/5 text-[#0E6187]' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] text-white ${on ? 'border-[#0E6187] bg-[#0E6187]' : 'border-slate-300 bg-white'}`}>
                        {on && '✓'}
                      </span>
                      {f}
                    </label>
                  )
                })}
              </div>
              {sswSelected.size > 0 && (
                <p className="mt-2 text-[11px] text-slate-500">Upload sertifikatnya di langkah <b>Dokumen</b>.</p>
              )}
              {errors.sertifikatSsw && showAllErrors && <ErrorText>{errors.sertifikatSsw}</ErrorText>}
            </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 rounded-lg border border-[#0E6187]/20 bg-[#0E6187]/5 px-4 py-8 text-center">
                <Lock className="text-[#0E6187]" size={20} />
                <p className="text-sm font-semibold text-[#0E6187]">Kemampuan & Sertifikat terkunci</p>
                <p className="text-xs text-slate-500">Bagian ini akan tersedia setelah Anda mencapai <b>Level 2</b> pembelajaran.</p>
                <Link to="/siswa-dashboard" className="mt-1 text-xs font-semibold text-[#0E6187] underline">Lihat Progress Belajar Anda</Link>
              </div>
            )}

            <div className="mt-6">
              <p className="mb-1 text-xs font-semibold text-slate-600">Keahlian yang Dimiliki</p>
              <p className="mb-2 text-[11px] text-slate-400">Pilih minimal 1 dan maksimal 3 keahlian. Setiap keahlian diisi detail beserta sertifikat (opsional).</p>
              {errors.keahlianPilihan && showAllErrors && (
                <div data-invalid="true" className="mb-2"><ErrorText>{errors.keahlianPilihan}</ErrorText></div>
              )}
              {keahlianLimitMsg && (
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-amber-700">
                  <AlertCircle size={14} /> Maksimal 3 keahlian. Hapus centang salah satu keahlian jika ingin memilih yang lain.
                </p>
              )}
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {keahlianOptions.map(opt => {
                  const on = keahlian.some(k => k.skill === opt)
                  return (
                    <label
                      key={opt}
                      onClick={() => toggleKeahlian(opt)}
                      className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition ${
                        on ? 'border-[#0E6187] bg-[#0E6187]/5 text-[#0E6187]' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] text-white ${on ? 'border-[#0E6187] bg-[#0E6187]' : 'border-slate-300 bg-white'}`}>
                        {on && '✓'}
                      </span>
                      {opt}
                      {keahlian.length === 3 && !on && <span className="ml-auto text-[9px] text-slate-300">max</span>}
                    </label>
                  )
                })}
              </div>

              {keahlian.length > 0 && (
                <div className="mt-4 space-y-3">
                  {keahlian.map((k, i) => {
                    const ke = (key: string) => errors[`keahlian.${k.skill}.${key}`]
                    return (
                      <div key={k.skill} className="rounded-lg border border-slate-200 p-4">
                        <p className="mb-3 text-sm font-semibold text-slate-700">Detail Keahlian {k.skill}</p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Tingkat kemampuan" required error={ke('tingkat')}>
                            <select className={inputCls} value={k.tingkat} onChange={e => setKeahlianField(k.skill, 'tingkat', e.target.value)}>
                              <option value="">Pilih...</option>
                              {tingkatKeahlianOptions.map(o => <option key={o}>{o}</option>)}
                            </select>
                          </Field>
                          <Field label="Lama pengalaman (tahun)" required error={ke('lama')}>
                            <input className={inputCls} inputMode="numeric" maxLength={2} placeholder="mis. 3 (isi 0 jika belum)" value={k.lama_pengalaman} onChange={e => setKeahlianField(k.skill, 'lama_pengalaman', onlyDigits(e.target.value))} />
                          </Field>
                          <div className="sm:col-span-2">
                            <Field label="Deskripsi keahlian" required error={ke('deskripsi')}>
                              <textarea className={`${inputCls} min-h-[70px]`} maxLength={500} placeholder="Jelaskan kemampuan dan pengalaman Anda..." value={k.deskripsi} onChange={e => setKeahlianField(k.skill, 'deskripsi', e.target.value)} />
                            </Field>
                          </div>
                          <div className="sm:col-span-2">
                            <UploadRow label="Sertifikat Keahlian" note="Opsional" maxKB={500} file={k.sertifikat} onFileChange={f => pickFile(`keahlian_sertifikat_${i + 1}`, f, nf => setKeahlianSertifikat(k.skill, nf))} saved={localDokumen[`keahlian_sertifikat_${i + 1}`] || null} uploading={uploadState[`keahlian_sertifikat_${i + 1}`]?.uploading} uploadError={uploadState[`keahlian_sertifikat_${i + 1}`]?.error} />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeStep === 5 && (
          <div>
            <h2 className="mb-4 text-sm font-bold text-slate-800">{adminKandidatId ? '6. Data Keluarga' : 'DATA KELUARGA（家族構成）'}</h2>
            <div className="mb-5 max-w-sm">
              <Field label="Penghasilan Keluarga / Bulan (Rp)" required error={errors.penghasilanKeluarga}>
                <input className={inputCls} inputMode="numeric" maxLength={12} placeholder="5000000" value={form.penghasilanKeluarga} onChange={set('penghasilanKeluarga')} />
              </Field>
            </div>
            <div className="space-y-4">
              <FamilyMemberCard title="Ayah" hubungan="Ayah" required value={ayah} onChange={v => { setAyah(v); clearStepErrors(5) }} getError={k => errors[`Ayah.${k}`]} />
              <FamilyMemberCard title="Ibu" hubungan="Ibu" required value={ibu} onChange={v => { setIbu(v); clearStepErrors(5) }} getError={k => errors[`Ibu.${k}`]} />
              <MultiFamily title="Suami" addLabel="Tambah Suami" values={suami} onChange={v => { setSuami(v); clearStepErrors(5) }} getError={k => errors[`Suami.${k}`]} />
              <MultiFamily title="Istri" addLabel="Tambah Istri" values={istri} onChange={v => { setIstri(v); clearStepErrors(5) }} getError={k => errors[`Istri.${k}`]} />
              <MultiFamily title="Kakak" addLabel="Tambah Kakak" values={kakak} onChange={v => { setKakak(v); clearStepErrors(5) }} getError={k => errors[`Kakak.${k}`]} />
              <MultiFamily title="Adik" addLabel="Tambah Adik" values={adik} onChange={v => { setAdik(v); clearStepErrors(5) }} getError={k => errors[`Adik.${k}`]} />
            </div>
          </div>
        )}

        {activeStep === 6 && (
          <div>
            <h2 className="mb-4 text-sm font-bold text-slate-800">{adminKandidatId ? '7. Informasi Jepang' : 'INFORMASI JEPANG'}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <YesNo label="Pernah ke Jepang?" required value={form.pernahKeJepang} error={errors.pernahKeJepang} onChange={v => setForm(f => ({ ...f, pernahKeJepang: v }))} />
              <YesNo label="Punya Keluarga di Jepang?" required value={form.keluargaDiJepang} error={errors.keluargaDiJepang} onChange={v => setForm(f => ({ ...f, keluargaDiJepang: v }))} />
              <YesNo label="Punya Kenalan di Jepang?" required value={form.kenalanDiJepang} error={errors.kenalanDiJepang} onChange={v => setForm(f => ({ ...f, kenalanDiJepang: v }))} />
            </div>

            {form.keluargaDiJepang === 'Ya' && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Hubungan (opsional)" error={errors.hubunganKeluargaJepang}><input className={inputCls} maxLength={100} placeholder="Kakak, Ayah, dll." value={form.hubunganKeluargaJepang} onChange={set('hubunganKeluargaJepang')} /></Field>
                <Field label="Status Kerabat di Jepang (opsional)" error={errors.statusKerabatJepang}><input className={inputCls} maxLength={100} placeholder="TG, Magang, dll." value={form.statusKerabatJepang} onChange={set('statusKerabatJepang')} /></Field>
                <Field label="Kontak Keluarga di Jepang (opsional)" error={errors.kontakKeluargaJepang}><input className={inputCls} maxLength={100} placeholder="No. HP / kontak keluarga" value={form.kontakKeluargaJepang} onChange={set('kontakKeluargaJepang')} /></Field>
              </div>
            )}

            {form.kenalanDiJepang === 'Ya' && (
              <div className="mt-4">
                <Field label="Detail Kenalan (Nama, Alamat, Kontak)" error={errors.detailKenalan}><textarea className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="Nama, alamat, dan kontak kenalan di Jepang..." value={form.detailKenalan} onChange={set('detailKenalan')} /></Field>
              </div>
            )}
          </div>
        )}

        {activeStep === 7 && (
          <div>
            <h2 className="mb-2 text-sm font-bold text-slate-800">{adminKandidatId ? '8. Motivasi, Tujuan & Poin Pendukung' : 'MOTIVASI, TUJUAN & POIN PENDUKUNG'}</h2>
            <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-600 sm:text-xs">
              <strong>Semua isian pada langkah ini wajib ditulis dalam bahasa Jepang (日本語で記入)</strong> karena akan dicantumkan pada CV yang dikirim ke perusahaan di Jepang. Gunakan contoh-contoh di bawah sebagai panduan. Tulis dalam bentuk <em>ます／たい</em> (polite) dan hindari penggunaan placeholder.
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tujuan ke Jepang" required error={errors.tujuanKeJepang} hint="日本の製造業で働き、日本の経済発展に貢献したいと思っています。"><textarea lang="ja" className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="例：日本の製造業で働き、日本の経済発展に貢献したいと思っています。" value={form.tujuanKeJepang} onChange={set('tujuanKeJepang')} /></Field>
              <Field label="Alasan Ingin ke Jepang" required error={errors.alasanKeJepang} hint="日本の先端技術と高い品質に惹かれ、技術を磨きたいと考えています。"><textarea lang="ja" className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="例：日本の先端技術と高い品質に惹かれ、技術を磨きたいと考えています。" value={form.alasanKeJepang} onChange={set('alasanKeJepang')} /></Field>
              <Field label="Cita-cita Setelah Pulang dari Jepang" required error={errors.citaCitaSetelahJepang} hint="帰国後は母国の発展に貢献し、教育分野で後輩の育成に尽力したいと考えています。"><textarea lang="ja" className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="例：帰国後は母国の発展に貢献し、教育分野で後輩の育成に尽力したいと考えています。" value={form.citaCitaSetelahJepang} onChange={set('citaCitaSetelahJepang')} /></Field>
              <Field label="Rencana Pengiriman Uang/Bulan ke Indonesia (Rp)" required error={errors.rencanaPengirimanUang}><input className={inputCls} inputMode="numeric" maxLength={12} placeholder="3000000" value={form.rencanaPengirimanUang} onChange={set('rencanaPengirimanUang')} /></Field>
              <Field label="Kelebihan Diri" required error={errors.kelebihanDiri} hint="責任感が強く、チームワークを大切にする性格です。"><textarea lang="ja" className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="例：責任感が強く、チームワークを大切にする性格です。" value={form.kelebihanDiri} onChange={set('kelebihanDiri')} /></Field>
              <Field label="Kekurangan Diri" required error={errors.kekuranganDiri} hint="自分の意見をうまく伝えられないことがあります。"><textarea lang="ja" className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="例：自分の意見をうまく伝えられないことがあります。" value={form.kekuranganDiri} onChange={set('kekuranganDiri')} /></Field>
              <Field label="Hobi" required error={errors.hobi} hint="読書、ジョギング、料理"><textarea lang="ja" className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="例：読書、ジョギング、料理" value={form.hobi} onChange={set('hobi')} /></Field>
              <Field label="Keahlian" required error={errors.keahlian} hint="野菜栽培と収穫、トラック運転、清掃作業"><textarea lang="ja" className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="例：野菜栽培と収穫、トラック運転、清掃作業" value={form.keahlian} onChange={set('keahlian')} /></Field>
              <div className="sm:col-span-2">
                <Field label="Promosi Diri (自己PR)" error={errors.promosiDiri} hint="農作業に熱意と責任をもって取り組み、個々の作物の生育を丁寧に確認します。"><textarea lang="ja" className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="例：農作業に熱意と責任をもって取り組み、個々の作物の生育を丁寧に確認します。" value={form.promosiDiri} onChange={set('promosiDiri')} /></Field>
              </div>
              <div className="sm:col-span-2">
                <Field label="Catatan Tambahan (備考)" error={errors.catatanTambahan} hint="健康状態は良好で、定期的な健康診断の結果も良好です。"><textarea lang="ja" className={`${inputCls} min-h-[70px]`} maxLength={1000} placeholder="例：健康状態は良好で、定期的な健康診断の結果も良好です。" value={form.catatanTambahan} onChange={set('catatanTambahan')} /></Field>
              </div>
              <YesNo label="Bersedia Kerja Shift?" required value={form.bersediaShift} error={errors.bersediaShift} onChange={v => setForm(f => ({ ...f, bersediaShift: v }))} />
              <YesNo label="Bersedia Lembur?" required value={form.bersediaLembur} error={errors.bersediaLembur} onChange={v => setForm(f => ({ ...f, bersediaLembur: v }))} />
              <YesNo label="Bersedia Kerja Hari Libur?" required value={form.bersediaHariLibur} error={errors.bersediaHariLibur} onChange={v => setForm(f => ({ ...f, bersediaHariLibur: v }))} />
              <Field label="Lama Ingin Tinggal di Jepang" required error={errors.lamaTinggalJepang}>
                <select className={inputCls} value={form.lamaTinggalJepang} onChange={set('lamaTinggalJepang')}><option value="">Pilih...</option>{OPT.lamaTinggalJepang.map(o => <option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Lama Ingin Bekerja di Perusahaan" required error={errors.lamaKerjaPerusahaan}>
                <select className={inputCls} value={form.lamaKerjaPerusahaan} onChange={set('lamaKerjaPerusahaan')}><option value="">Pilih...</option>{OPT.lamaKerjaPerusahaan.map(o => <option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Rencana Pulang ke Indonesia (5 tahun)" required error={errors.rencanaPulang}>
                <select className={inputCls} value={form.rencanaPulang} onChange={set('rencanaPulang')}><option value="">Pilih...</option>{OPT.rencanaPulang.map(o => <option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Sumber Biaya Keberangkatan" required error={errors.sumberBiaya}>
                <select className={inputCls} value={form.sumberBiaya} onChange={set('sumberBiaya')}><option value="">Pilih...</option>{OPT.sumberBiaya.map(o => <option key={o}>{o}</option>)}</select>
              </Field>
              <Field label="Biaya yang Disiapkan" required error={errors.biayaDisiapkan}>
                <select className={inputCls} value={form.biayaDisiapkan} onChange={set('biayaDisiapkan')}><option value="">Pilih...</option>{OPT.biayaDisiapkan.map(o => <option key={o}>{o}</option>)}</select>
              </Field>
            </div>
          </div>
        )}

        {activeStep === 8 && (
          <div>
            <h2 className="mb-2 text-sm font-bold text-slate-800">{adminKandidatId ? '9. Upload Dokumen Pendukung' : 'UPLOAD DOKUMEN PENDUKUNG'}</h2>
            <div className="mb-5 rounded-lg bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
              <p className="mb-1 font-semibold">Ketentuan file:</p>
              <p>• Dokumen: JPG, PNG, WEBP, atau PDF — maks 500KB</p>
              <p>• Pas Foto: foto JPG/PNG/WEBP — maks 500KB</p>
              <p>• Foto Full Body: foto JPG/PNG/WEBP — maks 3MB</p>
              <p className="mt-1">Berkas langsung diunggah saat dipilih, dan dicek format & ukurannya saat itu juga. Dokumen bertanda * wajib diupload.</p>
            </div>
            <div className="space-y-3">
              {dokumenList.filter(d => !d.level2 || kemampuanEnabled).map(d => (
                <UploadRow
                  key={d.jenis}
                  label={d.label}
                  required={d.required}
                  maxKB={d.maxKB}
                  kind={d.kind}
                  file={dokumen[d.jenis] || null}
                  onFileChange={f => { pickFile(d.jenis, f, nf => setDokumen(prev => ({ ...prev, [d.jenis]: nf }))); clearStepErrors(8) }}
                  saved={localDokumen[d.jenis] || null}
                  error={errors[`dokumen.${d.jenis}`]}
                  uploading={uploadState[d.jenis]?.uploading}
                  uploadError={uploadState[d.jenis]?.error}
                />
              ))}
            </div>

            {kemampuanEnabled && (
            <SswSection
              saved={sswSaved}
              pending={sswCert}
              jenisOf={f => sswJenisRef.current.get(f)}
              uploadState={uploadState}
              required={sswSelected.size > 0}
              error={showAllErrors ? errors['dokumen.ssw'] : undefined}
              onAdd={addSswFile}
              onRemove={f => setSswCert(prev => prev.filter(x => x !== f))}
            />
            )}
          </div>
        )}

        {/* Bilah tombol: menempel di bawah layar (di atas menu bawah pada HP) agar selalu terjangkau */}
        {(() => {
          const saved = isSavedNow()
          const isLast = activeStep >= steps.length - 1
          return (
            <div className={`sticky z-30 -mx-4 -mb-4 mt-8 rounded-b-xl border-t border-slate-200 bg-white/95 px-4 pb-3 pt-2.5 shadow-[0_-6px_16px_rgba(15,23,42,0.06)] backdrop-blur sm:-mx-6 sm:-mb-6 sm:px-6 ${adminKandidatId ? 'bottom-0' : 'bottom-[60px] lg:bottom-0'}`}>
              {/* Status & pesan kesalahan simpan tampil di sini (tidak memakai popup). */}
              <p
                role={saveStatus?.type === 'error' ? 'alert' : 'status'}
                className={`mb-2 flex items-start gap-1.5 text-xs font-medium ${
                  sending ? 'text-slate-500'
                    : saveStatus?.type === 'error' ? 'text-red-600'
                      : saveStatus?.type === 'warning' ? 'text-amber-700'
                        : saved ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                {sending
                  ? <><Loader2 size={13} className="mt-px shrink-0 animate-spin" /> Sedang menyimpan...</>
                  : anyUploading
                    ? <><Loader2 size={13} className="mt-px shrink-0 animate-spin" /> Berkas sedang diunggah...</>
                    : saveStatus && (saveStatus.type !== 'success' || saved)
                      ? <>{saveStatus.type === 'success' ? <CheckCircle2 size={13} className="mt-px shrink-0" /> : <AlertCircle size={13} className="mt-px shrink-0" />} <span>{saveStatus.message}</span></>
                      : saved
                        ? <><CheckCircle2 size={13} className="mt-px shrink-0" /> Data sudah tersimpan</>
                        : <><AlertCircle size={13} className="mt-px shrink-0" /> Ada perubahan yang belum disimpan{isLast ? '' : ' — otomatis disimpan saat klik Lanjut'}</>}
              </p>
              <div className="flex items-stretch gap-2">
                <button
                  onClick={() => goToStep(Math.max(0, activeStep - 1))}
                  disabled={activeStep === 0 || sending}
                  aria-label="Kembali ke langkah sebelumnya"
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
                >
                  <ChevronLeft size={18} />
                  <span className="hidden sm:inline">Kembali</span>
                </button>
                <div className="flex flex-1 gap-2 sm:justify-end">
                  <button
                    onClick={() => kirim(false)}
                    disabled={sending || anyUploading}
                    className={`inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border px-4 text-[15px] font-semibold transition disabled:opacity-50 sm:flex-none sm:px-5 sm:text-sm ${
                      saved
                        ? 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                        : 'border-[#0E6187] bg-[#0E6187]/10 text-[#0E6187] hover:bg-[#0E6187]/15'
                    }`}
                  >
                    {sending ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />}
                    Simpan
                  </button>
                  {!isLast ? (
                    <button
                      onClick={() => goToStep(activeStep + 1)}
                      disabled={sending || anyUploading}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0E6187] px-4 text-[15px] font-semibold text-white shadow-sm transition hover:bg-[#0a4a6a] disabled:opacity-50 sm:flex-none sm:px-6 sm:text-sm"
                    >
                      {sending ? <Loader2 size={17} className="animate-spin" /> : null}
                      Lanjut
                      <ChevronRight size={17} />
                    </button>
                  ) : (
                    <button
                      onClick={() => handleKirim()}
                      disabled={sending || anyUploading}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-[15px] font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 sm:flex-none sm:px-6 sm:text-sm"
                    >
                      {sending ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
                      Kirim Formulir
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })()}
      </div>
      </ShowAllErrorsCtx.Provider>
      </div>

      {/* ============ Bottom Nav Bar ============ */}
      {!adminKandidatId && (
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {bottomNav.map(nav => {
            const Icon = nav.icon
            const isActive = nav.to === location.pathname
            return (
              <Link
                key={nav.label}
                to={nav.to}
                className={`flex flex-col items-center gap-1 py-2.5 transition ${
                  isActive ? 'text-[#0E6187]' : 'text-slate-400'
                }`}
              >
                <Icon size={20} strokeWidth={isActive ? 2.4 : 2} />
                <span className="text-[10px] font-medium">{nav.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
      )}
    </div>
  )
}
