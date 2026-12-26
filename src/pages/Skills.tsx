
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import { logEvent } from '../lib/analytics'
import AvailabilityCalendar from '../components/AvailabilityCalendar'
import { SkeletonSkillGrid } from '../components/Skeleton'
import { skillName, skillCategory, skillCategorySearchVariants, skillNameSearchVariants, slugifySkill, normalizeSearchText } from '../lib/skillI18n'
import { dbErrorText } from '../lib/formValidation'
import { cachedFetch, invalidate } from '../lib/queryCache'
import { emitDataChanged, useDataChanged } from '../lib/dataEvents'
import Seo from '../components/Seo'

type GroupLessonSummary = {
  id: string
  teacher_id: string
  teacher_name: string | null
  teacher_avatar: string | null
  title: string
  description: string | null
  category: string
  skill_name: string
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  language: 'az' | 'en' | 'ru' | 'tr'
  duration_hours: number
  scheduled_at: string
  registration_deadline: string
  min_participants: number
  max_participants: number
  credit_cost: number
  status: string
  participant_count: number
  waitlist_count: number
}

type CatalogSkillOption = {
  id: number
  name: string
  category: string
}

function localMinDateTimeFiveMinAgo(): string {
  return new Date(Date.now() - 5 * 60_000 - new Date().getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16)
}

type Skill = {
  id: number
  name: string
  category: string
  user_skill_id: number
  level: string | null
  description: string | null
  teacher: {
    id: string
    full_name: string
    avatar_url: string | null
  }
}

// Supabase sorğu nəticəsinin tipi (any əvəzinə)
type UserSkillRow = {
  id: number
  level: string | null
  description: string | null
  skills: {
    id: number
    name: string
    category: string
  } | null
  profiles: {
    id: string
    full_name: string
    avatar_url: string | null
  } | null
}

type CompleteUserSkillRow = UserSkillRow & {
  skills: NonNullable<UserSkillRow['skills']>
  profiles: NonNullable<UserSkillRow['profiles']>
}

const DATE_LOCALES: Record<string, string> = {
  az: 'az-AZ',
  en: 'en-GB',
  ru: 'ru-RU',
  tr: 'tr-TR',
}

/** SMART MATCH (Growth): qarşılıqlı mübadilə uyğunluğu.
 *  Bir bacarıq kartı "ideal"dır əgər:
 *   (1) müəllim bu bacarığı ÖYRƏDİR ki, MƏN öyrənmək istəyirəm, VƏ
 *   (2) həmin müəllim ÖYRƏNMƏK İSTƏYİR ki, MƏN öyrədə bilirəm.
 *  Məlumat: user_skills (authenticated SELECT — public katalog).
 *  Bug #5: kəşlənir (90 saniyə) — hər səhifə açılışında tam cədvəl oxunmur. */
function fetchAllSkillTypesCached(): Promise<
  Array<{ user_id: string; type: string; skill_name: string }>
> {
  return cachedFetch('skills:all-types', 90_000, async () => {
    const { data, error } = await supabase
      .from('user_skills')
      .select(`
        user_id,
        type,
        skills ( name )
      `)

    if (error || !data) return []

    return (data as unknown as Array<{
      user_id: string
      type: string
      skills: { name: string } | null
    }>)
      .filter(row => row.skills?.name)
      .map(row => ({
        user_id: row.user_id,
        type: row.type,
        skill_name: row.skills!.name,
      }))
  })
}

// Supabase sorğu helper-i (setState yoxdur — komponent xaricində təmiz funksiya).
// Bug #5: kəş (60 saniyə) — kataloq SPA daxilində geri/irəli gəzintidə ani açılır.
function fetchUserSkillsCached(activeOnly: boolean) {
  return cachedFetch(`skills:catalog:${activeOnly ? 'active' : 'all'}`, 60_000, async () => {
    let query = supabase
      .from('user_skills')
      .select(`
        id,
        level,
        description,
        skills (
          id,
          name,
          category
        ),
        profiles (
          id,
          full_name,
          avatar_url
        )
      `)
      .eq('type', 'teach')

    // Abunəlik limiti: yalnız AKTİV bacarıqlar kataloqda görünür (İnkişaf Planı III.2).
    // is_active sütunu mövcud deyilsə (22_subscriptions.sql işlədilməyibsə) filtri
    // ötürüb hamısını göstəririk — səhifə qırılmır.
    if (activeOnly) query = query.eq('is_active', true)

    return query.order('created_at', { ascending: false })
  })
}

// "Hamısı" filtri üçün sentinel — real kateqoriya adları ilə toqquşmasın
const ALL_CATEGORIES = '__all__'

function Skills() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  /* SEO kateqoriya URL-ləri (P11): /skills/dil, /skills/musiqi, ...
     Kateqoriya filtri URL-dən oxunur — paylaşıla bilən, indekslənə bilən. */
  const { slug: categorySlug } = useParams()

  const dateLocale = DATE_LOCALES[i18n.resolvedLanguage ?? 'az'] ?? 'az-AZ'

  const [skills, setSkills] = useState<Skill[]>([])
  // SMART MATCH: ideal mübadilə tərəfdaşı kartlarının id dəsti
  const [idealMatchIds, setIdealMatchIds] = useState<Set<number>>(new Set())
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // Bug #5: kəş təzələmə aktivləşdiricisi — dataChanged gələndə effect yenidən oxuyur
  const [reloadTick, setReloadTick] = useState(0)

  // Booking modal states
  const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null)
  const [bookingJoinMode, setBookingJoinMode] = useState<'individual' | 'group'>('individual')
  const [lessonMode, setLessonMode] = useState<'all' | 'individual' | 'group'>(() =>
    searchParams.get('mode') === 'group'
      ? 'group'
      : searchParams.get('mode') === 'individual'
        ? 'individual'
        : 'all'
  )
  const [groupCards, setGroupCards] = useState<GroupLessonSummary[]>([])
  const [myGroupMap, setMyGroupMap] = useState<Map<string, string>>(new Map())
  const [myWaitlistIds, setMyWaitlistIds] = useState<Set<string>>(new Set())
  const [groupActionBusyId, setGroupActionBusyId] = useState<string | null>(null)
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false)
  const [catalogSkills, setCatalogSkills] = useState<CatalogSkillOption[]>([])
  // İstifadəçinin mövcud dərs vaxtları — konflikt xəbərdarlığı (Feature 1.1)
  const [myLessonTimes, setMyLessonTimes] = useState<Array<{ scheduled_at: string; duration_hours: number }>>([])
  const [durationHours, setDurationHours] = useState(1)
  const [message, setMessage] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [minScheduledAt, setMinScheduledAt] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [requestError, setRequestError] = useState('')
  const [requestSuccess, setRequestSuccess] = useState('')

  // Analitika: skill_search — debounс ilə (istifadəçi yazıb bitirəndə bir dəfə)
  useEffect(() => {
    const query = search.trim()
    if (query.length < 2) return

    const timer = setTimeout(() => {
      void logEvent('skill_search', { query_length: query.length })
    }, 800)

    return () => clearTimeout(timer)
  }, [search])


  useEffect(() => {
    // Faza 10: QONAQ da kataloqu görə bilər — public RLS (46_public_catalog.sql)
    // anon oxumağa icazə verir. Yalnız booking üçün daxil olmaq lazımdır.
    let ignore = false

    // react.dev tövsiyəsi: fetch funksiyası effect daxilində,
    // bütün setState çağırışları await-dən SONRA olur
    async function loadSkills() {
      try {
        let result = await fetchUserSkillsCached(true)

        // is_active sütunu yoxdursa — filtrsiz cəhd et (miqrasiya əvvəli uyğunluq)
        if (
          result.error &&
          (result.error.code === '42703' ||
            (result.error.message ?? '').includes('is_active'))
        ) {
          result = await fetchUserSkillsCached(false)
        }

        const { data, error } = result

        if (ignore) return

        if (error) {
          setError(dbErrorText(error, t))
          setLoading(false)
          return
        }

        // Supabase-jS tip çıxarışı relation-ları massiv kimi göstərir; runtime-da
        // many-to-one embed obyekt qaytarır — buna görə unknown üzərindən cast olunur
        const formatted: Skill[] =
          ((data ?? []) as unknown as UserSkillRow[])
            .filter(
              (item): item is CompleteUserSkillRow =>
                Boolean(item.skills && item.profiles)
            )
            .map(item => ({
              id: item.skills.id,
              name: item.skills.name,
              category: item.skills.category,
              user_skill_id: item.id,
              level: item.level,
              description: item.description,
              teacher: item.profiles,
            }))

        setSkills(formatted)
        setLoading(false)
      } catch (err: unknown) {
        if (ignore) return
        setError(err instanceof Error ? err.message : t('skills.unexpected'))
        setLoading(false)
      }
    }

    void loadSkills()

    return () => {
      ignore = true
    }
  }, [t, reloadTick])

  // Bug #5 — istifadəçi öz bacarıqlarını dəyişəndə kataloq kəşi təzələnir
  // (Profile səhifəsindən emitDataChanged('skills') gəlir) və siyahı
  // yenidən oxunur — kəş köhnə məlumatı göstərmir. reloadTick effect-i
  // yenidən işə salır (cleanup `ignore` axını düzgün qalır).
  useDataChanged(['skills', 'groups'], () => {
    invalidate('skills:')
    setReloadTick(x => x + 1)
  })

  // Aktiv qrup seanslarını və istifadəçinin qrup üzvlüyünü vahid kataloq üçün yüklə
  useEffect(() => {
    let ignore = false

    async function loadGroupsForCatalog() {
      const [{ data: gRows }, { data: catRows }] = await Promise.all([
        supabase
          .from('group_lesson_cards')
          .select('*')
          .in('status', ['open', 'waiting_for_participants', 'confirmed', 'in_progress'])
          .order('scheduled_at', { ascending: true })
          .limit(200),
        supabase
          .from('skills')
          .select('id, name, category')
          .order('category', { ascending: true }),
      ])

      if (ignore) return
      setGroupCards((gRows as GroupLessonSummary[] | null) ?? [])
      setCatalogSkills((catRows as CatalogSkillOption[] | null) ?? [])

      if (user) {
        const [{ data: pData }, { data: wData }] = await Promise.all([
          supabase
            .from('group_participants')
            .select('group_lesson_id, status')
            .eq('user_id', user.id)
            .neq('status', 'withdrawn'),
          supabase
            .from('group_waitlist')
            .select('group_lesson_id')
            .eq('user_id', user.id),
        ])
        if (ignore) return
        const pMap = new Map<string, string>()
        for (const row of (pData ?? []) as Array<{ group_lesson_id: string; status: string }>) {
          pMap.set(row.group_lesson_id, row.status)
        }
        setMyGroupMap(pMap)
        setMyWaitlistIds(
          new Set(
            ((wData ?? []) as Array<{ group_lesson_id: string }>).map(w => w.group_lesson_id)
          )
        )
      } else {
        setMyGroupMap(new Map())
        setMyWaitlistIds(new Set())
      }
    }

    void loadGroupsForCatalog()
    return () => {
      ignore = true
    }
  }, [user, reloadTick])

  // SMART MATCH hesablaması — yalnız giriş etmiş istifadəçi üçün.
  // Aysel İngilis dili öyrədir + UI/UX öyrənmək istəyir; Murad əksinə —
  // sistem onların kartlarını "İdeal uyğunluq!" nişanı ilə vurğulayır.
  useEffect(() => {
    let ignore = false

    // Pattern C: bütün setState-lər await-dən SONRA (cascading render yoxdu)
    async function computeMatches() {
      await Promise.resolve()
      if (ignore) return

      if (!user || skills.length === 0) {
        setIdealMatchIds(new Set())
        return
      }

      const rows = await fetchAllSkillTypesCached()
      if (ignore) return

      const myTeach = new Set(
        rows.filter(r => r.user_id === user!.id && r.type === 'teach').map(r => r.skill_name)
      )
      const myLearn = new Set(
        rows.filter(r => r.user_id === user!.id && r.type === 'learn').map(r => r.skill_name)
      )

      if (myTeach.size === 0 || myLearn.size === 0) {
        setIdealMatchIds(new Set())
        return
      }

      // hər müəllimin ÖYRƏNMƏK istədiyi bacarıqlar
      const teacherLearns = new Map<string, Set<string>>()
      for (const row of rows) {
        if (row.type !== 'learn' || row.user_id === user!.id) continue
        const set = teacherLearns.get(row.user_id) ?? new Set<string>()
        set.add(row.skill_name)
        teacherLearns.set(row.user_id, set)
      }

      const ideal = new Set<number>()
      for (const skill of skills) {
        if (!myLearn.has(skill.name)) continue
        const learns = teacherLearns.get(skill.teacher.id)
        if (!learns) continue
        // qarşılıqlılıq: müəllim mənim öyrədə bildiklərimlə maraqlanır?
        const mutual = [...learns].some(name => myTeach.has(name))
        if (mutual) ideal.add(skill.user_skill_id)
      }

      setIdealMatchIds(ideal)
    }

    void computeMatches()
    return () => {
      ignore = true
    }
  }, [user, skills])
  // Dərin keçid: /skills?order=<user_skill_id> — açıq profildən "Dərs istə"
  // düyməsi birbaşa bu bacarığın sifariş modalını açır
  useEffect(() => {
    const orderParam = searchParams.get('order')
    if (!orderParam || skills.length === 0) return

    const target = skills.find(s => s.user_skill_id === Number(orderParam))

    // Pattern A — setState-lər inner async funksiya daxilində
    async function openDeepLinkedSkill() {
      await Promise.resolve()
      if (!target) return
      setSelectedSkill(target)
      setBookingJoinMode('individual')
      setRequestError('')
      setRequestSuccess('')
      setMinScheduledAt(localMinDateTimeFiveMinAgo())
    }

    // Parametri təmizlə — səhifə yeniləndikdə yenə açılmasın
    setSearchParams({}, { replace: true })
    void openDeepLinkedSkill()
  }, [skills, searchParams, setSearchParams])

  const categories = useMemo(
    () => [...Array.from(new Set(skills.map(s => s.category)))],
    [skills]
  )

  /* Kateqoriya filtri URL-dən oxunur (P11): /skills/dil → "Dil",
     /skills/musiqi → "Musiqi". Tanınmayan slug → hamısı. */
  const category = useMemo(() => {
    if (!categorySlug) return ALL_CATEGORIES
    return categories.find(c => slugifySkill(c) === categorySlug) ?? ALL_CATEGORIES
  }, [categorySlug, categories])

  const filteredSkills = useMemo(() => {
    return skills.filter(skill => {
      // Diakritik-normalizə olunmuş sorğu: "sexsi" → "Şəxsi inkişaf",
      // "proqramlasdirma" → "Proqramlaşdırma" kimi tapılır
      const query = normalizeSearchText(search).trim()

      // Axtarış həm orijinal, həm cari dildə tərcümə olunmuş ad/kateqoriya/təsvirlə tutuşur
      const nameVariants = skillNameSearchVariants(skill.name, t)
      const categoryVariants = skillCategorySearchVariants(skill.category, t)

      const matchesSearch =
        !query ||
        nameVariants.some(v => v.includes(query)) ||
        categoryVariants.some(v => v.includes(query)) ||
        normalizeSearchText(skill.description ?? '').includes(query) ||
        normalizeSearchText(skill.teacher.full_name).includes(query)

      const matchesCategory =
        category === ALL_CATEGORIES || skill.category === category

      const hasTeacherGroups = groupCards.some(
        g =>
          g.teacher_id === skill.teacher.id &&
          normalizeSearchText(g.skill_name) === normalizeSearchText(skill.name)
      )
      const matchesMode =
        lessonMode !== 'group' || hasTeacherGroups

      return matchesSearch && matchesCategory && matchesMode
    })
  }, [skills, search, category, t, lessonMode, groupCards])

  // Hər bacarıq kartına uyğun qrup dərsləri xəritəsi + kartı olmayan müstəqil aktiv qrup dərsləri
  const groupsBySkillCard = useMemo(() => {
    const map = new Map<number, GroupLessonSummary[]>()
    for (const s of skills) {
      const list = groupCards.filter(
        g =>
          g.teacher_id === s.teacher.id &&
          normalizeSearchText(g.skill_name) === normalizeSearchText(s.name)
      )
      if (list.length > 0) map.set(s.user_skill_id, list)
    }
    return map
  }, [skills, groupCards])

  const standaloneGroups = useMemo(() => {
    if (lessonMode === 'individual') return []
    const q = normalizeSearchText(search).trim()
    return groupCards.filter(g => {
      const coveredBySkillCard = skills.some(
        s =>
          s.teacher.id === g.teacher_id &&
          normalizeSearchText(s.name) === normalizeSearchText(g.skill_name)
      )
      if (coveredBySkillCard) return false
      if (category !== ALL_CATEGORIES && g.category !== category) return false
      if (!q) return true
      const nameMatch = skillNameSearchVariants(g.skill_name, t).some(v => v.includes(q))
      const catMatch = skillCategorySearchVariants(g.category, t).some(v => v.includes(q))
      const textMatch = normalizeSearchText(
        `${g.title} ${g.description ?? ''} ${g.teacher_name ?? ''}`
      ).includes(q)
      return nameMatch || catMatch || textMatch
    })
  }, [groupCards, skills, lessonMode, category, search, t])

  async function handleGroupAction(
    action: 'join' | 'leave' | 'waitlist' | 'leave_waitlist',
    groupId: string
  ) {
    if (!user) {
      navigate('/login', { state: { from: '/skills' } })
      return
    }
    setGroupActionBusyId(groupId)
    setRequestError('')
    try {
      const rpcName =
        action === 'join'
          ? 'join_group_lesson'
          : action === 'leave'
            ? 'leave_group_lesson'
            : action === 'waitlist'
              ? 'join_group_waitlist'
              : 'leave_group_waitlist'
      const { error: rpcErr } = await supabase.rpc(rpcName, { p_group_id: groupId })
      if (rpcErr) {
        setRequestError(dbErrorText(rpcErr, t))
        return
      }
      setRequestSuccess(t(`groups.action_${action}`))
      emitDataChanged('groups')
      setReloadTick(x => x + 1)
    } finally {
      setGroupActionBusyId(null)
    }
  }

  const teacherCount = useMemo(
    () => new Set(skills.map(s => s.teacher.id)).size,
    [skills]
  )

  const popularCategories = useMemo(
    () =>
      categories
        .map(name => ({
          name,
          count: skills.filter(s => s.category === name).length,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3),
    [categories, skills]
  )

  const topTeachers = useMemo(() => {
    const teachers = new Map<
      string,
      { name: string; avatar: string | null; count: number }
    >()

    skills.forEach(skill => {
      const id = skill.teacher.id
      const current = teachers.get(id)

      if (current) {
        current.count += 1
      } else {
        teachers.set(id, {
          name: skill.teacher.full_name,
          avatar: skill.teacher.avatar_url,
          count: 1,
        })
      }
    })

    return Array.from(teachers.entries())
      .map(([id, teacher]) => ({ id, ...teacher }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4)
  }, [skills])

  // Create lesson request
  async function handleCreateRequest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    // Faza 10: qonaq sorğu göndərə bilməz — qayıdış + dərin keçid ilə login-a
    if (!user) {
      navigate('/login', {
        state: {
          from: selectedSkill
            ? `/skills?order=${selectedSkill.user_skill_id}`
            : '/skills',
        },
      })
      return
    }

    if (!selectedSkill || submitting) return

    if (user.id === selectedSkill.teacher.id) {
      setRequestError(t('skills.selfRequest'))
      return
    }

    setSubmitting(true)
    setRequestError('')

    try {
      const { error } = await supabase
        .from('lesson_requests')
        .insert({
          requester_id: user.id,
          teacher_id: selectedSkill.teacher.id,
          skill_id: selectedSkill.id,
          duration_hours: durationHours,
          is_trial: durationHours === 0.5,
          message: message.trim() || null,
          scheduled_at: scheduledAt
            ? new Date(scheduledAt).toISOString()
            : null,
          status: 'pending',
        })

      if (error) {
        // DB trigger (migration 27) üst-üstə düşən dərsi bloklayır —
        // istifadəçi üçün başa düşülən mesaja çeviririk
        if (error.message.includes('BOOKING_CONFLICT')) {
          setRequestError(t('skills.conflictError'))
        } else if (error.message.includes('TRIAL_TEACHER_LIMIT')) {
          setRequestError(t('skills.trialTeacherLimit'))
        } else if (error.message.includes('TRIAL_LIMIT')) {
          setRequestError(t('skills.trialLimit'))
        } else {
          setRequestError(dbErrorText(error, t))
        }
        return
      }

      // Analitika: lesson_request (İnkişaf Planı IX)
      void logEvent('lesson_request', {
        skill_id: selectedSkill.id,
        duration_hours: durationHours,
      })

      setSelectedSkill(null)
      setDurationHours(1)
      setMessage('')
      setScheduledAt('')
      setRequestSuccess(t('skills.success'))
    } catch {
      setRequestError(t('skills.unexpected'))
    } finally {
      setSubmitting(false)
    }
  }

  function closeModal() {
    if (submitting) return

    setSelectedSkill(null)
    setDurationHours(1)
    setMessage('')
    setScheduledAt('')
    setRequestError('')
    setMyLessonTimes([])
  }

  // Modal açılanda müəllimin müsaitliyi + istifadəçinin mövcud dərs vaxtları
  useEffect(() => {
    if (!selectedSkill || !user) return

    let ignore = false
    const userId = user.id

    async function loadBookingContext() {
      const { data: myLessons } = await supabase
        .from('lesson_requests')
        .select('scheduled_at, duration_hours')
        .or(`requester_id.eq.${userId},teacher_id.eq.${userId}`)
        .in('status', ['pending', 'accepted'])
        .not('scheduled_at', 'is', null)

      if (ignore) return

      setMyLessonTimes(
        (myLessons ?? []).filter(
          l => typeof l.scheduled_at === 'string'
        ) as Array<{ scheduled_at: string; duration_hours: number }>
      )
    }

    void loadBookingContext()

    return () => {
      ignore = true
    }
  }, [selectedSkill, user])

  // Seçilmiş vaxt istifadəçinin başqa dərsi ilə üst-üstə düşürmü? (klient ön yoxlaması;
  // DB trigger hər iki iştirakçı üçün yoxlayır)
  const conflictWarning = useMemo(() => {
    if (!scheduledAt) return false

    const start = new Date(scheduledAt).getTime()
    const end = start + durationHours * 3600 * 1000

    return myLessonTimes.some(l => {
      const ls = new Date(l.scheduled_at).getTime()
      const le = ls + l.duration_hours * 3600 * 1000
      return ls < end && le > start
    })
  }, [scheduledAt, durationHours, myLessonTimes])

  const popularSearches = t('skills.popularList', {
    returnObjects: true,
  }) as string[]

  return (
    <div className="min-h-screen bg-[var(--bg-card)] text-[var(--text-primary)]">

      <Seo
        titleKey="seo.skillsTitle"
        descKey="seo.skillsDesc"
        path={categorySlug ? `/skills/${categorySlug}` : '/skills'}
      />

      {/* SEARCH SECTION */}
      <section className="px-4 pb-12 pt-8">
        <div className="mx-auto max-w-[1000px]">

          <div className="text-center">
            <span className="inline-block rounded-full bg-[var(--bg-soft)] px-4 py-1.5 text-[10px] font-semibold text-[var(--primary)]">
              {t('skills.eyebrow')}
            </span>

            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              {t('skills.title')}
            </h1>

            <p className="mx-auto mt-2 max-w-lg text-xs leading-6 text-[var(--text-secondary)] sm:text-sm">
              {t('skills.subtitle')}
            </p>
          </div>

          {/* Search */}
          <form
            onSubmit={e => e.preventDefault()}
            className="mx-auto mt-5 flex h-11 max-w-[530px] items-center rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-1 shadow-sm"
          >
            <span className="pl-3 text-[var(--text-secondary)]">⌕</span>

            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t('skills.searchPlaceholder')}
              className="of-search-input h-full min-w-0 flex-1 bg-transparent px-3 text-xs outline-none"
              aria-label={t('skills.searchPlaceholder')}
            />

            <button
              type="submit"
              className="rounded-lg bg-[var(--primary)] px-5 py-2 text-xs font-semibold text-white transition hover:brightness-110"
            >
              {t('skills.searchBtn')}
            </button>
          </form>

          {/* Popular searches */}
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {popularSearches.map(item => (
              <button
                key={item}
                onClick={() => setSearch(item)}
                className="rounded-full border border-[#ead0f6] bg-[var(--bg-soft)] px-3 py-1 text-[10px] text-[var(--text-secondary)] transition hover:brightness-105"
              >
                {item}
              </button>
            ))}
          </div>

          {/* Statistics */}
          <div className="mt-6 grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-soft)] p-4 text-center sm:grid-cols-3">
            <div>
              <p className="text-[10px] text-[var(--text-secondary)]">{t('skills.statShared')}</p>
              <p className="mt-1 text-xl font-bold">{skills.length}</p>
            </div>

            <div>
              <p className="text-[10px] text-[var(--text-secondary)]">{t('skills.statSharers')}</p>
              <p className="mt-1 text-xl font-bold">{teacherCount}</p>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <p className="text-[10px] text-[var(--text-secondary)]">{t('skills.statCategories')}</p>
              <p className="mt-1 text-xl font-bold">
                {categories.length}
              </p>
            </div>
          </div>

          {/* Category filters — SEO URL-ləri: /skills/<slug> (P11) */}
          <div className="mt-5 flex flex-wrap gap-2">
            {categories.map(item => (
              <button
                key={item}
                onClick={() => navigate(`/skills/${slugifySkill(item)}`)}
                className={`rounded-full border px-3 py-1.5 text-[10px] transition ${
                  category === item
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                    : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]'
                }`}
              >
                {skillCategory(item, t)}
              </button>
            ))}

            <button
              onClick={() => navigate('/skills')}
              className={`rounded-full border px-3 py-1.5 text-[10px] transition ${
                category === ALL_CATEGORIES
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                  : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-soft)]'
              }`}
            >
              {t('skills.allCategories')}
            </button>
          </div>

          {/* Vahid qoşulma rejimi filtri (Fərdi 1:1 + Qrup şəklində) + Qrup yaratma düyməsi */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-soft)] p-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('skills.joinModeLabel')}>
              {(
                [
                  ['all', 'skills.modeAll'],
                  ['individual', 'skills.modeIndividual'],
                  ['group', 'skills.modeGroup'],
                ] as const
              ).map(([modeKey, labelKey]) => (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => setLessonMode(modeKey)}
                  aria-pressed={lessonMode === modeKey}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    lessonMode === modeKey
                      ? 'bg-[var(--primary)] text-white shadow-sm'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t(labelKey)}
                  {modeKey === 'group' && groupCards.length > 0 && (
                    <span className="ml-1.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">
                      {groupCards.length}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {user && (
              <button
                type="button"
                onClick={() => setShowCreateGroupModal(true)}
                className="of-btn of-btn-outline-primary h-9 px-3.5 text-xs"
              >
                + {t('skills.openGroupModalBtn')}
              </button>
            )}
          </div>

          {/* Skills */}
          <div className="mt-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">{t('skills.skillsTitle')}</h2>
              <span className="text-[10px] text-[var(--text-secondary)]">
                {t('skills.resultsCount', { count: filteredSkills.length + standaloneGroups.length })}
              </span>
            </div>

            {loading && <SkeletonSkillGrid count={6} />}

            {error && (
              <p className="py-12 text-center text-sm text-red-600">
                {error}
              </p>
            )}

            {!loading && !error && filteredSkills.length === 0 && standaloneGroups.length === 0 && (
              /* Boş vəziyyət (Bug #3) — izahat + aksiya: sadə "tapılmadı" yox */
              <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg-card)] px-6 py-12 text-center">
                <span
                  aria-hidden="true"
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-soft)] text-2xl"
                >
                  🔍
                </span>

                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {t('skills.emptyTitle')}
                </h3>

                <p className="max-w-sm text-sm leading-5 text-[var(--text-secondary)]">
                  {search || category !== ALL_CATEGORIES
                    ? t('skills.emptyFilteredHint')
                    : t('skills.emptyHint')}
                </p>

                    {(search || category !== ALL_CATEGORIES || lessonMode !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setLessonMode('all')
                      navigate('/skills')
                    }}
                    className="of-btn of-btn-outline-primary mt-1 px-5 py-2.5 text-xs"
                  >
                    {t('skills.emptyReset')}
                  </button>
                )}
              </div>
            )}

            {!loading && !error && (filteredSkills.length > 0 || standaloneGroups.length > 0) && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredSkills.map(skill => {
                  const isOwnSkill = user?.id === skill.teacher.id
                  const teacherGroups = groupsBySkillCard.get(skill.user_skill_id) ?? []
                  const level = skill.level
                    ? t('skills.levelOf', {
                        level:
                          skill.level === 'beginner'
                            ? t('profile.levelBeginner')
                            : skill.level === 'intermediate'
                              ? t('profile.levelIntermediate')
                              : skill.level === 'advanced'
                                ? t('profile.levelAdvanced')
                                : skill.level,
                      })
                    : null

                  return (
                    <article
                      key={skill.user_skill_id}
                      className="relative flex min-h-[205px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 transition hover:-translate-y-0.5 hover:shadow-md"
                    >
                      {/* SMART MATCH — qarşılıqlı uyğunluq nişanı */}
                      {idealMatchIds.has(skill.user_skill_id) && (
                        <span
                          title={t('skills.idealMatchHint')}
                          className="absolute -top-2.5 right-3 rounded-full bg-gradient-to-r from-[#7900c8] to-[#9217d8] px-3 py-1 text-[9px] font-bold text-white shadow-sm"
                        >
                          ⚡ {t('skills.idealMatch')}
                        </span>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="w-fit rounded-full bg-[var(--bg-soft)] px-2.5 py-1 text-[9px] font-semibold text-[var(--primary)]">
                          {skillCategory(skill.category, t)}
                        </span>
                        <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[9px] font-semibold text-[var(--text-secondary)]">
                          {t('skills.joinIndividualTab')}
                        </span>
                        {teacherGroups.length > 0 && (
                          <span className="rounded-full bg-[var(--success-bg)] px-2 py-0.5 text-[9px] font-bold text-[var(--success-text)]">
                            {t('skills.groupAvailableBadge', { count: teacherGroups.length })}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-3 break-words text-sm font-bold">
                        {skillName(skill.name, t)}
                      </h3>

                      <Link
                        to={`/profile/${skill.teacher.id}`}
                        className="mt-3 flex w-fit items-center gap-2 rounded-full px-1 py-0.5 transition hover:bg-[var(--bg-soft)]"
                        title={t('skills.viewProfile')}
                      >
                        <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-[var(--bg-soft)] text-xs font-bold text-[var(--primary)]">
                          {skill.teacher.avatar_url ? (
                            <img
                              src={skill.teacher.avatar_url}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            skill.teacher.full_name.charAt(0).toUpperCase()
                          )}
                        </div>

                        <span className="text-[10px] font-medium text-[var(--text-secondary)] underline-offset-2 hover:underline">
                          {skill.teacher.full_name || t('skills.user')}
                        </span>
                        <span aria-hidden="true" className="text-[9px] text-[var(--text-secondary)]">›</span>
                      </Link>

                      {level && (
                        <p className="mt-2 text-[10px] text-[var(--text-secondary)]">
                          {level}
                        </p>
                      )}

                      {skill.description && (
                        <p className="mt-2 line-clamp-2 text-[10px] leading-5 text-[var(--text-secondary)]">
                          {skill.description}
                        </p>
                      )}

                      <div className="mt-auto flex gap-2 pt-3">
                        <button
                          disabled={isOwnSkill}
                          onClick={() => {
                            setSelectedSkill(skill)
                            setBookingJoinMode(
                              lessonMode === 'group' && teacherGroups.length > 0
                                ? 'group'
                                : 'individual'
                            )
                            setRequestError('')
                            setRequestSuccess('')
                            setMinScheduledAt(localMinDateTimeFiveMinAgo())
                          }}
                          className="flex-1 rounded-lg bg-[var(--primary)] py-2.5 text-[10px] font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-gray-300"
                        >
                          {isOwnSkill ? t('skills.ownSkill') : t('skills.order')}
                        </button>
                        {!isOwnSkill && teacherGroups.length > 0 && lessonMode !== 'individual' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSkill(skill)
                              setBookingJoinMode('group')
                              setRequestError('')
                              setRequestSuccess('')
                              setMinScheduledAt(localMinDateTimeFiveMinAgo())
                            }}
                            className="rounded-lg border border-[var(--primary)] px-3 py-2.5 text-[10px] font-semibold text-[var(--primary)] transition hover:bg-[var(--bg-soft)]"
                          >
                            {t('skills.joinGroupTab')}
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}

                {/* Müəllimin ayrıca user_skills kartı olmayan aktiv qrup dərsləri də eyni kataloqda göstərilir */}
                {standaloneGroups.map(g => {
                  const isOwn = user?.id === g.teacher_id
                  const mySt = myGroupMap.get(g.id)
                  const full = g.participant_count >= g.max_participants
                  return (
                    <article
                      key={`standalone-grp-${g.id}`}
                      className="relative flex min-h-[205px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 transition hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="w-fit rounded-full bg-[var(--bg-soft)] px-2.5 py-1 text-[9px] font-semibold text-[var(--primary)]">
                          {skillCategory(g.category, t)}
                        </span>
                        <span className="rounded-full bg-[var(--success-bg)] px-2 py-0.5 text-[9px] font-bold text-[var(--success-text)]">
                          {t('groups.badge_group')} · {g.participant_count}/{g.max_participants}
                        </span>
                      </div>

                      <h3 className="mt-3 break-words text-sm font-bold">
                        <Link to={`/groups/${g.id}`} className="hover:text-[var(--primary)] hover:underline">
                          {g.title}
                        </Link>
                      </h3>
                      <p className="mt-0.5 text-[10px] font-semibold text-[var(--primary)]">
                        {skillName(g.skill_name, t)} · {g.credit_cost} {t('groups.credits')}
                      </p>

                      <Link
                        to={`/profile/${g.teacher_id}`}
                        className="mt-2.5 flex w-fit items-center gap-2 rounded-full px-1 py-0.5 transition hover:bg-[var(--bg-soft)]"
                      >
                        <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-[var(--bg-soft)] text-xs font-bold text-[var(--primary)]">
                          {g.teacher_avatar ? (
                            <img src={g.teacher_avatar} alt="" className="h-full w-full object-cover" />
                          ) : (
                            (g.teacher_name || 'U').charAt(0).toUpperCase()
                          )}
                        </div>
                        <span className="text-[10px] font-medium text-[var(--text-secondary)] hover:underline">
                          {g.teacher_name || t('skills.user')}
                        </span>
                      </Link>

                      <p className="mt-2 text-[10px] text-[var(--text-secondary)]">
                        {new Date(g.scheduled_at).toLocaleString(dateLocale, {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {g.duration_hours} {t('groups.hour_short')}
                      </p>

                      <div className="mt-auto flex gap-2 pt-3">
                        {!isOwn && !mySt && !full ? (
                          <button
                            type="button"
                            disabled={groupActionBusyId === g.id}
                            onClick={() => void handleGroupAction('join', g.id)}
                            className="flex-1 rounded-lg bg-[var(--primary)] py-2.5 text-[10px] font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
                          >
                            {groupActionBusyId === g.id ? '…' : `${t('groups.join')} (${g.credit_cost})`}
                          </button>
                        ) : null}
                        <Link
                          to={`/groups/${g.id}`}
                          className="flex-1 rounded-lg border border-[var(--border)] py-2.5 text-center text-[10px] font-semibold text-[var(--primary)] transition hover:bg-[var(--bg-soft)]"
                        >
                          {isOwn ? t('groups.manage') : t('groups.open_detail')}
                        </Link>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="bg-[var(--bg-page)] px-4 py-12">
        <div className="mx-auto max-w-[1000px]">
          <div className="text-center">
            <p className="text-[9px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
              {t('skills.howEyebrow')}
            </p>

            <h2 className="mt-2 text-xl font-bold">
              {t('skills.howTitle')}
            </h2>

            <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
              {t('skills.howSubtitle')}
            </p>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              {
                number: '01',
                title: t('skills.step1Title'),
                description: t('skills.step1Description'),
              },
              {
                number: '02',
                title: t('skills.step2Title'),
                description: t('skills.step2Description'),
              },
              {
                number: '03',
                title: t('skills.step3Title'),
                description: t('skills.step3Description'),
              },
            ].map(item => (
              <article
                key={item.number}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-5 text-center"
              >
                <span className="text-[11px] font-bold text-[#a34ad2]">
                  {item.number}
                </span>

                <h3 className="mt-3 text-sm font-bold">{item.title}</h3>

                <p className="mt-2 text-[10px] leading-5 text-[var(--text-secondary)]">
                  {item.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* POPULAR CATEGORIES */}
      <section className="px-4 py-12">
        <div className="mx-auto max-w-[1000px]">
          <div className="text-center">
            <p className="text-[9px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
              {t('skills.wishEyebrow')}
            </p>

            <h2 className="mt-2 text-xl font-bold">
              {t('skills.wishTitle')}
            </h2>

            <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
              {t('skills.wishSubtitle')}
            </p>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {popularCategories.map(item => (
              <button
                key={item.name}
                onClick={() => {
                  navigate(`/skills/${slugifySkill(item.name)}`)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                className="rounded-xl border border-[#ecd1f6] bg-[var(--bg-card)] p-5 text-left transition hover:bg-[#fcf5ff] hover:shadow-sm"
              >
                <span className="text-xs font-bold text-[var(--primary)]">
                  {skillCategory(item.name, t)}
                </span>

                <p className="mt-3 text-[10px] text-[var(--text-secondary)]">
                  {t('skills.sharedCount', { count: item.count })}
                </p>

                <span className="mt-3 inline-block text-[10px] font-semibold text-[var(--primary)]">
                  {t('skills.viewSkills')}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* TOP TEACHERS */}
      <section className="bg-[var(--bg-page)] px-4 py-12">
        <div className="mx-auto max-w-[1000px]">
          <div className="text-center">
            <p className="text-[9px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
              {t('skills.leadersEyebrow')}
            </p>

            <h2 className="mt-2 text-xl font-bold">
              {t('skills.leadersTitle')}
            </h2>

            <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
              {t('skills.leadersSubtitle')}
            </p>
          </div>

          {topTeachers.length > 0 ? (
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {topTeachers.map((teacher, index) => (
                <Link
                  key={teacher.id}
                  to={`/profile/${teacher.id}`}
                  className="rounded-xl border border-[#eed8f8] bg-[var(--bg-card)] p-4 text-center transition hover:-translate-y-0.5 hover:shadow-md"
                  title={t('skills.viewProfile')}
                >
                  <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-[var(--primary)] text-[10px] font-bold text-white">
                    {index + 1}
                  </span>

                  <div className="mx-auto mt-3 flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-[var(--bg-soft)] text-sm font-bold text-[var(--primary)]">
                    {teacher.avatar ? (
                      <img
                        src={teacher.avatar}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      teacher.name.charAt(0).toUpperCase()
                    )}
                  </div>

                  <h3 className="mt-2 text-xs font-bold">
                    {teacher.name || t('skills.user')}
                  </h3>

                  <p className="mt-2 text-[10px] text-[var(--text-secondary)]">
                    {t('skills.sharesCount', { count: teacher.count })}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
              {t('skills.noSharers')}
            </p>
          )}
        </div>
      </section>

      {/* SUCCESS MESSAGE */}
      {requestSuccess && (
        <div className="fixed bottom-[80px] right-3 z-50 rounded-xl border border-green-200 bg-[var(--bg-card)] px-5 py-4 shadow-lg sm:bottom-5 sm:right-5">
          <p className="text-sm font-semibold text-green-700">
            ✓ {requestSuccess}
          </p>
          <button
            onClick={() => setRequestSuccess('')}
            className="mt-2 text-xs text-[var(--text-secondary)] underline"
          >
            {t('skills.close')}
          </button>
        </div>
      )}

      {/* BOOKING MODAL */}
      {selectedSkill && (
        <div
          className="of-scroll-contain fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#24105c]/50 px-4 py-6 backdrop-blur-sm"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-title"
            onClick={e => e.stopPropagation()}
            className="relative my-auto w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-6 shadow-2xl"
          >
            {/* Close button */}
            <button
              type="button"
              onClick={closeModal}
              disabled={submitting}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-soft)] text-lg text-[var(--text-secondary)] transition hover:bg-[#efdafa] disabled:opacity-50"
              aria-label={t('skills.close')}
            >
              ×
            </button>

            <div className="mb-5">
              <span className="inline-block rounded-full bg-[var(--bg-soft)] px-3 py-1 text-[10px] font-semibold text-[var(--primary)]">
                {t('skills.modalEyebrow')}
              </span>

              <h2
                id="booking-title"
                className="mt-3 text-xl font-bold text-[var(--text-primary)]"
              >
                {t('skills.modalTitle')}
              </h2>

              <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                {t('skills.modalSubtitle')}
              </p>
            </div>

            {/* Selected skill */}
            <div className="mb-5 rounded-xl border border-[#ecd1f6] bg-[var(--bg-soft)] p-4">
              <p className="text-[10px] text-[var(--text-secondary)]">
                {t('skills.selectedSkill')}
              </p>

              <h3 className="mt-1 break-words text-sm font-bold text-[var(--primary)]">
                {skillName(selectedSkill.name, t)}
              </h3>

              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {t('skills.teacher', {
                  name: selectedSkill.teacher.full_name || t('skills.user'),
                })}
              </p>

              <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                {skillCategory(selectedSkill.category, t)}
              </p>

              {/* Faza 10: qonaq xəbərdarlığı — baxmaq pulsuzdur, göndərmək üçün hesab */}
              {!user && (
                <p className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] px-3 py-2 text-[11px] font-medium text-[var(--text-secondary)]">
                  {t('skills.guestNotice')}
                </p>
              )}
            </div>

            {/* Vahid Qoşulma Rejimi Seçicisi: Fərdi (1:1) və ya Qrup şəklində */}
            <div className="mb-5">
              <p className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
                {t('skills.joinModeLabel')}
              </p>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-soft)] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setBookingJoinMode('individual')
                    setRequestError('')
                  }}
                  aria-pressed={bookingJoinMode === 'individual'}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    bookingJoinMode === 'individual'
                      ? 'bg-[var(--primary)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t('skills.joinIndividualTab')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBookingJoinMode('group')
                    setRequestError('')
                  }}
                  aria-pressed={bookingJoinMode === 'group'}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    bookingJoinMode === 'group'
                      ? 'bg-[var(--primary)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t('skills.joinGroupTab')}
                  {(groupsBySkillCard.get(selectedSkill.user_skill_id)?.length ?? 0) > 0 && (
                    <span className="ml-1.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">
                      {groupsBySkillCard.get(selectedSkill.user_skill_id)!.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {bookingJoinMode === 'group' ? (
              <div className="space-y-3">
                {(() => {
                  const directGroups = groupsBySkillCard.get(selectedSkill.user_skill_id) ?? []
                  const otherGroups = groupCards.filter(
                    g =>
                      g.teacher_id !== selectedSkill.teacher.id &&
                      normalizeSearchText(g.skill_name) === normalizeSearchText(selectedSkill.name)
                  )

                  const renderGroupOption = (g: GroupLessonSummary) => {
                    const mySt = myGroupMap.get(g.id)
                    const onWl = myWaitlistIds.has(g.id)
                    const full = g.participant_count >= g.max_participants
                    const busy = groupActionBusyId === g.id
                    return (
                      <div
                        key={g.id}
                        className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link
                              to={`/groups/${g.id}`}
                              onClick={closeModal}
                              className="text-xs font-bold text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
                            >
                              {g.title}
                            </Link>
                            <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                              {g.teacher_name || t('skills.user')} ·{' '}
                              {new Date(g.scheduled_at).toLocaleString(dateLocale, {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}{' '}
                              · {g.duration_hours} {t('groups.hour_short')}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-[var(--bg-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--primary)]">
                            {g.credit_cost} {t('groups.credits')}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--text-secondary)]">
                          <span>
                            {g.participant_count}/{g.max_participants} ({t('groups.min_short')}:{' '}
                            {g.min_participants})
                          </span>
                          <span>{t(`groups.status_${g.status}`)}</span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {mySt ? (
                            <>
                              <Link
                                to={`/groups/${g.id}`}
                                onClick={closeModal}
                                className="flex-1 rounded-lg bg-[var(--primary)] py-2 text-center text-[11px] font-semibold text-white"
                              >
                                {t('groups.open_detail')}
                              </Link>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleGroupAction('leave', g.id)}
                                className="rounded-lg border border-[var(--border)] px-3 py-2 text-[11px] font-semibold text-[var(--text-secondary)]"
                              >
                                {t('groups.leave')}
                              </button>
                            </>
                          ) : !full ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleGroupAction('join', g.id)}
                                className="flex-1 rounded-lg bg-[var(--primary)] py-2 text-[11px] font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
                              >
                                {busy ? '…' : `${t('groups.join')} — ${g.credit_cost} ${t('groups.credits')}`}
                              </button>
                              <Link
                                to={`/groups/${g.id}`}
                                onClick={closeModal}
                                className="rounded-lg border border-[var(--border)] px-3 py-2 text-[11px] font-semibold text-[var(--primary)]"
                              >
                                {t('groups.open_detail')}
                              </Link>
                            </>
                          ) : !onWl ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleGroupAction('waitlist', g.id)}
                              className="w-full rounded-lg border border-[var(--primary)] py-2 text-[11px] font-semibold text-[var(--primary)]"
                            >
                              {t('groups.join_waitlist')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleGroupAction('leave_waitlist', g.id)}
                              className="w-full rounded-lg border border-[var(--border)] py-2 text-[11px] font-semibold text-[var(--danger-text)]"
                            >
                              {t('groups.leave_waitlist_btn')}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  }

                  return (
                    <>
                      {directGroups.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg-soft)] p-4 text-center">
                          <p className="text-xs text-[var(--text-secondary)]">
                            {t('skills.noGroupSessionsForSkill')}
                          </p>
                          <button
                            type="button"
                            onClick={() => setBookingJoinMode('individual')}
                            className="mt-2.5 text-xs font-semibold text-[var(--primary)] underline"
                          >
                            {t('skills.joinIndividualTab')} →
                          </button>
                        </div>
                      ) : (
                        directGroups.map(renderGroupOption)
                      )}

                      {otherGroups.length > 0 && (
                        <div className="pt-2">
                          <p className="mb-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                            {t('skills.otherSkillGroupsTitle')}
                          </p>
                          <div className="space-y-2.5">{otherGroups.map(renderGroupOption)}</div>
                        </div>
                      )}

                      {requestError && (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-600">
                          {requestError}
                        </div>
                      )}
                    </>
                  )
                })()}
              </div>
            ) : (
            <form onSubmit={handleCreateRequest} className="space-y-4">

              {/* Duration */}
              <div>
                <label
                  htmlFor="duration"
                  className="mb-2 block text-xs font-semibold text-[var(--text-primary)]"
                >
                  {t('skills.durationLabel')}
                </label>

                <select
                  id="duration"
                  value={durationHours}
                  onChange={e => setDurationHours(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3 py-3 text-xs text-[var(--text-primary)] outline-none transition focus:border-[var(--primary)]"
                >
                  <option value={0.5}>{t('skills.trialOption')}</option>
                  {[1, 2, 3, 4].map(hours => (
                    <option key={hours} value={hours}>
                      {t('skills.hoursCredits', { count: hours })}
                    </option>
                  ))}
                </select>

                {/* Sınaq dərsi izahı — 0.5 kredit tanışlıq seansı (migrasiya 51) */}
                {durationHours === 0.5 && (
                  <p className="mt-2 rounded-lg bg-[var(--bg-soft)] px-3 py-2 text-[10px] font-medium text-[var(--primary)]">
                    {t('skills.trialHint')}
                  </p>
                )}
              </div>

              {/* Date and time */}
              <div>
                <label
                  htmlFor="scheduledAt"
                  className="mb-2 block text-xs font-semibold text-[var(--text-primary)]"
                >
                  {t('skills.whenLabel')}
                  <span className="ml-1 font-normal text-[var(--text-secondary)]">
                    {t('skills.optional')}
                  </span>
                </label>

                <input
                  id="scheduledAt"
                  type="datetime-local"
                  value={scheduledAt}
                  min={minScheduledAt}
                  onChange={e => setScheduledAt(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3 py-3 text-xs text-[var(--text-primary)] outline-none transition focus:border-[var(--primary)]"
                />

                {/* Konflikt xəbərdarlığı — seçilmiş vaxt mövcud dərsə düşürsə */}
                {conflictWarning && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-700">
                    ⚠ {t('skills.conflictWarning')}
                  </p>
                )}
              </div>

              {/* Müəllimin müsaitlik teqvimi — CANLI (Feature 1.1): müəllim
                  vaxt əlavə edəndə/dərs qəbul edəndə təqvim dərhal yenilənir */}
              <div>
                <p className="mb-1 block text-xs font-semibold text-[var(--text-primary)]">
                  {t('skills.availabilityLabel')}
                </p>
                <p className="mb-2 text-[10px] text-[var(--text-secondary)]">
                  {t('skills.pickSlotHint')}
                </p>

                <AvailabilityCalendar
                  teacherId={selectedSkill.teacher.id}
                  onPickSlot={isoLocal => setScheduledAt(isoLocal)}
                  compact
                />

                {scheduledAt && (
                  <p className="mt-2 rounded-lg bg-[var(--bg-soft)] px-3 py-2 text-[10px] font-semibold text-[var(--primary)]">
                    {t('skills.slotPicked', {
                      value: new Date(scheduledAt).toLocaleString(dateLocale, {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                    })}
                  </p>
                )}
              </div>

              {/* Message */}
              <div>
                <label
                  htmlFor="bookingMessage"
                  className="mb-2 block text-xs font-semibold text-[var(--text-primary)]"
                >
                  {t('skills.messageLabel')}
                  <span className="ml-1 font-normal text-[var(--text-secondary)]">
                    {t('skills.optional')}
                  </span>
                </label>

                <textarea
                  id="bookingMessage"
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder={t('skills.messagePlaceholder')}
                  className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3 py-3 text-xs text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-secondary)] focus:border-[var(--primary)]"
                />

                <p className="mt-1 text-right text-[10px] text-[var(--text-secondary)]">
                  {message.length}/500
                </p>
              </div>

              {/* Error */}
              {requestError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-xs text-red-600">
                  {requestError}
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[var(--primary)] py-3 text-xs font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? t('skills.sending')
                  : user
                    ? t('skills.sendBtn')
                    : t('skills.loginToBook')}
              </button>

              <p className="text-center text-[10px] leading-5 text-[var(--text-secondary)]">
                {t('skills.modalNote')}
              </p>
            </form>
            )}
          </div>
        </div>
      )}

      {/* QRUP SEANSI YARATMA MODALI — vahid kataloq daxilində */}
      {showCreateGroupModal && user && (
        <QuickCreateGroupModal
          catalogSkills={catalogSkills}
          onClose={() => setShowCreateGroupModal(false)}
          onCreated={() => {
            setShowCreateGroupModal(false)
            setLessonMode('group')
            setRequestSuccess(t('groups.published_done'))
            emitDataChanged('groups')
            setReloadTick(x => x + 1)
          }}
        />
      )}

    </div>
  )
}

function QuickCreateGroupModal({
  catalogSkills,
  onClose,
  onCreated,
}: {
  catalogSkills: CatalogSkillOption[]
  onClose: () => void
  onCreated: () => void
}) {
  const { t } = useTranslation()
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [difficulty, setDifficulty] = useState('beginner')
  const [language, setLanguage] = useState('az')
  const [duration, setDuration] = useState('1')
  const [lessonDate, setLessonDate] = useState('')
  const [startTime, setStartTime] = useState('19:00')
  const [minP, setMinP] = useState('3')
  const [maxP, setMaxP] = useState('6')
  const [cost, setCost] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const categories = useMemo(
    () => Array.from(new Set(catalogSkills.map(s => s.category))).sort(),
    [catalogSkills]
  )

  function handleSubjectChange(val: string) {
    setSubject(val)
    const match = catalogSkills.find(s => s.name.toLowerCase() === val.trim().toLowerCase())
    if (match && !category) setCategory(match.category)
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      const dt = new Date(`${lessonDate}T${startTime}`)
      if (!lessonDate || !startTime || Number.isNaN(dt.getTime())) {
        throw new Error('BAD_DATE')
      }
      const { error } = await supabase.rpc('create_group_lesson', {
        p_title: title.trim(),
        p_description: description.trim() || null,
        p_category: category.trim(),
        p_skill_name: subject.trim(),
        p_difficulty: difficulty,
        p_language: language,
        p_duration_hours: Number(duration),
        p_scheduled_at: dt.toISOString(),
        p_min_participants: Number(minP),
        p_max_participants: Number(maxP),
        p_credit_cost: cost ? Number(cost) : null,
        p_materials_url: null,
        p_prerequisites: null,
        p_publish: true,
      })
      if (error) throw error
      onCreated()
    } catch (ex) {
      setErr(dbErrorText(ex, t))
    } finally {
      setBusy(false)
    }
  }

  const inputCls = 'of-input mt-1 h-10 w-full px-3 text-xs'

  return (
    <div
      className="of-scroll-contain fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#24105c]/50 px-4 py-6 backdrop-blur-sm"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={e => e.stopPropagation()}
        className="relative my-auto w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">{t('groups.create_title')}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-soft)] text-lg text-[var(--text-secondary)]"
            aria-label={t('common.close')}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_title')} *</span>
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              required
              minLength={5}
              maxLength={120}
              className={inputCls}
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_skill')} *</span>
            <input
              list="skills-group-subjects"
              value={subject}
              onChange={e => handleSubjectChange(e.target.value)}
              required
              className={inputCls}
            />
            <datalist id="skills-group-subjects">
              {catalogSkills.map(s => (
                <option key={s.id} value={s.name}>
                  {skillName(s.name, t)}
                </option>
              ))}
            </datalist>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_category')} *</span>
            <input
              list="skills-group-categories"
              value={category}
              onChange={e => setCategory(e.target.value)}
              required
              className={inputCls}
            />
            <datalist id="skills-group-categories">
              {categories.map(c => (
                <option key={c} value={c}>
                  {skillCategory(c, t)}
                </option>
              ))}
            </datalist>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_date')} *</span>
            <input
              type="date"
              value={lessonDate}
              onChange={e => setLessonDate(e.target.value)}
              required
              className={inputCls}
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_start_time')} *</span>
            <input
              type="time"
              value={startTime}
              onChange={e => setStartTime(e.target.value)}
              required
              className={inputCls}
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_duration')} *</span>
            <input
              type="number"
              value={duration}
              onChange={e => setDuration(e.target.value)}
              min={0.5}
              max={4}
              step={0.5}
              required
              className={inputCls}
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {t('groups.f_cost')} ({t('groups.credits')})
            </span>
            <input
              type="number"
              value={cost}
              onChange={e => setCost(e.target.value)}
              min={0.5}
              step={0.5}
              placeholder={duration}
              className={inputCls}
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_min')} *</span>
            <input
              type="number"
              value={minP}
              onChange={e => setMinP(e.target.value)}
              min={2}
              max={20}
              required
              className={inputCls}
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_max')} *</span>
            <input
              type="number"
              value={maxP}
              onChange={e => setMaxP(e.target.value)}
              min={2}
              max={20}
              required
              className={inputCls}
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_difficulty')}</span>
            <select value={difficulty} onChange={e => setDifficulty(e.target.value)} className={inputCls}>
              <option value="beginner">{t('groups.diff_beginner')}</option>
              <option value="intermediate">{t('groups.diff_intermediate')}</option>
              <option value="advanced">{t('groups.diff_advanced')}</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_language')}</span>
            <select value={language} onChange={e => setLanguage(e.target.value)} className={inputCls}>
              <option value="az">{t('groups.lang_az')}</option>
              <option value="en">{t('groups.lang_en')}</option>
              <option value="ru">{t('groups.lang_ru')}</option>
              <option value="tr">{t('groups.lang_tr')}</option>
            </select>
          </label>

          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_description')}</span>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={2}
              maxLength={1000}
              className="of-input mt-1 w-full px-3 py-2 text-xs"
            />
          </label>

          {err && (
            <p className="of-banner of-banner-danger text-xs sm:col-span-2" role="alert">
              {err}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
            <button type="button" onClick={onClose} className="of-btn of-btn-outline-primary px-4 py-2 text-xs">
              {t('common.cancel')}
            </button>
            <button type="submit" disabled={busy} className="of-btn of-btn-primary px-5 py-2 text-xs">
              {busy ? '…' : t('groups.create_submit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default Skills
