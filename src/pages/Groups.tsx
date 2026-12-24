/**
 * Groups — Qrup Dərsləri kəşf səhifəsi (Part A/C).
 *
 * - Qonaqlar üçün AÇIQ kataloq (group_lesson_cards VIEW — yalnız
 *   təhlükəsiz sahələr: saylar, statuslar; room_name/e-poçt YOXDUR).
 * - Giriş etmişlər üçün: qeydiyyat / waitlist / çıxış düymələri.
 * - Müəllimlər üçün: "Qrup dərsi yarat" forma (create_group_lesson RPC).
 * - Filtrlər: axtarış (diakritik-normalizə), kateqoriya, çətinlik, dil.
 * - "Mənim qruplarım" (qeydiyyatlı istifadəçi): öyrəndiklərim + öyrətdiklərim.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useCredits } from '../hooks/useCredits'
import { normalizeSearchText } from '../lib/skillI18n'
import { dbErrorText } from '../lib/formValidation'
import Seo from '../components/Seo'

type GroupCard = {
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

type MyParticipation = { group_lesson_id: string; status: string }

const STATUS_BADGE: Record<string, string> = {
  open: 'bg-[#e8f0fe] text-[#1a56b0]',
  confirmed: 'bg-[#e3f5e8] text-[#1d7a35]',
  waiting_for_participants: 'bg-[#fff4d6] text-[#8a6d00]',
  in_progress: 'bg-[#f3e8fd] text-[#6b21a8]',
  completed: 'bg-[#e6e9ef] text-[#4b5563]',
  cancelled: 'bg-[#fde8e8] text-[#a11d1d]',
}

export default function Groups() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { balance } = useCredits()

  const [cards, setCards] = useState<GroupCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [difficulty, setDifficulty] = useState('all')
  const [language, setLanguage] = useState('all')
  const [mine, setMine] = useState<MyParticipation[]>([])
  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionMsg, setActionMsg] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [tab, setTab] = useState<'discover' | 'my'>('discover')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('group_lesson_cards')
        .select('*')
        .order('scheduled_at', { ascending: true })
        .limit(200)
      if (err) throw err
      setCards((data as GroupCard[]) ?? [])

      if (user) {
        const { data: mineData } = await supabase
          .from('group_participants')
          .select('group_lesson_id, status')
          .eq('user_id', user.id)
          .neq('status', 'withdrawn')
        setMine((mineData as MyParticipation[]) ?? [])
      }
    } catch (e) {
      setError(dbErrorText(e, t))
    } finally {
      setLoading(false)
    }
  }, [t, user])

  useEffect(() => {
    void load()
  }, [load])

  const myStatus = useCallback(
    (id: string) => mine.find(m => m.group_lesson_id === id)?.status ?? null,
    [mine]
  )

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search)
    return cards.filter(c => {
      if (
        q &&
        !normalizeSearchText(
          `${c.title} ${c.skill_name} ${c.category} ${c.teacher_name ?? ''}`
        ).includes(q)
      )
        return false
      if (difficulty !== 'all' && c.difficulty !== difficulty) return false
      if (language !== 'all' && c.language !== language) return false
      return true
    })
  }, [cards, search, difficulty, language])

  const discoverCards = useMemo(
    () => filtered.filter(c => c.status !== 'cancelled' && c.status !== 'completed'),
    [filtered]
  )

  const myGroups = useMemo(() => {
    const ids = new Set(mine.map(m => m.group_lesson_id))
    return filtered.filter(c => ids.has(c.id))
  }, [filtered, mine])

  const teaching = useMemo(
    () => filtered.filter(c => user && c.teacher_id === user.id),
    [filtered, user]
  )

  // --- qeydiyyat / waitlist / çıxış ---
  async function act(fn: 'join' | 'leave' | 'waitlist' | 'leave_waitlist', id: string) {
    if (!user) return
    setBusyId(id)
    setActionMsg(null)
    try {
      const rpc =
        fn === 'join' ? 'join_group_lesson'
        : fn === 'leave' ? 'leave_group_lesson'
        : fn === 'waitlist' ? 'join_group_waitlist'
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

  const now = Date.now()

  function card(c: GroupCard, opts: { showManage?: boolean } = {}) {
    const st = user ? myStatus(c.id) : null
    const isTeacher = user && c.teacher_id === user.id
    const full = c.participant_count >= c.max_participants
    const deadlinePassed = new Date(c.registration_deadline).getTime() < now
    const canJoin =
      user && !isTeacher && !st && !full && !deadlinePassed &&
      ['open', 'confirmed'].includes(c.status)

    return (
      <article
        key={c.id}
        className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 shadow-sm transition hover:shadow-md"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link to={`/groups/${c.id}`} className="block truncate text-sm font-bold text-[var(--text)] hover:underline">
              {c.title}
            </Link>
            <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
              {c.skill_name} · {c.category}
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[c.status] ?? 'bg-[var(--bg-muted)] text-[var(--text-secondary)]'}`}>
            {t(`groups.status_${c.status}`)}
          </span>
        </div>

        <div className="mt-3 space-y-1 text-xs text-[var(--text-secondary)]">
          <p>👨‍🏫 {c.teacher_name ?? '—'}</p>
          <p>🕒 {new Date(c.scheduled_at).toLocaleString()} · {c.duration_hours} {t('groups.hour_short')}</p>
          <p>🎓 {t(`groups.diff_${c.difficulty}`)} · {t(`groups.lang_${c.language}`)}</p>
          <p>
            👥 <b className="text-[var(--text)]">{c.participant_count} / {c.max_participants}</b>
            <span className="ml-1">({t('groups.min_short')}: {c.min_participants})</span>
            {c.waitlist_count > 0 && <span className="ml-1">· ⏳ {c.waitlist_count}</span>}
          </p>
          <p>💛 {c.credit_cost} {t('groups.credits')}</p>
        </div>

        {/* iştirakçı progress bar */}
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
          <div
            className="h-full rounded-full bg-[var(--primary)] transition-all"
            style={{ width: `${Math.min(100, (c.participant_count / c.max_participants) * 100)}%` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {opts.showManage && isTeacher && (
            <Link
              to={`/groups/${c.id}`}
              className="flex-1 rounded-lg bg-[var(--primary)] px-3 py-2 text-center text-xs font-semibold text-white hover:opacity-90"
            >
              {t('groups.manage')}
            </Link>
          )}

          {canJoin && (
            <button
              onClick={() => void act('join', c.id)}
              disabled={busyId === c.id}
              className="flex-1 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {busyId === c.id ? '…' : t('groups.join')}
            </button>
          )}

          {user && !isTeacher && !st && !deadlinePassed &&
            ['open', 'confirmed'].includes(c.status) && full && (
            <button
              onClick={() => void act('waitlist', c.id)}
              disabled={busyId === c.id}
              className="flex-1 rounded-lg border border-[var(--primary)] px-3 py-2 text-xs font-semibold text-[var(--primary)] transition hover:bg-[var(--bg-muted)] disabled:opacity-50"
            >
              {t('groups.join_waitlist')}
            </button>
          )}

          {st === 'registered' && !isTeacher && (
            <button
              onClick={() => void act('leave', c.id)}
              disabled={busyId === c.id}
              className="flex-1 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-muted)] disabled:opacity-50"
            >
              {t('groups.leave')}
            </button>
          )}

          {st === null && user && c.status === 'waiting_for_participants' && (
            <span className="text-[10px] text-[var(--text-secondary)]">{t('groups.waiting_hint')}</span>
          )}

          {!user && (
            <Link
              to="/login"
              state={{ from: `/groups/${c.id}` }}
              className="flex-1 rounded-lg bg-[var(--primary)] px-3 py-2 text-center text-xs font-semibold text-white hover:opacity-90"
            >
              {t('groups.join_login')}
            </Link>
          )}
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
          <h1 className="text-2xl font-bold text-[var(--text)]">
            🎓 {t('groups.title')}
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-xs leading-6 text-[var(--text-secondary)] sm:text-sm">
            {t('groups.subtitle')}
          </p>
        </div>

        {/* Tab-lar + yaratma düyməsi */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              onClick={() => setTab('discover')}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                tab === 'discover'
                  ? 'bg-[var(--primary)] text-white'
                  : 'border border-[var(--border)] text-[var(--text)] hover:bg-[var(--bg-muted)]'
              }`}
            >
              {t('groups.tab_discover')}
            </button>
            {user && (
              <button
                onClick={() => setTab('my')}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  tab === 'my'
                    ? 'bg-[var(--primary)] text-white'
                    : 'border border-[var(--border)] text-[var(--text)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                {t('groups.tab_my')}
              </button>
            )}
          </div>

          {user && (
            <button
              onClick={() => setShowCreate(v => !v)}
              className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
            >
              {showCreate ? '✕' : '+'} {t('groups.create_btn')}
            </button>
          )}
        </div>

        {/* Yaratma formu */}
        {showCreate && user && (
          <CreateGroupForm
            onCreated={() => {
              setShowCreate(false)
              void load()
              setTab('my')
            }}
            onCancel={() => setShowCreate(false)}
          />
        )}

        {/* Filtrlər (yalnız kəşf tabında) */}
        {tab === 'discover' && (
          <div className="mt-4 flex flex-wrap gap-2">
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t('groups.search_placeholder')}
              aria-label={t('groups.search_placeholder')}
              className="h-9 min-w-[180px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 text-xs outline-none"
            />
            <select
              value={difficulty}
              onChange={e => setDifficulty(e.target.value)}
              aria-label={t('groups.filter_difficulty')}
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2 text-xs"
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
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2 text-xs"
            >
              <option value="all">{t('groups.filter_all_langs')}</option>
              <option value="az">{t('groups.lang_az')}</option>
              <option value="en">{t('groups.lang_en')}</option>
              <option value="ru">{t('groups.lang_ru')}</option>
              <option value="tr">{t('groups.lang_tr')}</option>
            </select>
          </div>
        )}

        {/* Kredit balansı xatırlatması */}
        {user && typeof balance === 'number' && (
          <p className="mt-3 text-[11px] text-[var(--text-secondary)]">
            💛 {t('groups.balance_now')}: <b className="text-[var(--text)]">{balance}</b> {t('groups.credits')}
            <span className="ml-2 opacity-80">({t('groups.no_charge_hint')})</span>
          </p>
        )}

        {actionMsg && (
          <p className="mt-3 rounded-lg bg-[#e3f5e8] px-3 py-2 text-xs text-[#1d7a35]" role="status">
            ✓ {actionMsg}
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-lg bg-[#fde8e8] px-3 py-2 text-xs text-[#a11d1d]" role="alert">
            {error}
          </p>
        )}

        {/* Kartlar */}
        {loading ? (
          <p className="mt-8 text-center text-xs text-[var(--text-secondary)]">{t('common.loading')}</p>
        ) : tab === 'discover' ? (
          discoverCards.length === 0 ? (
            <p className="mt-8 text-center text-xs text-[var(--text-secondary)]">
              {t('groups.empty_discover')}
            </p>
          ) : (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {discoverCards.map(c => card(c))}
            </div>
          )
        ) : (
          <>
            <h2 className="mt-6 text-sm font-bold text-[var(--text)]">{t('groups.my_teaching')}</h2>
            {teaching.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">{t('groups.empty_teaching')}</p>
            ) : (
              <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {teaching.map(c => card(c, { showManage: true }))}
              </div>
            )}

            <h2 className="mt-8 text-sm font-bold text-[var(--text)]">{t('groups.my_learning')}</h2>
            {myGroups.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">{t('groups.empty_learning')}</p>
            ) : (
              <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {myGroups.map(c => card(c))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}

/* ================= YARATMA FORMASI ================= */

function CreateGroupForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [title, setTitle] = useState('')
  const [skillName, setSkillName] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [difficulty, setDifficulty] = useState('beginner')
  const [language, setLanguage] = useState('az')
  const [duration, setDuration] = useState('1')
  const [datetimeLocal, setDatetimeLocal] = useState('')
  const [minP, setMinP] = useState('3')
  const [maxP, setMaxP] = useState('6')
  const [cost, setCost] = useState('')
  const [prerequisites, setPrerequisites] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setErr(null)
    try {
      const scheduledAt = new Date(datetimeLocal)
      if (Number.isNaN(scheduledAt.getTime())) throw new Error('BAD_DATE')

      const { data, error: rpcErr } = await supabase.rpc('create_group_lesson', {
        p_title: title.trim(),
        p_description: description.trim() || null,
        p_category: category.trim(),
        p_skill_name: skillName.trim(),
        p_difficulty: difficulty,
        p_language: language,
        p_duration_hours: Number(duration),
        p_scheduled_at: scheduledAt.toISOString(),
        p_min_participants: Number(minP),
        p_max_participants: Number(maxP),
        p_credit_cost: cost ? Number(cost) : null,
        p_prerequisites: prerequisites.trim() || null,
        p_publish: true,
      })
      if (rpcErr) throw rpcErr
      if (data) onCreated()
    } catch (e) {
      setErr(dbErrorText(e, t))
    } finally {
      setBusy(false)
    }
  }

  const inputCls =
    'h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 text-xs outline-none focus:border-[var(--primary)]'

  return (
    <form
      onSubmit={submit}
      className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4"
    >
      <h2 className="text-sm font-bold text-[var(--text)]">{t('groups.create_title')}</h2>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_title')} *</span>
          <input value={title} onChange={e => setTitle(e.target.value)} required minLength={5} maxLength={120}
            className={inputCls} />
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_skill')} *</span>
          <input value={skillName} onChange={e => setSkillName(e.target.value)} required className={inputCls} />
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_category')} *</span>
          <input value={category} onChange={e => setCategory(e.target.value)} required className={inputCls} />
        </label>

        <label className="block sm:col-span-2">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_description')}</span>
          <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} maxLength={2000}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-xs outline-none focus:border-[var(--primary)]" />
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_difficulty')}</span>
          <select value={difficulty} onChange={e => setDifficulty(e.target.value)} className={inputCls}>
            <option value="beginner">{t('groups.diff_beginner')}</option>
            <option value="intermediate">{t('groups.diff_intermediate')}</option>
            <option value="advanced">{t('groups.diff_advanced')}</option>
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_language')}</span>
          <select value={language} onChange={e => setLanguage(e.target.value)} className={inputCls}>
            <option value="az">{t('groups.lang_az')}</option>
            <option value="en">{t('groups.lang_en')}</option>
            <option value="ru">{t('groups.lang_ru')}</option>
            <option value="tr">{t('groups.lang_tr')}</option>
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_duration')} *</span>
          <input type="number" value={duration} onChange={e => setDuration(e.target.value)}
            min={0.5} max={4} step={0.5} required className={inputCls} />
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_datetime')} *</span>
          <input type="datetime-local" value={datetimeLocal} onChange={e => setDatetimeLocal(e.target.value)}
            required className={inputCls} />
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_min')} *</span>
          <input type="number" value={minP} onChange={e => setMinP(e.target.value)}
            min={2} max={19} required className={inputCls} />
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_max')} *</span>
          <input type="number" value={maxP} onChange={e => setMaxP(e.target.value)}
            min={3} max={20} required className={inputCls} />
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--text-secondary)]">
            {t('groups.f_cost')} ({t('groups.credits')}) — {t('groups.f_cost_hint')}
          </span>
          <input type="number" value={cost} onChange={e => setCost(e.target.value)}
            min={0.5} step={0.5} placeholder={duration} className={inputCls} />
        </label>

        <label className="block">
          <span className="text-[11px] text-[var(--text-secondary)]">{t('groups.f_prerequisites')}</span>
          <input value={prerequisites} onChange={e => setPrerequisites(e.target.value)} maxLength={500}
            className={inputCls} />
        </label>
      </div>

      <p className="mt-3 rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-[11px] leading-5 text-[var(--text-secondary)]">
        💡 {t('groups.create_hint')}
      </p>

      {err && <p className="mt-3 rounded-lg bg-[#fde8e8] px-3 py-2 text-xs text-[#a11d1d]" role="alert">{err}</p>}

      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={busy}
          className="rounded-lg bg-[var(--primary)] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50">
          {busy ? '…' : t('groups.create_submit')}
        </button>
        <button type="button" onClick={onCancel}
          className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]">
          {t('common.cancel')}
        </button>
      </div>
    </form>
  )
}
