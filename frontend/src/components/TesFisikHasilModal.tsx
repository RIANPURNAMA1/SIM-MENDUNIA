import { useEffect, useMemo, useState } from 'react'
import { X, ArrowLeft, Loader2, Users, CheckCircle2, XCircle, FileSpreadsheet, Search } from 'lucide-react'
import * as XLSX from 'xlsx'
import Swal from 'sweetalert2'
import { tesFisikApi } from '../services/api'

interface Acuan {
  batas: Record<string, Record<string, number>>
  tingkat: [number, string, number][]
  rata_rata_lulus: number
}

interface Row {
  siswa_id: number
  nama: string
  tersimpan: boolean
  jk: 'L' | 'P' | null
  tinggi: number | null
  berat: number | null
  kelayakan: string
  push_up: number | null
  squat_jump: number | null
  angkat_beban: number | null
  catatan: string | null
  peringkat: number | null
}

interface BatchItem { id: number; nama_batch: string; dinilai: number; total: number }

const TES = [
  { key: 'push_up', label: 'Push Up' },
  { key: 'squat_jump', label: 'Squat Jump' },
  { key: 'angkat_beban', label: 'Angkat Beban' },
] as const

// Mirror perhitungan backend (App\Services\TesFisikScoring).
function hitung(r: Row, acuan: Acuan) {
  const imt = r.tinggi && r.berat ? Math.round((r.berat / Math.pow(r.tinggi / 100, 2)) * 10) / 10 : null
  const kategoriImt = imt === null ? null : imt < 18.5 ? 'Kurang' : imt < 25 ? 'Normal' : 'Berlebih'
  const tes = TES.map(t => {
    const v = r[t.key]
    const batas = r.jk ? acuan.batas[r.jk]?.[t.key] : undefined
    if (v === null || v === undefined || !batas) return { kategori: null as string | null, skor: null as number | null }
    const tingkat = acuan.tingkat.find(([min]) => Number(v) / batas >= min)
    return { kategori: tingkat?.[1] ?? null, skor: tingkat?.[2] ?? null }
  })
  const lengkap = !!r.jk && tes.every(t => t.skor !== null)
  const total = lengkap ? tes.reduce((a, t) => a + (t.skor as number), 0) : null
  const rata = total !== null ? Math.round((total / 3) * 10) / 10 : null
  let hasil: string | null = null
  if (r.kelayakan !== 'Layak') hasil = 'TIDAK LAYAK'
  else if (rata !== null) hasil = rata >= acuan.rata_rata_lulus ? 'LULUS' : 'TIDAK LULUS'
  return { imt, kategoriImt, tes, total, rata, hasil }
}

const kategoriWarna = (k: string | null) =>
  k === 'Sangat Baik' ? 'bg-[#e6f4ea] text-[#137333]'
  : k === 'Baik' ? 'bg-[#e8f0fe] text-[#1a73e8]'
  : k === 'Cukup' ? 'bg-[#fef7e0] text-[#b06000]'
  : k === 'Kurang' ? 'bg-[#fce8e6] text-[#d93025]'
  : 'bg-[#f1f3f4] text-[#80868b]'

const hasilWarna = (h: string | null) =>
  h === 'LULUS' ? 'bg-[#e6f4ea] text-[#137333]' : h ? 'bg-[#fce8e6] text-[#d93025]' : 'bg-[#f1f3f4] text-[#80868b]'

/** Hasil akumulasi Test Fisik per batch: skor tiap tes, total, rata-rata, hasil, dan peringkat. */
export default function TesFisikHasilModal({ courseId, onClose }: { courseId: number; onClose: () => void }) {
  const [batches, setBatches] = useState<BatchItem[] | null>(null)
  const [batch, setBatch] = useState<BatchItem | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [acuan, setAcuan] = useState<Acuan | null>(null)
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState<'all' | 'LULUS' | 'TIDAK'>('all')
  const [search, setSearch] = useState('')

  useEffect(() => {
    tesFisikApi.batches(courseId).then(r => setBatches(r.data)).catch(() => setBatches([]))
  }, [courseId])

  const pilih = (b: BatchItem) => {
    setBatch(b); setLoading(true); setFilter('all'); setSearch('')
    tesFisikApi.rows(courseId, b.id)
      .then(r => { setRows(r.data.rows); setAcuan(r.data.acuan) })
      .catch(() => Swal.fire('Gagal', 'Tidak dapat memuat hasil.', 'error'))
      .finally(() => setLoading(false))
  }

  const data = useMemo(() => {
    if (!acuan) return []
    return rows
      .filter(r => r.tersimpan)
      .map(r => ({ r, h: hitung(r, acuan) }))
      .sort((a, b) => (a.r.peringkat ?? 9999) - (b.r.peringkat ?? 9999) || a.r.nama.localeCompare(b.r.nama))
  }, [rows, acuan])

  const lulus = data.filter(d => d.h.hasil === 'LULUS').length
  const belumDinilai = rows.length - data.length
  const visible = data.filter(({ r, h }) => {
    if (filter === 'LULUS' && h.hasil !== 'LULUS') return false
    if (filter === 'TIDAK' && h.hasil === 'LULUS') return false
    const q = search.trim().toLowerCase()
    return !q || r.nama.toLowerCase().includes(q)
  })

  const exportExcel = () => {
    const aoa: (string | number)[][] = [
      ['Hasil Akumulasi Test Fisik'],
      ['Batch', batch?.nama_batch ?? ''],
      [],
      ['Peringkat', 'Nama', 'JK', 'Tinggi (cm)', 'Berat (kg)', 'IMT', 'Kategori IMT', 'Kelayakan',
        'Push Up', 'Kategori', 'Skor', 'Squat Jump', 'Kategori', 'Skor', 'Angkat Beban', 'Kategori', 'Skor',
        'Total Skor', 'Rata-rata', 'Hasil', 'Catatan'],
      ...visible.map(({ r, h }) => [
        r.peringkat ?? '', r.nama, r.jk ?? '', r.tinggi ?? '', r.berat ?? '', h.imt ?? '', h.kategoriImt ?? '', r.kelayakan,
        r.push_up ?? '', h.tes[0].kategori ?? '', h.tes[0].skor ?? '',
        r.squat_jump ?? '', h.tes[1].kategori ?? '', h.tes[1].skor ?? '',
        r.angkat_beban ?? '', h.tes[2].kategori ?? '', h.tes[2].skor ?? '',
        h.total ?? '', h.rata ?? '', h.hasil ?? 'BELUM LENGKAP', r.catatan ?? '',
      ]),
    ]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Test Fisik')
    const nama = (batch?.nama_batch ?? '').replace(/[\\/:*?"<>|]/g, '')
    XLSX.writeFile(wb, `Hasil Test Fisik - ${nama}.xlsx`)
  }

  const th = 'border-b border-[#e8eaed] px-3 py-2.5 text-center font-semibold'
  const td = 'border-b border-[#f1f3f4] px-3 py-2.5'

  return (
    <div className="fixed inset-0 z-[70] flex items-stretch justify-center bg-[#202124]/50 sm:p-4" onClick={onClose}>
      <div className="flex w-full max-w-5xl flex-col overflow-hidden bg-white shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-[#dadce0] px-4 py-3">
          {batch && (
            <button onClick={() => { setBatch(null); setRows([]) }} className="p-1.5 text-[#5f6368] hover:bg-[#f1f3f4]" title="Ganti batch">
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-[#202124]">Hasil Akumulasi Test Fisik{batch ? ` · ${batch.nama_batch}` : ''}</h2>
            <p className="text-xs text-[#5f6368]">{batch ? 'Skor Push Up, Squat Jump, dan Angkat Beban digabung per kandidat' : 'Pilih batch untuk melihat hasil'}</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-[#80868b] hover:bg-[#f1f3f4]"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-auto">
          {!batch ? (
            batches === null ? (
              <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[#0E6187]" /></div>
            ) : batches.length === 0 ? (
              <p className="py-16 text-center text-sm text-[#5f6368]">Belum ada batch aktif.</p>
            ) : (
              <div className="grid gap-2 p-4 sm:grid-cols-2">
                {batches.map(b => (
                  <button key={b.id} onClick={() => pilih(b)}
                    className="flex items-center gap-3 border border-[#dadce0] bg-white p-4 text-left transition hover:border-[#0E6187]">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#e8f0fe] text-[#0E6187]"><Users size={18} /></div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#202124]">{b.nama_batch}</p>
                      <p className="text-[11px] text-[#5f6368]">{b.dinilai} dari {b.total} kandidat sudah dinilai</p>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : loading || !acuan ? (
            <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[#0E6187]" /></div>
          ) : data.length === 0 ? (
            <p className="py-16 text-center text-sm text-[#5f6368]">Belum ada kandidat di batch ini yang dinilai.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-[#e8eaed] px-4 py-3">
                <span className="inline-flex items-center gap-1 bg-[#f1f3f4] px-2 py-1 text-[11px] font-semibold text-[#3c4043]"><Users size={12} /> {data.length} dinilai</span>
                <span className="inline-flex items-center gap-1 bg-[#e6f4ea] px-2 py-1 text-[11px] font-semibold text-[#137333]"><CheckCircle2 size={12} /> {lulus} lulus</span>
                <span className="inline-flex items-center gap-1 bg-[#fce8e6] px-2 py-1 text-[11px] font-semibold text-[#c5221f]"><XCircle size={12} /> {data.length - lulus} tidak lulus</span>
                {belumDinilai > 0 && <span className="text-[11px] text-[#80868b]">· {belumDinilai} belum dinilai</span>}
                <div className="flex-1" />
                <select value={filter} onChange={e => setFilter(e.target.value as typeof filter)} className="border border-[#dadce0] bg-white px-2 py-1.5 text-xs outline-none">
                  <option value="all">Semua status</option>
                  <option value="LULUS">Lulus</option>
                  <option value="TIDAK">Tidak lulus</option>
                </select>
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#80868b]" />
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari kandidat..."
                    className="w-40 border border-[#dadce0] py-1.5 pl-8 pr-2 text-xs outline-none focus:border-[#0E6187]" />
                </div>
                <button onClick={exportExcel} disabled={visible.length === 0}
                  className="inline-flex items-center gap-1 border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#137333] hover:bg-[#e6f4ea] disabled:opacity-50">
                  <FileSpreadsheet size={13} /> Excel
                </button>
              </div>

              <table className="w-full min-w-[720px] border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#f8f9fa] text-[#5f6368]">
                  <tr>
                    <th className={th}>#</th>
                    <th className={`${th} min-w-[170px] text-left`}>Kandidat</th>
                    <th className={th}>IMT</th>
                    {TES.map(t => <th key={t.key} className={th}>{t.label}</th>)}
                    <th className={th}>Total</th>
                    <th className={th}>Rata-rata</th>
                    <th className={th}>Hasil</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map(({ r, h }) => (
                    <tr key={r.siswa_id} className="hover:bg-[#f8f9fa]">
                      <td className={`${td} text-center font-bold text-[#1a73e8]`}>{r.peringkat ?? '-'}</td>
                      <td className={td}>
                        <p className="font-semibold text-[#202124]">{r.nama}</p>
                        <p className="text-[10px] text-[#80868b]">
                          {[r.jk === 'L' ? 'Laki-laki' : r.jk === 'P' ? 'Perempuan' : null, r.kelayakan !== 'Layak' ? r.kelayakan : null].filter(Boolean).join(' · ') || '-'}
                        </p>
                        {r.catatan && <p className="text-[10px] italic text-[#80868b]">{r.catatan}</p>}
                      </td>
                      <td className={`${td} text-center text-[#3c4043]`}>
                        {h.imt ?? '-'}<span className="block text-[10px] text-[#80868b]">{h.kategoriImt ?? ''}</span>
                      </td>
                      {TES.map((t, i) => (
                        <td key={t.key} className={`${td} text-center`}>
                          <span className="font-semibold text-[#202124]">{r[t.key] ?? '-'}</span>
                          <span className={`mt-0.5 block px-1 py-0.5 text-[10px] font-bold ${kategoriWarna(h.tes[i].kategori)}`}>
                            {h.tes[i].skor ?? '-'}{h.tes[i].kategori ? ` · ${h.tes[i].kategori}` : ''}
                          </span>
                        </td>
                      ))}
                      <td className={`${td} text-center font-bold text-[#202124]`}>{h.total ?? '-'}</td>
                      <td className={`${td} text-center font-bold text-[#202124]`}>{h.rata ?? '-'}</td>
                      <td className={`${td} text-center`}>
                        <span className={`px-2 py-1 text-[10px] font-bold ${hasilWarna(h.hasil)}`}>{h.hasil ?? 'BELUM LENGKAP'}</span>
                      </td>
                    </tr>
                  ))}
                  {visible.length === 0 && (
                    <tr><td colSpan={8} className="py-10 text-center text-[#80868b]">Tidak ada kandidat yang cocok.</td></tr>
                  )}
                </tbody>
              </table>
              <p className="px-4 py-3 text-[11px] text-[#80868b]">
                Lulus bila rata-rata skor ≥ {acuan.rata_rata_lulus} dan kandidat layak. Peringkat dari total skor; skor sama = peringkat sama.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
