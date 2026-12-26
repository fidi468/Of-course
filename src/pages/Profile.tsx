
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { authErrorKey } from '../lib/authErrors'
import { formatDMY } from '../lib/azDate'
import { fileToAvatarDataUrl } from '../lib/avatarImage'
import { skillName, skillCategory } from '../lib/skillI18n'
import {
  avatarModerationErrorText,
  precheckDisplayName,
  nameRejectedMessage,
  nameModerationErrorText,
} from '../lib/moderationClient'
import SkillModals, {
  type SkillData,
  type SkillProposal,
} from '../components/SkillModals'
import AvailabilityEditor from '../components/AvailabilityEditor'
import AvailabilityDatesEditor from '../components/AvailabilityDatesEditor'
import AchievementsSection from '../components/AchievementsSection'
import GoalsSection from '../components/GoalsSection'
import StartingCreditsBanner from '../components/StartingCreditsBanner'
import ReferralCard from '../components/ReferralCard'
import MentorBadgeCard from '../components/MentorBadgeCard'
import AccountDeletion from '../components/AccountDeletion'
import NotificationSettings from '../components/NotificationSettings'
import ChatPrivacySettings from '../components/ChatPrivacySettings'
import { Skeleton, SkeletonRow, SkeletonStatCard } from '../components/Skeleton'
import { emitDataChanged } from '../lib/dataEvents'

type ProfileRow = {
  full_name: string
  bio: string | null
  avatar_url: string | null
  university: string | null
  credit_balance: number
  is_admin: boolean | null
}

type SkillType = 'teach' | 'learn'

type MySkill = {
  id: number
  type: SkillType
  level: string | null
  description: string | null
  is_active: boolean
  skills: { id: number; name: string; category: string } | null
}

type SkillCatalogItem = { id: number; name: string; category: string }

type ReviewRow = {
  id: number
  rating: number
  comment: string | null
  created_at: string
  reviewer: { id: string; full_name: string; avatar_url: string | null } | null
  skill: { id: number; name: string } | null
}

type PageStats = {
  teachingHours: number
  learningHours: number
  completedSessions: number
}

// Portfolio elementinin növü (İnkişaf Planı II.2)
type PortfolioKind =
  | 'certificate'
  | 'diploma'
  | 'github'
  | 'portfolio'
  | 'project'
  | 'other'

type PortfolioItem = {
  id: number
  title: string
  kind: PortfolioKind
  url: string | null
  description: string | null
  issued_at: string | null
  created_at: string
}

// Növə görə badge rəngləri (dizayn sistemi — purple/pink palitrası)
const PORTFOLIO_KIND_BADGE: Record<PortfolioKind, string> = {
  certificate: 'bg-purple-50 text-purple-600',
  diploma: 'bg-blue-50 text-blue-700',
  github: 'bg-gray-100 text-gray-700',
  portfolio: 'bg-pink-50 text-pink-700',
  project: 'bg-green-50 text-green-700',
  other: 'bg-gray-50 text-gray-500',
}

const REVIEWS_SQL_FILE = 'src/database/03_reviews.sql'

// Dil kodu → toLocaleString locale kodu
// --- Supabase sorğu helper-ləri (setState yoxdur — komponent xaricində təmiz funksiyalar) ---

function fetchProfile(userId: string) {
  return supabase
    .from('profiles')
    .select('full_name, bio, avatar_url, university, credit_balance, is_admin')
    .eq('id', userId)
    .single()
}

function fetchMySkills(userId: string) {
  return supabase
    .from('user_skills')
    .select('id, type, level, description, is_active, skills(id, name, category)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
}

function fetchSkillCatalog() {
  return supabase
    .from('skills')
    .select('id, name, category')
    .order('category', { ascending: true })
    .order('name', { ascending: true })
}

function fetchCreditStats(userId: string) {
  return supabase
    .from('credit_transactions')
    .select('type, amount')
    .eq('user_id', userId)
}

function fetchCompletedSessionCount(userId: string) {
  return supabase
    .from('lesson_requests')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'completed')
    .or(`requester_id.eq.${userId},teacher_id.eq.${userId}`)
}

function fetchMyReviews(userId: string) {
  return supabase
    .from('reviews')
    .select(`
      id,
      rating,
      comment,
      created_at,
      reviewer:profiles!reviews_reviewer_id_fkey (
        id,
        full_name,
        avatar_url
      ),
      skill:skills (
        id,
        name
      )
    `)
    .eq('teacher_id', userId)
    .order('created_at', { ascending: false })
    .limit(6)
}

function fetchPortfolio(userId: string) {
  return supabase
    .from('teacher_portfolios')
    .select('id, title, kind, url, description, issued_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
}

function initialsOf(fullName: string) {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('') || 'U'
}

/**
 * Avatar moderasiya vəziyyəti piltəsi — yalnız sahibin öz profilində görünür.
 * Yoxdur/null → heç nə göstərilmir (adi istifadəçini narahat etmir).
 */
function AvatarModBadge({
  status,
  t,
}: {
  status: string | null
  t: (key: string) => string
}) {
  if (status === 'pending_review') {
    return (
      <p className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700">
        ⏳ {t('profile.avatar.pendingModeration')}
      </p>
    )
  }
  if (status === 'rejected') {
    return (
      <p className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-semibold text-red-600">
        ⚠ {t('profile.avatar.rejectedModeration')}
      </p>
    )
  }
  return null
}

// Səviyyənin DB dəyərini i18n açarına çevirir (beginner → profile.levelBeginner)
function levelKey(level: string) {
  if (level === 'beginner') return 'profile.levelBeginner'
  if (level === 'intermediate') return 'profile.levelIntermediate'
  if (level === 'advanced') return 'profile.levelAdvanced'
  return null
}

function Profile() {
  const { user, signOut, updatePassword } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()


  const [profile, setProfile] = useState<ProfileRow | null>(null)
  const [mySkills, setMySkills] = useState<MySkill[]>([])
  const [stats, setStats] = useState<PageStats>({
    teachingHours: 0,
    learningHours: 0,
    completedSessions: 0,
  })
  const [reviews, setReviews] = useState<ReviewRow[] | null>(null)
  const [reviewsAvailable, setReviewsAvailable] = useState(false)

  // Portfolio və sertifikatlar (İnkişaf Planı II.2 — 25_teacher_portfolios.sql)
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([])
  const [portfolioModal, setPortfolioModal] = useState(false)
  const [editingPortfolio, setEditingPortfolio] = useState<PortfolioItem | null>(null)
  const [pfTitle, setPfTitle] = useState('')
  const [pfKind, setPfKind] = useState<PortfolioKind>('certificate')
  const [pfUrl, setPfUrl] = useState('')
  const [pfDescription, setPfDescription] = useState('')
  const [pfIssuedAt, setPfIssuedAt] = useState('')
  const [portfolioSaving, setPortfolioSaving] = useState(false)
  const [portfolioError, setPortfolioError] = useState('')
  const [busyPortfolioId, setBusyPortfolioId] = useState<number | null>(null)

  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')

  // Bacarıq tabları: Öyrətdiklərim / Öyrəndiklərim
  const [activeTab, setActiveTab] = useState<SkillType>('teach')

  // Bacarıq əməliyyatları
  const [catalog, setCatalog] = useState<SkillCatalogItem[]>([])
  const [busySkillId, setBusySkillId] = useState<number | null>(null)

  // Modallar
  const [profileModal, setProfileModal] = useState(false)
  const [editFullName, setEditFullName] = useState('')
  const [editBio, setEditBio] = useState('')
  const [editAvatarUrl, setEditAvatarUrl] = useState('')
  const [editUniversity, setEditUniversity] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState('')

  // Profil şəkli yükləmə (yalnız qalereya — Bug #4: web-də "Kamera ilə çək"
  // xarici kameraya giriş dəstəkləmirdi, silindi; mobil cihazda da qalereya
  // seçimi accept="image/*" ilə işləyir)
  const galleryInputRef = useRef<HTMLInputElement | null>(null)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [avatarError, setAvatarError] = useState('')

  // Avatar moderasiya vəziyyəti (42_content_moderation.sql):
  // avatar_moderations-da ən son namizədin statusu — sahibi RLS ilə görür
  const [avatarMod, setAvatarMod] = useState<{
    status: string
    reason: string | null
  } | null>(null)

  const [editSkill, setEditSkill] = useState<MySkill | null>(null)
  const [editLevel, setEditLevel] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [skillSaving, setSkillSaving] = useState(false)
  const [skillError, setSkillError] = useState('')

  const [addModal, setAddModal] = useState(false)
  // Navbar "Bacarıq paylaş" düyməsi /profile?add=1 ilə gəlir —
  // modalın açıqlığı URL-dən törəmiş (derived) halda hesablanır
  const addParam = searchParams.get('add') === '1'
  const addModalOpen = addModal || addParam
  // SkillModals-ın başlanğıc rejimi — profilin aktiv tab-ı ilə açılır
  const [addType, setAddType] = useState<SkillType>('teach')

  const [pwdModal, setPwdModal] = useState(false)
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [pwdSaving, setPwdSaving] = useState(false)
  const [pwdError, setPwdError] = useState('')
  const [pwdSuccess, setPwdSuccess] = useState('')

  // Bacarıq siyahısını səssiz yeniləyir (əməliyyatlardan sonra).
  // Bug #7: dəyişiklik bütün səhifəyə xəbər verilir — StartingCreditsBanner
  // və digər asılı komponentlər DƏRHAL yenilənir, "tamamlanmadı" köhnə
  // vəziyyəti qalmır.
  const reloadSkills = useCallback(async () => {
    if (!user) return

    const { data, error } = await fetchMySkills(user.id)

    if (error) {
      setPageError(error.message)
      return
    }

    setMySkills(((data ?? []) as unknown) as MySkill[])
    emitDataChanged('skills')
  }, [user])

  // Portfolio siyahısını səssiz yeniləyir (əməliyyatlardan sonra)
  const reloadPortfolio = useCallback(async () => {
    if (!user) return

    const { data, error } = await fetchPortfolio(user.id)

    if (error) {
      setPageError(error.message)
      return
    }

    setPortfolio(((data ?? []) as unknown) as PortfolioItem[])
  }, [user])

  // react.dev tövsiyəsi: bütün setState çağırışları await-dən SONRA olur
  useEffect(() => {
    if (!user) return

    let ignore = false
    const userId = user.id

    async function loadAll() {
      setLoading(true)
      setPageError('')

      try {
        const [profileRes, skillsRes, statsRes, sessionsRes, reviewsRes, portfolioRes, avatarModRes] =
          await Promise.all([
            fetchProfile(userId),
            fetchMySkills(userId),
            fetchCreditStats(userId),
            fetchCompletedSessionCount(userId),
            fetchMyReviews(userId),
            fetchPortfolio(userId),
            // Avatar moderasiya namizədi — cədvəl mövcud deyilsə xəta etibarsızdır
            supabase
              .from('avatar_moderations')
              .select('status, moderation_reason, created_at')
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle(),
          ])

        if (ignore) return

        if (profileRes.error) throw profileRes.error

        setProfile(profileRes.data as unknown as ProfileRow)
        setMySkills(((skillsRes.data ?? []) as unknown) as MySkill[])

        const transactions = statsRes.data ?? []
        const teachingHours = transactions
          .filter(item => item.type === 'lesson_earned')
          .reduce((sum, item) => sum + item.amount, 0)
        const learningHours = transactions
          .filter(item => item.type === 'lesson_spent')
          .reduce((sum, item) => sum + Math.abs(item.amount), 0)
        const completedSessions = sessionsRes.error
          ? 0
          : sessionsRes.count ?? 0

        setStats({ teachingHours, learningHours, completedSessions })

        // reviews cədvəli mövcud deyilsə səhifə dağılmasın — boş vəziyyət göstərilir
        if (reviewsRes.error) {
          setReviews(null)
          setReviewsAvailable(false)
        } else {
          setReviews((reviewsRes.data ?? []) as unknown as ReviewRow[])
          setReviewsAvailable(true)
        }

        // Portfolio cədvəli mövcud deyilsə səhifə dağılmasın — boş siyahı
        setPortfolio(
          portfolioRes.error
            ? []
            : ((portfolioRes.data ?? []) as unknown as PortfolioItem[])
        )

        // Avatar moderasiya vəziyyəti (pending/rejected — köhnə şəkil qalır)
        if (!avatarModRes.error && avatarModRes.data) {
          const m = avatarModRes.data as { status: string; moderation_reason: string | null }
          setAvatarMod({ status: m.status, reason: m.moderation_reason })
        } else if (!avatarModRes.error) {
          setAvatarMod(null)
        }
      } catch (err: unknown) {
        if (ignore) return

        setPageError(
          err instanceof Error ? err.message : t('profile.loadFailed')
        )
      } finally {
        if (!ignore) setLoading(false)
      }
    }

    void loadAll()

    return () => {
      ignore = true
    }
  }, [user, t])

  // Bacarıq katalogu modal açılanda (düymədən VƏ YA ?add=1 linkindən) yüklənsin
  useEffect(() => {
    if (!addModalOpen || catalog.length > 0) return

    let ignore = false

    fetchSkillCatalog().then(({ data, error }) => {
      if (ignore) return

      if (error) {
        setPageError(error.message)
        return
      }

      setCatalog(((data ?? []) as unknown) as SkillCatalogItem[])
    })

    return () => {
      ignore = true
    }
  }, [addModalOpen, catalog.length])

  const teachSkills = useMemo(
    () => mySkills.filter(item => item.type === 'teach'),
    [mySkills]
  )

  const learnSkills = useMemo(
    () => mySkills.filter(item => item.type === 'learn'),
    [mySkills]
  )

  const tabSkills = activeTab === 'teach' ? teachSkills : learnSkills

  function openEditProfileModal() {
    if (!profile) return

    setEditFullName(profile.full_name)
    setEditBio(profile.bio ?? '')
    setEditAvatarUrl(profile.avatar_url ?? '')
    setEditUniversity(profile.university ?? '')
    setProfileError('')
    setAvatarError('')
    setProfileModal(true)
  }

  // Qalereyadan seçilmiş faylı emal edir və data URL yaratdıqdan
  // sonra redaktə formasına qoyur — save düyməsi basılanda bazaya yazılır
  async function handleAvatarFile(file: File | undefined | null) {
    if (!file) return

    setAvatarBusy(true)
    setAvatarError('')

    const result = await fileToAvatarDataUrl(file)

    if (result.ok) {
      setEditAvatarUrl(result.dataUrl)
    } else if (result.reason === 'invalid') {
      setAvatarError(t('profile.avatar.invalidFile'))
    } else if (result.reason === 'tooLarge') {
      setAvatarError(t('profile.avatar.tooLarge'))
    } else {
      setAvatarError(t('profile.avatar.processingError'))
    }

    // Eyni faylı yenidən seçəndə onChange baş işləsin
    if (galleryInputRef.current) galleryInputRef.current.value = ''

    setAvatarBusy(false)
  }

  function openEditSkillModal(skill: MySkill) {
    setEditSkill(skill)
    setEditLevel(skill.level ?? 'beginner')
    setEditDescription(skill.description ?? '')
    setSkillError('')
  }

  function openAddModal(type: SkillType) {
    setAddType(type)
    setAddModal(true)
  }

  function closeAllSkillModals() {
    setEditSkill(null)
    setAddModal(false)
    setSkillError('')

    if (addParam) {
      setSearchParams({}, { replace: true })
    }
  }

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    if (!user || !profile) return

    const newAvatar = editAvatarUrl.trim()
    const oldAvatar = profile.avatar_url ?? ''
    const avatarChanged = newAvatar !== oldAvatar

    setProfileSaving(true)
    setProfileError('')

    try {
      // AD MODERASİYASI ÖNBAXIŞI (45_name_moderation.sql): qərar server
      // tərəfindədir (guard trigger); burada yalnız aydın mesaj göstərilir.
      if (editFullName.trim() !== profile.full_name) {
        const nameVerdict = await precheckDisplayName(editFullName)
        if (nameVerdict && nameVerdict.status === 'rejected') {
          setProfileError(nameRejectedMessage(nameVerdict, t))
          return
        }
      }
      let avatarToSave: string | null = newAvatar || null
      let pendingAvatar = false

      if (avatarChanged && newAvatar && !newAvatar.startsWith('data:')) {
        // Xarici linklər moderasiya keçə bilməz (həqiqətən host olunan məzmunu
        // yoxlamaq mümkün deyil) → guard trigger də bloklayır; aydın mesaj
        setProfileError(t('profile.avatar.externalUrlBlocked'))
        return
      }

      if (avatarChanged && newAvatar.startsWith('data:')) {
        // Yeni şəkil → PRIVATE staging (server: format + MAGIC BYTES + ölçü).
        // FAIL-SAFE: təsdiq olunana qədər köhnə şəkil qalır.
        const { data: mod, error: modError } = await supabase.rpc(
          'submit_avatar_for_moderation',
          { p_image_data_url: newAvatar }
        )

        if (modError) {
          setProfileError(avatarModerationErrorText(modError.message, t))
          return
        }

        const st =
          (mod as { status?: string } | null)?.status ?? 'pending_review'
        if (st === 'pending_review') {
          pendingAvatar = true
          // profiles.avatar_url DƏYİŞMİR — köhnə şəkil yayında qalır
          avatarToSave = oldAvatar || null
        }
        // st === 'approved' (eyni şəkil əvvəllər təsdiqlənib) → RPC avatar_url-i
        // artıq yazdı; avatarToSave = newAvatar DB-dəki ilə eynidir → guard keçir
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: editFullName.trim(),
          bio: editBio.trim() || null,
          avatar_url: avatarToSave,
          university: editUniversity.trim() || null,
        })
        .eq('id', user.id)

      if (error) {
        // Guard trigger ad rəddi → aydın lokalizə mesaj (migrasiya 45)
        const serverMsg = typeof error.message === 'string' ? error.message : ''
        if (serverMsg.includes('ofcourse_name_rejected')) {
          setProfileError(nameModerationErrorText(serverMsg, t))
        } else {
          setProfileError(avatarModerationErrorText(serverMsg, t))
        }
        return
      }

      setProfile({
        ...profile,
        full_name: editFullName.trim(),
        bio: editBio.trim() || null,
        avatar_url: avatarToSave,
        university: editUniversity.trim() || null,
      })
      setProfileModal(false)
      // Bug #7: profil (bio/avatar) dəyişdi — banner və s. dərhal yeniləsin
      emitDataChanged('profile')

      if (pendingAvatar) {
        // Namizəd statusunu yenidən oxu — profil başlığında ⏳ not göstəriləcək
        const { data: modRow } = await supabase
          .from('avatar_moderations')
          .select('status, moderation_reason, created_at')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (modRow) {
          const m = modRow as { status: string; moderation_reason: string | null }
          setAvatarMod({ status: m.status, reason: m.moderation_reason })
        }
      }
    } catch (err: unknown) {
      setProfileError(
        err instanceof Error ? err.message : t('profile.unexpected')
      )
    } finally {
      setProfileSaving(false)
    }
  }

  async function handleSaveSkill(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    if (!editSkill) return

    setSkillSaving(true)
    setSkillError('')

    try {
      const { error } = await supabase
        .from('user_skills')
        .update({
          level: editLevel,
          description: editDescription.trim() || null,
        })
        .eq('id', editSkill.id)

      if (error) {
        setSkillError(error.message)
        return
      }

      setEditSkill(null)
      await reloadSkills()
    } catch (err: unknown) {
      setSkillError(
        err instanceof Error ? err.message : t('profile.unexpected')
      )
    } finally {
      setSkillSaving(false)
    }
  }

  // SkillModals-dan gələn məlumatı user_skills-ə yazır.
  // Uğur → modal özü bağlanır (SkillData resolve); xəta → modal göstərir
  async function handleAddSkill(data: SkillData) {
    if (!user) throw new Error(t('errors.generic'))

    const base = {
      user_id: user.id,
      skill_id: data.skillId,
      type: data.mode,
      level: data.level,
      description: data.description.trim() || null,
    }

    // experience sütunu 18_skill_proposals.sql ilə əlavə olundu;
    // hələ tətbiq olunmamış bazada xəta yaransın, o halda sütunsuz yoxlanır
    const { error } = await supabase
      .from('user_skills')
      .insert({ ...base, experience: data.experience })

    if (error) {
      if (error.message.includes('experience')) {
        const retry = await supabase.from('user_skills').insert(base)

        if (retry.error) {
          throw new Error(retry.error.message)
        }
      } else {
        throw new Error(error.message)
      }
    }

    setActiveTab(data.mode)
    setAddModal(false)

    if (addParam) {
      setSearchParams({}, { replace: true })
    }

    await reloadSkills()
  }

  // Siyahıda olmayan bacarıq üçün admin təsdiqinə təklif göndərir
  // (skill_proposals cədvəli — 18_skill_proposals.sql, RLS: yalnız öz adına)
  async function handleProposeSkill(data: SkillProposal) {
    if (!user) throw new Error(t('errors.generic'))

    const { error } = await supabase.from('skill_proposals').insert({
      proposed_by: user.id,
      name: data.name,
      category: data.category,
      description: data.description.trim() || null,
    })

    if (error) {
      throw new Error(error.message)
    }
  }

  async function handleDeleteSkill(skillId: number) {
    if (busySkillId !== null) return

    const confirmed = window.confirm(t('profile.confirmDeleteSkill'))

    if (!confirmed) return

    setBusySkillId(skillId)

    try {
      const { error } = await supabase
        .from('user_skills')
        .delete()
        .eq('id', skillId)

      if (error) {
        setPageError(error.message)
        return
      }

      await reloadSkills()
    } catch (err: unknown) {
      setPageError(
        err instanceof Error ? err.message : t('profile.unexpected')
      )
    } finally {
      setBusySkillId(null)
    }
  }

  // --- Portfolio və sertifikatlar (İnkişaf Planı II.2) ---

  function openAddPortfolioModal() {
    setEditingPortfolio(null)
    setPfTitle('')
    setPfKind('certificate')
    setPfUrl('')
    setPfDescription('')
    setPfIssuedAt('')
    setPortfolioError('')
    setPortfolioModal(true)
  }

  function openEditPortfolioModal(item: PortfolioItem) {
    setEditingPortfolio(item)
    setPfTitle(item.title)
    setPfKind(item.kind)
    setPfUrl(item.url ?? '')
    setPfDescription(item.description ?? '')
    setPfIssuedAt(item.issued_at ?? '')
    setPortfolioError('')
    setPortfolioModal(true)
  }

  function closePortfolioModal() {
    setPortfolioModal(false)
    setEditingPortfolio(null)
    setPortfolioError('')
  }

  async function handleSavePortfolio(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    if (!user) return

    const title = pfTitle.trim()

    if (!title) {
      setPortfolioError(t('profile.portfolio.errTitle'))
      return
    }

    const url = pfUrl.trim()

    // URL yalnız https/http formatında (DB-də də check constraint var)
    if (url && !/^https?:\/\/\S+$/i.test(url)) {
      setPortfolioError(t('profile.portfolio.errUrl'))
      return
    }

    setPortfolioSaving(true)
    setPortfolioError('')

    const payload = {
      title,
      kind: pfKind,
      url: url || null,
      description: pfDescription.trim() || null,
      issued_at: pfIssuedAt || null,
    }

    try {
      const { error } = editingPortfolio
        ? await supabase
            .from('teacher_portfolios')
            .update(payload)
            .eq('id', editingPortfolio.id)
            .eq('user_id', user.id)
        : await supabase
            .from('teacher_portfolios')
            .insert({ ...payload, user_id: user.id })

      if (error) {
        setPortfolioError(error.message)
        return
      }

      setPortfolioModal(false)
      setEditingPortfolio(null)
      await reloadPortfolio()
    } catch (err: unknown) {
      setPortfolioError(
        err instanceof Error ? err.message : t('profile.unexpected')
      )
    } finally {
      setPortfolioSaving(false)
    }
  }

  async function handleDeletePortfolio(itemId: number) {
    if (busyPortfolioId !== null || !user) return

    const confirmed = window.confirm(t('profile.portfolio.deleteConfirm'))

    if (!confirmed) return

    setBusyPortfolioId(itemId)

    try {
      const { error } = await supabase
        .from('teacher_portfolios')
        .delete()
        .eq('id', itemId)
        .eq('user_id', user.id)

      if (error) {
        setPageError(error.message)
        return
      }

      await reloadPortfolio()
    } catch (err: unknown) {
      setPageError(
        err instanceof Error ? err.message : t('profile.unexpected')
      )
    } finally {
      setBusyPortfolioId(null)
    }
  }

  // Bacarığı aktiv/passiv et (İnkişaf Planı III.2 — paket limitləri).
  // set_skill_active RPC limiti yoxlayır; RPC yoxdursa (22_subscriptions.sql
  // işlədilməyibsə) birbaşa update ilə davam edir.
  async function handleToggleSkill(item: MySkill) {
    if (busySkillId !== null) return

    setBusySkillId(item.id)

    try {
      const { error } = await supabase.rpc('set_skill_active', {
        p_user_skill_id: item.id,
        p_active: !item.is_active,
      })

      if (error) {
        const missing =
          error.code === '42883' || error.message.includes('does not exist')

        if (!missing) {
          setPageError(error.message)
          return
        }

        // Fallback: RPC yoxdursa birbaşa yenilə (limit yoxlanışı olmadan)
        const { error: directError } = await supabase
          .from('user_skills')
          .update({ is_active: !item.is_active })
          .eq('id', item.id)
          .eq('user_id', user!.id)

        if (directError) {
          setPageError(directError.message)
          return
        }
      }

      await reloadSkills()
    } catch (err: unknown) {
      setPageError(
        err instanceof Error ? err.message : t('profile.unexpected')
      )
    } finally {
      setBusySkillId(null)
    }
  }

  // Şifrə dəyişmə: əvvəlcə köhnə şifrə yenidən girişlə yoxlanılır,
  // uğurlu olduqdan sonra updateUser yeni şifrəni tətbiq edir
  async function handleChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    if (!user?.email) {
      setPwdError(t('errors.generic'))
      return
    }

    if (newPassword !== confirmNewPassword) {
      setPwdError(t('profile.pwdMismatch'))
      return
    }

    if (newPassword.length < 6) {
      setPwdError(t('profile.pwdShort'))
      return
    }

    setPwdSaving(true)
    setPwdError('')
    setPwdSuccess('')

    try {
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: oldPassword,
      })

      if (verifyError) {
        setPwdError(
          verifyError.code === 'invalid_credentials' ||
            verifyError.message.toLowerCase().includes('invalid login')
            ? t('profile.pwdWrongOld')
            : t(authErrorKey(verifyError))
        )
        return
      }

      const { error } = await updatePassword(newPassword)

      if (error) {
        setPwdError(t(authErrorKey(error)))
        return
      }

      setPwdSuccess(t('profile.pwdChanged'))
      setOldPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
    } catch (err: unknown) {
      setPwdError(
        err instanceof Error ? err.message : t('profile.unexpected')
      )
    } finally {
      setPwdSaving(false)
    }
  }

  function openPwdModal() {
    setOldPassword('')
    setNewPassword('')
    setConfirmNewPassword('')
    setPwdError('')
    setPwdSuccess('')
    setPwdModal(true)
  }

  async function handleSignOut() {
    const { error } = await signOut()

    if (!error) {
      navigate('/', { replace: true })
    } else {
      console.error('Sign out error:', error)
    }
  }

  const initials = useMemo(
    () => (profile?.full_name ? initialsOf(profile.full_name) : 'U'),
    [profile]
  )

  // Bug 3 — avatar şəkli yüklənməzsə (köhnə URL, şəbəkə xətası) baş
  // hərflərli fallback göstərilir; yeni avatar gələndə vəziyyət sıfırlanır.
  // React "adjust state during rendering" pattern-i (setState-in-effect yox)
  const [avatarState, setAvatarState] = useState({
    url: profile?.avatar_url ?? null,
    failed: false,
  })
  if ((profile?.avatar_url ?? null) !== avatarState.url) {
    setAvatarState({ url: profile?.avatar_url ?? null, failed: false })
  }
  const avatarLoadFailed = avatarState.failed

  const rating = useMemo(() => {
    if (!reviews || reviews.length === 0) return null

    const avg =
      reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length

    return avg.toFixed(1)
  }, [reviews])

  if (loading) {
    // Bug #1 — skeleton: profil başlığı + statistika Placeholder (mətn əvəzi)
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-sm">
          <div className="flex flex-col items-center gap-5 md:flex-row">
            <Skeleton className="h-24 w-24 rounded-full" />
            <div className="flex-1 space-y-2 text-center md:text-left">
              <Skeleton className="mx-auto h-6 w-48 md:mx-0" />
              <Skeleton className="mx-auto h-4 w-64 md:mx-0" />
              <Skeleton className="mx-auto h-3 w-40 md:mx-0" />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <SkeletonStatCard />
          <SkeletonStatCard />
          <SkeletonStatCard />
          <SkeletonStatCard />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-44 w-full rounded-2xl" />
        </div>
        <SkeletonRow lines={3} />
      </div>
    )
  }

  if (pageError && !profile) {
    return (
      <div className="rounded-3xl bg-[#faf9fd] px-4 py-20 sm:px-8">
        <div className="flex flex-col items-center justify-center gap-3 text-sm text-red-600">
          <p>{pageError}</p>
          <button
            onClick={() => window.location.reload()}
            className="rounded-xl bg-purple-600 px-5 py-2 text-white transition hover:bg-purple-700"
          >
            {t('common.tryAgain')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-3xl bg-[#faf9fd] p-4 text-[#29243A] sm:p-6 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">

        {/* 1. SƏHİFƏ BAŞLIĞI */}
        <header>
          <p className="text-sm font-semibold text-purple-500">
            OF COURSE / {t('nav.profile').toUpperCase()}
          </p>
          <h1 className="mt-2 text-3xl font-bold">
            {t('profile.title')}
          </h1>
          <p className="mt-1 text-[#89859A]">
            {t('profile.subtitle')}
          </p>
        </header>

        {pageError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-600">
            {pageError}
          </div>
        )}

        {/* 2. PROFİL BAŞLIQ KARTI */}
        <section className="rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-sm">
          <div className="flex flex-col items-center gap-5 md:flex-row md:items-center">

            {profile?.avatar_url && !avatarLoadFailed ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name || t('profile.user')}
                onError={() => setAvatarState(s => ({ ...s, failed: true }))}
                className="h-24 w-24 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-200 to-pink-200 text-2xl font-bold text-purple-700">
                {initials}
              </div>
            )}

            <div className="min-w-0 flex-1 text-center md:text-left">
              <h2 className="text-2xl font-bold">
                {profile?.full_name || t('profile.user')}
              </h2>

              {/* Avatar moderasiya vəziyyəti — yalnız sahibi üçün */}
              <div className="mt-1 md:mt-0">
                <AvatarModBadge status={avatarMod?.status ?? null} t={t} />
              </div>

              {profile?.university && (
                <p className="text-[#89859A]">
                  {profile.university}
                </p>
              )}

              {profile?.bio && (
                <p className="mt-2 text-sm text-[#89859A]">
                  {profile.bio}
                </p>
              )}

              <p className="mt-2 font-medium text-purple-500">
                {rating ? (
                  <>★★★★★ {rating} · {t('profile.reviewsCount', { count: reviews?.length ?? 0 })}</>
                ) : (
                  <span className="text-[#89859A]">{t('profile.noReviewsYet')}</span>
                )}
              </p>
            </div>

            <div className="flex flex-col items-center gap-2 md:items-end">
              {profile?.is_admin && (
                <Link
                  to="/admin"
                  className="rounded-xl bg-[#861bd2] px-5 py-3 text-center font-semibold text-white shadow-sm transition hover:bg-[#7015b5] dark:bg-[#8b5cf6] dark:hover:bg-[#7c4aec]"
                >
                  🛡 {t('profile.adminPanel')}
                </Link>
              )}
              <button
                onClick={openEditProfileModal}
                className="rounded-xl bg-purple-100 px-5 py-3 font-semibold text-purple-700 transition hover:bg-purple-200"
              >
                {t('profile.editProfile')}
              </button>
              <div className="flex items-center gap-4 text-xs">
                {Boolean(
                  user?.email &&
                    (user?.app_metadata?.provider === 'email' ||
                      (Array.isArray(user?.app_metadata?.providers) &&
                        (user.app_metadata.providers as string[]).includes('email')))
                ) && (
                  <button
                    onClick={openPwdModal}
                    className="text-[#89859A] underline transition hover:text-purple-600"
                  >
                    {t('profile.changePassword')}
                  </button>
                )}
                <button
                  onClick={handleSignOut}
                  className="text-[#89859A] underline transition hover:text-red-500"
                >
                  {t('profile.signOut')}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 3. STATİSTİKA */}
        <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            [t('profile.statTeachingHours'), `${stats.teachingHours} ${t('common.hours')}`],
            [t('profile.statLearningHours'), `${stats.learningHours} ${t('common.hours')}`],
            [t('profile.statSessions'), `${stats.completedSessions}`],
            [t('profile.statCredits'), `${profile?.credit_balance ?? 0} ${t('common.credits')}`],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-2xl border border-[#F1ECFF] bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-[#89859A]">{label}</p>
              <h3 className="mt-2 text-2xl font-bold text-purple-600">
                {value}
              </h3>
            </div>
          ))}
        </section>

        {/* 3.1 BÖYÜMƏ BLOKLARI (Growth):
            - 3 başlanğıc kredit banneri (yeni hesabda görünür)
            - Mentor nişanı (dərs keçənlərdə)
            - Referal kartı (dost dəvəti — +1 kredit) */}
        <div className="grid gap-4 md:grid-cols-2">
          <StartingCreditsBanner />
          <ReferralCard />
          <div className="md:col-span-2">
            <MentorBadgeCard />
          </div>
        </div>

        {/* 4. BACARIQLARIM */}
        <section className="rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-bold">
            {t('profile.mySkills')}
          </h2>

          <div className="mb-5 flex flex-wrap gap-3">
            {([
              ['teach', `${t('profile.tabTeach')} (${teachSkills.length})`],
              ['learn', `${t('profile.tabLearn')} (${learnSkills.length})`],
            ] as [SkillType, string][]).map(([tab, label]) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded-xl px-5 py-2 text-sm font-semibold transition ${
                  activeTab === tab
                    ? 'bg-purple-600 text-white'
                    : 'bg-purple-50 text-purple-600 hover:bg-purple-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tabSkills.length === 0 ? (
            <div className="rounded-xl bg-[#faf9fd] px-6 py-8 text-center">
              <p className="text-sm text-[#89859A]">
                {activeTab === 'teach'
                  ? t('profile.emptyTeach')
                  : t('profile.emptyLearn')}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {tabSkills.map(item => {
                const level = item.level ? levelKey(item.level) : null

                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#faf9fd] p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words font-semibold">
                          {item.skills
                            ? skillName(item.skills.name, t)
                            : t('profile.skill')}
                        </h3>
                        {item.skills?.category && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              item.type === 'teach'
                                ? 'bg-purple-50 text-purple-600'
                                : 'bg-[#FCE7F3] text-pink-700'
                            }`}
                          >
                            {skillCategory(item.skills.category, t)}
                          </span>
                        )}
                        {!item.is_active && (
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
                            {t('profile.skillPassive')}
                          </span>
                        )}
                      </div>

                      {item.level ? (
                        <p className="mt-0.5 text-xs font-medium text-purple-500">
                          {level
                            ? t('profile.levelOf', {
                                level: t(level),
                              })
                            : t('profile.levelOf', { level: item.level })}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs text-[#89859A]">
                          {t('profile.levelNotSet')}
                        </p>
                      )}

                      {item.description && (
                        <p className="mt-1 text-sm text-[#89859A]">
                          {item.description}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {/* Aktiv/Passiv düyməsi — paket limitləri (İnkişaf Planı III.2) */}
                      <button
                        onClick={() => handleToggleSkill(item)}
                        disabled={busySkillId !== null}
                        aria-label={item.is_active ? t('profile.deactivateSkill') : t('profile.activateSkill')}
                        title={item.is_active ? t('profile.deactivateSkill') : t('profile.activateSkill')}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:opacity-50 ${
                          item.is_active
                            ? 'border-purple-100 text-purple-500 hover:bg-purple-50'
                            : 'border-gray-200 bg-gray-50 text-gray-400 hover:bg-gray-100'
                        }`}
                      >
                        {item.is_active ? (
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a13.16 13.16 0 0 1-1.67 2.68" />
                            <path d="M6.61 6.61A13.526 13.526 0 0 0 1 12s4 8 11 8a9.74 9.74 0 0 0 5.39-1.61" />
                            <path d="M2 2l20 20" />
                          </svg>
                        )}
                      </button>
                      <button
                        onClick={() => openEditSkillModal(item)}
                        disabled={busySkillId !== null}
                        aria-label={t('profile.edit')}
                        title={t('profile.edit')}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-purple-100 text-purple-500 transition hover:bg-purple-50 disabled:opacity-50"
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M12 20h9" strokeLinecap="round" />
                          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                      <button
                        onClick={() => handleDeleteSkill(item.id)}
                        disabled={busySkillId !== null}
                        aria-label={t('profile.delete')}
                        title={t('profile.delete')}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-purple-100 text-red-500 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M3 6h18" strokeLinecap="round" />
                          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" strokeLinecap="round" />
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <button
            onClick={() => openAddModal(activeTab)}
            className="mt-5 font-semibold text-purple-600 transition hover:text-purple-700"
          >
            {t('profile.addSkill')}
          </button>
        </section>

        {/* 5. MÜSAİTLİK — dərs planlaşdırma üçün günlər/saatlar (Feature 1.1) */}
        <section className="rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-sm">
          <h2 className="mb-1 text-xl font-bold">
            {t('profile.availability.title')}
          </h2>
          <p className="mb-5 text-sm text-[#89859A]">
            {t('profile.availability.subtitle')}
          </p>

          <AvailabilityEditor />

          {/* Tarix üzrə müsaitlik — konkret günlər: müsait/məşğul (migrasiya 43) */}
          <div className="mt-8 border-t border-[#F1ECFF] pt-6">
            <h3 className="mb-1 text-lg font-bold">{t('availDates.title')}</h3>
            <p className="mb-4 text-sm text-[#89859A]">{t('availDates.subtitle')}</p>

            <AvailabilityDatesEditor />
          </div>
        </section>

        {/* 6. PORTFOLİO VƏ SERTİFİKATLAR (İnkişaf Planı II.2) */}
        <section className="rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-sm">
          <h2 className="mb-1 text-xl font-bold">
            {t('profile.portfolio.title')}
          </h2>
          <p className="mb-5 text-sm text-[#89859A]">
            {t('profile.portfolio.subtitle')}
          </p>

          {portfolio.length === 0 ? (
            <div className="rounded-xl bg-[#faf9fd] px-6 py-8 text-center">
              <p className="text-sm text-[#89859A]">
                {t('profile.portfolio.empty')}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {portfolio.map(item => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-xl bg-[#faf9fd] p-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{item.title}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          PORTFOLIO_KIND_BADGE[item.kind] ?? PORTFOLIO_KIND_BADGE.other
                        }`}
                      >
                        {t(`profile.portfolio.kind_${item.kind}`)}
                      </span>
                    </div>

                    {item.description && (
                      <p className="mt-1 text-sm text-[#89859A]">
                        {item.description}
                      </p>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs">
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-purple-500 underline decoration-purple-200 transition hover:text-purple-700"
                        >
                          {t('profile.portfolio.openLink')}
                          <svg
                            viewBox="0 0 24 24"
                            className="h-3.5 w-3.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <path d="M7 17 17 7" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M9 7h8v8" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </a>
                      )}

                      {item.issued_at && (
                        <span className="text-[#89859A]">
                          {formatDMY(new Date(item.issued_at))}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      onClick={() => openEditPortfolioModal(item)}
                      disabled={busyPortfolioId !== null}
                      aria-label={t('profile.edit')}
                      title={t('profile.edit')}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-purple-100 text-purple-500 transition hover:bg-purple-50 disabled:opacity-50"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 20h9" strokeLinecap="round" />
                        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleDeletePortfolio(item.id)}
                      disabled={busyPortfolioId !== null}
                      aria-label={t('profile.delete')}
                      title={t('profile.delete')}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-purple-100 text-red-500 transition hover:bg-red-50 disabled:opacity-50"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M3 6h18" strokeLinecap="round" />
                        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" strokeLinecap="round" />
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            onClick={openAddPortfolioModal}
            className="mt-5 font-semibold text-purple-600 transition hover:text-purple-700"
          >
            {t('profile.portfolio.add')}
          </button>
        </section>

        {/* 6. SON RƏYLƏR */}
        <section className="rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-bold">{t('profile.reviewsTitle')}</h2>

          {!reviewsAvailable ? (
            <div className="rounded-xl bg-[#faf9fd] p-4 text-center text-sm text-[#89859A]">
              {t('profile.reviewsMissing', { file: REVIEWS_SQL_FILE })}
            </div>
          ) : !reviews || reviews.length === 0 ? (
            <div className="rounded-xl bg-[#faf9fd] p-4 text-center text-sm text-[#89859A]">
              {t('profile.reviewsEmpty')}
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map(review => (
                <div key={review.id} className="rounded-xl bg-[#faf9fd] p-4">
                  <div className="flex items-center gap-3">
                    {review.reviewer?.avatar_url ? (
                      <img
                        src={review.reviewer.avatar_url}
                        alt={review.reviewer.full_name || t('profile.user')}
                        className="h-9 w-9 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-200 to-pink-200 text-xs font-bold text-purple-700">
                        {initialsOf(review.reviewer?.full_name || 'U')}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {review.reviewer?.full_name || t('profile.user')}
                        </span>
                        <span className="text-sm text-yellow-500">
                          {'★'.repeat(review.rating)}
                          <span className="text-gray-300">
                            {'★'.repeat(5 - review.rating)}
                          </span>
                        </span>
                      </div>
                      <span className="text-[10px] text-[#89859A]">
                        {formatDMY(new Date(review.created_at))}
                      </span>
                    </div>
                  </div>

                  {review.comment && (
                    <p className="mt-2 text-sm text-[#89859A]">
                      {review.comment}
                    </p>
                  )}

                  {review.skill?.name && (
                    <span className="mt-2 inline-block rounded-full bg-[#FCE7F3] px-2.5 py-1 text-[10px] font-semibold text-pink-700">
                      {t('profile.sessionTag', {
                        name: skillName(review.skill.name, t),
                      })}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 7. NAILİYYƏTLƏR (İnkişaf Planı — Feature 1) */}
        <AchievementsSection />

        {/* 8. TƏLİM MƏQSƏDLƏRİ (İnkişaf Planı — Feature 2) */}
        <GoalsSection />

        {/* 8.5. MƏXFİLİK → MESAJLAŞMA TƏNZİMLƏMƏLƏRİ (61 — Secure Chat System) */}
        <ChatPrivacySettings />

        {/* 9. BİLDİRİŞ TƏNZİMLƏMƏLƏRİ (58 — Smart Email Notifications) */}
        <NotificationSettings />

        {/* 10. HESAB SİLMƏ (Faza 14.7) — təhlükə zonası, iki addımlı təsdiq */}
        <AccountDeletion />

        {/* EDIT PROFILE MODAL */}
        {profileModal && (
          <div
            className="of-scroll-contain fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#29243A]/45 px-4 py-6 backdrop-blur-sm"
            onClick={() => !profileSaving && !avatarBusy && setProfileModal(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-profile-title"
              onClick={e => e.stopPropagation()}
              className="relative my-auto w-full max-w-md rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-2xl"
            >
              <h2
                id="edit-profile-title"
                className="text-xl font-bold text-[#29243A]"
              >
                {t('profile.editProfile')}
              </h2>

              <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
                {/* PROFİL ŞƏKLİ: qalereya seçimi (Bug #4 — kamera silindi) */}
                <div>
                  <p className="mb-2 block text-xs font-semibold text-[#29243A]">
                    {t('profile.avatar.sectionTitle')}
                  </p>

                  <div className="flex items-center gap-4">
                    {editAvatarUrl ? (
                      <img
                        src={editAvatarUrl}
                        alt={editFullName || t('profile.user')}
                        className="h-20 w-20 shrink-0 rounded-full object-cover ring-2 ring-purple-100"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-200 to-pink-200 text-lg font-bold text-purple-700">
                        {initialsOf(editFullName || 'U')}
                      </div>
                    )}

                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => galleryInputRef.current?.click()}
                          disabled={avatarBusy}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-purple-100 px-3 py-2 text-xs font-semibold text-purple-700 transition hover:bg-purple-200 disabled:opacity-60"
                        >
                          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="5" width="18" height="14" rx="2" />
                            <circle cx="9" cy="11" r="2" />
                            <path d="M21 17l-5-5-6 6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          {t('profile.avatar.gallery')}
                        </button>

                        {editAvatarUrl && (
                          <button
                            type="button"
                            onClick={() => setEditAvatarUrl('')}
                            disabled={avatarBusy}
                            className="inline-flex items-center rounded-xl border border-purple-100 px-3 py-2 text-xs font-semibold text-[#89859A] transition hover:bg-purple-50 disabled:opacity-60"
                          >
                            {t('profile.avatar.remove')}
                          </button>
                        )}
                      </div>

                      {avatarBusy && (
                        <p className="text-xs text-purple-500">
                          {t('profile.avatar.processing')}
                        </p>
                      )}

                      {/* Moderasiya siyasəti qeydi (migration 42) */}
                      <p className="text-[10px] leading-4 text-[#89859A]">
                        {t('profile.avatar.moderationNote')}
                      </p>
                    </div>
                  </div>

                  {/* Qalereya seçimi — "accept" ilə yalnız şəkil faylları */}
                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e => void handleAvatarFile(e.target.files?.[0])}
                  />

                  {avatarError && (
                    <div className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                      {avatarError}
                    </div>
                  )}
                </div>

                {/* Xarici link sahəsi — moderasiya siyasətinə görə artıq qəbul olunmur.
                    Köhnə xarici linkli avatarlar saxlanılır, amma YENİ link əlavə edilə bilməz:
                    linkin arxasındakı məzmunu server tərəfindən yoxlamaq mümkün deyil. */}
                {!editAvatarUrl.startsWith('data:') && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-5 text-amber-800">
                    {t('profile.avatar.externalUrlNote')}
                  </div>
                )}

                <div>
                  <label htmlFor="pf-name" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.fullNameLabel')}
                  </label>
                  <input
                    id="pf-name"
                    type="text"
                    value={editFullName}
                    onChange={e => setEditFullName(e.target.value)}
                    required
                    className="w-full rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                </div>

                <div>
                  <label htmlFor="pf-uni" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.universityLabel')}
                  </label>
                  <input
                    id="pf-uni"
                    type="text"
                    value={editUniversity}
                    onChange={e => setEditUniversity(e.target.value)}
                    className="w-full rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                </div>

                <div>
                  <label htmlFor="pf-bio" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.aboutLabel')}
                  </label>
                  <textarea
                    id="pf-bio"
                    value={editBio}
                    onChange={e => setEditBio(e.target.value)}
                    rows={3}
                    maxLength={400}
                    placeholder={t('profile.aboutPlaceholder')}
                    className="w-full resize-none rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                </div>

                {profileError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-600">
                    {profileError}
                  </div>
                )}

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setProfileModal(false)}
                    disabled={profileSaving || avatarBusy}
                    className="flex-1 rounded-xl bg-purple-100 py-2.5 text-sm font-semibold text-purple-700 transition hover:bg-purple-200 disabled:opacity-60"
                  >
                    {t('profile.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={profileSaving || avatarBusy}
                    className="flex-1 rounded-xl bg-purple-600 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:opacity-60"
                  >
                    {profileSaving ? t('profile.saving') : t('profile.save')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* EDIT SKILL MODAL */}
        {editSkill && (
          <div
            className="of-scroll-contain fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#29243A]/45 px-4 py-6 backdrop-blur-sm"
            onClick={() => !skillSaving && closeAllSkillModals()}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-skill-title"
              onClick={e => e.stopPropagation()}
              className="relative my-auto w-full max-w-md rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-2xl"
            >
              <h2
                id="edit-skill-title"
                className="text-xl font-bold text-[#29243A]"
              >
                {t('profile.editSkillTitle', {
                  name: skillName(editSkill.skills?.name ?? '', t),
                })}
              </h2>

              <form onSubmit={handleSaveSkill} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="es-level" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.levelLabel')}
                  </label>
                  <select
                    id="es-level"
                    value={editLevel}
                    onChange={e => setEditLevel(e.target.value)}
                    className="w-full rounded-xl border border-purple-100 bg-white px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  >
                    <option value="beginner">{t('profile.levelBeginner')}</option>
                    <option value="intermediate">{t('profile.levelIntermediate')}</option>
                    <option value="advanced">{t('profile.levelAdvanced')}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="es-desc" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.descriptionLabel')}
                  </label>
                  <textarea
                    id="es-desc"
                    value={editDescription}
                    onChange={e => setEditDescription(e.target.value)}
                    rows={3}
                    maxLength={300}
                    placeholder={
                      editSkill.type === 'teach'
                        ? t('profile.descPlaceholderTeach')
                        : t('profile.descPlaceholderLearn')
                    }
                    className="w-full resize-none rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                  <p className="mt-1 text-right text-[10px] text-[#89859A]">
                    {t('profile.descHint')}
                  </p>
                </div>

                {skillError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-600">
                    {skillError}
                  </div>
                )}

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={closeAllSkillModals}
                    disabled={skillSaving}
                    className="flex-1 rounded-xl bg-purple-100 py-2.5 text-sm font-semibold text-purple-700 transition hover:bg-purple-200 disabled:opacity-60"
                  >
                    {t('profile.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={skillSaving}
                    className="flex-1 rounded-xl bg-purple-600 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:opacity-60"
                  >
                    {skillSaving ? t('profile.saving') : t('profile.save')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* PORTFOLİO ƏLAVƏ/REDAKTƏ MODALI (İnkişaf Planı II.2) */}
        {portfolioModal && (
          <div
            className="of-scroll-contain fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#29243A]/45 px-4 py-6 backdrop-blur-sm"
            onClick={() => !portfolioSaving && setPortfolioModal(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="portfolio-form-title"
              onClick={e => e.stopPropagation()}
              className="relative my-auto w-full max-w-md rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-2xl"
            >
              <h2
                id="portfolio-form-title"
                className="text-xl font-bold text-[#29243A]"
              >
                {editingPortfolio
                  ? t('profile.portfolio.editItemTitle')
                  : t('profile.portfolio.addItemTitle')}
              </h2>

              <form onSubmit={handleSavePortfolio} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="pf-title" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.portfolio.titleLabel')}
                  </label>
                  <input
                    id="pf-title"
                    type="text"
                    value={pfTitle}
                    onChange={e => setPfTitle(e.target.value)}
                    required
                    maxLength={120}
                    placeholder={t('profile.portfolio.titlePlaceholder')}
                    className="w-full rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                </div>

                <div>
                  <label htmlFor="pf-kind" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.portfolio.kindLabel')}
                  </label>
                  <select
                    id="pf-kind"
                    value={pfKind}
                    onChange={e => setPfKind(e.target.value as PortfolioKind)}
                    className="w-full rounded-xl border border-purple-100 bg-white px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  >
                    <option value="certificate">{t('profile.portfolio.kind_certificate')}</option>
                    <option value="diploma">{t('profile.portfolio.kind_diploma')}</option>
                    <option value="github">{t('profile.portfolio.kind_github')}</option>
                    <option value="portfolio">{t('profile.portfolio.kind_portfolio')}</option>
                    <option value="project">{t('profile.portfolio.kind_project')}</option>
                    <option value="other">{t('profile.portfolio.kind_other')}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pf-url" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.portfolio.urlLabel')}
                  </label>
                  <input
                    id="pf-url"
                    type="text"
                    inputMode="url"
                    value={pfUrl}
                    onChange={e => setPfUrl(e.target.value)}
                    maxLength={300}
                    placeholder="https://github.com/istifadeci/layihe"
                    className="w-full rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                </div>

                <div>
                  <label htmlFor="pf-desc" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.portfolio.descLabel')}
                  </label>
                  <textarea
                    id="pf-desc"
                    value={pfDescription}
                    onChange={e => setPfDescription(e.target.value)}
                    rows={3}
                    maxLength={600}
                    className="w-full resize-none rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                </div>

                <div>
                  <label htmlFor="pf-issued" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.portfolio.issuedLabel')}
                  </label>
                  <input
                    id="pf-issued"
                    type="date"
                    value={pfIssuedAt}
                    onChange={e => setPfIssuedAt(e.target.value)}
                    className="w-full rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                </div>

                {portfolioError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-600">
                    {portfolioError}
                  </div>
                )}

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={closePortfolioModal}
                    disabled={portfolioSaving}
                    className="flex-1 rounded-xl bg-purple-100 py-2.5 text-sm font-semibold text-purple-700 transition hover:bg-purple-200 disabled:opacity-60"
                  >
                    {t('profile.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={portfolioSaving}
                    className="flex-1 rounded-xl bg-purple-600 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:opacity-60"
                  >
                    {portfolioSaving ? t('profile.saving') : t('profile.save')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ADD SKILL MODAL — SkillModals komponenti (URL ?add=1 dəstəyi ilə).
            Şərti mount: hər açılışda bütün sahələr təzə başlayır */}
        {addModalOpen && (
          <SkillModals
            open
            onClose={closeAllSkillModals}
            initialMode={addType}
            catalog={catalog}
            onSaveSkill={handleAddSkill}
            onProposeSkill={handleProposeSkill}
          />
        )}

        {/* CHANGE PASSWORD MODAL — köhnə şifrə yoxlaması ilə */}
        {pwdModal && (
          <div
            className="of-scroll-contain fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#29243A]/45 px-4 py-6 backdrop-blur-sm"
            onClick={() => !pwdSaving && setPwdModal(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwd-title"
              onClick={e => e.stopPropagation()}
              className="relative my-auto w-full max-w-md rounded-3xl border border-[#F1ECFF] bg-white p-6 shadow-2xl"
            >
              <h2
                id="pwd-title"
                className="text-xl font-bold text-[#29243A]"
              >
                {t('profile.pwdTitle')}
              </h2>

              <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="pwd-old" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.pwdOldLabel')}
                  </label>
                  <input
                    id="pwd-old"
                    type="password"
                    value={oldPassword}
                    onChange={e => setOldPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="w-full rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                </div>

                <div>
                  <label htmlFor="pwd-new" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.pwdNewLabel')}
                  </label>
                  <input
                    id="pwd-new"
                    type="password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    minLength={6}
                    required
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                </div>

                <div>
                  <label htmlFor="pwd-confirm" className="mb-1 block text-xs font-semibold text-[#29243A]">
                    {t('profile.pwdConfirmLabel')}
                  </label>
                  <input
                    id="pwd-confirm"
                    type="password"
                    value={confirmNewPassword}
                    onChange={e => setConfirmNewPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-purple-100 px-3 py-2.5 text-sm text-[#29243A] outline-none focus:border-purple-400"
                  />
                </div>

                {pwdError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-600">
                    {pwdError}
                  </div>
                )}

                {pwdSuccess && (
                  <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 text-xs text-green-700">
                    {pwdSuccess}
                  </div>
                )}

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setPwdModal(false)}
                    disabled={pwdSaving}
                    className="flex-1 rounded-xl bg-purple-100 py-2.5 text-sm font-semibold text-purple-700 transition hover:bg-purple-200 disabled:opacity-60"
                  >
                    {pwdSuccess ? t('profile.close') : t('profile.cancel')}
                  </button>
                  {!pwdSuccess && (
                    <button
                      type="submit"
                      disabled={pwdSaving}
                      className="flex-1 rounded-xl bg-purple-600 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:opacity-60"
                    >
                      {pwdSaving ? t('profile.pwdChanging') : t('profile.pwdChange')}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default Profile
