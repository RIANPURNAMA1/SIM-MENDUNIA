import { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, X, Search, Loader2 } from 'lucide-react'
import Swal from 'sweetalert2'
import { lmsAdminApi } from '../services/api'

interface GuruRow {
  id: number
  name: string
  email: string | null
  status: string | null
  full_access: boolean
}

/**
 * Pengaturan "Akses Penuh" guru di LMS. Guru yang dicentang bisa memonitor,
 * melihat hasil, menilai dan mengelola paket soal di semua kursus, termasuk
 * kursus manual yang bagi guru lain berstatus "Hanya Baca".
 */
export default function GuruAccessModal({ onClose }: { onClose: () => void }) {
  const [gurus, setGurus] = useState<GuruRow[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')

  useEffect(() => {
    lmsAdminApi.guruAccess()
      .then(res => {
        const rows: GuruRow[] = res.data?.gurus || []
        setGurus(rows)
        setSelected(new Set(rows.filter(g => g.full_access).map(g => g.id)))
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false))
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return gurus
    return gurus.filter(g => g.name.toLowerCase().includes(q) || (g.email || '').toLowerCase().includes(q))
  }, [gurus, search])

  const toggle = (id: number) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const save = async () => {
    setSaving(true)
    try {
      await lmsAdminApi.saveGuruAccess(Array.from(selected))
      await Swal.fire({ icon: 'success', title: 'Tersimpan', text: 'Akses guru berhasil diperbarui.', timer: 1500, showConfirmButton: false })
      onClose()
    } catch {
      Swal.fire({ icon: 'error', title: 'Gagal', text: 'Akses guru gagal disimpan. Coba lagi.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[80] bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="border border-[#dadce0] bg-white max-w-lg w-full max-h-[88vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#e8eaed]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-[#e6f4ea] flex items-center justify-center">
              <ShieldCheck size={18} className="text-[#137333]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#202124]">Akses Penuh Guru</h2>
              <p className="text-[10px] text-[#80868b] font-medium">Guru terpilih tidak lagi "Hanya Baca" di kursus lain</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 hover:bg-[#f1f3f4] flex items-center justify-center text-[#80868b]">
            <X size={18} />
          </button>
        </div>

        <div className="px-5 pt-4 pb-2 space-y-3">
          <p className="text-[11px] text-[#5f6368] leading-relaxed">
            Guru yang dicentang bisa <b className="text-[#3c4043]">monitoring</b>, melihat <b className="text-[#3c4043]">hasil</b>,
            <b className="text-[#3c4043]"> menilai</b> dan melihat isi <b className="text-[#3c4043]">paket soal</b> di semua kursus,
            termasuk kursus manual seperti psikotes. Mengedit atau menghapus kursus dan paket soal tetap hanya bisa dilakukan pemiliknya dan admin.
          </p>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#80868b]" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari guru..."
              className="w-full border border-[#dadce0] pl-9 pr-3 py-2 text-xs outline-none focus:border-[#1a73e8]" />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-3">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-[#80868b] text-xs gap-2">
              <Loader2 size={16} className="animate-spin" /> Memuat daftar guru...
            </div>
          ) : failed ? (
            <p className="py-10 text-center text-xs text-[#c5221f]">Gagal memuat daftar guru.</p>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#80868b]">Tidak ada guru ditemukan.</p>
          ) : (
            <ul className="divide-y divide-[#f1f3f4] border border-[#e8eaed]">
              {filtered.map(g => (
                <li key={g.id}>
                  <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-[#f8f9fa]">
                    <input type="checkbox" checked={selected.has(g.id)} onChange={() => toggle(g.id)}
                      className="w-4 h-4 accent-[#0E6187]" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#202124] truncate">{g.name}</p>
                      {g.email && <p className="text-[10px] text-[#80868b] truncate">{g.email}</p>}
                    </div>
                    {g.status && g.status !== 'AKTIF' && (
                      <span className="text-[9px] font-bold text-[#5f6368] bg-[#f1f3f4] px-1.5 py-0.5">{g.status}</span>
                    )}
                    {selected.has(g.id) && (
                      <span className="text-[9px] font-bold text-[#137333] bg-[#e6f4ea] px-1.5 py-0.5">Akses Penuh</span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#e8eaed] flex items-center justify-between gap-3">
          <span className="text-[11px] text-[#5f6368]">{selected.size} guru dipilih</span>
          <div className="flex gap-3">
            <button onClick={onClose}
              className="border border-[#dadce0] px-4 py-2.5 text-xs font-semibold text-[#5f6368] hover:bg-[#f8f9fa]">
              Batal
            </button>
            <button onClick={save} disabled={saving || loading || failed}
              className="bg-[#0E6187] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
