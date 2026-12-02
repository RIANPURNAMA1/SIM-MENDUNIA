import { useEffect, useMemo, useState } from 'react'
import { Calculator, X, Loader2, Search, Download, CheckCircle2, XCircle, Users, FileSpreadsheet } from 'lucide-react'
import * as XLSX from 'xlsx'
import { buildAccumulationPdf } from '../utils/accumulationPdf'
import { adminQuizApi, tesFisikApi } from '../services/api'

interface PaketRef {
  id: number
  title: string
}

interface Participant {
  siswa_id: number
  nama: string
  cabang: string | null
  batch: string | null
  best_score: number
  attempts: { status: string }[]
}

export interface Row {
  siswa_id: number
  nama: string
  batch: string | null
  cabang: string | null
  scores: Record<number, number | null>
  done: number
  total: number
  average: number
  lulus: boolean
}

const storageKey = (courseId: number) => `lms-akumulasi-lulus-${courseId}`

function readSaved(courseId: number): { passing: string; missingZero: boolean } {
  try {
    const raw = localStorage.getItem(storageKey(courseId))
    if (raw) {
      const v = JSON.parse(raw)
      return { passing: String(v.passing ?? '70'), missingZero: v.missingZero !== false }
    }
  } catch { /* abaikan */ }
  return { passing: '70', missingZero: true }
}

/**
 * Akumulasi nilai seluruh paket soal dalam satu kursus. Nilai per paket =
 * nilai terbaik kandidat (0–100) dari percobaan yang sudah dikumpulkan.
 * Nilai akhir = rata-rata semua paket; paket yang belum dikerjakan dihitung 0
 * (bisa dimatikan supaya hanya paket yang dikerjakan yang dirata-rata).
 */
export default function CourseAccumulationModal({ courseId, courseTitle, pakets, onClose, fetchResults }: {
  courseId: number
  courseTitle: string
  pakets: PaketRef[]
  onClose: () => void
  /** Sumber hasil per paket. Bawaan: endpoint admin; halaman guru memakai endpoint guru. */
  fetchResults?: (paketId: number) => Promise<{ data?: { participants?: Participant[] } }>
}) {
  const saved = readSaved(courseId)
  const [passing, setPassing] = useState(saved.passing)
  const [missingZero, setMissingZero] = useState(saved.missingZero)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<Record<number, Participant[]> | null>(null)
  const [usedPassing, setUsedPassing] = useState<number | null>(null)
  const [batchOptions, setBatchOptions] = useState<string[] | null>(null)
  const [batchPilih, setBatchPilih] = useState('')
  const [usedBatch, setUsedBatch] = useState('')
  const [usedMissingZero, setUsedMissingZero] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'lulus' | 'tidak'>('all')

  // Daftar batch (sesuai cabang pengguna) untuk dipilih sebelum akumulasi dihitung.
  useEffect(() => {
    tesFisikApi.batches(courseId)
      .then(r => setBatchOptions((r.data as { nama_batch: string }[]).map(b => b.nama_batch)))
      .catch(() => setBatchOptions([]))
  }, [courseId])

  const passingNum = Number(passing)
  const passingValid = passing.trim() !== '' && Number.isFinite(passingNum) && passingNum >= 0 && passingNum <= 100

  const hitung = async () => {
    if (!passingValid || !batchPilih) return
    try {
      localStorage.setItem(storageKey(courseId), JSON.stringify({ passing: passingNum, missingZero }))
    } catch { /* abaikan */ }
    setLoading(true)
    setError(null)
    try {
      const load = fetchResults ?? ((id: number) => adminQuizApi.results(id))
      const responses = await Promise.all(pakets.map(p => load(p.id)))
      const map: Record<number, Participant[]> = {}
      pakets.forEach((p, i) => { map[p.id] = responses[i].data?.participants || [] })
      setResults(map)
      setUsedPassing(passingNum)
      setUsedMissingZero(missingZero)
      setUsedBatch(batchPilih)
    } catch {
      setError('Gagal mengambil hasil paket soal. Coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  const rows: Row[] = useMemo(() => {
    if (!results || usedPassing === null) return []
    const bySiswa = new Map<number, Row>()
    for (const p of pakets) {
      for (const part of results[p.id] || []) {
        // Hanya percobaan yang sudah dikumpulkan yang dihitung nilainya.
        const submitted = (part.attempts || []).some(a => a.status === 'submitted')
        let row = bySiswa.get(part.siswa_id)
        if (!row) {
          row = {
            siswa_id: part.siswa_id, nama: part.nama, batch: part.batch, cabang: part.cabang,
            scores: Object.fromEntries(pakets.map(pk => [pk.id, null])) as Record<number, number | null>,
            done: 0, total: pakets.length, average: 0, lulus: false,
          }
          bySiswa.set(part.siswa_id, row)
        }
        if (!row.batch && part.batch) row.batch = part.batch
        if (!row.cabang && part.cabang) row.cabang = part.cabang
        if (submitted) row.scores[p.id] = Number(part.best_score) || 0
      }
    }
    const list = Array.from(bySiswa.values()).map(r => {
      const values = pakets.map(p => r.scores[p.id]).filter((v): v is number => v !== null)
      const done = values.length
      const sum = values.reduce((a, b) => a + b, 0)
      const divisor = usedMissingZero ? pakets.length : done
      const average = divisor > 0 ? Math.round((sum / divisor) * 100) / 100 : 0
      return { ...r, done, average, lulus: done > 0 && average >= usedPassing }
    })
    const norm = (v: string | null) => (v || '').trim().toLowerCase()
    const dalamBatch = usedBatch === '__semua__' ? list : list.filter(r => norm(r.batch) === norm(usedBatch))
    return dalamBatch.sort((a, b) => b.average - a.average || a.nama.localeCompare(b.nama))
  }, [results, pakets, usedPassing, usedMissingZero, usedBatch])

  const visible = rows.filter(r => {
    if (statusFilter === 'lulus' && !r.lulus) return false
    if (statusFilter === 'tidak' && r.lulus) return false
    const q = search.trim().toLowerCase()
    return !q || r.nama.toLowerCase().includes(q) || (r.batch || '').toLowerCase().includes(q)
  })

  const lulusCount = rows.filter(r => r.lulus).length

  const fileBase = `Akumulasi Nilai - ${courseTitle.replace(/[\\/:*?"<>|]/g, '').slice(0, 60)}`
  const metodeLabel = usedMissingZero
    ? `Rata-rata dari ${pakets.length} paket (belum dikerjakan = 0)`
    : 'Rata-rata dari paket yang sudah dikerjakan'
  const printedAt = () => new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })
  const visibleLulus = visible.filter(r => r.lulus).length

  const exportExcel = () => {
    // Array of arrays (bukan objek) supaya judul paket yang kembar tidak saling menimpa.
    const header = ['No', 'Nama', 'Batch', 'Cabang', ...pakets.map(p => p.title), 'Paket Dikerjakan', 'Nilai Akhir', 'Status']
    const aoa: (string | number)[][] = [
      ['Rekap Akumulasi Nilai'],
      ['Kursus', courseTitle],
      ['Nilai Lulus', usedPassing ?? ''],
      ['Metode', metodeLabel],
      ['Jumlah Kandidat', visible.length, 'Lulus', visibleLulus, 'Tidak Lulus', visible.length - visibleLulus],
      ['Dicetak', printedAt()],
      [],
      header,
      ...visible.map((r, i) => [
        i + 1, r.nama, r.batch || '-', r.cabang || '-',
        ...pakets.map(p => r.scores[p.id] ?? '-'),
        `${r.done}/${r.total}`, r.average, r.lulus ? 'LULUS' : 'TIDAK LULUS',
      ]),
    ]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [
      { wch: 5 }, { wch: 28 }, { wch: 18 }, { wch: 20 },
      ...pakets.map(() => ({ wch: 14 })),
      { wch: 16 }, { wch: 12 }, { wch: 14 },
    ]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Akumulasi')
    XLSX.writeFile(wb, `${fileBase}.xlsx`)
  }

  const exportPdf = () => {
    const pdf = buildAccumulationPdf({
      courseTitle,
      pakets,
      rows: visible,
      passing: usedPassing ?? 0,
      metodeLabel,
      printedAt: printedAt(),
    })
    pdf.save(`${fileBase}.pdf`)
  }

  return (
    <div className="fixed inset-0 z-[80] bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="border border-[#dadce0] bg-white w-full max-w-6xl max-h-[92vh] flex flex-col" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e8eaed]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 bg-[#e8f0fe] flex items-center justify-center shrink-0">
              <Calculator size={18} className="text-[#1a73e8]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#202124]">Akumulasi Nilai</h2>
              <p className="text-[10px] text-[#80868b] font-medium truncate">{courseTitle} · {pakets.length} paket soal</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 hover:bg-[#f1f3f4] flex items-center justify-center text-[#80868b]">
            <X size={18} />
          </button>
        </div>

        {/* Pengaturan */}
        <div className="px-5 py-4 border-b border-[#e8eaed] bg-[#f8f9fa]">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-[#3c4043] mb-1">Batch</label>
              <select value={batchPilih} onChange={e => setBatchPilih(e.target.value)}
                className="w-44 border border-[#dadce0] bg-white px-3 py-2 text-sm outline-none focus:border-[#1a73e8]">
                <option value="">{batchOptions === null ? 'Memuat batch...' : 'Pilih batch'}</option>
                {(batchOptions ?? []).map(n => <option key={n} value={n}>{n}</option>)}
                {(batchOptions ?? []).length > 1 && <option value="__semua__">Semua batch</option>}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#3c4043] mb-1">Nilai Lulus (0–100)</label>
              <input type="number" min={0} max={100} value={passing}
                onChange={e => setPassing(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') hitung() }}
                className={`w-32 border bg-white px-3 py-2 text-sm outline-none ${passingValid ? 'border-[#dadce0] focus:border-[#1a73e8]' : 'border-[#d93025]'}`} />
            </div>
            <label className="flex items-center gap-2 text-[11px] text-[#3c4043] pb-2.5 cursor-pointer">
              <input type="checkbox" checked={missingZero} onChange={e => setMissingZero(e.target.checked)} className="w-4 h-4 accent-[#0E6187]" />
              Paket yang belum dikerjakan dihitung 0
            </label>
            <button onClick={hitung} disabled={!passingValid || !batchPilih || loading || pakets.length === 0}
              className="inline-flex items-center gap-1.5 bg-[#0E6187] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed">
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Calculator size={14} />}
              {results ? 'Hitung Ulang' : 'Hitung Akumulasi'}
            </button>
          </div>
          <p className="text-[10px] text-[#80868b] mt-2">
            Nilai per paket = nilai terbaik kandidat. Nilai akhir = rata-rata {missingZero ? `dari ${pakets.length} paket` : 'paket yang sudah dikerjakan'}.
            Kandidat <b>lulus</b> bila nilai akhir ≥ nilai lulus.
          </p>
          {!passingValid && <p className="text-[11px] text-[#d93025] mt-1">Isi nilai lulus antara 0 dan 100.</p>}
        </div>

        {/* Hasil */}
        <div className="flex-1 overflow-auto">
          {error ? (
            <p className="py-16 text-center text-xs text-[#c5221f]">{error}</p>
          ) : loading ? (
            <div className="flex items-center justify-center py-16 gap-2 text-xs text-[#80868b]">
              <Loader2 size={16} className="animate-spin" /> Menghitung akumulasi...
            </div>
          ) : !results ? (
            <div className="py-16 text-center">
              <Calculator size={28} className="mx-auto text-[#dadce0] mb-2" />
              <p className="text-sm font-medium text-[#3c4043]">Pilih batch dan masukkan nilai lulus, lalu klik Hitung Akumulasi</p>
              <p className="text-[11px] text-[#80868b] mt-1">Nilai seluruh paket soal di kursus ini akan digabungkan per kandidat.</p>
            </div>
          ) : rows.length === 0 ? (
            <p className="py-16 text-center text-xs text-[#80868b]">Belum ada kandidat di batch ini yang mengerjakan paket soal.</p>
          ) : (
            <>
              <div className="px-5 py-3 flex flex-wrap items-center gap-2 border-b border-[#e8eaed]">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3c4043] bg-[#f1f3f4] px-2 py-1">
                  <Users size={12} /> {rows.length} kandidat
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#137333] bg-[#e6f4ea] px-2 py-1">
                  <CheckCircle2 size={12} /> {lulusCount} lulus
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c5221f] bg-[#fce8e6] px-2 py-1">
                  <XCircle size={12} /> {rows.length - lulusCount} tidak lulus
                </span>
                <span className="text-[11px] text-[#80868b]">· nilai lulus {usedPassing}</span>
                <div className="flex-1" />
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="border border-[#dadce0] bg-white px-2 py-1.5 text-xs outline-none">
                  <option value="all">Semua status</option>
                  <option value="lulus">Lulus</option>
                  <option value="tidak">Tidak lulus</option>
                </select>
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#80868b]" />
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari kandidat..."
                    className="border border-[#dadce0] pl-8 pr-2 py-1.5 text-xs outline-none w-44 focus:border-[#1a73e8]" />
                </div>
                <button onClick={exportExcel} disabled={visible.length === 0}
                  title="Unduh hasil (sesuai filter) sebagai Excel"
                  className="inline-flex items-center gap-1 border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#137333] hover:bg-[#e6f4ea] disabled:opacity-50">
                  <FileSpreadsheet size={13} /> Excel
                </button>
                <button onClick={exportPdf} disabled={visible.length === 0}
                  title="Unduh hasil (sesuai filter) sebagai PDF"
                  className="inline-flex items-center gap-1 border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#c5221f] hover:bg-[#fce8e6] disabled:opacity-50">
                  <Download size={13} /> PDF
                </button>
              </div>

              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-[#f8f9fa] z-10">
                  <tr className="text-[#5f6368]">
                    <th className="border-b border-[#e8eaed] px-3 py-2.5 text-left w-10">No</th>
                    <th className="border-b border-[#e8eaed] px-3 py-2.5 text-left min-w-[180px]">Kandidat</th>
                    {pakets.map(p => (
                      <th key={p.id} className="border-b border-[#e8eaed] px-3 py-2.5 text-center min-w-[90px]" title={p.title}>
                        <span className="line-clamp-2">{p.title}</span>
                      </th>
                    ))}
                    <th className="border-b border-[#e8eaed] px-3 py-2.5 text-center">Dikerjakan</th>
                    <th className="border-b border-[#e8eaed] px-3 py-2.5 text-center">Nilai Akhir</th>
                    <th className="border-b border-[#e8eaed] px-3 py-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r, i) => (
                    <tr key={r.siswa_id} className="hover:bg-[#f8f9fa]">
                      <td className="border-b border-[#f1f3f4] px-3 py-2.5 text-[#5f6368]">{i + 1}</td>
                      <td className="border-b border-[#f1f3f4] px-3 py-2.5">
                        <p className="font-semibold text-[#202124]">{r.nama}</p>
                        <p className="text-[10px] text-[#80868b]">{[r.batch, r.cabang].filter(Boolean).join(' · ') || '-'}</p>
                      </td>
                      {pakets.map(p => {
                        const v = r.scores[p.id]
                        return (
                          <td key={p.id} className="border-b border-[#f1f3f4] px-3 py-2.5 text-center">
                            {v === null ? (
                              <span className="text-[#bdc1c6]" title="Belum mengerjakan">–</span>
                            ) : (
                              <span className={`font-semibold ${v >= (usedPassing ?? 0) ? 'text-[#202124]' : 'text-[#c5221f]'}`}>{v}</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="border-b border-[#f1f3f4] px-3 py-2.5 text-center text-[#5f6368]">{r.done}/{r.total}</td>
                      <td className="border-b border-[#f1f3f4] px-3 py-2.5 text-center">
                        <span className="text-sm font-bold text-[#202124]">{r.average}</span>
                      </td>
                      <td className="border-b border-[#f1f3f4] px-3 py-2.5 text-center">
                        {r.lulus ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#137333] bg-[#e6f4ea] px-2 py-1">
                            <CheckCircle2 size={11} /> LULUS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#c5221f] bg-[#fce8e6] px-2 py-1">
                            <XCircle size={11} /> TIDAK LULUS
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {visible.length === 0 && (
                    <tr><td colSpan={pakets.length + 5} className="py-10 text-center text-[#80868b]">Tidak ada kandidat yang cocok.</td></tr>
                  )}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
