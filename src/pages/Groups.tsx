/**
 * Groups — Qrup Dərsləri kəşf və yaratma səhifəsi (Part A & Part C — Spec #3, #4, #7, #18).
 *
 * - Qonaqlar üçün AÇIQ kataloq (group_lesson_cards VIEW — yalnız təhlükəsiz sahələr:
 *   saylar, statuslar; room_name və şəxsi məlumat YOXDUR).
 * - Filtrlər (Spec #18): Fənn/başlıq axtarışı (diakritik-normalizə: "sexsi" → "Şəxsi",
 *   "proqramlasdirma" → "Proqramlaşdırma"), Kateqoriya, Çətinlik, Dil, Tarix, Müəllim,
 *   Boş yerlər ("Yalnız boş yeri olanlar").
 * - Gözləmə / Maraq siyahısı (Spec #7): həm dolu qruplarda gözləmə siyahısına yazılmaq,
 *   həm də açıq qruplarda kredit kəsilmədən və dərhal rezervasiya etmədən maraq bildirmək;
 *   yer açıq olduqda bir toxunuşla qeydiyyatı təsdiqləmək.
 * - Yaratma forması (Spec #3): Başlıq, Təsvif, Kateqoriya, Fənn, Çətinlik, Dil, Müddət,
 *   Tarix, Başlama saatı, Minimum/Maksimum iştirakçı (standart 3..6), Tələbə başına kredit,
 *   Dərs materialları linki, İstəyə bağlı ilkin tələblər, Dərhal dərc et / Qaralama kimi saxla.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useCredits } from '../hooks/useCredits'
import {
  normalizeSearchText,
  skillCategory,
  skillCategorySearchVariants,
  skillName,
  skillNameSearchVariants,
} from '../lib/skillI18n'
import { dbErrorText } from '../lib/formValidation'
import { SkeletonSkillGrid } from '../components/Skeleton'
import Seo from '../components/Seo'

type GroupCard = {
  id: string
  lesson_type: 'group'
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
  materials_url: string | null
  prerequisites: string | null
  participant_count: number
  waitlist_count: number
}

type MyParticipation = { group_lesson_id: string; status: string }
type CatalogSkill = { id: number; name: string; category: string }

const STATUS_CHIP: Record<string, string> = {
  draft: 'of-chip of-chip-outline',
  open: 'of-chip of-chip-info',
  waiting_for_participants: 'of-chip of-chip-warning',
  confirmed: 'of-chip of-chip-success',
  in_progress: 'of-chip of-chip-info',
  completed: 'of-chip of-chip-success',
  cancelled: 'of-chip of-chip-danger',
}

function localDateIso(isoTimestamp: string): string {
  const d = new Date(isoTimestamp)
  if (Number.isNaN(d.getTime())) return ''
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export default function Groups() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { balance } = useCredits()

  const [cards, setCards] = useState<GroupCard[]>([])
  const [catalogSkills, setCatalogSkills] = useState<CatalogSkill[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Spec #18 Discovery filtrləri
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [difficulty, setDifficulty] = useState('all')
  const [language, setLanguage] = useState('all')
  const [dateFilter, setDateFilter] = useState('')
  const [teacherFilter, setTeacherFilter] = useState('all')
  const [onlyAvailableSeats, setOnlyAvailableSeats] = useState(false)

  const [mine, setMine] = useState<MyParticipation[]>([])
  const [myWaitlist, setMyWaitlist] = useState<Set<string>>(new Set())
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionMsg, setActionMsg] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [tab, setTab] = useState<'discover' | 'my'>('discover')
  const [now, setNow] = useState(0)

  useEffect(() => {
    const raf = requestAnimationFrame(() => setNow(Date.now()))
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => {
      cancelAnimationFrame(raf)
      window.clearInterval(timer)
    }
  }, [])

  const load = useCallback(async () => {
    await Promise.resolve()
    setLoading(true)
    setError(null)
    try {
      const [{ data, error: err }, { data: skillsData }] = await Promise.all([
        supabase
          .from('group_lesson_cards')
          .select('*')
          .order('scheduled_at', { ascending: true })
          .limit(200),
        supabase.from('skills').select('id, name, category').order('category', { ascending: true }),
      ])
      if (err) throw err
      setCards((data as GroupCard[]) ?? [])
      setCatalogSkills((skillsData as CatalogSkill[]) ?? [])

      if (user) {
        const [{ data: mineData }, { data: wlData }] = await Promise.all([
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
        setMine((mineData as MyParticipation[]) ?? [])
        setMyWaitlist(new Set(((wlData ?? []) as { group_lesson_id: string }[]).map(w => w.group_lesson_id)))
      } else {
        setMine([])
        setMyWaitlist(new Set())
      }
    } catch (e) {
      setError(dbErrorText(e, t))
    } finally {
      setLoading(false)
    }
  }, [t, user])

  useEffect(() => {
    let ignore = false
    async function run() {
      await Promise.resolve()
      if (!ignore) await load()
    }
    void run()
    return () => {
      ignore = true
    }
  }, [load])

  const myStatus = useCallback(
    (id: string) => mine.find(m => m.group_lesson_id === id)?.status ?? null,
    [mine]
  )

  const categoryOptions = useMemo(() => {
    const set = new Set<string>()
    for (const c of cards) if (c.category) set.add(c.category)
    for (const s of catalogSkills) if (s.category) set.add(s.category)
    return Array.from(set).sort()
  }, [cards, catalogSkills])

  const teacherOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const c of cards) {
      if (c.status !== 'draft' && c.teacher_id) {
        map.set(c.teacher_id, c.teacher_name || '—')
      }
    }
    return Array.from(map.entries())
  }, [cards])

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search).trim()
    return cards.filter(c => {
      if (q) {
        const subjectMatch = skillNameSearchVariants(c.skill_name, t).some(v => v.includes(q))
        const catMatch = skillCategorySearchVariants(c.category, t).some(v => v.includes(q))
        const textMatch = normalizeSearchText(
          `${c.title} ${c.description ?? ''} ${c.teacher_name ?? ''}`
        ).includes(q)
        if (!subjectMatch && !catMatch && !textMatch) return false
      }
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false
      if (difficulty !== 'all' && c.difficulty !== difficulty) return false
      if (language !== 'all' && c.language !== language) return false
      if (teacherFilter !== 'all' && c.teacher_id !== teacherFilter) return false
      if (dateFilter && localDateIso(c.scheduled_at) !== dateFilter) return false
      if (onlyAvailableSeats && c.participant_count >= c.max_participants) return false
      return true
    })
  }, [cards, search, categoryFilter, difficulty, language, teacherFilter, dateFilter, onlyAvailableSeats, t])

  const discoverCards = useMemo(
    () =>
      filtered.filter(
        c => c.status !== 'draft' && c.status !== 'cancelled' && c.status !== 'completed'
      ),
    [filtered]
  )

  const myGroups = useMemo(() => {
    const ids = new Set(mine.map(m => m.group_lesson_id))
    return cards.filter(c => ids.has(c.id))
  }, [cards, mine])

  const myWaitlistGroups = useMemo(
    () => cards.filter(c => myWaitlist.has(c.id) && !mine.some(m => m.group_lesson_id === c.id)),
    [cards, myWaitlist, mine]
  )

  const teaching = useMemo(
    () => cards.filter(c => user && c.teacher_id === user.id),
    [cards, user]
  )

  async function act(fn: 'join' | 'leave' | 'waitlist' | 'leave_waitlist', id: string) {
    if (!user) return
    setBusyId(id)
    setActionMsg(null)
    setError(null)
    try {
      const rpc =
        fn === 'join'
          ? 'join_group_lesson'
          : fn === 'leave'
            ? 'leave_group_lesson'
            : fn === 'waitlist'
              ? 'join_group_waitlist'
              : 'leave_group_waitlist'
      const { error: err } = await supabase.rpc(rpc, { p_group_id: id })
      if (err) throw err
      setActionMsg(t(`groups.action_${fn}`))
      await load()
    } catch (e) {
      setError(dbErrorText(e, t))
    } finally {
      setBusyId(null)
    }
  }

  const hasActiveFilters =
    Boolean(search.trim()) ||
    categoryFilter !== 'all' ||
    difficulty !== 'all' ||
    language !== 'all' ||
    Boolean(dateFilter) ||
    teacherFilter !== 'all' ||
    onlyAvailableSeats

  function resetFilters() {
    setSearch('')
    setCategoryFilter('all')
    setDifficulty('all')
    setLanguage('all')
    setDateFilter('')
    setTeacherFilter('all')
    setOnlyAvailableSeats(false)
  }

  function renderCard(c: GroupCard, opts: { showManage?: boolean } = {}) {
    const st = user ? myStatus(c.id) : null
    const inWaitlist = user ? myWaitlist.has(c.id) : false
    const isTeacher = Boolean(user && c.teacher_id === user.id)
    const full = c.participant_count >= c.max_participants
    const seatsLeft = Math.max(0, c.max_participants - c.participant_count)
    const deadlinePassed = now > 0 && c.status === 'open' && new Date(c.registration_deadline).getTime() < now
    const startPassed = now > 0 && new Date(c.scheduled_at).getTime() <= now
    const joinableStatus = ['open', 'waiting_for_participants', 'confirmed'].includes(c.status)
    const canJoin = Boolean(user && !isTeacher && !st && !full && !deadlinePassed && !startPassed && joinableStatus)

    return (
      <article
        key={c.id}
        className="of-card flex flex-col justify-between p-5 transition hover:shadow-md"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <Link
                to={`/groups/${c.id}`}
                className="block truncate text-base font-bold text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
              >
                {c.title}
              </Link>
              <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                {skillName(c.skill_name, t)} · {skillCategory(c.category, t)}
              </p>
            </div>
            <span className={STATUS_CHIP[c.status] ?? 'of-chip of-chip-outline'}>
              {t(`groups.status_${c.status}`)}
            </span>
          </div>

          <div className="mt-3.5 space-y-1.5 text-xs text-[var(--text-secondary)]">
            <p className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary)] text-[10px] font-bold text-[var(--primary-contrast)]">
                {c.teacher_avatar ? (
                  <img src={c.teacher_avatar} alt="" className="h-full w-full object-cover" />
                ) : (
                  (c.teacher_name || '?').charAt(0).toUpperCase()
                )}
              </span>
              <Link
                to={`/profile/${c.teacher_id}`}
                className="truncate font-medium text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
              >
                {c.teacher_name ?? '—'}
              </Link>
            </p>
            <p>
              🕒 {new Date(c.scheduled_at).toLocaleString()} · {c.duration_hours} {t('groups.hour_short')}
            </p>
            <p>
              🎓 {t(`groups.diff_${c.difficulty}`)} · {t(`groups.lang_${c.language}`)}
            </p>
            <p>
              👥{' '}
              <b className="text-[var(--text-primary)]">
                {c.participant_count} / {c.max_participants}
              </b>{' '}
              <span>
                ({t('groups.min_short')}: {c.min_participants} · {t('groups.seats_left', { count: seatsLeft })})
              </span>
            </p>
            {c.waitlist_count > 0 && (
              <p className="text-[11px] text-[var(--primary)]">
                ⏳ {t('groups.interested_count', { count: c.waitlist_count })}
              </p>
            )}
            <p className="font-medium text-[var(--text-primary)]">
              💛 {c.credit_cost} {t('groups.credits')} / {t('groups.per_student')}
            </p>
          </div>

          {/* İştirakçı progress bar */}
          <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-soft)]">
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-all"
              style={{ width: `${Math.min(100, (c.participant_count / c.max_participants) * 100)}%` }}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {inWaitlist && !st && (
            <span className="rounded-lg bg-[var(--bg-soft)] px-2.5 py-1 text-center text-[11px] font-semibold text-[var(--primary)]">
              ⏳ {t('groups.on_waitlist_badge')}
            </span>
          )}

          <div className="flex flex-wrap gap-2">
            {(opts.showManage || isTeacher) && (
              <Link
                to={`/groups/${c.id}`}
                className="of-btn of-btn-primary flex-1 px-3 py-2 text-xs"
              >
                {t('groups.manage')}
              </Link>
            )}

            {canJoin && (
              <button
                type="button"
                onClick={() => void act('join', c.id)}
                disabled={busyId === c.id}
                className="of-btn of-btn-primary flex-1 px-3 py-2 text-xs"
              >
                {busyId === c.id
                  ? '…'
                  : inWaitlist
                    ? t('groups.confirm_from_waitlist')
                    : t('groups.join_cta')}
              </button>
            )}

            {/* Maraq / Gözləmə siyahısına qoşulma: həm qrup dolu olduqda, həm də hələ qərar verməyən tələbələr üçün ayrı maraq siyahısı (Spec #7) */}
            {user && !isTeacher && !st && !inWaitlist && !startPassed && joinableStatus && (
              <button
                type="button"
                onClick={() => void act('waitlist', c.id)}
                disabled={busyId === c.id}
                className={`of-btn of-btn-outline-primary px-3 py-2 text-xs ${full ? 'flex-1' : ''}`}
                title={t('groups.express_interest_hint')}
              >
                {full ? t('groups.join_waitlist') : `⏳ ${t('groups.express_interest')}`}
              </button>
            )}

            {inWaitlist && !st && !isTeacher && (
              <button
                type="button"
                onClick={() => void act('leave_waitlist', c.id)}
                disabled={busyId === c.id}
                className="of-btn of-btn-outline-danger px-3 py-2 text-xs"
              >
                {t('groups.leave_waitlist_btn')}
              </button>
            )}

            {st === 'registered' && !isTeacher && (
              <>
                <Link
                  to={`/groups/${c.id}`}
                  className="of-btn of-btn-primary flex-1 px-3 py-2 text-xs"
                >
                  {t('groups.open_detail')}
                </Link>
                {['open', 'waiting_for_participants', 'confirmed'].includes(c.status) && (
                  <button
                    type="button"
                    onClick={() => void act('leave', c.id)}
                    disabled={busyId === c.id}
                    className="of-btn of-btn-outline-primary px-3 py-2 text-xs"
                  >
                    {t('groups.leave')}
                  </button>
                )}
              </>
            )}

            {!user && (
              <Link
                to="/login"
                state={{ from: `/groups/${c.id}` }}
                className="of-btn of-btn-primary flex-1 px-3 py-2 text-xs"
              >
                {t('groups.join_login')}
              </Link>
            )}
          </div>
        </div>
      </article>
    )
  }

  return (
    <>
      <Seo titleKey="seo.groups.title" descKey="seo.groups.desc" path="/groups" />

      <div className="mx-auto max-w-6xl px-4 py-6">
        {/* Başlıq */}
        <div className="text-center">
          <h1 className="text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            🎓 {t('groups.title')}
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-xs leading-6 text-[var(--text-secondary)] sm:text-sm">
            {t('groups.subtitle')}
          </p>
        </div>

        {/* Tab-lar + yaratma düyməsi */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="of-tabs">
            <button
              type="button"
              onClick={() => setTab('discover')}
              aria-pressed={tab === 'discover'}
              className={`of-tab ${tab === 'discover' ? 'of-tab-active' : ''}`}
            >
              {t('groups.tab_discover')}
            </button>
            {user && (
              <button
                type="button"
                onClick={() => setTab('my')}
                aria-pressed={tab === 'my'}
                className={`of-tab ${tab === 'my' ? 'of-tab-active' : ''}`}
              >
                {t('groups.tab_my')}
              </button>
            )}
          </div>

          {user && (
            <button
              type="button"
              onClick={() => setShowCreate(v => !v)}
              className="of-btn of-btn-primary h-10 px-4 text-xs"
            >
              {showCreate ? '✕' : '+'} {t('groups.create_btn')}
            </button>
          )}
        </div>

        {/* Yaratma forması */}
        {showCreate && user && (
          <CreateGroupForm
            catalogSkills={catalogSkills}
            onCreated={() => {
              setShowCreate(false)
              void load()
              setTab('my')
            }}
            onCancel={() => setShowCreate(false)}
          />
        )}

        {/* Filtrlər — Spec #18: Fənn/axtarış, Kateqoriya, Çətinlik, Dil, Tarix, Müəllim, Boş yerlər */}
        {tab === 'discover' && (
          <div className="of-card mt-5 p-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex h-10 items-center rounded-xl border-2 border-[var(--border)] bg-[var(--bg-card)] px-3 sm:col-span-2">
                <span className="pr-2 text-[var(--text-secondary)]" aria-hidden="true">⌕</span>
                <input
                  type="search"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={t('groups.search_placeholder')}
                  aria-label={t('groups.search_placeholder')}
                  className="of-search-input h-full min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value)}
                aria-label={t('groups.f_category')}
                className="of-input h-10 px-3 text-xs"
              >
                <option value="all">{t('groups.filter_all_categories')}</option>
                {categoryOptions.map(cat => (
                  <option key={cat} value={cat}>
                    {skillCategory(cat, t)}
                  </option>
                ))}
              </select>

              <select
                value={difficulty}
                onChange={e => setDifficulty(e.target.value)}
                aria-label={t('groups.filter_difficulty')}
                className="of-input h-10 px-3 text-xs"
              >
                <option value="all">{t('groups.filter_all_levels')}</option>
                <option value="beginner">{t('groups.diff_beginner')}</option>
                <option value="intermediate">{t('groups.diff_intermediate')}</option>
                <option value="advanced">{t('groups.diff_advanced')}</option>
              </select>

              <select
                value={language}
                onChange={e => setLanguage(e.target.value)}
                aria-label={t('groups.filter_language')}
                className="of-input h-10 px-3 text-xs"
              >
                <option value="all">{t('groups.filter_all_langs')}</option>
                <option value="az">{t('groups.lang_az')}</option>
                <option value="en">{t('groups.lang_en')}</option>
                <option value="ru">{t('groups.lang_ru')}</option>
                <option value="tr">{t('groups.lang_tr')}</option>
              </select>

              <select
                value={teacherFilter}
                onChange={e => setTeacherFilter(e.target.value)}
                aria-label={t('groups.filter_teacher')}
                className="of-input h-10 px-3 text-xs"
              >
                <option value="all">{t('groups.filter_all_teachers')}</option>
                {teacherOptions.map(([tid, tname]) => (
                  <option key={tid} value={tid}>
                    {tname}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={dateFilter}
                onChange={e => setDateFilter(e.target.value)}
                aria-label={t('groups.filter_date')}
                className="of-input h-10 px-3 text-xs"
              />

              <div className="flex items-center justify-between gap-2 px-1">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={onlyAvailableSeats}
                    onChange={e => setOnlyAvailableSeats(e.target.checked)}
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                  <span>{t('groups.filter_available_only')}</span>
                </label>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold text-[var(--primary)] hover:underline"
                  >
                    {t('groups.filter_reset')}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Kredit balansı xatırlatması */}
        {user && typeof balance === 'number' && (
          <p className="mt-3 text-xs text-[var(--text-secondary)]">
            💛 {t('groups.balance_now')}: <b className="text-[var(--text-primary)]">{balance}</b> {t('groups.credits')}
            <span className="ml-2 opacity-85">({t('groups.no_charge_hint')})</span>
          </p>
        )}

        {actionMsg && (
          <p className="of-banner of-banner-success mt-3 text-xs" role="status">
            ✓ {actionMsg}
          </p>
        )}
        {error && (
          <p className="of-banner of-banner-danger mt-3 text-xs" role="alert">
            {error}
          </p>
        )}

        {/* Kartlar */}
        {loading ? (
          <div className="mt-6">
            <SkeletonSkillGrid count={6} />
          </div>
        ) : tab === 'discover' ? (
          discoverCards.length === 0 ? (
            <div className="of-soft mt-6 rounded-2xl border-2 border-[var(--border)] px-6 py-12 text-center">
              <p className="text-sm text-[var(--text-secondary)]">
                {hasActiveFilters ? t('groups.empty_filtered') : t('groups.empty_discover')}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="of-btn of-btn-outline-primary mt-3 px-4 py-2 text-xs"
                >
                  {t('groups.filter_reset')}
                </button>
              )}
            </div>
          ) : (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {discoverCards.map(c => renderCard(c))}
            </div>
          )
        ) : (
          <>
            <h2 className="mt-6 text-base font-bold text-[var(--text-primary)]">{t('groups.my_teaching')}</h2>
            {teaching.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">{t('groups.empty_teaching')}</p>
            ) : (
              <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {teaching.map(c => renderCard(c, { showManage: true }))}
              </div>
            )}

            <h2 className="mt-8 text-base font-bold text-[var(--text-primary)]">{t('groups.my_learning')}</h2>
            {myGroups.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">{t('groups.empty_learning')}</p>
            ) : (
              <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {myGroups.map(c => renderCard(c))}
              </div>
            )}

            {myWaitlistGroups.length > 0 && (
              <>
                <h2 className="mt-8 text-base font-bold text-[var(--text-primary)]">{t('groups.my_waitlist')}</h2>
                <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {myWaitlistGroups.map(c => renderCard(c))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </>
  )
}

/* ================= YARATMA FORMASI (Spec #3) ================= */

function CreateGroupForm({
  catalogSkills,
  onCreated,
  onCancel,
}: {
  catalogSkills: CatalogSkill[]
  onCreated: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const { user } = useAuth()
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
  const [materialsUrl, setMaterialsUrl] = useState('')
  const [prerequisites, setPrerequisites] = useState('')
  const [publishNow, setPublishNow] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const categories = useMemo(
    () => Array.from(new Set(catalogSkills.map(s => s.category))).sort(),
    [catalogSkills]
  )

  // Fənn seçiləndə kateqoriya boşdursa avtomatik doldur
  function handleSubjectChange(val: string) {
    setSubject(val)
    if (!category) {
      const match = catalogSkills.find(s => s.name.toLowerCase() === val.trim().toLowerCase())
      if (match) setCategory(match.category)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setErr(null)
    try {
      const scheduledAt = new Date(`${lessonDate}T${startTime}`)
      if (!lessonDate || !startTime || Number.isNaN(scheduledAt.getTime())) {
        throw new Error('BAD_DATE')
      }

      const { data, error: rpcErr } = await supabase.rpc('create_group_lesson', {
        p_title: title.trim(),
        p_description: description.trim() || null,
        p_category: category.trim(),
        p_skill_name: subject.trim(),
        p_difficulty: difficulty,
        p_language: language,
        p_duration_hours: Number(duration),
        p_scheduled_at: scheduledAt.toISOString(),
        p_min_participants: Number(minP),
        p_max_participants: Number(maxP),
        p_credit_cost: cost ? Number(cost) : null,
        p_materials_url: materialsUrl.trim() || null,
        p_prerequisites: prerequisites.trim() || null,
        p_publish: publishNow,
      })
      if (rpcErr) throw rpcErr
      if (data) onCreated()
    } catch (e) {
      setErr(dbErrorText(e, t))
    } finally {
      setBusy(false)
    }
  }

  const inputCls = 'of-input mt-1 h-10 w-full px-3 text-xs'

  return (
    <form onSubmit={submit} className="of-card mt-5 p-5">
      <h2 className="text-base font-bold text-[var(--text-primary)]">{t('groups.create_title')}</h2>

      <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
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
            list="group-catalog-skills"
            value={subject}
            onChange={e => handleSubjectChange(e.target.value)}
            required
            className={inputCls}
          />
          <datalist id="group-catalog-skills">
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
            list="group-catalog-categories"
            value={category}
            onChange={e => setCategory(e.target.value)}
            required
            className={inputCls}
          />
          <datalist id="group-catalog-categories">
            {categories.map(cat => (
              <option key={cat} value={cat}>
                {skillCategory(cat, t)}
              </option>
            ))}
          </datalist>
        </label>

        <label className="block sm:col-span-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_description')}</span>
          <textarea
            value={description}
            onChange={e => setDescription(e.target.value)}
            rows={3}
            maxLength={2000}
            className="of-input mt-1 w-full px-3 py-2 text-xs"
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
            {t('groups.f_cost')} ({t('groups.credits')}) — {t('groups.f_cost_hint')}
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
          <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_materials')}</span>
          <input
            type="url"
            value={materialsUrl}
            onChange={e => setMaterialsUrl(e.target.value)}
            placeholder="https://..."
            className={inputCls}
          />
        </label>

        <label className="block">
          <span className="text-xs font-medium text-[var(--text-secondary)]">{t('groups.f_prerequisites')}</span>
          <input
            value={prerequisites}
            onChange={e => setPrerequisites(e.target.value)}
            maxLength={500}
            className={inputCls}
          />
        </label>

        <label className="flex cursor-pointer items-center gap-2.5 sm:col-span-2">
          <input
            type="checkbox"
            checked={publishNow}
            onChange={e => setPublishNow(e.target.checked)}
            className="h-4 w-4 accent-[var(--primary)]"
          />
          <span className="text-xs font-medium text-[var(--text-primary)]">{t('groups.f_publish_now')}</span>
        </label>
      </div>

      <p className="mt-4 rounded-xl bg-[var(--bg-soft)] px-4 py-2.5 text-xs leading-5 text-[var(--text-secondary)]">
        💡 {t('groups.create_hint')}
      </p>

      {err && (
        <p className="of-banner of-banner-danger mt-3 text-xs" role="alert">
          {err}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="of-btn of-btn-primary px-5 py-2.5 text-xs">
          {busy ? '…' : publishNow ? t('groups.create_submit') : t('groups.create_draft_submit')}
        </button>
        <button type="button" onClick={onCancel} className="of-btn of-btn-outline-primary px-4 py-2.5 text-xs">
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}
