import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'

export const KEHADIRAN_TABS = [
  { label: 'Data Kehadiran', href: '/data-kehadiran' },
  { label: 'Data Kehadiran Khusus', href: '/data-kehadiran-khusus' },
  { label: 'Rekap Absensi', href: '/rekap-absensi' },
  { label: 'Rekap Jadwal Shift', href: '/rekap-jadwal-shift' },
  { label: 'Rekap Kehadiran Sensei', href: '/rekap-kehadiran-sensei' },
  { label: 'Data Kehadiran Sensei', href: '/data-kehadiran-sensei' },
]

export const KEHADIRAN_PATHS = KEHADIRAN_TABS.map((t) => t.href)

export default function KehadiranTabs() {
  const { pathname } = useLocation()

  return (
    <div className="border-b border-[#dadce0] bg-white px-3 sm:px-6">
      <nav aria-label="Menu kehadiran" className="-mb-px flex gap-1 overflow-x-auto">
        {KEHADIRAN_TABS.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(tab.href + '/')
          return (
            <Link
              key={tab.href}
              to={tab.href}
              className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm transition-colors ${
                active
                  ? 'border-[#0E6187] font-semibold text-[#0E6187]'
                  : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

export function WithKehadiranTabs({ children }: { children: ReactNode }) {
  return (
    <>
      <KehadiranTabs />
      {children}
    </>
  )
}
