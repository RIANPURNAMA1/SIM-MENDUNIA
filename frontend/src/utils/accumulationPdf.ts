import jsPDF from 'jspdf'

export interface AccumulationPdfRow {
  nama: string
  batch: string | null
  cabang: string | null
  scores: Record<number, number | null>
  done: number
  total: number
  average: number
  lulus: boolean
}

/**
 * PDF rekap akumulasi nilai (A4 landscape): kop, ringkasan, tabel nilai per
 * paket + nilai akhir + status. Header tabel diulang di tiap halaman.
 */
export function buildAccumulationPdf({ courseTitle, pakets, rows, passing, metodeLabel, printedAt }: {
  courseTitle: string
  pakets: { id: number; title: string }[]
  rows: AccumulationPdfRow[]
  passing: number
  metodeLabel: string
  printedAt: string
}): jsPDF {
  const lulus = rows.filter(r => r.lulus).length
  const pdf = new jsPDF('l', 'mm', 'a4')
  const pageW = pdf.internal.pageSize.getWidth()
  const pageH = pdf.internal.pageSize.getHeight()
  const m = 10
  const usableW = pageW - m * 2

  // Lebar kolom: No | Kandidat | paket... | Dikerjakan | Nilai Akhir | Status
  const wNo = 9, wNama = 58, wDone = 20, wAvg = 20, wStatus = 26
  const wPaket = Math.max(12, (usableW - wNo - wNama - wDone - wAvg - wStatus) / Math.max(1, pakets.length))
  const cols = [
    { label: 'No', w: wNo, align: 'center' as const },
    { label: 'Kandidat', w: wNama, align: 'left' as const },
    ...pakets.map(p => ({ label: p.title, w: wPaket, align: 'center' as const })),
    { label: 'Dikerjakan', w: wDone, align: 'center' as const },
    { label: 'Nilai Akhir', w: wAvg, align: 'center' as const },
    { label: 'Status', w: wStatus, align: 'center' as const },
  ]
  const tableW = cols.reduce((a, c) => a + c.w, 0)
  const lineH = 3.6
  const pad = 1.6

  // ---- Kop & ringkasan (halaman pertama) ----
  let y = m + 2
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(14); pdf.setTextColor(32, 33, 36)
  pdf.text('Rekap Akumulasi Nilai', m, y + 4)
  y += 10
  pdf.setFontSize(10)
  pdf.text(pdf.splitTextToSize(courseTitle, usableW), m, y)
  y += 6
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(95, 99, 104)
  pdf.text(`Nilai lulus: ${passing}   •   Metode: ${metodeLabel}   •   Dicetak: ${printedAt}`, m, y)
  y += 5
  pdf.text(`Jumlah kandidat: ${rows.length}   •   Lulus: ${lulus}   •   Tidak lulus: ${rows.length - lulus}`, m, y)
  y += 5

  const drawHeader = () => {
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7.5)
    const wrapped = cols.map(c => pdf.splitTextToSize(c.label, c.w - pad * 2) as string[])
    const h = Math.max(...wrapped.map(l => l.length)) * lineH + pad * 2
    pdf.setFillColor(14, 97, 135); pdf.setDrawColor(14, 97, 135)
    pdf.rect(m, y, tableW, h, 'F')
    pdf.setTextColor(255, 255, 255)
    let x = m
    cols.forEach((c, i) => {
      const tx = c.align === 'center' ? x + c.w / 2 : x + pad
      pdf.text(wrapped[i], tx, y + pad + 2.6, { align: c.align === 'center' ? 'center' : 'left' })
      x += c.w
    })
    y += h
  }

  drawHeader()

  rows.forEach((r, i) => {
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5)
    const nameLines = pdf.splitTextToSize(r.nama, wNama - pad * 2) as string[]
    const sub = [r.batch, r.cabang].filter(Boolean).join(' · ')
    const subLines = sub ? (pdf.splitTextToSize(sub, wNama - pad * 2) as string[]) : []
    const h = Math.max(1, nameLines.length + subLines.length) * lineH + pad * 2

    if (y + h > pageH - m - 6) {
      pdf.addPage()
      y = m
      drawHeader()
    }

    if (i % 2 === 1) {
      pdf.setFillColor(248, 249, 250)
      pdf.rect(m, y, tableW, h, 'F')
    }
    pdf.setDrawColor(232, 234, 237)
    pdf.line(m, y + h, m + tableW, y + h)

    const midY = y + h / 2 + 1.2
    let x = m
    const cell = (text: string, c: { w: number; align: 'left' | 'center' }, color: [number, number, number] = [32, 33, 36], bold = false) => {
      pdf.setFont('helvetica', bold ? 'bold' : 'normal')
      pdf.setTextColor(...color)
      pdf.text(text, c.align === 'center' ? x + c.w / 2 : x + pad, midY, { align: c.align === 'center' ? 'center' : 'left' })
    }

    cell(String(i + 1), cols[0], [95, 99, 104]); x += cols[0].w

    // Kandidat: nama tebal + batch/cabang abu-abu
    pdf.setFont('helvetica', 'bold'); pdf.setTextColor(32, 33, 36)
    pdf.text(nameLines, x + pad, y + pad + 2.6)
    if (subLines.length) {
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(6.5); pdf.setTextColor(128, 134, 139)
      pdf.text(subLines, x + pad, y + pad + 2.6 + nameLines.length * lineH)
      pdf.setFontSize(7.5)
    }
    x += cols[1].w

    pakets.forEach((p, pi) => {
      const v = r.scores[p.id]
      const c = cols[2 + pi]
      if (v === null) cell('-', c, [189, 193, 198])
      else cell(String(v), c, v >= (passing) ? [32, 33, 36] : [197, 34, 31], true)
      x += c.w
    })

    const cDone = cols[cols.length - 3], cAvg = cols[cols.length - 2], cStatus = cols[cols.length - 1]
    cell(`${r.done}/${r.total}`, cDone, [95, 99, 104]); x += cDone.w
    cell(String(r.average), cAvg, [32, 33, 36], true); x += cAvg.w
    cell(r.lulus ? 'LULUS' : 'TIDAK LULUS', cStatus, r.lulus ? [19, 115, 51] : [197, 34, 31], true)

    y += h
  })

  // Nomor halaman
  const total = pdf.getNumberOfPages()
  for (let pg = 1; pg <= total; pg++) {
    pdf.setPage(pg)
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7); pdf.setTextColor(128, 134, 139)
    pdf.text(`${courseTitle} — Halaman ${pg} dari ${total}`, pageW - m, pageH - 5, { align: 'right' })
  }

  return pdf
}
