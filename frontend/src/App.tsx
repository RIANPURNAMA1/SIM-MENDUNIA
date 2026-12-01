import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { LandingStatusProvider, useLandingStatus } from './contexts/LandingStatusContext'
import DashboardLayout from './layouts/DashboardLayout'
import AffiliateLayout from './layouts/AffiliateLayout'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import DashboardHome from './pages/Dashboard/DashboardHome'
import DashboardAbsensi from './pages/Absensi/DashboardAbsensi'
import DashboardAkademik from './pages/Akademik/DashboardAkademik'
import DashboardKandidat from './pages/Dashboard/DashboardKandidat'
import Karyawan from './pages/Karyawan/Karyawan'
import Divisi from './pages/Karyawan/Divisi'
import Cabang from './pages/Karyawan/Cabang'
import Shift from './pages/Karyawan/Shift'
import JadwalShift from './pages/Karyawan/JadwalShift'
import DaftarUser from './pages/Karyawan/DaftarUser'
import { WithKehadiranTabs } from './components/KehadiranTabs'
import DataKehadiran from './pages/Absensi/DataKehadiran'
import DataKehadiranKhusus from './pages/Absensi/DataKehadiranKhusus'
import IzinCuti from './pages/Karyawan/IzinCuti'
import ApprovalLembur from './pages/Karyawan/ApprovalLembur'
import HariLibur from './pages/Karyawan/HariLibur'
import RekapAbsensi from './pages/Absensi/RekapAbsensi'
import RekapJadwalShift from './pages/Karyawan/RekapJadwalShift'
import MonitoringLokasi from './pages/Karyawan/MonitoringLokasi'
import DataAgenda from './pages/Akademik/DataAgenda'
import Guru from './pages/Sensei/Guru'
import RekapKehadiranSensei from './pages/Absensi/RekapKehadiranSensei'
import DataKehadiranSensei from './pages/Absensi/DataKehadiranSensei'
import KelasSensei from './pages/Sensei/KelasSensei'
import JadwalLevel from './pages/Sensei/JadwalLevel'
import Siswa from './pages/Siswa/Siswa'
import Batches from './pages/Siswa/Batches'
import AbsensiSiswa from './pages/Absensi/AbsensiSiswa'
import AbsensiKaryawan from './pages/Absensi/AbsensiKaryawan'
import AbsensiGuruShift from './pages/Absensi/AbsensiGuruShift'
import AbsensiGuruCabang from './pages/Absensi/AbsensiGuruCabang'
import RekapSiswa from './pages/Siswa/RekapSiswa'
import Penilaian from './pages/Siswa/Penilaian'
import EvaluasiInstruktur from './pages/Siswa/EvaluasiInstruktur'
import AiChat from './pages/AiChat'
import LogLogin from './pages/LogLogin'
import Pengaturan from './pages/Pengaturan/Pengaturan'
import PengaturanWa from './pages/Pengaturan/PengaturanWa'
import WaGateway from './pages/Pengaturan/WaGateway'
import CompanyProfile from './pages/Pengaturan/CompanyProfile'
import PengaturanPembayaran from './pages/Pengaturan/PengaturanPembayaran'
import DataKandidat from './pages/Pendaftaran/DataKandidat'
import AdminJobMatchingKandidat from './pages/Pendaftaran/AdminJobMatchingKandidat'
import Pendaftar from './pages/Pendaftaran/Pendaftar'
import InvoicePendaftar from './pages/Pendaftaran/InvoicePendaftar'
import PendaftarDetail from './pages/Pendaftaran/PendaftarDetail'
import DataMatchingJob from './pages/Akademik/DataMatchingJob'
import KandidatMJ from './pages/Akademik/KandidatMJ'
import ProfilSiswa from './pages/Siswa/ProfilSiswa'
import Tagihan from './pages/Siswa/Tagihan'
import RekapBatch from './pages/Siswa/RekapBatch'
import Pembayaran from './pages/Siswa/Pembayaran'
import KontrakKandidat from './pages/Pendaftaran/KontrakKandidat'
import KontrakSiswa from './pages/Siswa/KontrakSiswa'
import InvoiceSiswa from './pages/Siswa/InvoiceSiswa'
import PembayaranTagihan from './pages/PembayaranTagihan'
import MatchingJobForm from './pages/Siswa/MatchingJobForm'
import ProgressKandidat from './pages/Siswa/ProgressKandidat'
import MiraigoAccess from './pages/Siswa/MiraigoAccess'
import DataAffiliate from './pages/Affiliate/DataAffiliate'
import ClosingPasukan from './pages/Affiliate/ClosingPasukan'
import DataPencairanKomisi from './pages/Affiliate/DataPencairanKomisi'
import DataProduct from './pages/Affiliate/DataProduct'
import ProductForm from './pages/Affiliate/ProductForm'
import DataCoupon from './pages/Affiliate/DataCoupon'
import DataBiayaKategori from './pages/Affiliate/DataBiayaKategori'
import DataNotifikasi from './pages/Affiliate/DataNotifikasi'
import DataNotifikasiSetting from './pages/Affiliate/DataNotifikasiSetting'
import DataTemplateNotifikasi from './pages/Affiliate/DataTemplateNotifikasi'
import DataKategoriPengeluaran from './pages/Keuangan/DataKategoriPengeluaran'
import DataPengeluaran from './pages/Keuangan/DataPengeluaran'
import DataPengajuanGaji from './pages/Keuangan/DataPengajuanGaji'
import DashboardKeuangan from './pages/Keuangan/DashboardKeuangan'
import DaftarAffiliate from './pages/Pendaftaran/DaftarAffiliate'
import AffiliateDashboard from './pages/Affiliate/AffiliateDashboard'
import AffiliatePrograms from './pages/Affiliate/AffiliatePrograms'
import Profile from './pages/Affiliate/Profile'
import DaftarAffiliateBaru from './pages/Pendaftaran/DaftarAffiliateBaru'
import DaftarProgram from './pages/Pendaftaran/DaftarProgram'
import Bayar from './pages/Bayar/Bayar'
import CheckoutBerhasil from './pages/Pendaftaran/CheckoutBerhasil'
import VerifikasiSertifikat from './pages/VerifikasiSertifikat'
import KonfirmasiPembayaran from './pages/Pendaftaran/KonfirmasiPembayaran'
import Verifikasi from './pages/Verifikasi'
import SyaratKetentuan from './pages/SyaratKetentuan'
import KebijakanPrivasi from './pages/KebijakanPrivasi'
import CompanyLanding from './pages/CompanyLanding'
import AboutPage from './pages/landing/AboutPage'
import ProgramPage from './pages/landing/ProgramPage'
import TestimoniPage from './pages/landing/TestimoniPage'
import FaqPage from './pages/landing/FaqPage'
import ContactPage from './pages/landing/ContactPage'
import ProgramDetailPage from './pages/landing/ProgramDetailPage'
import Blog from './pages/Blog'
import BlogDetail from './pages/BlogDetail'
import KaryawanDashboard from './pages/Karyawan/KaryawanDashboard'
import RiwayatAbsensiKaryawan from './pages/Karyawan/RiwayatAbsensiKaryawan'
import PengajuanIzin from './pages/Karyawan/PengajuanIzin'
import LemburKaryawan from './pages/Karyawan/LemburKaryawan'
import JadwalKaryawan from './pages/Karyawan/JadwalKaryawan'
import ProfilKaryawan from './pages/Karyawan/ProfilKaryawan'
import SiswaDashboard from './pages/SiswaDashboard'
import SiswaLayout from './layouts/SiswaLayout'
import PembayaranSiswa from './pages/Siswa/PembayaranSiswa'
import AbsensiSaya from './pages/Absensi/AbsensiSaya'
import LMS from './pages/Akademik/LMS'
import QuizKandidat from './pages/Akademik/QuizKandidat'
import QuizPlay from './pages/Akademik/QuizPlay'
import QuizBasicPlay from './pages/Akademik/QuizBasicPlay'
import QuizPembahasan from './pages/Akademik/QuizPembahasan'
import AdminLessonDetail from './pages/Akademik/AdminLessonDetail'
import Raport from './pages/Akademik/Raport'
import SiswaNilai from './pages/Siswa/SiswaNilai'
import DataCourse from './pages/Akademik/DataCourse'
import QuizReferensi from './pages/Akademik/QuizReferensi'
import DataLesson from './pages/Akademik/DataLesson'
import DataBlog from './pages/Akademik/DataBlog'
import PertemuanAdmin from './pages/Akademik/PertemuanAdmin'
import DashboardManagement from './pages/Dashboard/DashboardManagement'
import GuruDashboard from './pages/Guru/GuruDashboard'
import GuruDataSiswa from './pages/Guru/GuruDataSiswa'
import GuruLMS from './pages/Guru/GuruLMS'
import GuruLMSAssignment from './pages/Guru/GuruLMSAssignment'
import GuruLessonDetail from './pages/Guru/GuruLessonDetail'
import GuruPaketSoal from './pages/Guru/GuruPaketSoal'
import GuruPengajuanGaji from './pages/Guru/GuruPengajuanGaji'
import IzinSensei from './pages/Guru/IzinSensei'
import GuruProfil from './pages/Guru/GuruProfil'
import GuruPertemuan from './pages/Guru/GuruPertemuan'
import GuruPertemuanDetail from './pages/Guru/GuruPertemuanDetail'
import GuruQuizMonitor from './pages/Guru/GuruQuizMonitor'
import CourseQuizMonitor from './pages/Akademik/CourseQuizMonitor'
import CourseMonitorDashboard from './pages/Akademik/CourseMonitorDashboard'

import GuruLayout from './layouts/GuruLayout'
import AdminCabangLayout from './layouts/AdminCabangLayout'
import ManagerCabangLayout from './layouts/ManagerCabangLayout'
import AdminCabangDashboard from './pages/AdminCabang/AdminCabangDashboard'
import ManagerCabangDashboard from './pages/ManagerCabang/ManagerCabangDashboard'
import ManagerCabangKeuangan from './pages/ManagerCabang/ManagerCabangKeuangan'
import AdminPusatDashboard from './pages/AdminPusat/AdminPusatDashboard'
import AdminMutasiDashboard from './pages/AdminMutasi/AdminMutasiDashboard'
import AdminCabangTagihan from './pages/AdminCabang/AdminCabangTagihan'
import AdminCabangDataKandidat from './pages/AdminCabang/AdminCabangDataKandidat'
import AdminCabangPendaftaran from './pages/AdminCabang/AdminCabangPendaftaran'
import AdminCabangPengeluaran from './pages/AdminCabang/AdminCabangPengeluaran'
import AdminCabangKategoriPengeluaran from './pages/AdminCabang/AdminCabangKategoriPengeluaran'
import PertemuanCabang from './pages/AdminCabang/PertemuanCabang'
import AdminQuizPaketSoal from './pages/AdminCabang/AdminQuizPaketSoal'
const HR_ALLOWED_PATHS = [
  '/',
  '/karyawan',
  '/divisi',
  '/cabang',
  '/shift',
  '/jadwal-shift',
  '/daftar-user',
  '/pengaturan',
  '/pengaturan-perusahaan',
  '/data-kehadiran',
  '/data-kehadiran-khusus',
  '/rekap-absensi',
  '/rekap-jadwal-shift',
  '/rekap-kehadiran-sensei',
  '/data-kehadiran-sensei',
  '/hari-libur',
  '/izin-cuti',
  '/approval-lembur',
  '/monitoring-lokasi',
]

function isHrAllowedPath(pathname: string): boolean {
  return HR_ALLOWED_PATHS.some(
    (p) => pathname === p || (p !== '/' && pathname.startsWith(p + '/')),
  )
}

function ProtectedRoute({ children, roleAllowed, roleBlocked }: { children: React.ReactNode; roleAllowed?: string; roleBlocked?: string[] }) {
  const { user, isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="relative w-14 h-14 flex items-center justify-center mx-auto mb-4">
            <div className="absolute inset-0 rounded-full border-2 border-[#0E6187]/10 border-t-[#0E6187] animate-spin" />
            <img src="/logo-sm.png" alt="Mendunia" className="w-7 h-7" />
          </div>
          <p className="text-sm text-slate-500 font-medium">Memuat...</p>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  if (user?.role === 'HR' && !isHrAllowedPath(location.pathname)) {
    return <Navigate to="/" replace />
  }

  if (roleAllowed && user?.role !== roleAllowed) {
    const map: Record<string, string> = {
      AFFILIATE: '/affiliate-dashboard',
      KANDIDAT: '/siswa-dashboard',
      KARYAWAN: '/dashboard-karyawan',
      GURU: '/guru-dashboard',
      ADMIN_CABANG: '/admin-cabang',
      MANAGER_CABANG: '/manager-cabang',
      ACCOUNTING: '/dashboard-keuangan',
      
      ADMIN_MUTASI: '/admin-mutasi',
      ADMIN_PUSAT: '/admin-pusat',
      
    }
    return <Navigate to={map[user?.role || ''] || '/login'} replace />
  }

  if (roleBlocked && user?.role && roleBlocked.includes(user.role)) {
    const map: Record<string, string> = {
      AFFILIATE: '/affiliate-dashboard',
      KANDIDAT: '/siswa-dashboard',
      KARYAWAN: '/dashboard-karyawan',
      GURU: '/guru-dashboard',
      ADMIN_CABANG: '/admin-cabang',
      MANAGER_CABANG: '/manager-cabang',
      ACCOUNTING: '/dashboard-keuangan',
      ADMIN_MUTASI: '/admin-mutasi',
      ADMIN_PUSAT: '/admin-pusat',
    }
    return <Navigate to={map[user.role] || '/login'} replace />
  }

  if (!roleAllowed && !roleBlocked && (user?.role === 'AFFILIATE' || user?.role === 'KANDIDAT')) {
    const map: Record<string, string> = {
      AFFILIATE: '/affiliate-dashboard',
      KANDIDAT: '/siswa-dashboard',
      ACCOUNTING: '/dashboard-keuangan',
    }
    return <Navigate to={map[user?.role || ''] || '/login'} replace />
  }

  return <>{children}</>
}

function LandingGuard({ children }: { children: React.ReactNode }) {
  const { landingEnabled } = useLandingStatus()
  const { isAuthenticated } = useAuth()

  if (!landingEnabled) {
    return <Navigate to={isAuthenticated ? '/' : '/login'} replace />
  }
  return <>{children}</>
}

function AppRoutes() {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="relative w-14 h-14 flex items-center justify-center mx-auto mb-4">
            <div className="absolute inset-0 rounded-full border-2 border-[#0E6187]/10 border-t-[#0E6187] animate-spin" />
            <img src="/logo-sm.png" alt="Mendunia" className="w-7 h-7" />
          </div>
          <p className="text-sm text-slate-500 font-medium">Memuat...</p>
        </div>
      </div>
    )
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/" replace /> : <Login />}
      />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/kebijakan-privasi" element={<KebijakanPrivasi />} />
      <Route path="/daftar/:kode" element={<DaftarAffiliate />} />
      <Route path="/daftar-affiliate" element={<DaftarAffiliateBaru />} />
      <Route path="/daftar-program" element={<DaftarProgram />} />
      <Route path="/daftar-program/:slug" element={<DaftarProgram />} />
      <Route path="/bayar/:id" element={<Bayar />} />
      <Route path="/checkout-berhasil/:token" element={<CheckoutBerhasil />} />
      <Route path="/konfirmasi-pembayaran" element={<KonfirmasiPembayaran />} />
      <Route path="/konfirmasi-pembayaran/:id" element={<KonfirmasiPembayaran />} />
      <Route path="/syarat-ketentuan" element={<SyaratKetentuan />} />
      <Route path="/verifikasi" element={<Verifikasi />} />
      <Route path="/verifikasi/*" element={<Verifikasi />} />
      <Route path="/verifikasi-sertifikat/:kode" element={<VerifikasiSertifikat />} />
      <Route path="/blog" element={<Blog />} />
      <Route path="/blog/:slug" element={<BlogDetail />} />
      <Route path="/tentang" element={<AboutPage />} />

      <Route
        path="/affiliate-dashboard"
        element={
          <ProtectedRoute roleAllowed="AFFILIATE">
            <AffiliateLayout>
              <AffiliateDashboard />
            </AffiliateLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/affiliate-profile"
        element={
          <ProtectedRoute roleAllowed="AFFILIATE">
            <AffiliateLayout>
              <Profile />
            </AffiliateLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/affiliate-programs"
        element={
          <ProtectedRoute roleAllowed="AFFILIATE">
            <AffiliateLayout>
              <AffiliatePrograms />
            </AffiliateLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/siswa-dashboard"
        element={
          <ProtectedRoute roleAllowed="KANDIDAT">
            <SiswaLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<SiswaDashboard />} />
        <Route path="data-diri" element={<MatchingJobForm />} />
        <Route path="absensi" element={<AbsensiSaya />} />
        <Route path="pembayaran" element={<PembayaranSiswa />} />
        <Route path="pembayaran/invoice/:id" element={<InvoiceSiswa />} />
        <Route path="lms" element={<LMS />} />
        <Route path="lms/:courseId" element={<LMS />} />
        <Route path="lms/:courseId/materi/:lessonId" element={<LMS />} />
        <Route path="lms/:courseId/materi/:lessonId/pembahasan/:paketId" element={<QuizPembahasan source="siswa" />} />
        <Route path="lms/:courseId/quiz" element={<LMS />} />
        <Route path="quiz" element={<Navigate to="/siswa-dashboard/lms" replace />} />
        <Route path="quiz/:paketId" element={<QuizKandidat />} />
        <Route path="quiz/:paketId/materi/:lessonId" element={<QuizKandidat />} />
        <Route path="quiz/:paketId/play/:attemptId" element={<QuizPlay />} />
        <Route path="quiz/:paketId/play-basic/:attemptId" element={<QuizBasicPlay />} />
        <Route path="nilai" element={<SiswaNilai />} />
        <Route path="matching-job" element={<ProgressKandidat />} />
        <Route path="kontrak" element={<KontrakSiswa />} />
        <Route path="miraigo" element={<MiraigoAccess />} />
        <Route path="profil" element={<ProfilSiswa />} />
      </Route>

      <Route
        path="/guru-dashboard"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruDashboard />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-data-siswa"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruDataSiswa />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-profil"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruProfil />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-lms"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruLMS />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-lms/assignments/:courseId"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruLMSAssignment />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-lms/lesson/:lessonId"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruLessonDetail />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-lms/lesson/:lessonId/pembahasan/:paketId"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <QuizPembahasan source="guru" />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-pertemuan"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruPertemuan />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-pertemuan/:kelasId"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruPertemuanDetail />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-paket-soal"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruPaketSoal />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-pengajuan-gaji"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruPengajuanGaji />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/izin-sensei"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <IzinSensei />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/guru-paket-soal/monitor/:paketId"
        element={
          <ProtectedRoute roleAllowed="GURU">
            <GuruLayout>
              <GuruQuizMonitor />
            </GuruLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/dashboard-karyawan"
        element={
          <ProtectedRoute roleBlocked={['MANAGER', 'MANAGER_CABANG', 'HR', 'ADMIN', 'GURU', 'ACCOUNTING']}>
            <KaryawanDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin-cabang"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <AdminCabangDashboard />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-pusat"
        element={
          <ProtectedRoute roleAllowed="ADMIN_PUSAT">
            <DashboardLayout>
              <AdminPusatDashboard />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/tagihan"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <AdminCabangTagihan />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/kandidat"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <AdminCabangDataKandidat />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/kandidat/job-matching/:id"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <AdminJobMatchingKandidat variant="cabang" />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/pendaftar"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <AdminCabangPendaftaran />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/rekap-per-batch"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <RekapBatch />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/batches"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <Batches />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/pengeluaran"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <AdminCabangPengeluaran />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/siswa"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <Siswa />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/kategori-pengeluaran"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <AdminCabangKategoriPengeluaran />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />

      {/* Admin Cabang - Akademik */}
      <Route
        path="/admin-cabang/guru"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <Guru />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/jadwal-level"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <JadwalLevel />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/pertemuan"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <PertemuanCabang />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/pertemuan/:kelasId"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <GuruPertemuanDetail readOnly backPath="/admin-cabang/pertemuan" />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/rekap-siswa"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <RekapSiswa />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/penilaian"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <Penilaian />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/raport"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <Raport />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/evaluasi-instruktur"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <EvaluasiInstruktur />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <DataCourse />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/quiz-referensi"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <QuizReferensi />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/bank-paket-soal"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <DataCourse />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/bank-materi"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <DataCourse />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/course/:courseId"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <DataCourse />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/course/:courseId/soal/:paketId"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <DataCourse />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/course/:courseId/materi/:paketId"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <DataCourse />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/course/:courseId/hasil/:paketId"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <DataCourse />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/course/:courseId/pertemuan/:lessonId"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <AdminLessonDetail />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/course/:courseId/pertemuan/:lessonId/pembahasan/:paketId"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <QuizPembahasan source="admin" />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/course/:courseId/monitor"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <CourseMonitorDashboard />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/course/:courseId/monitor/live"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <CourseQuizMonitor />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/course/:courseId/monitor/live/:lessonId"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <CourseQuizMonitor />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/paket/:paketId/soal"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <DataCourse />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/paket/:paketId/materi"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <DataCourse />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/lms/paket/:paketId/hasil"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <DataCourse />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/quiz"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <AdminQuizPaketSoal />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-cabang/pendaftar/:id/invoice"
        element={
          <ProtectedRoute roleAllowed="ADMIN_CABANG">
            <AdminCabangLayout>
              <InvoicePendaftar variant="cabang" />
            </AdminCabangLayout>
          </ProtectedRoute>
        }
      />

      {/* ===== Manager Cabang ===== */}
      <Route
        path="/manager-cabang"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <ManagerCabangDashboard />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager-cabang/kandidat"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <DataKandidat variant="cabang" basePath="/manager-cabang" />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager-cabang/kandidat/job-matching/:id"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <AdminJobMatchingKandidat variant="cabang" basePath="/manager-cabang/kandidat" />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager-cabang/evaluasi-instruktur"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <EvaluasiInstruktur />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager-cabang/kelas-sensei"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <KelasSensei />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager-cabang/guru"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <Guru />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager-cabang/kehadiran-sensei"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <DataKehadiranSensei />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager-cabang/rekap-kehadiran-sensei"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <RekapKehadiranSensei />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager-cabang/kehadiran-kandidat"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <AbsensiSiswa />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager-cabang/keuangan"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <ManagerCabangKeuangan />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager-cabang/pendaftar/:id/invoice"
        element={
          <ProtectedRoute roleAllowed="MANAGER_CABANG">
            <ManagerCabangLayout>
              <InvoicePendaftar variant="cabang" basePath="/manager-cabang" />
            </ManagerCabangLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/riwayat-absensi-karyawan"
        element={
          <ProtectedRoute roleBlocked={['MANAGER', 'MANAGER_CABANG', 'HR', 'ADMIN', 'GURU', 'ACCOUNTING']}>
            <RiwayatAbsensiKaryawan />
          </ProtectedRoute>
        }
      />

      <Route
        path="/pengajuan-izin"
        element={
          <ProtectedRoute roleBlocked={['MANAGER', 'MANAGER_CABANG', 'HR', 'ADMIN', 'GURU', 'ACCOUNTING']}>
            <PengajuanIzin />
          </ProtectedRoute>
        }
      />

      <Route
        path="/lembur-karyawan"
        element={
          <ProtectedRoute roleBlocked={['MANAGER', 'MANAGER_CABANG', 'HR', 'ADMIN', 'GURU', 'ACCOUNTING']}>
            <LemburKaryawan />
          </ProtectedRoute>
        }
      />

      <Route
        path="/jadwal-karyawan"
        element={
          <ProtectedRoute roleBlocked={['MANAGER', 'MANAGER_CABANG', 'HR', 'ADMIN', 'GURU', 'ACCOUNTING']}>
            <JadwalKaryawan />
          </ProtectedRoute>
        }
      />

      <Route
        path="/profil-karyawan"
        element={
          <ProtectedRoute roleBlocked={['MANAGER', 'MANAGER_CABANG', 'HR', 'ADMIN', 'GURU', 'ACCOUNTING']}>
            <ProfilKaryawan />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin-mutasi"
        element={
          <ProtectedRoute roleAllowed="ADMIN_MUTASI">
            <DashboardLayout>
              <AdminMutasiDashboard />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin-mutasi/komisi"
        element={
          <ProtectedRoute roleAllowed="ADMIN_MUTASI">
            <DashboardLayout>
              <DataPencairanKomisi />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard-keuangan"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DashboardKeuangan />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/kategori-pengeluaran"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DataKategoriPengeluaran />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/pengeluaran"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DataPengeluaran />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/pengajuan-gaji"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DataPengajuanGaji />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/tagihan"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <Tagihan />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/rekap-per-batch"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <RekapBatch />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/kontrak-kandidat"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <KontrakKandidat />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/pembayaran"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <Pembayaran />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/pembayaran-tagihan"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <PembayaranTagihan />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/data-kandidat"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DataKandidat />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/pendaftar"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <Pendaftar />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/pendaftar/:id/invoice"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <InvoicePendaftar />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/pendaftar/:id"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <PendaftarDetail />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/data-affiliate"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DataAffiliate />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/data-product"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DataProduct />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/data-product/tambah"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <ProductForm />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/data-product/edit/:id"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <ProductForm />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/data-coupon"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DataCoupon />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/data-biaya-kategori"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DataBiayaKategori />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifikasi-wa"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DataNotifikasi />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifikasi-wa-setting"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <DataNotifikasiSetting />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/pengaturan-pembayaran"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <PengaturanPembayaran />
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/rekap-absensi"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <WithKehadiranTabs><RekapAbsensi /></WithKehadiranTabs>
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
      <Route
        path="/rekap-kehadiran-sensei"
        element={
          <ProtectedRoute>
            <DashboardLayout>
              <WithKehadiranTabs><RekapKehadiranSensei /></WithKehadiranTabs>
            </DashboardLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/"
        element={
          isAuthenticated ? (
            <ProtectedRoute roleBlocked={['KARYAWAN', 'GURU', 'KANDIDAT', 'AFFILIATE', 'ADMIN_CABANG', 'MANAGER_CABANG', 'ACCOUNTING', 'ADMIN_MUTASI', 'ADMIN_PUSAT']}>
              <DashboardLayout>
                <DashboardHome />
              </DashboardLayout>
            </ProtectedRoute>
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route
        path="/landing"
        element={
          <LandingGuard>
            <CompanyLanding />
          </LandingGuard>
        }
      />
      <Route path="/program" element={<LandingGuard><ProgramPage /></LandingGuard>} />
      <Route path="/testimoni" element={<LandingGuard><TestimoniPage /></LandingGuard>} />
      <Route path="/faq" element={<LandingGuard><FaqPage /></LandingGuard>} />
      <Route path="/kontak" element={<LandingGuard><ContactPage /></LandingGuard>} />
      <Route path="/program/:slug" element={<LandingGuard><ProgramDetailPage /></LandingGuard>} />

      <Route
        path="/*"
        element={
          <ProtectedRoute roleBlocked={['KARYAWAN', 'GURU', 'KANDIDAT', 'AFFILIATE', 'ADMIN_CABANG', 'MANAGER_CABANG', 'ACCOUNTING', 'ADMIN_MUTASI']}>
            <DashboardLayout>
              <Routes>
                <Route path="/dashboard-absensi" element={<DashboardAbsensi />} />
                <Route path="/" element={<DashboardHome />} />
                <Route path="/dashboard-akademik" element={<DashboardAkademik />} />
                <Route path="/dashboard-kandidat" element={<DashboardKandidat />} />
                <Route path="/dashboard-management" element={<DashboardManagement />} />
                <Route path="/karyawan" element={<Karyawan />} />
                <Route path="/divisi" element={<Divisi />} />
                <Route path="/cabang" element={<Cabang />} />
                <Route path="/shift" element={<Shift />} />
                <Route path="/jadwal-shift" element={<JadwalShift />} />
                <Route path="/daftar-user" element={<DaftarUser />} />
                <Route path="/data-kehadiran" element={<WithKehadiranTabs><DataKehadiran /></WithKehadiranTabs>} />
                <Route path="/data-kehadiran-khusus" element={<WithKehadiranTabs><DataKehadiranKhusus /></WithKehadiranTabs>} />
                <Route path="/izin-cuti" element={<IzinCuti />} />
                <Route path="/approval-lembur" element={<ApprovalLembur />} />
                <Route path="/hari-libur" element={<HariLibur />} />
                <Route path="/rekap-absensi" element={<WithKehadiranTabs><RekapAbsensi /></WithKehadiranTabs>} />
                <Route path="/rekap-jadwal-shift" element={<WithKehadiranTabs><RekapJadwalShift /></WithKehadiranTabs>} />
                <Route path="/monitoring-lokasi" element={<MonitoringLokasi />} />
                <Route path="/data-agenda" element={<DataAgenda />} />
                <Route path="/guru" element={<Guru />} />
                <Route path="/rekap-kehadiran-sensei" element={<WithKehadiranTabs><RekapKehadiranSensei /></WithKehadiranTabs>} />
                <Route path="/data-kehadiran-sensei" element={<WithKehadiranTabs><DataKehadiranSensei /></WithKehadiranTabs>} />
                <Route path="/kelas-sensei" element={<KelasSensei />} />
                <Route path="/jadwal-level" element={<JadwalLevel />} />
                <Route path="/siswa" element={<Siswa />} />
                <Route path="/batches" element={<Batches />} />
                <Route path="/absensi" element={<AbsensiKaryawan />} />
                <Route path="/absensi-siswa" element={<AbsensiSiswa />} />
                <Route path="/absensi-guru-shift" element={<AbsensiGuruShift />} />
                <Route path="/absensi-guru-cabang" element={<AbsensiGuruCabang />} />
                <Route path="/rekap-siswa" element={<RekapSiswa />} />
                <Route path="/penilaian" element={<Penilaian />} />
                <Route path="/evaluasi-instruktur" element={<EvaluasiInstruktur />} />
                <Route path="/raport" element={<Raport />} />
                <Route path="/lms" element={<DataCourse />} />
                <Route path="/lms/quiz-referensi" element={<QuizReferensi />} />
                <Route path="/lms/bank-paket-soal" element={<DataCourse />} />
                <Route path="/lms/rekap-nilai" element={<DataCourse />} />
                <Route path="/lms/bank-materi" element={<DataCourse />} />
                <Route path="/lms/course/:courseId" element={<DataCourse />} />
                <Route path="/lms/course/:courseId/soal/:paketId" element={<DataCourse />} />
                <Route path="/lms/course/:courseId/materi/:paketId" element={<DataCourse />} />
                <Route path="/lms/course/:courseId/hasil/:paketId" element={<DataCourse />} />
                <Route path="/lms/course/:courseId/monitor" element={<CourseMonitorDashboard />} />
                <Route path="/lms/course/:courseId/monitor/live" element={<CourseQuizMonitor />} />
                <Route path="/lms/course/:courseId/monitor/live/:lessonId" element={<CourseQuizMonitor />} />
                <Route path="/lms/course/:courseId/pertemuan/:lessonId" element={<AdminLessonDetail />} />
                <Route path="/lms/course/:courseId/pertemuan/:lessonId/pembahasan/:paketId" element={<QuizPembahasan source="admin" />} />
                <Route path="/lms/paket/:paketId/soal" element={<DataCourse />} />
                <Route path="/lms/paket/:paketId/materi" element={<DataCourse />} />
                <Route path="/lms/paket/:paketId/hasil" element={<DataCourse />} />
                <Route path="/paket-soal" element={<AdminQuizPaketSoal />} />
                <Route path="/lms/:courseId/lessons" element={<DataLesson />} />
                <Route path="/pertemuan" element={<PertemuanAdmin />} />
                <Route path="/pertemuan/:kelasId" element={<GuruPertemuanDetail readOnly backPath="/pertemuan" />} />
                <Route path="/data-blog" element={<DataBlog />} />
                <Route path="/ai-chat" element={<AiChat />} />
                <Route path="/log-login" element={<LogLogin />} />
                <Route path="/pengaturan" element={<Pengaturan />} />
                <Route path="/pengaturan-wa" element={<PengaturanWa />} />
                <Route path="/wa-gateway" element={<WaGateway />} />
                <Route path="/pengaturan-perusahaan" element={<CompanyProfile />} />
                <Route path="/data-kandidat" element={<DataKandidat />} />
                <Route path="/data-kandidat/job-matching/:id" element={<AdminJobMatchingKandidat />} />
                <Route path="/pendaftar" element={<Pendaftar />} />
                <Route path="/pendaftar/:id/invoice" element={<InvoicePendaftar />} />
                <Route path="/data-matching-job" element={<DataMatchingJob />} />
                <Route path="/kandidat-mj" element={<KandidatMJ />} />
                <Route path="/data-affiliate" element={<DataAffiliate />} />
                <Route path="/closing-pasukan" element={<ClosingPasukan />} />
                <Route path="/pencairan-komisi" element={<DataPencairanKomisi />} />
                <Route path="/data-product" element={<DataProduct />} />
                <Route path="/data-product/tambah" element={<ProductForm />} />
                <Route path="/data-product/edit/:id" element={<ProductForm />} />
                <Route path="/data-coupon" element={<DataCoupon />} />
                <Route path="/data-biaya-kategori" element={<DataBiayaKategori />} />
                <Route path="/pembayaran-tagihan" element={<PembayaranTagihan />} />
                <Route path="/notifikasi-wa" element={<DataNotifikasi />} />
                <Route path="/notifikasi-wa-setting" element={<DataNotifikasiSetting />} />
                <Route path="/template-notifikasi" element={<DataTemplateNotifikasi />} />
                <Route path="/pengaturan-pembayaran" element={<PengaturanPembayaran />} />
              </Routes>
            </DashboardLayout>
          </ProtectedRoute>
        }
      />
    </Routes>
  )
}

export default function App(): React.ReactNode {
  return (
    <BrowserRouter>
      <AuthProvider>
        <LandingStatusProvider>
          <AppRoutes />
        </LandingStatusProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
