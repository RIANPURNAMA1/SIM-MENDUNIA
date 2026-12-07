import { useCallback, useEffect, useMemo, useState } from 'react'
import { Dumbbell, Plus, X, ArrowLeft, ChevronDown, Loader2, Save, Users, CheckCircle2, Trophy } from 'lucide-react'
import Swal from 'sweetalert2'
import { tesFisikApi } from '../services/api'
import TesFisikHasilModal from './TesFisikHasilModal'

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
  tangan_kanan: string
  tangan_kiri: string
  kaki_kanan: string
  kaki_kiri: string
  kelayakan: string
  push_up: number | null
  squat_jump: number | null
  angkat_beban: number | null
  catatan: string | null
  peringkat: number | null
}

interface BatchItem { id: number; nama_batch: string; dinilai: number; total: number }

const KONDISI = ['Normal', 'Tidak Normal']
const TES: { key: 'push_up' | 'squat_jump' | 'angkat_beban'; label: string; unit: string; step: string }[] = [
  { key: 'push_up', label: 'Push Up', unit: 'kali', step: '1' },
  { key: 'squat_jump', label: 'Squat Jump', unit: 'kali', step: '1' },
  { key: 'angkat_beban', label: 'Angkat Beban', unit: 'putaran', step: '0.1' },
]

// Mirror perhitungan backend (App\Services\TesFisikScoring) untuk pratinjau saat mengetik.
function hitung(r: Row, acuan: Acuan) {
  const imt = r.tinggi && r.berat ? Math.round((r.berat / Math.pow(r.tinggi / 100, 2)) * 10) / 10 : null
  const kategoriImt = imt === null ? null : imt < 18.5 ? 'Kurang' : imt < 25 ? 'Normal' : 'Berlebih'
  const tes = TES.map(t => {
    const v = r[t.key]
    const batas = r.jk ? acuan.batas[r.jk]?.[t.key] : undefined
    if (v === null || v === undefined || !batas) return { kategori: null as string | null, skor: null as number | null }
    const rasio = Number(v) / batas
    const tingkat = acuan.tingkat.find(([min]) => rasio >= min)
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
  h === 'LULUS' ? 'bg-[#e6f4ea] text-[#137333]'
  : h ? 'bg-[#fce8e6] text-[#d93025]'
  : 'bg-[#f1f3f4] text-[#80868b]'

const inputCls = 'w-full border border-[#dadce0] bg-white px-2.5 py-2 text-sm text-[#202124] focus:border-[#0E6187] focus:outline-none'
const labelCls = 'mb-1 block text-[11px] font-semibold text-[#5f6368]'

export default function TesFisikSection({ courseId, canToggle }: { courseId: number; canToggle: boolean }) {
  const [aktif, setAktif] = useState<boolean | null>(null)
  const [dinilai, setDinilai] = useState(0)
  const [open, setOpen] = useState(false)
  const [openHasil, setOpenHasil] = useState(false)

  const loadStatus = useCallback(() => {
    tesFisikApi.status(courseId)
      .then(r => { setAktif(!!r.data.aktif); setDinilai(r.data.dinilai ?? 0) })
      .catch(() => setAktif(false))
  }, [courseId])

  useEffect(() => { setAktif(null); loadStatus() }, [loadStatus])

  const toggle = async (value: boolean) => {
    if (!value) {
      const ok = await Swal.fire({
        title: 'Lepas Test Fisik?',
        text: 'Test Fisik disembunyikan dari kursus ini. Data nilai yang sudah diinput tetap tersimpan.',
        icon: 'question', showCancelButton: true, confirmButtonText: 'Lepas', cancelButtonText: 'Batal',
      })
      if (!ok.isConfirmed) return
    }
    try {
      await tesFisikApi.toggle(courseId, value)
      setAktif(value)
    } catch (e: any) {
      Swal.fire('Gagal', e?.response?.data?.message || 'Tidak dapat mengubah Test Fisik.', 'error')
    }
  }

  if (aktif === null) return null
  if (!aktif && !canToggle) return null

  return (
    <>
      {!aktif ? (
        <button onClick={() => toggle(true)}
          className="mt-3 flex w-full items-center justify-center gap-2 border border-dashed border-[#dadce0] bg-white px-4 py-3 text-sm font-semibold text-[#5f6368] transition hover:border-[#0E6187] hover:text-[#0E6187]">
          <Plus size={16} /> Tambah Test Fisik
        </button>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3 border border-[#dadce0] bg-white px-4 py-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#e8f0fe] text-[#0E6187]">
            <Dumbbell size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-[#202124]">TEST FISIK</p>
            <p className="text-[11px] text-[#5f6368]">
              Fisik · Push Up, Squat Jump, Angkat Beban · <span className="font-semibold">{dinilai} kandidat dinilai</span>
            </p>
          </div>
          <button onClick={() => setOpenHasil(true)}
            className="inline-flex items-center gap-1.5 border border-[#0E6187] bg-white px-3 py-2 text-xs font-bold text-[#0E6187] hover:bg-[#e8f0fe]">
            <Trophy size={13} /> Hasil Akumulasi
          </button>
          <button onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 bg-[#0E6187] px-3 py-2 text-xs font-bold text-white hover:bg-[#0b4f6e]">
            <Dumbbell size={13} /> Input Nilai
          </button>
          {canToggle && (
            <button onClick={() => toggle(false)} title="Lepas Test Fisik dari kursus"
              className="p-2 text-[#d93025] hover:bg-[#fce8e6]">
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {openHasil && <TesFisikHasilModal courseId={courseId} onClose={() => setOpenHasil(false)} />}
      {open && <TesFisikModal courseId={courseId} onClose={() => { setOpen(false); loadStatus() }} />}
    </>
  )
}

function TesFisikModal({ courseId, onClose }: { courseId: number; onClose: () => void }) {
  const [batches, setBatches] = useState<BatchItem[] | null>(null)
  const [batch, setBatch] = useState<BatchItem | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [acuan, setAcuan] = useState<Acuan | null>(null)
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [saving, setSaving] = useState<number | null>(null)
  const [dirty, setDirty] = useState<Set<number>>(new Set())

  useEffect(() => {
    tesFisikApi.batches(courseId).then(r => setBatches(r.data)).catch(() => setBatches([]))
  }, [courseId])

  const loadRows = useCallback((b: BatchItem) => {
    setLoading(true)
    tesFisikApi.rows(courseId, b.id)
      .then(r => { setRows(r.data.rows); setAcuan(r.data.acuan); setDirty(new Set()) })
      .catch(() => Swal.fire('Gagal', 'Tidak dapat memuat data kandidat.', 'error'))
      .finally(() => setLoading(false))
  }, [courseId])

  const pilihBatch = (b: BatchItem) => { setBatch(b); setExpanded(null); loadRows(b) }

  const update = (id: number, patch: Partial<Row>) => {
    setRows(rs => rs.map(r => (r.siswa_id === id ? { ...r, ...patch } : r)))
    setDirty(d => new Set(d).add(id))
  }

  const numOrNull = (v: string) => (v === '' ? null : Number(v))

  const simpan = async (r: Row) => {
    if (!r.jk) { Swal.fire('Lengkapi data', 'Pilih jenis kelamin (L/P) terlebih dahulu.', 'warning'); return }
    setSaving(r.siswa_id)
    try {
      await tesFisikApi.save(courseId, r.siswa_id, {
        jk: r.jk, tinggi: r.tinggi, berat: r.berat,
        tangan_kanan: r.tangan_kanan, tangan_kiri: r.tangan_kiri, kaki_kanan: r.kaki_kanan, kaki_kiri: r.kaki_kiri,
        kelayakan: r.kelayakan, push_up: r.push_up, squat_jump: r.squat_jump, angkat_beban: r.angkat_beban,
        catatan: r.catatan,
      })
      if (batch) {
        const res = await tesFisikApi.rows(courseId, batch.id) // segarkan peringkat
        setRows(res.data.rows)
      }
      setDirty(d => { const n = new Set(d); n.delete(r.siswa_id); return n })
    } catch (e: any) {
      const errs = e?.response?.data?.errors
      Swal.fire('Gagal menyimpan', errs ? Object.values(errs).flat().join('\n') : (e?.response?.data?.message || 'Terjadi kesalahan.'), 'error')
    } finally {
      setSaving(null)
    }
  }

  const tutup = async () => {
    if (dirty.size > 0) {
      const ok = await Swal.fire({
        title: 'Ada perubahan belum disimpan',
        text: `${dirty.size} kandidat belum disimpan. Tutup tanpa menyimpan?`,
        icon: 'warning', showCancelButton: true, confirmButtonText: 'Tutup', cancelButtonText: 'Kembali',
      })
      if (!ok.isConfirmed) return
    }
    onClose()
  }

  const ringkas = useMemo(() => {
    if (!acuan) return { dinilai: 0, lulus: 0 }
    const hs = rows.map(r => hitung(r, acuan).hasil)
    return { dinilai: rows.filter(r => r.tersimpan).length, lulus: hs.filter(h => h === 'LULUS').length }
  }, [rows, acuan])

  return (
    <div className="fixed inset-0 z-[70] flex items-stretch justify-center bg-[#202124]/50 sm:p-4" onClick={tutup}>
      <div className="flex w-full max-w-4xl flex-col overflow-hidden bg-[#f8f9fa] shadow-xl" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-[#dadce0] bg-white px-4 py-3">
          {batch && (
            <button onClick={() => { setBatch(null); setRows([]) }} className="p-1.5 text-[#5f6368] hover:bg-[#f1f3f4]" title="Ganti batch">
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-[#202124]">Test Fisik{batch ? ` · ${batch.nama_batch}` : ''}</h2>
            <p className="text-xs text-[#5f6368]">
              {batch ? `${ringkas.dinilai}/${rows.length} dinilai · ${ringkas.lulus} lulus` : 'Pilih batch yang akan dinilai'}
            </p>
          </div>
          <button onClick={tutup} className="p-1.5 text-[#80868b] hover:bg-[#f1f3f4]"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {/* Langkah 1: pilih batch */}
          {!batch && (
            batches === null ? (
              <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[#0E6187]" /></div>
            ) : batches.length === 0 ? (
              <p className="py-16 text-center text-sm text-[#5f6368]">Belum ada batch aktif untuk dinilai.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {batches.map(b => (
                  <button key={b.id} onClick={() => pilihBatch(b)}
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
          )}

          {/* Langkah 2: input per kandidat */}
          {batch && (loading || !acuan ? (
            <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[#0E6187]" /></div>
          ) : rows.length === 0 ? (
            <p className="py-16 text-center text-sm text-[#5f6368]">Belum ada kandidat di batch ini.</p>
          ) : (
            <div className="space-y-2">
              {rows.map((r, idx) => {
                const h = hitung(r, acuan)
                const isOpen = expanded === r.siswa_id
                const isDirty = dirty.has(r.siswa_id)
                return (
                  <div key={r.siswa_id} className="border border-[#dadce0] bg-white">
                    <button onClick={() => setExpanded(isOpen ? null : r.siswa_id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                      <span className="w-6 shrink-0 text-center text-xs font-bold text-[#80868b]">{idx + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#202124]">{r.nama}</p>
                        <p className="text-[11px] text-[#5f6368]">
                          {r.jk === 'L' ? 'Laki-laki' : r.jk === 'P' ? 'Perempuan' : 'JK belum diisi'}
                          {h.imt !== null && ` · IMT ${h.imt} (${h.kategoriImt})`}
                        </p>
                      </div>
                      {isDirty && <span className="bg-[#fef7e0] px-1.5 py-0.5 text-[10px] font-bold text-[#b06000]">Belum disimpan</span>}
                      {!isDirty && r.tersimpan && <CheckCircle2 size={14} className="text-[#137333]" />}
                      {h.rata !== null && <span className="text-xs font-bold text-[#202124]">{h.rata}</span>}
                      {h.hasil && <span className={`px-2 py-0.5 text-[10px] font-bold ${hasilWarna(h.hasil)}`}>{h.hasil}</span>}
                      {r.peringkat !== null && <span className="bg-[#e8f0fe] px-2 py-0.5 text-[10px] font-bold text-[#1a73e8]">#{r.peringkat}</span>}
                      <ChevronDown size={16} className={`shrink-0 text-[#80868b] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {isOpen && (
                      <div className="space-y-4 border-t border-[#e8eaed] px-4 py-4">
                        {/* Pemeriksaan fisik awal */}
                        <div>
                          <p className="mb-2 text-xs font-bold text-[#3c4043]">Pemeriksaan Fisik Awal</p>
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <div>
                              <label className={labelCls}>JK</label>
                              <select value={r.jk ?? ''} onChange={e => update(r.siswa_id, { jk: (e.target.value || null) as Row['jk'] })} className={inputCls}>
                                <option value="">Pilih</option><option value="L">L</option><option value="P">P</option>
                              </select>
                            </div>
                            <div>
                              <label className={labelCls}>Tinggi (cm)</label>
                              <input type="number" inputMode="decimal" value={r.tinggi ?? ''} onChange={e => update(r.siswa_id, { tinggi: numOrNull(e.target.value) })} className={inputCls} />
                            </div>
                            <div>
                              <label className={labelCls}>Berat (kg)</label>
                              <input type="number" inputMode="decimal" value={r.berat ?? ''} onChange={e => update(r.siswa_id, { berat: numOrNull(e.target.value) })} className={inputCls} />
                            </div>
                            <div>
                              <label className={labelCls}>IMT (otomatis)</label>
                              <div className={`${inputCls} bg-[#f1f3f4]`}>{h.imt !== null ? `${h.imt} · ${h.kategoriImt}` : '-'}</div>
                            </div>
                            {(['tangan_kanan', 'tangan_kiri', 'kaki_kanan', 'kaki_kiri'] as const).map(k => (
                              <div key={k}>
                                <label className={labelCls}>{k.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}</label>
                                <select value={r[k]} onChange={e => update(r.siswa_id, { [k]: e.target.value } as Partial<Row>)} className={inputCls}>
                                  {KONDISI.map(o => <option key={o}>{o}</option>)}
                                </select>
                              </div>
                            ))}
                            <div className="col-span-2">
                              <label className={labelCls}>Kelayakan Ikut Tes</label>
                              <select value={r.kelayakan} onChange={e => update(r.siswa_id, { kelayakan: e.target.value })} className={inputCls}>
                                <option>Layak</option><option>Tidak Layak</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* Hasil tes */}
                        <div>
                          <p className="mb-2 text-xs font-bold text-[#3c4043]">Hasil Tes</p>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            {TES.map((t, i) => (
                              <div key={t.key} className="border border-[#e8eaed] p-3">
                                <label className={labelCls}>{t.label} ({t.unit})</label>
                                <input type="number" inputMode="decimal" step={t.step} min={0} value={r[t.key] ?? ''}
                                  onChange={e => update(r.siswa_id, { [t.key]: numOrNull(e.target.value) } as Partial<Row>)} className={inputCls} />
                                <div className="mt-2 flex items-center justify-between text-[11px]">
                                  <span className={`px-1.5 py-0.5 font-bold ${kategoriWarna(h.tes[i].kategori)}`}>{h.tes[i].kategori ?? 'Belum diisi'}</span>
                                  <span className="font-bold text-[#202124]">{h.tes[i].skor ?? '-'}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className={labelCls}>Catatan Penguji</label>
                          <textarea rows={2} value={r.catatan ?? ''} onChange={e => update(r.siswa_id, { catatan: e.target.value })} className={inputCls} placeholder="Opsional" />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#f1f3f4] px-3 py-2.5">
                          <div className="text-xs text-[#3c4043]">
                            Total <b>{h.total ?? '-'}</b> · Rata-rata <b>{h.rata ?? '-'}</b> · Hasil{' '}
                            <span className={`px-1.5 py-0.5 text-[10px] font-bold ${hasilWarna(h.hasil)}`}>{h.hasil ?? 'Belum lengkap'}</span>
                          </div>
                          <button onClick={() => simpan(r)} disabled={saving === r.siswa_id}
                            className="inline-flex items-center gap-1.5 bg-[#0E6187] px-4 py-2 text-xs font-bold text-white hover:bg-[#0b4f6e] disabled:opacity-60">
                            {saving === r.siswa_id ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Simpan
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
              <p className="pt-2 text-[11px] text-[#80868b]">
                Lulus bila rata-rata skor ≥ {acuan.rata_rata_lulus} dan kandidat layak. Peringkat dihitung dari total skor di batch ini.
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
