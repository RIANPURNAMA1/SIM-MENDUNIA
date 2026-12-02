import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BookOpen, Plus, FileText, X, Image as ImageIcon, Download, Trash2,
  ChevronRight, ArrowLeft, Layers, Search, Video, GripVertical, Edit3,
  ChevronUp, ChevronDown, Upload, FolderOpen, ListChecks, Eye, Trophy, Users, History, HelpCircle, Check, Lock, Activity, Volume2, CalendarCheck, PlayCircle,
  ShieldCheck, Calculator,
} from 'lucide-react'
import ReactQuill from 'react-quill-new'
import 'react-quill-new/dist/quill.snow.css'
import { guruLmsApi, lmsAdminApi, guruKelasApi, guruQuizApi, assignmentApi, APP_URL } from '../../services/api'
import { DEFAULT_COURSE_COVER } from '../../utils/courseCover'
import { getYouTubeEmbedUrl } from '../../utils/youtube'
import { cleanQuillHtml } from '../../utils/quillHtml'
import Swal from 'sweetalert2'
import KaryawanBottomNav from '../../components/KaryawanBottomNav'
import CourseAccumulationModal from '../../components/CourseAccumulationModal'
import TesFisikSection from '../../components/TesFisikSection'
import GuruPaketSoal from './GuruPaketSoal'
import GuruMateriBank from './GuruMateriBank'
import LessonMediaFields, { LessonSlideItem } from '../../components/LessonMediaFields'

interface Course {
  id: number
  title: string
  description: string | null
  level: string | null
  batch_id: number | null
  image: string | null
  sort: number
  status: string
  lessons_count: number
  files_count: number
  can_manage?: boolean
  full_access?: boolean
  kelas_sensei_id?: number | null
  tanggal_mulai?: string | null
  tanggal_selesai?: string | null
  tanggal_mulai_formatted?: string | null
  tanggal_selesai_formatted?: string | null
  periode_status?: string | null
  is_berlangsung?: boolean
}

interface KelasOption {
  id: number
  nama_kelas: string
  level: string | null
  batch_id: number | null
  tanggal_mulai: string | null
  tanggal_selesai: string | null
  tanggal_mulai_formatted?: string | null
  tanggal_selesai_formatted?: string | null
  total_pertemuan?: number
  batch_relasi?: { nama_batch: string } | null
}

interface CourseFile {
  id: number
  course_id: number
  file_name: string
  file_path: string
  file_type: string | null
  file_size: number | null
}

interface Lesson {
  id: number
  course_id: number
  title: string
  content: string | null
  video_url: string | null
  file_path: string | null
  file_name: string | null
  file_type: string | null
  file_size: number | null
  paket_id: number | null
  paket?: { id: number; title: string } | null
  link_pakets?: { id: number; title: string }[]
  slides?: { id: number; file_path: string; file_name?: string; url?: string }[]
  sort: number
  status: string
  pertemuan_date?: string | null
  pertemuan_date_label?: string | null
}

interface CoursePaket {
  id: number
  title: string
  status: string
  questions_count: number
  attempts_count: number
  category?: string | null
  course?: { id: number; title: string } | null
}

interface PaketOption {
  id: number
  title: string
}

interface AssignItem {
  id: number
  title: string
  description: string | null
  due_date: string | null
  max_score: number | null
  submissions_count?: number
}

interface Batch {
  id: number
  nama_batch: string
}

interface RankEntry {
  rank: number
  siswa_id: number
  nama: string
  batch: string | null
  cabang: string | null
  level: number | null
  best_score: number
}

interface RankPaket {
  paket_id: number
  title: string
  course: string | null
  level: string | null
  max_score: number | null
  participants: number
  entries: RankEntry[]
}

function rankStylesGuru(rank: number) {
  if (rank === 1) return 'bg-amber-400 text-white'
  if (rank === 2) return 'bg-slate-300 text-slate-700'
  if (rank === 3) return 'bg-orange-300 text-white'
  return 'bg-slate-100 text-slate-500'
}

type TabType = 'lessons' | 'materi' | 'files' | 'tugas' | 'quiz'

export default function GuruLMS() {
  const [courses, setCourses] = useState<Course[]>([])
  const [batches, setBatches] = useState<Batch[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [listFilter, setListFilter] = useState<'berlangsung' | 'all'>('berlangsung')
  const navigate = useNavigate()

  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null)
  const [courseLessons, setCourseLessons] = useState<Lesson[]>([])
  const [courseFiles, setCourseFiles] = useState<CourseFile[]>([])
  const [coursePakets, setCoursePakets] = useState<CoursePaket[]>([])
  const [showAkumulasi, setShowAkumulasi] = useState(false)
  const [activeTab, setActiveTab] = useState<TabType>('lessons')
  const [detailLoading, setDetailLoading] = useState(false)

  const [showCourseModal, setShowCourseModal] = useState(false)
  const [editingCourse, setEditingCourse] = useState<Course | null>(null)
  const [savingCourse, setSavingCourse] = useState(false)
  const [courseForm, setCourseForm] = useState({ title: '', description: '', level: '', batch_id: '', sort: '0', status: 'aktif' })
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [kelasSaya, setKelasSaya] = useState<KelasOption[]>([])
  const [selectedKelasId, setSelectedKelasId] = useState('')
  const [uploading, setUploading] = useState(false)
  const quillRef = useRef<any>(null)
  const [batchLevels, setBatchLevels] = useState<Record<number, string[]>>({})

  const [showLessonModal, setShowLessonModal] = useState(false)
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null)
  const [savingLesson, setSavingLesson] = useState(false)
  const [lessonForm, setLessonForm] = useState({ title: '', content: '', video_url: '', paket_id: '', sort: '0', status: 'aktif' })
  const [quizPakets, setQuizPakets] = useState<PaketOption[]>([])
  const [lessonTasks, setLessonTasks] = useState<AssignItem[]>([])
  const [taskForm, setTaskForm] = useState({ title: '', description: '', dueDate: '', maxScore: '' })
  const [savingTask, setSavingTask] = useState(false)
  const [showPaketManager, setShowPaketManager] = useState(false)
  const [lessonStep, setLessonStep] = useState(1)
  const lessonSteps = [
    { label: 'Materi' },
    { label: 'Quiz' },
    { label: 'Tugas' },
    { label: 'Selesai' },
  ]
  const [lessonPdf, setLessonPdf] = useState<File | null>(null)
  const [lessonPdfName, setLessonPdfName] = useState<string | null>(null)
  const [lessonPdfSize, setLessonPdfSize] = useState<number | null>(null)
  const [removeLessonPdf, setRemoveLessonPdf] = useState(false)
  const [lessonSlides, setLessonSlides] = useState<LessonSlideItem[]>([])
  const lessonQuillRef = useRef<any>(null)
  const [lessonUploading, setLessonUploading] = useState(false)

  const [fileUploading, setFileUploading] = useState(false)

  const [showRankModal, setShowRankModal] = useState(false)
  const [rankData, setRankData] = useState<RankPaket[]>([])
  const [rankLoading, setRankLoading] = useState(false)
  const [syncingKehadiran, setSyncingKehadiran] = useState(false)

  const handleSyncKehadiran = async () => {
    setSyncingKehadiran(true)
    try {
      const res = await guruLmsApi.syncKehadiran()
      const data = res.data
      const unlocked = Number(data?.unlocked || 0)
      const students = Number(data?.students || 0)
      const courses = Number(data?.courses || 0)
      if (unlocked > 0) {
        Swal.fire({
          icon: 'success',
          title: 'Kehadiran Disinkronkan',
          text: `${unlocked} pertemuan dibuka untuk ${students} siswa di ${courses} kelas`,
        })
      } else {
        Swal.fire({ icon: 'info', title: 'Semua Sudah Sinkron', text: data?.message || 'Tidak ada pertemuan baru yang disinkronkan dari kehadiran siswa', timer: 2000, showConfirmButton: false })
      }
    } catch {
      Swal.fire({ icon: 'error', title: 'Gagal', text: 'Gagal sinkronisasi kehadiran ke LMS' })
    } finally {
      setSyncingKehadiran(false)
    }
  }

  const [paketQuestionsMap, setPaketQuestionsMap] = useState<Record<number, any[]>>({})
  const [previewPaketId, setPreviewPaketId] = useState<number | null>(null)
  const [qLoading, setQLoading] = useState(false)

  const openRankModal = async () => {
    setShowRankModal(true)
    setRankLoading(true)
    try {
      const res = await guruLmsApi.leaderboard()
      setRankData(res.data.leaderboard)
    } catch {
      setRankData([])
      Swal.fire({ icon: 'error', title: 'Gagal memuat peringkat' })
    } finally {
      setRankLoading(false)
    }
  }

  const quillModules = {
    toolbar: {
      container: [
        [{ header: [1, 2, 3, false] }],
        ['bold', 'italic', 'underline', 'strike'],
        [{ list: 'ordered' }, { list: 'bullet' }],
        ['link', 'image', 'video', 'file'],
        ['clean'],
      ],
      handlers: {
        image: () => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = 'image/*'
          input.onchange = async () => {
            const file = input.files?.[0]
            if (!file) return
            setUploading(true)
            try {
              const fd = new FormData()
              fd.append('file', file)
              const res = await lmsAdminApi.upload(fd)
              const quill = quillRef.current?.getEditor()
              const range = quill?.getSelection()
              quill?.insertEmbed(range?.index || 0, 'image', res.data.url)
            } catch {
              Swal.fire({ icon: 'error', title: 'Gagal upload gambar' })
            } finally {
              setUploading(false)
            }
          }
          input.click()
        },
        file: () => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt'
          input.onchange = async () => {
            const file = input.files?.[0]
            if (!file) return
            setUploading(true)
            try {
              const fd = new FormData()
              fd.append('file', file)
              const res = await lmsAdminApi.upload(fd)
              const quill = quillRef.current?.getEditor()
              const range = quill?.getSelection(true)
              quill?.insertText(range?.index || 0, ` ${file.name} `, 'link', res.data.url)
              quill?.setSelection((range?.index || 0) + file.name.length + 2)
            } catch {
              Swal.fire({ icon: 'error', title: 'Gagal upload file' })
            } finally {
              setUploading(false)
            }
          }
          input.click()
        },
      },
    },
  }

  const lessonQuillModules = {
    toolbar: {
      container: [
        [{ header: [1, 2, 3, false] }],
        ['bold', 'italic', 'underline', 'strike'],
        [{ list: 'ordered' }, { list: 'bullet' }],
        ['link', 'image', 'video', 'file'],
        ['clean'],
      ],
      handlers: {
        image: () => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = 'image/*'
          input.onchange = async () => {
            const file = input.files?.[0]
            if (!file) return
            setLessonUploading(true)
            try {
              const fd = new FormData()
              fd.append('file', file)
              const res = await lmsAdminApi.upload(fd)
              const quill = lessonQuillRef.current?.getEditor()
              const range = quill?.getSelection()
              quill?.insertEmbed(range?.index || 0, 'image', res.data.url)
            } catch {
              Swal.fire({ icon: 'error', title: 'Gagal upload gambar' })
            } finally {
              setLessonUploading(false)
            }
          }
          input.click()
        },
        file: () => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt'
          input.onchange = async () => {
            const file = input.files?.[0]
            if (!file) return
            setLessonUploading(true)
            try {
              const fd = new FormData()
              fd.append('file', file)
              const res = await lmsAdminApi.upload(fd)
              const quill = lessonQuillRef.current?.getEditor()
              const range = quill?.getSelection(true)
              quill?.insertText(range?.index || 0, ` ${file.name} `, 'link', res.data.url)
              quill?.setSelection((range?.index || 0) + file.name.length + 2)
            } catch {
              Swal.fire({ icon: 'error', title: 'Gagal upload file' })
            } finally {
              setLessonUploading(false)
            }
          }
          input.click()
        },
      },
    },
  }

  const quillFormats = ['header', 'bold', 'italic', 'underline', 'strike', 'list', 'link', 'image', 'video']

  useEffect(() => { fetchCourses() }, [])

  useEffect(() => {
    guruKelasApi.list().then(res => {
      setKelasSaya(res.data.kelas || [])
    }).catch(() => setKelasSaya([]))
  }, [])

  useEffect(() => {
    guruQuizApi.pakets().then(res => {
      setQuizPakets(res.data.pakets || [])
    }).catch(() => setQuizPakets([]))
  }, [])

  const refreshQuizPakets = () => {
    guruQuizApi.pakets().then(res => {
      setQuizPakets(res.data.pakets || [])
    }).catch(() => {})
  }

  const fetchCourses = () => {
    setLoading(true)
    guruLmsApi.courses().then(res => {
      setCourses(res.data.courses || [])
      setBatches(res.data.batches || [])
      setBatchLevels(res.data.batch_levels || {})
    }).catch(() => {}).finally(() => setLoading(false))
  }

  const fetchCourseDetail = useCallback((courseId: number) => {
    setDetailLoading(true)
    setCoursePakets([])
    setPaketQuestionsMap({})
    setPreviewPaketId(null)
    guruLmsApi.lessons(courseId).then(res => {
      setCourseLessons(res.data.lessons || [])
      setCoursePakets(res.data.pakets || [])
    }).catch(() => { setCourseLessons([]); setCoursePakets([]) })
    guruLmsApi.courseFiles(courseId).then(res => {
      setCourseFiles(res.data.files || [])
    }).catch(() => setCourseFiles([])).finally(() => setDetailLoading(false))
  }, [])

  const toggleCoursePaketPreview = async (paketId: number) => {
    if (previewPaketId === paketId) {
      setPreviewPaketId(null)
      return
    }
    setPreviewPaketId(paketId)
    if (paketQuestionsMap[paketId] || !selectedCourse) return
    setQLoading(true)
    try {
      const res = await guruLmsApi.coursePaketQuestions(selectedCourse.id, paketId)
      setPaketQuestionsMap(m => ({ ...m, [paketId]: res.data.questions || [] }))
    } catch {
      setPaketQuestionsMap(m => ({ ...m, [paketId]: [] }))
    } finally {
      setQLoading(false)
    }
  }

  const toggleCoursePaket = (paket: CoursePaket) => {
    guruQuizApi.togglePaket(paket.id).then(() => {
      setCoursePakets(prev => prev.map(p => p.id === paket.id ? { ...p, status: p.status === 'aktif' ? 'nonaktif' : 'aktif' } : p))
    }).catch(() => Swal.fire({ icon: 'error', title: 'Gagal mengubah status' }))
  }

  const openCourse = (course: Course) => {
    setSelectedCourse(course)
    setActiveTab('lessons')
    fetchCourseDetail(course.id)
  }

  const openCreateCourse = () => {
    setEditingCourse(null)
    setCourseForm({ title: '', description: '', level: '', batch_id: '', sort: '0', status: 'aktif' })
    setSelectedKelasId('')
    setImageFile(null)
    setImagePreview(null)
    setPendingFiles([])
    setShowCourseModal(true)
  }

  const openEditCourse = (course: Course) => {
    setEditingCourse(course)
    setCourseForm({
      title: course.title,
      description: course.description || '',
      level: course.level || '',
      batch_id: course.batch_id?.toString() || '',
      sort: course.sort.toString(),
      status: course.status,
    })
    setImageFile(null)
    setImagePreview(course.image ? `${APP_URL}/storage/${course.image}` : null)
    setPendingFiles([])
    setSelectedKelasId('')
    setShowCourseModal(true)
  }

  const onSelectKelas = (id: string) => {
    setSelectedKelasId(id)
    const k = kelasSaya.find(k => String(k.id) === id)
    if (k) {
      setCourseForm(f => ({
        ...f,
        title: k.nama_kelas,
        level: k.level || '',
        batch_id: k.batch_id ? String(k.batch_id) : '',
      }))
    } else {
      setCourseForm(f => ({ ...f, title: '', level: '', batch_id: '' }))
    }
  }

  const handleSaveCourse = async () => {
    if (!editingCourse && !selectedKelasId) {
      Swal.fire({ icon: 'warning', title: 'Pilih kelas terlebih dahulu', text: 'Guru hanya dapat membuat kursus berdasarkan kelas & pertemuan' })
      return
    }
    if (!courseForm.title.trim()) {
      Swal.fire({ icon: 'warning', title: 'Judul kursus wajib diisi' })
      return
    }
    setSavingCourse(true)
    try {
      const fd = new FormData()
      fd.append('title', courseForm.title)
      fd.append('description', courseForm.description)
      fd.append('level', courseForm.level)
      fd.append('batch_id', courseForm.batch_id)
      fd.append('sort', courseForm.sort || '0')
      fd.append('status', courseForm.status)
      if (selectedKelasId) fd.append('kelas_sensei_id', selectedKelasId)
      if (imageFile) fd.append('image', imageFile)

      if (editingCourse) {
        await guruLmsApi.updateCourse(editingCourse.id, fd)
      } else {
        const res = await guruLmsApi.storeCourse(fd)
        const newCourseId = res.data?.course?.id
        if (newCourseId && pendingFiles.length > 0) {
          for (const pf of pendingFiles) {
            const pfd = new FormData()
            pfd.append('course_id', String(newCourseId))
            pfd.append('file', pf)
            await guruLmsApi.storeCourseFile(pfd)
          }
        }
      }
      setShowCourseModal(false)
      fetchCourses()
      Swal.fire({
        icon: 'success',
        title: editingCourse ? 'Kursus diperbarui' : 'Kursus dibuat',
        text: !editingCourse && selectedKelasId ? 'Pelajaran otomatis dibuat dari tiap pertemuan kelas' : '',
        timer: 1800,
        showConfirmButton: false,
      })
    } catch {
      Swal.fire({ icon: 'error', title: 'Gagal menyimpan kursus' })
    } finally {
      setSavingCourse(false)
    }
  }

  const handleDeleteCourse = (course: Course) => {
    Swal.fire({
      title: 'Hapus kursus?',
      text: `"${course.title}" dan semua pelajaran di dalamnya akan dihapus`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Hapus',
      cancelButtonText: 'Batal',
    }).then(res => {
      if (res.isConfirmed) {
        guruLmsApi.deleteCourse(course.id).then(() => {
          fetchCourses()
          if (selectedCourse?.id === course.id) setSelectedCourse(null)
          Swal.fire({ icon: 'success', title: 'Dihapus', timer: 1500, showConfirmButton: false })
        }).catch(() => Swal.fire({ icon: 'error', title: 'Gagal menghapus' }))
      }
    })
  }

  // Lesson CRUD
  const loadLessonTasks = (courseId: number) => {
    assignmentApi.list(courseId).then((res: any) => {
      setLessonTasks(res.data.assignments || [])
    }).catch(() => setLessonTasks([]))
  }

  const openCreateLesson = () => {
    setEditingLesson(null)
    setLessonStep(1)
    setLessonForm({ title: '', content: '', video_url: '', paket_id: '', sort: String(courseLessons.length + 1), status: 'aktif' })
    setLessonPdf(null)
    setLessonPdfName(null)
    setLessonPdfSize(null)
    setRemoveLessonPdf(false)
    setLessonSlides([])
    if (selectedCourse) loadLessonTasks(selectedCourse.id)
    setShowLessonModal(true)
  }

  const handleSaveTask = async () => {
    if (!taskForm.title.trim()) {
      Swal.fire({ icon: 'warning', title: 'Judul tugas wajib diisi' })
      return
    }
    if (!selectedCourse) return
    setSavingTask(true)
    try {
      const fd = new FormData()
      fd.append('course_id', String(selectedCourse.id))
      fd.append('title', taskForm.title)
      if (taskForm.description) fd.append('description', taskForm.description)
      if (taskForm.dueDate) fd.append('due_date', taskForm.dueDate)
      if (taskForm.maxScore) fd.append('max_score', taskForm.maxScore)
      await assignmentApi.store(fd)
      setTaskForm({ title: '', description: '', dueDate: '', maxScore: '' })
      loadLessonTasks(selectedCourse.id)
      Swal.fire({ icon: 'success', title: 'Tugas ditambahkan', timer: 1200, showConfirmButton: false })
    } catch (e: any) {
      Swal.fire({ icon: 'error', title: 'Gagal menambah tugas', text: e?.response?.data?.message || '' })
    } finally {
      setSavingTask(false)
    }
  }

  const handleDeleteTask = (task: AssignItem) => {
    Swal.fire({
      title: 'Hapus tugas?',
      text: `"${task.title}" akan dihapus`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, hapus',
      cancelButtonText: 'Batal',
    }).then(async r => {
      if (!r.isConfirmed) return
      try {
        await assignmentApi.delete(task.id)
        loadLessonTasks(selectedCourse!.id)
      } catch {
        Swal.fire({ icon: 'error', title: 'Gagal menghapus tugas' })
      }
    })
  }

  const handleSaveLesson = async () => {
    if (!lessonForm.title.trim()) {
      Swal.fire({ icon: 'warning', title: 'Judul pelajaran wajib diisi' })
      return
    }
    if (!selectedCourse) return
    setSavingLesson(true)
    try {
      const fd = new FormData()
      fd.append('course_id', String(selectedCourse.id))
      fd.append('title', lessonForm.title)
      fd.append('content', lessonForm.content)
      fd.append('video_url', lessonForm.video_url)
      fd.append('paket_id', lessonForm.paket_id)
      fd.append('sort', lessonForm.sort || '0')
      fd.append('status', lessonForm.status)
      if (lessonPdf) fd.append('file', lessonPdf)
      if (removeLessonPdf) fd.append('remove_file', '1')
      lessonSlides.filter(s => s.file).forEach(s => {
        if (s.file) fd.append('slides[]', s.file)
      })
      if (editingLesson) {
        const existing = new Set((editingLesson.slides || []).map(s => s.id))
        const removedIds = (editingLesson.slides || [])
          .filter(s => !lessonSlides.some(n => n.id === s.id))
          .filter(s => existing.has(s.id))
          .map(s => s.id)
        removedIds.forEach(id => fd.append('remove_slides[]', String(id)))
        await guruLmsApi.updateLesson(editingLesson.id, fd)
      } else {
        await guruLmsApi.storeLesson(fd)
      }
      setShowLessonModal(false)
      fetchCourseDetail(selectedCourse.id)
      fetchCourses()
      const viaKelasToast = selectedCourse?.kelas_sensei_id ? 'Pertemuan' : 'Pelajaran'
      Swal.fire({ icon: 'success', title: editingLesson ? `${viaKelasToast} diperbarui` : `${viaKelasToast} dibuat`, timer: 1500, showConfirmButton: false })
    } catch {
      Swal.fire({ icon: 'error', title: 'Gagal menyimpan pelajaran' })
    } finally {
      setSavingLesson(false)
    }
  }

  const moveLesson = (index: number, direction: 'up' | 'down') => {
    const newLessons = [...courseLessons]
    const swapIndex = direction === 'up' ? index - 1 : index + 1
    if (swapIndex < 0 || swapIndex >= newLessons.length) return

    const tempSort = newLessons[index].sort
    newLessons[index].sort = newLessons[swapIndex].sort
    newLessons[swapIndex].sort = tempSort

    const tempLesson = newLessons[index]
    newLessons[index] = newLessons[swapIndex]
    newLessons[swapIndex] = tempLesson

    setCourseLessons(newLessons)

    Promise.all([
      (() => { const fd = new FormData(); fd.append('sort', String(newLessons[index].sort)); return guruLmsApi.updateLesson(newLessons[index].id, fd) })(),
      (() => { const fd = new FormData(); fd.append('sort', String(newLessons[swapIndex].sort)); return guruLmsApi.updateLesson(newLessons[swapIndex].id, fd) })(),
    ]).catch(() => { if (selectedCourse) fetchCourseDetail(selectedCourse.id) })
  }

  // File management
  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !selectedCourse) return

    setFileUploading(true)
    const fd = new FormData()
    fd.append('course_id', String(selectedCourse.id))
    fd.append('file', file)
    guruLmsApi.storeCourseFile(fd).then(res => {
      setCourseFiles(prev => [res.data.file, ...prev])
      fetchCourses()
      Swal.fire({ icon: 'success', title: 'File berhasil diupload', timer: 1500, showConfirmButton: false })
    }).catch(() => {
      Swal.fire({ icon: 'error', title: 'Gagal upload file' })
    }).finally(() => {
      setFileUploading(false)
      e.target.value = ''
    })
  }

  const handleDeleteFile = (file: CourseFile) => {
    Swal.fire({
      title: 'Hapus file?',
      text: `"${file.file_name}" akan dihapus`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      confirmButtonText: 'Hapus',
      cancelButtonText: 'Batal',
    }).then(res => {
      if (res.isConfirmed) {
        guruLmsApi.deleteCourseFile(file.id).then(() => {
          setCourseFiles(prev => prev.filter(f => f.id !== file.id))
          fetchCourses()
          Swal.fire({ icon: 'success', title: 'File dihapus', timer: 1500, showConfirmButton: false })
        }).catch(() => Swal.fire({ icon: 'error', title: 'Gagal menghapus' }))
      }
    })
  }

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  }

  const getBatchName = (batchId: number | null) => {
    if (!batchId) return 'Semua Batch'
    return batches.find(b => b.id === batchId)?.nama_batch || `Batch #${batchId}`
  }

  const filtered = courses.filter(c =>
    c.title.toLowerCase().includes(search.toLowerCase()) &&
    (listFilter === 'all' || !!c.is_berlangsung)
  )
  const sedangBerlangsungCount = courses.filter(c => c.is_berlangsung).length
  const diajarCount = courses.filter(c => c.can_manage).length
  const hanyaBacaCount = courses.filter(c => !c.can_manage && !c.full_access).length

  const getFileIcon = (type: string | null) => {
    if (!type) return <FileText size={15} className="text-gray-400" />
    if (type.includes('pdf')) return <FileText size={15} className="text-red-400" />
    if (type.includes('word') || type.includes('doc')) return <FileText size={15} className="text-blue-400" />
    if (type.includes('sheet') || type.includes('xls')) return <FileText size={15} className="text-green-400" />
    if (type.includes('presentation') || type.includes('ppt')) return <FileText size={15} className="text-orange-400" />
    if (type.includes('image')) return <ImageIcon size={15} className="text-purple-400" />
    return <FileText size={15} className="text-gray-400" />
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F5F8] flex items-center justify-center pb-24">
        <div className="relative w-14 h-14 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-[#0E6187]/10 border-t-[#0E6187] animate-spin" />
          <img src="/logo-sm.png" alt="Mendunia" className="w-7 h-7" />
        </div>
      </div>
    )
  }

  // ==================== COURSE DETAIL VIEW ====================
  if (selectedCourse) {
    const canManage = !!selectedCourse.can_manage
    const viaKelas = !!selectedCourse.kelas_sensei_id
    return (
      <div className="min-h-screen bg-[#F4F5F8] pb-24">
        <div className="h-[3px] bg-gradient-to-r from-[#0069b0] via-[#0069b0] to-[#0069b0]" />

        {/* Header */}
        <div className="bg-white border-b border-gray-200 sticky top-0 z-30">
          <div className="max-w-5xl mx-auto px-4 py-3">
            <button onClick={() => { setSelectedCourse(null); setCourseLessons([]); setCourseFiles([]); setCoursePakets([]); setShowAkumulasi(false) }}
              className="flex items-center gap-1.5 text-xs font-semibold text-gray-400 hover:text-gray-700 transition-colors mb-2">
              <ArrowLeft size={14} /> Kembali ke Daftar Kursus
            </button>
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0E6187] to-[#1a3355] flex items-center justify-center shrink-0 overflow-hidden relative">
                  {selectedCourse.image ? (
                    <img src={`${APP_URL}/storage/${selectedCourse.image}`} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <img src={DEFAULT_COURSE_COVER} alt="" className="w-full h-full object-cover" />
                  )}
                  <div className="absolute inset-0 bg-[#0E6187]/40 mix-blend-multiply pointer-events-none" />
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className="text-base sm:text-lg font-bold leading-snug text-gray-900 break-words">{selectedCourse.title}</h1>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <span className="text-[11px] font-medium text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{getBatchName(selectedCourse.batch_id)}</span>
                    {selectedCourse.level && (
                      <span className="text-[11px] font-medium text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">Level {selectedCourse.level}</span>
                    )}
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${selectedCourse.status === 'aktif' ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500'}`}>
                      {selectedCourse.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                    {(selectedCourse.tanggal_mulai_formatted || selectedCourse.tanggal_selesai_formatted) && (
                      <span className="text-[11px] font-medium text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
                        {selectedCourse.tanggal_mulai_formatted || '?'} – {selectedCourse.tanggal_selesai_formatted || '?'}
                      </span>
                    )}
                    {selectedCourse.periode_status && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        selectedCourse.periode_status === 'Sedang Berlangsung'
                          ? 'bg-emerald-50 text-emerald-600'
                          : selectedCourse.periode_status === 'Selesai'
                            ? 'bg-slate-100 text-slate-500'
                            : selectedCourse.periode_status === 'Terkunci'
                              ? 'bg-amber-50 text-amber-600'
                              : 'bg-gray-100 text-gray-500'
                      }`}>
                        {selectedCourse.periode_status}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 sm:shrink-0">
                {!canManage && (selectedCourse.full_access ? (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg"
                    title="Anda diberi akses penuh oleh admin: bisa monitoring, melihat hasil & menilai paket soal">
                    <ShieldCheck size={12} /> Akses Penuh
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1.5 rounded-lg">
                    <Eye size={12} /> Hanya Baca
                  </span>
                ))}
                {canManage && (
                  <>
                    <button onClick={() => openEditCourse(selectedCourse)}
                      className="flex items-center gap-1.5 text-[11px] font-bold text-[#0069b0] border border-[#0069b0]/30 px-3 py-1.5 rounded-lg hover:bg-[#0069b0]/5 transition-colors">
                      <Edit3 size={12} /> Edit
                    </button>
                    <button onClick={() => handleDeleteCourse(selectedCourse)}
                      className="flex items-center gap-1.5 text-[11px] font-bold text-red-500 border border-red-200 px-3 py-1.5 rounded-lg hover:bg-red-50 transition-colors">
                      <Trash2 size={12} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {selectedCourse.description && (
              <div className="mt-2 text-xs text-gray-500 leading-relaxed [&_*]:inline line-clamp-2" dangerouslySetInnerHTML={{ __html: selectedCourse.description }} />
            )}
          </div>

          {/* Tabs */}
          <div className="max-w-5xl mx-auto px-4">
            <div className="flex gap-0 border-b border-gray-200 overflow-x-auto">
              {([
                { key: 'lessons' as TabType, label: viaKelas ? 'Daftar Pertemuan' : 'Pelajaran', icon: ListChecks, count: courseLessons.length },
                ...(!viaKelas ? [
                  { key: 'files' as TabType, label: 'File Materi', icon: FolderOpen, count: courseFiles.length },
                  { key: 'quiz' as TabType, label: 'Quiz', icon: Trophy, count: coursePakets.length },
                  { key: 'tugas' as TabType, label: 'Tugas', icon: FileText, count: 0 },
                ] : []),
              ]).map(tab => (
                <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                  className={`flex items-center gap-1.5 px-4 py-3 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === tab.key
                      ? 'border-[#0069b0] text-[#0069b0]'
                      : 'border-transparent text-gray-400 hover:text-gray-600'
                  }`}>
                  <tab.icon size={14} />
                  {tab.label}
                  {tab.count !== undefined && (
                    <span className={`ml-0.5 text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                      activeTab === tab.key ? 'bg-[#0069b0]/10 text-[#0069b0]' : 'bg-gray-100 text-gray-400'
                    }`}>{tab.count}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="max-w-5xl mx-auto px-4 pt-4">
          {/* Lessons Tab */}
          {activeTab === 'lessons' && (
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                <h3 className="text-sm font-bold text-gray-800">{viaKelas ? 'Daftar Pertemuan' : 'Daftar Pelajaran'}</h3>
                {canManage && !viaKelas && (
                  <button onClick={openCreateLesson}
                    className="flex items-center gap-1.5 bg-[#0069b0] text-white px-3.5 py-2 rounded-lg text-[11px] font-bold hover:bg-[#004d7a] transition-colors shadow-sm">
                    <Plus size={14} /> Tambah Pelajaran
                  </button>
                )}
              </div>

              {detailLoading ? (
                <div className="p-12 text-center">
                  <div className="relative w-10 h-10 mx-auto flex items-center justify-center">
                    <div className="absolute inset-0 rounded-full border-2 border-[#0069b0]/10 border-t-[#0069b0] animate-spin" />
                  </div>
                  <p className="text-xs text-gray-400 mt-3">Memuat pelajaran...</p>
                </div>
              ) : courseLessons.length === 0 ? (
                <div className="p-12 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center mx-auto mb-4">
                    <BookOpen size={28} className="text-gray-300" />
                  </div>
                  <p className="text-sm font-semibold text-gray-500">{viaKelas ? 'Belum ada pertemuan' : 'Belum ada pelajaran'}</p>
                  <p className="text-xs text-gray-400 mt-1">{canManage
                    ? (viaKelas ? 'Pertemuan dibuat otomatis dari jadwal kelas' : 'Klik "Tambah Pelajaran" untuk menambahkan materi pembelajaran')
                    : (viaKelas ? 'Tidak ada pertemuan untuk kursus ini' : 'Tidak ada pelajaran untuk kursus ini')}</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {courseLessons.map((lesson, idx) => (
                    <div key={lesson.id} className="flex items-center gap-3 px-4 sm:px-5 py-3.5 hover:bg-gray-50/50 transition-colors group">
                      {canManage && (
                        <div className="flex flex-col items-center gap-0.5">
                          <button onClick={() => moveLesson(idx, 'up')} disabled={idx === 0}
                            className="p-0.5 hover:bg-gray-100 rounded disabled:opacity-20 disabled:cursor-not-allowed text-gray-300 hover:text-gray-500 transition-colors">
                            <ChevronUp size={12} />
                          </button>
                          <span className="text-[10px] font-bold text-gray-300 w-5 text-center">{idx + 1}</span>
                          <button onClick={() => moveLesson(idx, 'down')} disabled={idx === courseLessons.length - 1}
                            className="p-0.5 hover:bg-gray-100 rounded disabled:opacity-20 disabled:cursor-not-allowed text-gray-300 hover:text-gray-500 transition-colors">
                            <ChevronDown size={12} />
                          </button>
                        </div>
                      )}
                      {!canManage && (
                        <span className="w-5 text-center text-[10px] font-bold text-gray-300">{idx + 1}</span>
                      )}

                      <div className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 cursor-pointer ${
                        lesson.status === 'aktif' ? 'bg-[#0069b0]/10 text-[#0069b0]' : 'bg-gray-100 text-gray-300'
                      }`} onClick={() => navigate(`/guru-lms/lesson/${lesson.id}`)}>
                        {lesson.video_url ? <Video size={16} /> : lesson.slides?.length ? <ImageIcon size={16} /> : <FileText size={16} />}
                      </div>

                      <div className="flex-1 min-w-0 cursor-pointer" onClick={() => navigate(`/guru-lms/lesson/${lesson.id}`)}>
                        <p className={`text-sm font-semibold leading-snug break-words ${lesson.status === 'aktif' ? 'text-gray-800' : 'text-gray-400'}`}>
                          {lesson.title}
                        </p>
                        {lesson.pertemuan_date_label && (
                          <p className="text-[10px] text-gray-400 flex items-center gap-1 mt-0.5">
                            <CalendarCheck size={10} /> {lesson.pertemuan_date_label}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                          {lesson.video_url && <span className="text-[10px] text-gray-400 flex items-center gap-1"><Video size={10} /> Video</span>}
                          {lesson.content && <span className="text-[10px] text-gray-400 flex items-center gap-1"><FileText size={10} /> Materi</span>}
                          {lesson.file_name && <span className="text-[10px] text-gray-400 flex items-center gap-1"><FileText size={10} /> PDF</span>}
                          {!!lesson.slides?.length && <span className="text-[10px] text-gray-400 flex items-center gap-1"><ImageIcon size={10} /> {lesson.slides.length} Slide</span>}
                          {lesson.paket || (lesson.link_pakets?.length ?? 0) > 0 ? (
                            <span className="text-[10px] text-gray-400 flex items-center gap-1"><HelpCircle size={10} /> Quiz</span>
                          ) : null}
                          <span className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                            lesson.status === 'aktif' ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-400'
                          }`}>
                            <span className={`w-1 h-1 rounded-full ${lesson.status === 'aktif' ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                            {lesson.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Materi Tab - Bank Materi */}
          {activeTab === 'materi' && (
            <GuruMateriBank
              courseId={selectedCourse.id}
              courseTitle={selectedCourse.title}
              canManage={canManage}
              embedded
              onBack={() => setActiveTab('lessons')} />
          )}

          {/* Files Tab */}
          {activeTab === 'files' && (
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                <h3 className="text-sm font-bold text-gray-800">File Materi</h3>
                {canManage && (
                  <label className="flex items-center gap-1.5 bg-[#0069b0] text-white px-3.5 py-2 rounded-lg text-[11px] font-bold hover:bg-[#004d7a] cursor-pointer transition-colors shadow-sm">
                    {fileUploading ? (
                      <><div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Upload...</>
                    ) : (
                      <><Upload size={13} /> Upload File</>
                    )}
                    <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.jpg,.jpeg,.png" className="hidden"
                      onChange={handleUploadFile} disabled={fileUploading} />
                  </label>
                )}
              </div>

              {courseFiles.length === 0 ? (
                <div className="p-12 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center mx-auto mb-4">
                    <FolderOpen size={28} className="text-gray-300" />
                  </div>
                  <p className="text-sm font-semibold text-gray-500">Belum ada file</p>
                  <p className="text-xs text-gray-400 mt-1">{canManage ? 'Upload file materi seperti PDF, Word, Excel, atau gambar' : 'Tidak ada file materi untuk kursus ini'}</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {courseFiles.map(f => (
                    <div key={f.id} className="flex items-center gap-3 px-5 py-3.5 hover:bg-gray-50/50 transition-colors group">
                      <div className="w-9 h-9 rounded-lg bg-gray-50 flex items-center justify-center shrink-0">
                        {getFileIcon(f.file_type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-800 truncate">{f.file_name}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          {f.file_size && <span className="text-[10px] text-gray-400">{formatFileSize(f.file_size)}</span>}
                          {f.file_type && <span className="text-[10px] text-gray-300 uppercase">{f.file_type.split('/').pop()}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <a href={`${APP_URL}/storage/${f.file_path}`} target="_blank" rel="noopener noreferrer"
                          className="p-2 rounded-lg text-gray-400 hover:bg-blue-50 hover:text-blue-600 transition-colors" title="Download">
                          <Download size={14} />
                        </a>
                        {canManage && (
                          <button onClick={() => handleDeleteFile(f)}
                            className="p-2 rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors" title="Hapus">
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tugas Tab - Link to assignments page */}
          {activeTab === 'tugas' && (
            <a href={`/guru-lms/assignments/${selectedCourse.id}`}
              className="block bg-white rounded-xl border border-gray-200 p-6 hover:shadow-sm transition-shadow">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#0069b0]/10 flex items-center justify-center shrink-0">
                  <ListChecks size={20} className="text-[#0069b0]" />
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-bold text-gray-800">{canManage ? 'Kelola Tugas' : 'Lihat Tugas'}</h3>
                  <p className="text-xs text-gray-400 mt-0.5">{canManage ? 'Buat, edit, dan nilai tugas untuk kursus ini' : 'Lihat tugas yang dibuat untuk kursus ini'}</p>
                </div>
                <ChevronRight size={16} className="text-gray-300" />
              </div>
            </a>
          )}

          {/* Quiz Tab - management for owners, read-only list for others */}
          {activeTab === 'quiz' && (<>
            {canManage ? (
              <GuruPaketSoal courseId={selectedCourse.id} embedded hiddenHeader onBack={() => setActiveTab('lessons')} />
            ) : (
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                  <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                    <Trophy size={15} className="text-[#0069b0]" /> Quiz Kursus
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-gray-400">{coursePakets.length} paket</span>
                    {(canManage || selectedCourse.full_access) && coursePakets.length > 0 && (
                      <button onClick={() => setShowAkumulasi(true)}
                        title="Gabungkan nilai semua paket soal & tentukan lulus / tidak lulus"
                        className="flex items-center gap-1.5 text-[11px] font-bold text-[#0069b0] bg-[#0069b0]/[0.08] px-3 py-1.5 rounded-lg hover:bg-[#0069b0]/[0.14] transition-colors">
                        <Calculator size={12} /> Akumulasi Nilai
                      </button>
                    )}
                  </div>
                </div>

                {qLoading && (
                  <div className="p-8 text-center">
                    <div className="relative w-8 h-8 mx-auto flex items-center justify-center">
                      <div className="absolute inset-0 rounded-full border-2 border-[#0069b0]/10 border-t-[#0069b0] animate-spin" />
                    </div>
                    <p className="text-xs text-gray-400 mt-3">Memuat soal...</p>
                  </div>
                )}

                {coursePakets.length === 0 ? (
                  <div className="p-12 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-gray-50 flex items-center justify-center mx-auto mb-4">
                      <Trophy size={28} className="text-gray-300" />
                    </div>
                    <p className="text-sm font-semibold text-gray-500">Belum ada paket soal</p>
                    <p className="text-xs text-gray-400 mt-1">Paket quiz untuk kursus ini akan tampil di sini saat tersedia</p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {coursePakets.map((p) => {
                      const open = previewPaketId === p.id
                      const qs = paketQuestionsMap[p.id]
                      return (
                        <div key={p.id} className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className={`flex items-center justify-center w-9 h-9 rounded-lg shrink-0 ${p.status === 'aktif' ? 'bg-[#0069b0]/10 text-[#0069b0]' : 'bg-gray-100 text-gray-300'}`}>
                              <Trophy size={16} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className={`text-sm font-semibold truncate ${p.status === 'aktif' ? 'text-gray-800' : 'text-gray-400'}`}>{p.title}</p>
                              <div className="flex items-center gap-3 mt-0.5">
                                <span className="text-[10px] text-gray-400 flex items-center gap-1 whitespace-nowrap"><HelpCircle size={10} /> {p.questions_count} soal</span>
                                <span className="text-[10px] text-gray-400 flex items-center gap-1 whitespace-nowrap"><Users size={10} /> {p.attempts_count} percobaan</span>
                                <span className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap ${
                                  p.status === 'aktif' ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-400'
                                }`}>
                                  <span className={`w-1 h-1 rounded-full ${p.status === 'aktif' ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                                  {p.status === 'aktif' ? 'Dibuka' : 'Ditutup'}
                                </span>
                              </div>
                            </div>
                            <button onClick={() => toggleCoursePaket(p)}
                                className={`relative w-10 h-[22px] rounded-full transition-colors shrink-0 ${p.status === 'aktif' ? 'bg-emerald-500' : 'bg-gray-300'}`}
                                title={p.status === 'aktif' ? 'Nonaktifkan paket' : 'Aktifkan paket'}>
                                <span className={`absolute top-[2px] w-[18px] h-[18px] rounded-full bg-white shadow transition-all ${p.status === 'aktif' ? 'left-[20px]' : 'left-[2px]'}`} />
                              </button>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button onClick={() => navigate(`/guru-paket-soal/monitor/${p.id}`, { state: { title: p.title } })}
                              className="flex flex-1 items-center justify-center gap-1.5 text-[11px] font-bold text-red-500 bg-red-50 px-3 py-2 rounded-lg hover:bg-red-100 transition-colors sm:flex-none"
                              title="Monitor langsung (kamera pengawas + progres pengerjaan)">
                              <Activity size={12} /> Monitor
                            </button>
                            <button onClick={() => toggleCoursePaketPreview(p.id)}
                              className="flex flex-1 items-center justify-center gap-1.5 text-[11px] font-bold text-[#0069b0] bg-[#0069b0]/[0.06] px-3 py-2 rounded-lg hover:bg-[#0069b0]/[0.1] transition-colors sm:flex-none">
                              Lihat Paket Soal
                              <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                            </button>
                          </div>

                          {open && (
                            <div className="mt-3 space-y-2.5">
                              {qLoading && qs === undefined && (
                                <div className="flex items-center justify-center gap-2 py-6 text-[11px] text-gray-400 font-medium">
                                  <div className="w-3 h-3 border-2 border-gray-200 border-t-[#0069b0] rounded-full animate-spin" /> Memuat soal...
                                </div>
                              )}
                              {!qLoading && (!qs || qs.length === 0) && (
                                <div className="px-4 py-6 bg-gray-50 rounded-xl text-center text-[11px] text-gray-400 font-medium">
                                  Paket ini belum punya soal.
                                </div>
                              )}
                              {qs && qs.length > 0 && qs.map((q, i) => (
                                <div key={q.id} className="bg-gray-50 rounded-xl border border-gray-100 p-4">
                                  <div className="text-xs font-bold text-gray-800 leading-snug min-w-0"><span className="font-black">{i + 1}.</span>{' '}<span className="[&_p]:my-0.5 [&_h1]:text-xs [&_h2]:text-xs [&_h3]:text-xs [&_h4]:text-xs [&_h1]:font-bold [&_h2]:font-bold [&_h3]:font-bold [&_h4]:font-bold [&_ol]:list-decimal [&_ol]:pl-4 [&_ul]:list-disc [&_ul]:pl-4 [&_img]:max-h-40 [&_img]:rounded [&_img]:my-1.5 [&_img]:border [&_img]:border-gray-200 inline-block" dangerouslySetInnerHTML={{ __html: cleanQuillHtml(q.question) }} /></div>
                                  {q.section?.name && (
                                    <span className="mt-2 inline-block rounded-full bg-[#0069b0]/[0.06] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#0069b0]">{q.section.name}</span>
                                  )}
                                  {(q.image_url || q.audio_url) && (
                                    <div className="mt-2 space-y-2">
                                      {q.image_url && (
                                        <div>
                                          <span className="inline-flex items-center gap-1 text-[9px] font-bold text-[#0069b0] uppercase tracking-wide mb-1"><ImageIcon size={10} /> Soal Gambar</span>
                                          <img src={/^https?:\/\//.test(q.image_url) ? q.image_url : `${APP_URL}/storage/${q.image_url}`} alt="Gambar soal" className="w-full max-h-44 object-contain rounded-md border border-gray-200 bg-white" />
                                        </div>
                                      )}
                                      {q.audio_url && (
                                        <div>
                                          <span className="inline-flex items-center gap-1 text-[9px] font-bold text-[#0069b0] uppercase tracking-wide mb-1"><Volume2 size={10} /> Soal Suara{q.audio_max_plays != null ? ` · maks ${q.audio_max_plays}x` : ''}</span>
                                          <audio src={/^https?:\/\//.test(q.audio_url) ? q.audio_url : `${APP_URL}/storage/${q.audio_url}`} controls className="w-full h-8" />
                                        </div>
                                      )}
                                    </div>
                                  )}
                                  <div className="mt-2 space-y-1.5">
                                    {q.question_type === 'rating' ? (
                                      <div className="flex items-center gap-2 text-[11px] px-3 py-1.5 rounded-lg bg-violet-50 text-violet-700 font-bold">
                                        <span className="px-1.5 py-0.5 rounded-full bg-violet-500 text-white text-[9px] font-bold shrink-0">SKALA</span>
                                        <span>Rating 1–{q.rating_max || q.options.length}</span>
                                        <span className="ml-auto text-[9.5px] font-bold text-violet-400 shrink-0">TANPA KUNCI</span>
                                      </div>
                                    ) : (
                                      q.options.map((opt: any, oi) => {
                                        const optLabel = typeof opt === 'string' ? opt : (opt?.text ?? '')
                                        const optRaw = typeof opt === 'string' ? null : (opt?.image_url || opt?.image_path || null)
                                        const optUrl = optRaw && !optRaw.startsWith('http') ? `${APP_URL}/storage/${optRaw}` : optRaw
                                        const isMultiQ = q.question_type === 'multi'
                                        const isKeyOpt = isMultiQ
                                          ? (Array.isArray(q.correct_indexes) ? q.correct_indexes.map(Number) : []).includes(oi)
                                          : oi === q.correct_index
                                        return (
                                          <div key={oi} className={`flex items-center gap-2 text-[11px] px-3 py-1.5 rounded-lg ${isKeyOpt ? 'bg-emerald-50 text-emerald-700 font-bold' : 'bg-white text-gray-500 font-medium'}`}>
                                            <span className={`w-4 h-4 flex items-center justify-center rounded-full text-[9px] font-bold shrink-0 ${isKeyOpt ? 'bg-emerald-500 text-white' : 'bg-gray-200 text-gray-400'}`}>
                                              {String.fromCharCode(65 + oi)}
                                            </span>
                                            {optUrl && <img src={optUrl} className="h-6 w-6 rounded object-cover shrink-0" alt="" />}
                                            {optLabel && <span>{optLabel}</span>}
                                            {isKeyOpt && <span className="ml-auto text-[9px] font-bold text-emerald-500 shrink-0">BENAR</span>}
                                          </div>
                                        )
                                      })
                                    )}
                                  </div>
                                  <div className="mt-2 flex items-center gap-2 text-[9px] font-bold text-gray-400">
                                    <span className="px-1.5 py-0.5 rounded bg-gray-100 uppercase">Skor {q.points}</span>
                                    <span className="px-1.5 py-0.5 rounded bg-gray-100 uppercase">{q.question_type}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
            <TesFisikSection courseId={selectedCourse.id} canToggle={canManage} />
          </>)}
        </div>

        {/* Lesson Modal */}
        {showLessonModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center pt-[5vh] pb-8 px-4 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
                <h3 className="font-bold text-gray-900">{editingLesson ? editingLesson.title : (viaKelas ? 'Tambah Pertemuan' : 'Tambah Pelajaran')}</h3>
                <button onClick={() => setShowLessonModal(false)} className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors">
                  <X size={18} className="text-gray-400" />
                </button>
              </div>
              <div className="px-5 pt-4">
                <div className="flex items-center gap-1.5 mb-4 overflow-x-auto">
                  {lessonSteps.map((s, i) => {
                    const st = i + 1
                    const done = st < lessonStep
                    const active = st === lessonStep
                    return (
                      <button key={s.label}
                        onClick={() => setLessonStep(st)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold whitespace-nowrap transition-colors ${
                          active ? 'bg-[#0069b0] text-white'
                          : done ? 'bg-[#0069b0]/10 text-[#0069b0]'
                          : 'bg-gray-50 text-gray-400'
                        }`}>
                        <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] ${
                          active ? 'bg-white/20 text-white'
                          : done ? 'bg-[#0069b0] text-white'
                          : 'bg-gray-200 text-gray-400'
                        }`}>
                          {done ? <Check size={9} /> : st}
                        </span>
                        {s.label}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="px-5 pb-5">
                <div className="pt-4 border-t border-gray-100 min-h-[260px] space-y-4">
                  {lessonStep === 1 && (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#0069b0] text-white flex items-center justify-center text-[11px] font-bold">1</span>
                        <h4 className="text-sm font-bold text-gray-800">Materi</h4>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1.5">Judul Materi <span className="text-red-500">*</span></label>
                        <input type="text" value={lessonForm.title} onChange={e => setLessonForm(f => ({ ...f, title: e.target.value }))}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]"
                          placeholder="Judul pelajaran" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1.5">URL Video (YouTube)</label>
                        <input type="text" value={lessonForm.video_url} onChange={e => setLessonForm(f => ({ ...f, video_url: e.target.value }))}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]"
                          placeholder="https://youtube.com/..." />
                        {lessonForm.video_url && (
                          <div className="mt-2 aspect-video bg-black rounded-lg overflow-hidden">
                            <iframe
                              src={getYouTubeEmbedUrl(lessonForm.video_url) || lessonForm.video_url}
                              className="w-full h-full" allowFullScreen title="Preview" />
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1.5">Konten Materi</label>
                        <div className="relative">
                          {lessonUploading && (
                            <div className="absolute inset-0 z-10 bg-white/70 flex items-center justify-center rounded-lg">
                              <div className="flex items-center gap-2 text-sm text-gray-500">
                                <div className="w-4 h-4 border-2 border-gray-300 border-t-[#0069b0] rounded-full animate-spin" />
                                Mengupload...
                              </div>
                            </div>
                          )}
                          <ReactQuill
                            ref={lessonQuillRef}
                            value={lessonForm.content}
                            onChange={value => setLessonForm(f => ({ ...f, content: value }))}
                            modules={lessonQuillModules}
                            formats={quillFormats}
                            theme="snow"
                            placeholder="Tulis materi pembelajaran di sini..."
                            className="[&_.ql-editor]:min-h-[120px] [&_.ql-editor]:text-sm [&_.ql-container]:rounded-b-lg [&_.ql-toolbar]:rounded-t-lg [&_.ql-toolbar]:border-gray-300 [&_.ql-container]:border-gray-300"
                          />
                        </div>
                      </div>
                      <LessonMediaFields
                        pdfName={lessonPdf?.name || lessonPdfName}
                        pdfSize={lessonPdf?.size || lessonPdfSize}
                        slides={lessonSlides}
                        onPdf={file => {
                          setLessonPdf(file)
                          setLessonPdfName(null)
                          setLessonPdfSize(null)
                          setRemoveLessonPdf(false)
                        }}
                        onRemovePdf={() => {
                          if (lessonPdf) {
                            setLessonPdf(null)
                          }
                          if (lessonPdfName) {
                            setLessonPdfName(null)
                            setLessonPdfSize(null)
                            setRemoveLessonPdf(true)
                          }
                        }}
                        onSlidesChange={setLessonSlides}
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1.5">Urutan</label>
                          <input type="number" value={lessonForm.sort} onChange={e => setLessonForm(f => ({ ...f, sort: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1.5">Status</label>
                          <select value={lessonForm.status} onChange={e => setLessonForm(f => ({ ...f, status: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]">
                            <option value="aktif">Aktif</option>
                            <option value="nonaktif">Nonaktif</option>
                          </select>
                        </div>
                      </div>
                    </>
                  )}

                  {lessonStep === 2 && (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#0069b0] text-white flex items-center justify-center text-[11px] font-bold">2</span>
                        <h4 className="text-sm font-bold text-gray-800">Quiz</h4>
                        {lessonForm.paket_id && (
                          <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-violet-50 text-violet-600">Terpasang</span>
                        )}
                      </div>
                      <div className="rounded-xl border border-gray-200 overflow-hidden">
                        <div className="p-4 space-y-3">
                          <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1.5">Pilih Paket Soal Quiz</label>
                            <select value={lessonForm.paket_id} onChange={e => setLessonForm(f => ({ ...f, paket_id: e.target.value }))}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]">
                              <option value="">Tidak ada quiz untuk pertemuan ini</option>
                              {quizPakets.map(p => (
                                <option key={p.id} value={p.id}>{p.title}</option>
                              ))}
                            </select>
                          </div>
                          <button onClick={() => setShowPaketManager(true)}
                            className="w-full flex items-center justify-center gap-1.5 border border-dashed border-[#0069b0]/40 bg-[#0069b0]/5 text-[#0069b0] px-3 py-2.5 rounded-lg text-xs font-bold hover:bg-[#0069b0]/10 transition-colors">
                            <Plus size={13} /> Tambah Soal
                          </button>
                          <p className="text-[10px] text-gray-400">Kelola paket soal & tambah soal untuk paket terpilih. Setelah dibuat, pilih dari daftar di atas agar quiz mengikuti pertemuan ini.</p>
                        </div>
                      </div>
                    </>
                  )}

                  {lessonStep === 3 && (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#0069b0] text-white flex items-center justify-center text-[11px] font-bold">3</span>
                        <h4 className="text-sm font-bold text-gray-800">Tugas</h4>
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">{lessonTasks.length} tugas</span>
                      </div>
                      {lessonTasks.length === 0 ? (
                        <p className="text-[11px] text-gray-400 text-center py-2 bg-gray-50 rounded-lg">Belum ada tugas untuk kursus ini</p>
                      ) : (
                        <div className="space-y-2">
                          {lessonTasks.map(t => (
                            <div key={t.id} className="flex items-center gap-3 px-3 py-2.5 bg-gray-50 rounded-lg">
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-gray-700 truncate">{t.title}</p>
                                <p className="text-[10px] text-gray-400">{t.due_date ? `Tenggat: ${t.due_date}` : 'Tanpa tenggat'}</p>
                              </div>
                              <button onClick={() => handleDeleteTask(t)} className="p-1.5 rounded-md text-gray-400 hover:bg-red-50 hover:text-red-500 transition-colors">
                                <Trash2 size={13} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="border-t border-gray-100 pt-3">
                        <p className="text-[11px] font-bold text-gray-700 mb-2">Tambah Tugas untuk Kursus Ini</p>
                        <div className="space-y-2">
                          <input type="text" placeholder="Judul tugas" value={taskForm.title}
                            onChange={e => setTaskForm(f => ({ ...f, title: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]" />
                          <input type="text" placeholder="Deskripsi (opsional)" value={taskForm.description}
                            onChange={e => setTaskForm(f => ({ ...f, description: e.target.value }))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]" />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input type="date" value={taskForm.dueDate}
                              onChange={e => setTaskForm(f => ({ ...f, dueDate: e.target.value }))}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]" />
                            <input type="number" placeholder="Skor maks (opsional)" value={taskForm.maxScore}
                              onChange={e => setTaskForm(f => ({ ...f, maxScore: e.target.value }))}
                              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]" />
                          </div>
                          <button onClick={handleSaveTask} disabled={savingTask || !taskForm.title.trim()}
                            className="w-full flex items-center justify-center gap-1.5 bg-[#0069b0]/10 text-[#0069b0] px-3 py-2 rounded-lg text-xs font-bold hover:bg-[#0069b0]/20 transition-colors disabled:opacity-50">
                            <Plus size={13} /> {savingTask ? 'Menyimpan...' : 'Tambah Tugas'}
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  {lessonStep === 4 && (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#0069b0] text-white flex items-center justify-center text-[11px] font-bold">4</span>
                        <h4 className="text-sm font-bold text-gray-800">Selesai</h4>
                      </div>
                      <div className="rounded-md border border-gray-200 divide-y divide-gray-100 overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-3">
                          <p className="text-xs font-bold text-gray-700 truncate">{lessonForm.title || 'Tanpa judul'}</p>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${lessonForm.paket_id ? 'bg-violet-50 text-violet-600' : 'bg-gray-100 text-gray-400'}`}>
                            {lessonForm.paket_id ? 'Quiz terpasang' : 'Tanpa quiz'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-4 py-3">
                          <p className="text-[11px] text-gray-500 flex items-center gap-1.5">
                            <FileText size={12} /> {lessonPdf?.name || lessonPdfName || 'Tanpa materi PDF'}
                          </p>
                          <p className="text-[11px] text-gray-500 flex items-center gap-1.5">
                            <ListChecks size={12} /> {lessonTasks.length} tugas
                          </p>
                        </div>
                        {lessonSlides.length > 0 && (
                          <div className="px-4 py-3">
                            <p className="text-[11px] text-gray-500 flex items-center gap-1.5">
                              <ImageIcon size={12} /> {lessonSlides.length} slide gambar
                            </p>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="px-5 py-4 border-t border-gray-200 flex items-center justify-between gap-3">
                <button onClick={() => setShowLessonModal(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                  Batal
                </button>
                <button onClick={handleSaveLesson} disabled={savingLesson || !lessonForm.title.trim()}
                  className="flex items-center gap-1.5 rounded-lg bg-[#0069b0] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#004d7a] transition disabled:opacity-50">
                  {savingLesson ? 'Menyimpan...' : <><Check size={13} /> {editingLesson ? 'Simpan Materi' : 'Tambah Materi'}</>}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Paket Soal Manager Overlay */}
        {showPaketManager && selectedCourse && (
          <div className="fixed inset-0 z-[70] bg-white">
            <GuruPaketSoal
              courseId={selectedCourse.id}
              defaultBatchId={selectedCourse.batch_id}
              defaultLevel={selectedCourse.level}
              embedded
              onBack={() => {
                setShowPaketManager(false)
                refreshQuizPakets()
              }}
            />
          </div>
        )}

        {/* Course Modal */}
        {showCourseModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center pt-[5vh] pb-8 px-4 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
                <h3 className="font-bold text-gray-900">{editingCourse ? 'Edit Kursus' : 'Tambah Kursus'}</h3>
                <button onClick={() => setShowCourseModal(false)} className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors">
                  <X size={18} className="text-gray-400" />
                </button>
              </div>
              <div className="p-5 space-y-4">
                {!editingCourse && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1.5">Berdasarkan Kelas & Pertemuan</label>
                      <select value={selectedKelasId} onChange={e => onSelectKelas(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]">
                        <option value="" disabled>Pilih Kelas...</option>
                        {kelasSaya.map(k => (
                          <option key={k.id} value={k.id}>
                            {k.nama_kelas} · Level {k.level ?? '-'} ({k.tanggal_mulai_formatted || k.tanggal_mulai} – {k.tanggal_selesai_formatted || k.tanggal_selesai}, {k.total_pertemuan} pertemuan)
                          </option>
                        ))}
                      </select>
                      {selectedKelasId && (
                        <div className="mt-2 rounded-lg bg-[#0069b0]/5 border border-[#0069b0]/20 px-3.5 py-2.5 flex items-start gap-2">
                          <History size={14} className="text-[#0069b0] shrink-0 mt-0.5" />
                          <div className="text-[11px] text-gray-600">
                            <p className="font-bold text-gray-800">Pelajaran akan dibuat otomatis per pertemuan</p>
                            <p>Kursus dibuat dari kelas ini, lalu 1 pelajaran dibuat untuk tiap tanggal pertemuan ({kelasSaya.find(k => String(k.id) === selectedKelasId)?.total_pertemuan} pelajaran). Anda tinggal isi materi tiap pelajaran.</p>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="border-t border-gray-100" />
                  </>
                )}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Judul Kursus <span className="text-red-500">*</span></label>
                  <input type="text" value={courseForm.title} onChange={e => setCourseForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]"
                    placeholder="Masukkan judul kursus" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Deskripsi</label>
                  <div className="relative">
                    {uploading && (
                      <div className="absolute inset-0 z-10 bg-white/70 flex items-center justify-center rounded-lg">
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          <div className="w-4 h-4 border-2 border-gray-300 border-t-[#0069b0] rounded-full animate-spin" />
                          Mengupload...
                        </div>
                      </div>
                    )}
                    <ReactQuill ref={quillRef} value={courseForm.description}
                      onChange={value => setCourseForm(f => ({ ...f, description: value }))}
                      modules={quillModules} formats={quillFormats} theme="snow"
                      placeholder="Deskripsi kursus"
                      className="[&_.ql-editor]:min-h-[120px] [&_.ql-editor]:text-sm [&_.ql-container]:rounded-b-lg [&_.ql-toolbar]:rounded-t-lg [&_.ql-toolbar]:border-gray-300 [&_.ql-container]:border-gray-300" />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Level</label>
                    <select value={courseForm.level} onChange={e => setCourseForm(f => ({ ...f, level: e.target.value }))}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]">
                      <option value="">Pilih Level</option>
                      {(batchLevels[Number(courseForm.batch_id)] || []).map(lvl => (
                        <option key={lvl} value={lvl}>Level {lvl}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Batch <span className="text-red-500">*</span></label>
                    <select value={courseForm.batch_id} onChange={e => setCourseForm(f => ({ ...f, batch_id: e.target.value, level: '' }))}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]">
                      <option value="">Pilih Batch</option>
                      {batches.map(b => <option key={b.id} value={b.id}>{b.nama_batch}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Urutan</label>
                    <input type="number" value={courseForm.sort} onChange={e => setCourseForm(f => ({ ...f, sort: e.target.value }))}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Status</label>
                    <select value={courseForm.status} onChange={e => setCourseForm(f => ({ ...f, status: e.target.value }))}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]">
                      <option value="aktif">Aktif</option>
                      <option value="nonaktif">Nonaktif</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Gambar Cover</label>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 px-4 py-2.5 border border-gray-300 rounded-lg text-xs text-gray-600 hover:bg-gray-50 cursor-pointer transition-colors">
                      <ImageIcon size={15} /> Pilih Gambar
                      <input type="file" accept="image/*" className="hidden"
                        onChange={e => {
                          const file = e.target.files?.[0]
                          if (file) { setImageFile(file); setImagePreview(URL.createObjectURL(file)) }
                        }} />
                    </label>
                    {imagePreview && (
                      <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-gray-200">
                        <img src={imagePreview} alt="" className="w-full h-full object-cover" />
                        <button onClick={() => { setImageFile(null); setImagePreview(null) }}
                          className="absolute top-0 right-0 bg-black/50 rounded-full p-0.5">
                          <X size={8} className="text-white" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">File Materi <span className="text-[10px] text-gray-400 font-normal">(PDF, Word, Excel, PPT, Gambar)</span></label>
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 border border-gray-300 rounded-lg text-xs text-gray-600 hover:bg-gray-50 cursor-pointer transition-colors">
                    <Plus size={14} /> Tambah File
                    <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.jpg,.jpeg,.png" className="hidden" multiple
                      onChange={e => {
                        if (e.target.files) setPendingFiles(prev => [...prev, ...Array.from(e.target.files!)])
                      }} />
                  </label>
                  {pendingFiles.length > 0 && (
                    <div className="mt-2 border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-40 overflow-y-auto">
                      {pendingFiles.map((f, i) => (
                        <div key={i} className="flex items-center gap-3 px-3 py-2">
                          <FileText size={14} className="text-gray-400 shrink-0" />
                          <p className="text-xs text-gray-700 truncate flex-1">{f.name}</p>
                          <button onClick={() => setPendingFiles(prev => prev.filter((_, idx) => idx !== i))}
                            className="p-1 rounded text-gray-400 hover:text-red-500"><Trash2 size={13} /></button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="px-5 py-4 border-t border-gray-200 flex justify-end gap-3">
                <button onClick={() => setShowCourseModal(false)}
                  className="rounded-lg border border-gray-300 px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                  Batal
                </button>
                <button onClick={handleSaveCourse} disabled={savingCourse}
                  className="rounded-lg bg-[#0069b0] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#004d7a] transition disabled:opacity-50 flex items-center gap-1.5">
                  {savingCourse ? 'Menyimpan...' : editingCourse ? 'Simpan' : 'Buat Kursus'}
                </button>
              </div>
            </div>
          </div>
        )}

        {showAkumulasi && (
          <CourseAccumulationModal
            courseId={selectedCourse.id}
            courseTitle={selectedCourse.title}
            pakets={coursePakets.map(p => ({ id: p.id, title: p.title }))}
            fetchResults={(id) => guruQuizApi.results(id)}
            onClose={() => setShowAkumulasi(false)}
          />
        )}

        <KaryawanBottomNav
          activeTab="home"
          absenStatus="belum"
          hasJadwal={false}
          homeHref="/guru-dashboard"
          jadwalHref="/guru-dashboard"
          laporanHref="/guru-dashboard"
          profilHref="/guru-profil"
        />
      </div>
    )
  }

  // ==================== COURSE LIST VIEW ====================
  return (
    <div className="min-h-screen bg-[#F4F5F8] pb-28">
      {/* ===== HERO HEADER ===== */}
      <header className="relative overflow-hidden rounded-b-[28px] bg-gradient-to-br from-[#0079c9] via-[#0069b0] to-[#00426f] px-4 pt-6 pb-20">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/[0.07]" />
        <div className="pointer-events-none absolute -left-10 bottom-0 h-40 w-40 rounded-full bg-white/[0.05]" />

        <div className="relative mx-auto max-w-5xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-2 ring-white/25">
                <BookOpen size={22} className="text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold leading-tight text-white">Kelas Mendunia</h1>
                <p className="text-xs font-medium text-white/70">Kelola kursus & pertemuan Anda</p>
              </div>
            </div>
            <button onClick={openRankModal}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-yellow-400 px-3.5 py-2 text-[11px] font-bold text-[#3b2f00] shadow-md shadow-black/10 transition hover:bg-yellow-300 active:scale-95">
              <Trophy size={14} /> Rank
            </button>
          </div>

          {/* Search */}
          <div className="relative mt-5">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8B90A0]" />
            <input type="text" placeholder="Cari kursus..." value={search} onChange={e => setSearch(e.target.value)}
              className="w-full rounded-2xl border-0 bg-white py-3 pl-10 pr-10 text-sm text-[#14182B] shadow-lg shadow-black/10 placeholder:text-[#8B90A0] focus:outline-none focus:ring-2 focus:ring-yellow-300" />
            {search && (
              <button onClick={() => setSearch('')} aria-label="Hapus pencarian"
                className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#F4F5F8] text-[#8B90A0] hover:text-[#14182B]">
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="relative mx-auto -mt-12 max-w-5xl space-y-5 px-4">
        {/* ===== STATS ===== */}
        <div className="grid grid-cols-3 divide-x divide-[#F0F1F5] rounded-2xl border border-[#E5E7EF] bg-white py-4 shadow-[0_10px_30px_rgba(15,23,42,0.08)]">
          {[
            { label: 'Berlangsung', value: sedangBerlangsungCount, icon: PlayCircle, tone: 'text-emerald-600' },
            { label: 'Diajar Anda', value: diajarCount, icon: BookOpen, tone: 'text-[#0069b0]' },
            { label: 'Hanya Baca', value: hanyaBacaCount, icon: Eye, tone: 'text-slate-500' },
          ].map(s => (
            <div key={s.label} className="flex flex-col items-center px-2 text-center">
              <s.icon size={16} className={s.tone} />
              <p className="mt-1.5 text-xl font-bold tabular-nums text-[#14182B]">{s.value}</p>
              <p className="text-[10px] font-semibold leading-tight text-[#8B90A0]">{s.label}</p>
            </div>
          ))}
        </div>

        {/* ===== ACTIONS: FILTER + SYNC ===== */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[#E5E7EF] bg-white p-1">
            {([
              { key: 'berlangsung' as const, label: 'Berlangsung', count: sedangBerlangsungCount },
              { key: 'all' as const, label: 'Semua Kursus', count: courses.length },
            ]).map(f => {
              const active = listFilter === f.key
              return (
                <button key={f.key} onClick={() => setListFilter(f.key)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-colors ${
                    active ? 'bg-[#0069b0] text-white shadow-sm' : 'text-[#4B5063] hover:bg-[#F4F5F8]'
                  }`}>
                  {f.key === 'berlangsung' && (
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? 'animate-pulse bg-white' : 'bg-emerald-500'}`} />
                  )}
                  {f.label}
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${active ? 'bg-white/20' : 'bg-[#F4F5F8] text-[#8B90A0]'}`}>{f.count}</span>
                </button>
              )
            })}
          </div>

          <button onClick={handleSyncKehadiran} disabled={syncingKehadiran}
            className="flex w-full items-center gap-3 rounded-2xl border border-[#E5E7EF] bg-white px-4 py-3 text-left transition hover:border-emerald-300 active:scale-[0.99] disabled:opacity-60">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CalendarCheck size={17} className={syncingKehadiran ? 'animate-pulse' : ''} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-[#14182B]">{syncingKehadiran ? 'Menyinkronkan kehadiran...' : 'Sinkronisasi Kehadiran'}</span>
              <span className="block text-[11px] font-medium text-[#8B90A0]">Perbarui data kehadiran siswa ke LMS</span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-[#C5C8D4]" />
          </button>
        </div>

        {/* ===== COURSE LIST ===== */}
        <section>
          <div className="mb-3 flex items-end justify-between gap-3 px-1">
            <h3 className="text-[15px] font-bold text-[#14182B]">{listFilter === 'berlangsung' ? 'Sedang Berlangsung' : 'Semua Kursus'}</h3>
            <span className="text-[11px] font-semibold text-[#8B90A0]">{filtered.length} kursus</span>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D6D9E1] bg-white px-6 py-10 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F4F5F8]">
                <BookOpen size={24} className="text-[#8B90A0]" strokeWidth={1.6} />
              </div>
              <p className="text-sm font-bold text-[#14182B]">
                {search ? 'Kursus tidak ditemukan' : listFilter === 'berlangsung' ? 'Tidak ada kursus yang sedang berlangsung' : 'Belum ada kursus'}
              </p>
              <p className="mt-1 text-xs text-[#8B90A0]">
                {search ? 'Coba kata kunci lain' : listFilter === 'berlangsung' ? 'Lihat seluruh kursus di tab "Semua Kursus"' : 'Kursus dibuat otomatis saat Anda menambahkan kelas baru'}
              </p>
              {!search && listFilter === 'berlangsung' && courses.length > 0 && (
                <button onClick={() => setListFilter('all')}
                  className="mt-4 rounded-full bg-[#0069b0] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#004d7a]">
                  Lihat Semua Kursus
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filtered.map(course => {
                const courseActive = course.status === 'aktif'
                const sedangBerlangsung = !!course.is_berlangsung
                return (
                  <button key={course.id} onClick={() => courseActive ? openCourse(course) : (
                    Swal.fire({
                      icon: 'warning',
                      title: 'Kursus Ditutup',
                      text: 'Kursus ini sedang ditutup dan tidak dapat diakses saat ini.',
                      confirmButtonText: 'OK',
                      confirmButtonColor: '#0069b0',
                    })
                  )}
                    className={`group flex items-stretch gap-3 rounded-2xl border bg-white p-3 text-left transition-all ${
                      sedangBerlangsung
                        ? 'border-emerald-200 ring-1 ring-emerald-100 hover:shadow-md active:scale-[0.99]'
                        : courseActive
                          ? 'border-[#E5E7EF] hover:border-[#0069b0]/30 hover:shadow-md active:scale-[0.99]'
                          : 'cursor-not-allowed border-[#E5E7EF] opacity-70'
                    }`}>
                    {/* Cover */}
                    <div className={`relative h-[92px] w-[92px] shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-[#0E6187] to-[#1a3355] ${courseActive ? '' : 'grayscale'}`}>
                      <img src={course.image ? `${APP_URL}/storage/${course.image}` : DEFAULT_COURSE_COVER} alt="" className="h-full w-full object-cover" />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                      <span className="absolute inset-x-1.5 bottom-1.5 truncate rounded-md bg-black/50 px-1.5 py-0.5 text-center text-[10px] font-bold text-white backdrop-blur-sm">
                        {course.level ? `Level ${course.level}` : 'Umum'}
                      </span>
                      {!courseActive && (
                        <span className="absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-white">
                          <Lock size={12} />
                        </span>
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="break-words text-sm font-bold leading-snug text-[#14182B] transition-colors group-hover:text-[#0069b0]">{course.title}</h3>
                          <p className="mt-0.5 break-words text-[11px] font-medium text-[#8B90A0]">{getBatchName(course.batch_id)}</p>
                        </div>
                        {courseActive
                          ? <ChevronRight size={16} className="mt-0.5 shrink-0 text-[#C5C8D4] transition-colors group-hover:text-[#0069b0]" />
                          : <Lock size={14} className="mt-0.5 shrink-0 text-[#C5C8D4]" />}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {sedangBerlangsung ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Berlangsung
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${courseActive ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                            {courseActive ? <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> : <Lock size={9} />}
                            {courseActive ? 'Aktif' : 'Ditutup'}
                          </span>
                        )}
                        {!course.can_manage && (course.full_access ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <ShieldCheck size={10} /> Akses Penuh
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                            <Eye size={10} /> Hanya Baca
                          </span>
                        ))}
                      </div>

                      <div className="mt-auto flex items-center gap-3 pt-2 text-[11px] font-medium text-[#8B90A0]">
                        <span className="flex items-center gap-1"><ListChecks size={12} /> {course.lessons_count} {course.kelas_sensei_id ? 'pertemuan' : 'pelajaran'}</span>
                        <span className="flex items-center gap-1"><FolderOpen size={12} /> {course.files_count} file</span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Course Modal */}
      {showCourseModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center pt-[5vh] pb-8 px-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="font-bold text-gray-900">{editingCourse ? 'Edit Kursus' : 'Tambah Kursus'}</h3>
              <button onClick={() => setShowCourseModal(false)} className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors">
                <X size={18} className="text-gray-400" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {!editingCourse && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1.5">Berdasarkan Kelas & Pertemuan</label>
                    <select value={selectedKelasId} onChange={e => onSelectKelas(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]">
                      <option value="" disabled>Pilih Kelas...</option>
                      {kelasSaya.map(k => (
                        <option key={k.id} value={k.id}>
                          {k.nama_kelas} · Level {k.level ?? '-'} ({k.tanggal_mulai_formatted || k.tanggal_mulai} – {k.tanggal_selesai_formatted || k.tanggal_selesai}, {k.total_pertemuan} pertemuan)
                        </option>
                      ))}
                    </select>
                    {selectedKelasId && (
                      <div className="mt-2 rounded-lg bg-[#0069b0]/5 border border-[#0069b0]/20 px-3.5 py-2.5 flex items-start gap-2">
                        <History size={14} className="text-[#0069b0] shrink-0 mt-0.5" />
                        <div className="text-[11px] text-gray-600">
                          <p className="font-bold text-gray-800">Pelajaran akan dibuat otomatis per pertemuan</p>
                          <p>Kursus dibuat dari kelas ini, lalu 1 pelajaran dibuat untuk tiap tanggal pertemuan ({kelasSaya.find(k => String(k.id) === selectedKelasId)?.total_pertemuan} pelajaran). Anda tinggal isi materi tiap pelajaran.</p>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="border-t border-gray-100" />
                </>
              )}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Judul Kursus <span className="text-red-500">*</span></label>
                <input type="text" value={courseForm.title} onChange={e => setCourseForm(f => ({ ...f, title: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]"
                  placeholder="Masukkan judul kursus" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Deskripsi</label>
                <div className="relative">
                  {uploading && (
                    <div className="absolute inset-0 z-10 bg-white/70 flex items-center justify-center rounded-lg">
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <div className="w-4 h-4 border-2 border-gray-300 border-t-[#0069b0] rounded-full animate-spin" />
                        Mengupload...
                      </div>
                    </div>
                  )}
                  <ReactQuill ref={quillRef} value={courseForm.description}
                    onChange={value => setCourseForm(f => ({ ...f, description: value }))}
                    modules={quillModules} formats={quillFormats} theme="snow"
                    placeholder="Deskripsi kursus"
                    className="[&_.ql-editor]:min-h-[120px] [&_.ql-editor]:text-sm [&_.ql-container]:rounded-b-lg [&_.ql-toolbar]:rounded-t-lg [&_.ql-toolbar]:border-gray-300 [&_.ql-container]:border-gray-300" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Level</label>
                  <select value={courseForm.level} onChange={e => setCourseForm(f => ({ ...f, level: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]">
                    <option value="">Pilih Level</option>
                    {(batchLevels[Number(courseForm.batch_id)] || []).map(lvl => (
                      <option key={lvl} value={lvl}>Level {lvl}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Batch <span className="text-red-500">*</span></label>
                  <select value={courseForm.batch_id} onChange={e => setCourseForm(f => ({ ...f, batch_id: e.target.value, level: '' }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]">
                    <option value="">Pilih Batch</option>
                    {batches.map(b => <option key={b.id} value={b.id}>{b.nama_batch}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Urutan</label>
                  <input type="number" value={courseForm.sort} onChange={e => setCourseForm(f => ({ ...f, sort: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Status</label>
                  <select value={courseForm.status} onChange={e => setCourseForm(f => ({ ...f, status: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-[#0069b0] focus:outline-none focus:ring-1 focus:ring-[#0069b0]">
                    <option value="aktif">Aktif</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Gambar Cover</label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 px-4 py-2.5 border border-gray-300 rounded-lg text-xs text-gray-600 hover:bg-gray-50 cursor-pointer transition-colors">
                    <ImageIcon size={15} /> Pilih Gambar
                    <input type="file" accept="image/*" className="hidden"
                      onChange={e => {
                        const file = e.target.files?.[0]
                        if (file) { setImageFile(file); setImagePreview(URL.createObjectURL(file)) }
                      }} />
                  </label>
                  {imagePreview && (
                    <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-gray-200">
                      <img src={imagePreview} alt="" className="w-full h-full object-cover" />
                      <button onClick={() => { setImageFile(null); setImagePreview(null) }}
                        className="absolute top-0 right-0 bg-black/50 rounded-full p-0.5">
                        <X size={8} className="text-white" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">File Materi <span className="text-[10px] text-gray-400 font-normal">(PDF, Word, Excel, PPT, Gambar)</span></label>
                <label className="inline-flex items-center gap-2 px-4 py-2.5 border border-gray-300 rounded-lg text-xs text-gray-600 hover:bg-gray-50 cursor-pointer transition-colors">
                  <Plus size={14} /> Tambah File
                  <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.jpg,.jpeg,.png" className="hidden" multiple
                    onChange={e => {
                      if (e.target.files) setPendingFiles(prev => [...prev, ...Array.from(e.target.files!)])
                    }} />
                </label>
                {pendingFiles.length > 0 && (
                  <div className="mt-2 border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-40 overflow-y-auto">
                    {pendingFiles.map((f, i) => (
                      <div key={i} className="flex items-center gap-3 px-3 py-2">
                        <FileText size={14} className="text-gray-400 shrink-0" />
                        <p className="text-xs text-gray-700 truncate flex-1">{f.name}</p>
                        <button onClick={() => setPendingFiles(prev => prev.filter((_, idx) => idx !== i))}
                          className="p-1 rounded text-gray-400 hover:text-red-500"><Trash2 size={13} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="px-5 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowCourseModal(false)}
                className="rounded-lg border border-gray-300 px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                Batal
              </button>
              <button onClick={handleSaveCourse} disabled={savingCourse}
                className="rounded-lg bg-[#0069b0] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#004d7a] transition disabled:opacity-50 flex items-center gap-1.5">
                {savingCourse ? 'Menyimpan...' : editingCourse ? 'Simpan' : 'Buat Kursus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== RANK MODAL ==================== */}
      {showRankModal && (
        <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={() => setShowRankModal(false)}>
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-400/10 flex items-center justify-center">
                  <Trophy size={18} className="text-amber-500" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-gray-900">Rank Quiz</h2>
                  <p className="text-[10px] text-gray-400 font-medium">Peringkat kandidat per quiz</p>
                </div>
              </div>
              <button onClick={() => setShowRankModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-400 transition-colors">
                <X size={18} />
              </button>
            </div>

            <div className="p-5">
              {rankLoading ? (
                <div className="flex items-center justify-center py-10">
                  <div className="w-6 h-6 border-2 border-[#0069b0] border-t-transparent rounded-full animate-spin" />
                </div>
              ) : rankData.length === 0 ? (
                <div className="text-center py-10">
                  <div className="w-14 h-14 rounded-2xl bg-gray-50 flex items-center justify-center mx-auto mb-3">
                    <Trophy size={24} className="text-gray-300" />
                  </div>
                  <p className="text-sm font-semibold text-gray-500">Belum ada quiz</p>
                  <p className="text-xs text-gray-400 mt-1">Belum ada quiz aktif untuk menampilkan peringkat</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {rankData.map(paket => (
                    <div key={paket.paket_id} className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                      <div className="bg-gradient-to-r from-[#0E6187] to-[#1a3355] px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{paket.title}</p>
                            <p className="text-[9.5px] text-white/60 mt-0.5 flex items-center gap-1">
                              <span className="truncate">{[paket.course, paket.level && `Level ${paket.level}`].filter(Boolean).join(' · ') || '-'}</span>
                              {paket.max_score != null && <span className="shrink-0 font-semibold">· Max {paket.max_score} poin</span>}
                            </p>
                          </div>
                          <span className="shrink-0 flex items-center gap-1 bg-white/15 text-white text-[9.5px] font-bold px-2 py-1 rounded-md">
                            <Users size={12} /> {paket.participants}
                          </span>
                        </div>
                      </div>

                      {paket.entries.length === 0 ? (
                        <p className="px-4 py-4 text-[11px] text-slate-400 text-center">Belum ada kandidat yang mengerjakan</p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {paket.entries.map(e => (
                            <div key={e.siswa_id} className="flex items-center gap-3 px-4 py-2.5">
                              <span className={`w-6 h-6 shrink-0 rounded-md flex items-center justify-center text-[10px] font-bold ${rankStylesGuru(e.rank)}`}>
                                {e.rank}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-[11.5px] font-semibold text-slate-800 truncate">{e.nama}</p>
                                <p className="text-[9.5px] text-slate-400">
                                  {[e.cabang, e.batch, e.level != null && `Level ${e.level}`].filter(Boolean).join(' · ') || '-'}
                                </p>
                              </div>
                              <span className="shrink-0 rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-white">{e.best_score}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <KaryawanBottomNav
        activeTab="home"
        absenStatus="belum"
        hasJadwal={false}
        homeHref="/guru-dashboard"
        jadwalHref="/guru-dashboard"
        laporanHref="/guru-dashboard"
        profilHref="/guru-profil"
      />
    </div>
  )
}
