/**
 * Admin — moderator paneli (yalnız admin istifadəçilər üçün).
 *
 * Funksiyalar:
 * - Bütün şikayətləri görüntülə
 * - Şikayətləri həll et / dismiss et
 * - İstifadəçiləri dayandır / bərpa et
 * - İstifadəçiləri verify et
 *
 * Təhlükəsizlik:
 * - Bu səhifə ProtectedRoute içindədir
 * - Bütün əməliyyatlar RPC vasitəsilə server tərəfdən yoxlanılır
 * - Admin statusu profiles.is_admin sütunundan oxunur
 * - RPC-lər SECURITY DEFINER + admin yoxlaması edir
 */

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import PlatformStatsSection from '../components/PlatformStatsSection'

type ProfileRow = {
  id: string
  full_name: string
  email: string | null
  trust_level: string
  is_suspended: boolean
  suspended_until: string | null
  suspended_reason: string | null
  created_at: string
}

export default function Admin() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const [profiles, setProfiles] = useState<ProfileRow[]>([])
  const [profilesLoading, setProfilesLoading] = useState(true)
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  useEffect(() => {
    void loadProfiles()
  }, [])

  async function loadProfiles() {
    setProfilesLoading(true)
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, trust_level, is_suspended, suspended_until, suspended_reason, created_at')
      .order('created_at', { ascending: false })

    if (error) {
      setActionError(error.message)
    } else {
      setProfiles((data ?? []) as ProfileRow[])
    }
    setProfilesLoading(false)
  }

  async function handleSuspend(userId: string) {
    const reason = window.prompt(t('admin.suspendReasonPrompt'))
    if (!reason) return

    const durationStr = window.prompt(t('admin.suspendDurationPrompt'), '24')
    const duration = durationStr ? parseInt(durationStr, 10) : null

    setActionError('')
    setActionSuccess('')

    const { error } = await supabase.rpc('suspend_user', {
      p_user_id: userId,
      p_duration_hours: duration,
      p_reason: reason,
    })

    if (error) {
      setActionError(error.message)
    } else {
      setActionSuccess(t('admin.suspendedSuccess'))
      void loadProfiles()
    }
  }

  async function handleUnsuspend(userId: string) {
    setActionError('')
    setActionSuccess('')

    const { error } = await supabase.rpc('unsuspend_user', {
      p_user_id: userId,
    })

    if (error) {
      setActionError(error.message)
    } else {
      setActionSuccess(t('admin.unsuspendedSuccess'))
      void loadProfiles()
    }
  }

  async function handleVerify(userId: string) {
    setActionError('')
    setActionSuccess('')

    const { error } = await supabase.rpc('verify_user', {
      p_user_id: userId,
    })

    if (error) {
      setActionError(error.message)
    } else {
      setActionSuccess(t('admin.verifiedSuccess'))
      void loadProfiles()
    }
  }

  // Şikayət idarəetməsi AdminReportsSection komponentinə köçürülüb (migration 32)

  if (!user) return null

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#281078]">{t('admin.title')}</h1>
          <p className="mt-1 text-sm text-[#8065a8]">{t('admin.subtitle')}</p>
        </div>
        <Link
          to="/admin/analytics"
          className="rounded-full bg-[#861bd2] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#7015b5] dark:bg-[#8b5cf6] dark:hover:bg-[#7c4aec]"
        >
          📊 {t('analytics.linkButton')}
        </Link>
      </div>

      {actionError && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {actionSuccess}
        </div>
      )}

      {/* Platforma statistikası — İnkişaf Planı VIII.3 (migration 24) */}
      <section className="mt-8">
        <h2 className="text-lg font-bold text-[#281078]">
          {t('admin.statsTitle')}
        </h2>
        <PlatformStatsSection />
      </section>

      {/* Pending Review Lessons section — admin manual yoxlama */}
      <section className="mt-8">
        <h2 className="text-lg font-bold text-[#281078]">
          {t('admin.pendingReviewTitle')}
        </h2>
        <PendingReviewSection t={t} />
      </section>

      {/* Skill proposals — istifadəçi təklifləri (migration 18/19) */}
      <section className="mt-8">
        <h2 className="text-lg font-bold text-[#281078]">
          {t('admin.proposalsTitle')}
        </h2>
        <SkillProposalsSection t={t} />
      </section>

      {/* Reports section — filtrlər + daxili qeydlər (migration 32) */}
      <section className="mt-8">
        <h2 className="text-lg font-bold text-[#281078]">
          {t('admin.reportsTitle')}
        </h2>
        <AdminReportsSection t={t} />
      </section>

      {/* Users section */}
      <section className="mt-10">
        <h2 className="text-lg font-bold text-[#281078]">{t('admin.usersTitle')}</h2>

        {profilesLoading ? (
          <p className="mt-3 text-sm text-[#8065a8]">{t('common.loading')}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#ead0f6] text-[#8065a8]">
                  <th className="py-2 pr-4 font-semibold">{t('admin.userName')}</th>
                  <th className="py-2 pr-4 font-semibold">{t('admin.trustLevel')}</th>
                  <th className="py-2 pr-4 font-semibold">{t('admin.status')}</th>
                  <th className="py-2 pr-4 font-semibold">{t('admin.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((profile) => (
                  <tr key={profile.id} className="border-b border-[#f0e2f7]">
                    <td className="py-3 pr-4 font-medium text-[#281078]">
                      {profile.full_name || '—'}
                      <div className="text-[10px] text-[#a18bb8]">
                        {profile.id.slice(0, 8)}...
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          profile.trust_level === 'verified'
                            ? 'bg-blue-50 text-blue-700'
                            : profile.trust_level === 'trusted'
                            ? 'bg-purple-50 text-purple-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {profile.trust_level}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      {profile.is_suspended ? (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">
                          {t('admin.suspended')}
                        </span>
                      ) : (
                        <span className="rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-700">
                          {t('admin.active')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {profile.trust_level !== 'verified' && profile.id !== user.id && (
                          <button
                            onClick={() => handleVerify(profile.id)}
                            className="rounded-lg bg-blue-600 px-2 py-1 text-[9px] font-semibold text-white hover:bg-blue-700"
                          >
                            ✓ {t('admin.verify')}
                          </button>
                        )}
                        {!profile.is_suspended && profile.id !== user.id && (
                          <button
                            onClick={() => handleSuspend(profile.id)}
                            className="rounded-lg bg-red-600 px-2 py-1 text-[9px] font-semibold text-white hover:bg-red-700"
                          >
                            ⏸ {t('admin.suspend')}
                          </button>
                        )}
                        {profile.is_suspended && (
                          <button
                            onClick={() => handleUnsuspend(profile.id)}
                            className="rounded-lg border border-green-200 px-2 py-1 text-[9px] font-semibold text-green-700 hover:bg-green-50"
                          >
                            ▶ {t('admin.unsuspend')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  )
}

// =====================================================================
// AdminReportsSection — şikayətlərin tam idarəetməsi (migration 32)
//   - Status + kateqoriya filtrləri (get_reports_admin RPC)
//   - Detal modal: daxili admin qeydləri (istifadəçiyə görünmür)
//   - Status keçidləri: pending → reviewing → resolved|dismissed
//     (update_report_status RPC — audit log ilə)
// =====================================================================

type AdminReportRow = {
  id: number
  reporter_name: string
  reported_name: string
  reported_id: string
  reason: string
  description: string | null
  status: string
  created_at: string
  resolved_at: string | null
  resolution_note: string | null
  notes_count: number
}

type ReportDetails = {
  id: number
  reporterName: string
  reportedName: string
  reason: string
  description: string | null
  status: string
  createdAt: string
  resolutionNote: string | null
  notes: { id: number; adminName: string; note: string; createdAt: string }[]
}

const REPORT_STATUSES = ['pending', 'reviewing', 'resolved', 'dismissed'] as const
const REPORT_CATEGORIES = [
  'spam',
  'fake_account',
  'harassment',
  'inappropriate_content',
  'scam',
  'off_platform_payment',
  'other',
] as const

function AdminReportsSection({ t }: { t: (key: string) => string }) {
  const [reports, setReports] = useState<AdminReportRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [categoryFilter, setCategoryFilter] = useState<string>('')
  const [details, setDetails] = useState<ReportDetails | null>(null)
  const [noteText, setNoteText] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')

    const { data, error: err } = await supabase.rpc('get_reports_admin', {
      p_status: statusFilter || null,
      p_category: categoryFilter || null,
    })

    if (err) {
      setError(err.message)
    } else {
      setReports((data ?? []) as AdminReportRow[])
    }
    setLoading(false)
  }, [statusFilter, categoryFilter])

  useEffect(() => {
    let cancelled = false

    async function initialLoad() {
      if (cancelled) return
      await load()
    }

    void initialLoad()

    return () => {
      cancelled = true
    }
  }, [load])

  async function openDetails(reportId: number) {
    setNoteText('')
    const { data, error: err } = await supabase.rpc('get_report_details_admin', {
      p_report_id: reportId,
    })
    if (err) {
      setError(err.message)
    } else {
      setDetails(data as unknown as ReportDetails)
    }
  }

  async function updateStatus(
    reportId: number,
    status: 'reviewing' | 'resolved' | 'dismissed',
    note?: string
  ) {
    setActionLoading(true)
    const { error: err } = await supabase.rpc('update_report_status', {
      p_report_id: reportId,
      p_status: status,
      p_admin_note: note?.trim() ? note.trim() : null,
    })

    if (err) {
      setError(err.message)
    } else {
      setDetails(null)
      await load()
    }
    setActionLoading(false)
  }

  const statusChip = (status: string) => {
    if (status === 'pending')
      return 'bg-amber-50 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300'
    if (status === 'reviewing')
      return 'bg-blue-50 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300'
    if (status === 'resolved')
      return 'bg-green-50 text-green-700 dark:bg-green-400/10 dark:text-green-300'
    return 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-[#9c8fc0]'
  }

  return (
    <div className="mt-3">
      {/* Filtrlər */}
      <div className="flex flex-wrap gap-2">
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="rounded-lg border border-[#edc4fa] bg-white px-3 py-1.5 text-xs text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
        >
          <option value="">{t('admin.reportsFilterAllStatuses')}</option>
          {REPORT_STATUSES.map(s => (
            <option key={s} value={s}>
              {t(`admin.reportStatus.${s}`)}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-[#edc4fa] bg-white px-3 py-1.5 text-xs text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
        >
          <option value="">{t('admin.reportsFilterAllCategories')}</option>
          {REPORT_CATEGORIES.map(c => (
            <option key={c} value={c}>
              {t(`report.categories.${c}`)}
            </option>
          ))}
        </select>
      </div>

      {/* Siyahı */}
      {loading ? (
        <p className="mt-3 text-sm text-[#8065a8]">{t('common.loading')}</p>
      ) : error ? (
        <p className="mt-3 text-sm text-red-600">{error}</p>
      ) : reports.length === 0 ? (
        <p className="mt-3 text-sm text-[#8065a8]">{t('admin.noReports')}</p>
      ) : (
        <div className="mt-3 space-y-3">
          {reports.map(report => (
            <article
              key={report.id}
              className="rounded-xl border border-[#ead0f6] bg-white p-4 dark:border-[#3d2f66] dark:bg-[#221840]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="rounded-full bg-[#f4e1fb] px-2.5 py-0.5 text-[10px] font-semibold text-[#8b20d5]">
                    {t(`report.categories.${report.reason}`)}
                  </span>
                  <span
                    className={`ml-2 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusChip(report.status)}`}
                  >
                    {t(`admin.reportStatus.${report.status}`)}
                  </span>
                  {report.notes_count > 0 && (
                    <span className="ml-2 text-[10px] text-[#a18bb8]">
                      📝 {report.notes_count}
                    </span>
                  )}
                  <p className="mt-1.5 text-xs text-[#604c85] dark:text-[#c4b5e4]">
                    <strong>{report.reported_name}</strong> ← {report.reporter_name}
                  </p>
                  {report.description && (
                    <p className="mt-1 line-clamp-2 max-w-xl text-[11px] text-[#604c85] dark:text-[#a795cd]">
                      {report.description}
                    </p>
                  )}
                  <p className="mt-1 text-[10px] text-[#a18bb8]">
                    {new Date(report.created_at).toLocaleString()}
                  </p>
                </div>
                <button
                  onClick={() => void openDetails(report.id)}
                  className="rounded-lg border border-[#e8b9f7] px-3 py-1.5 text-[10px] font-semibold text-[#8065a8] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#2a2048]"
                >
                  {t('admin.reportDetails')}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Detal modalı */}
      {details && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-[#221840]">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-[#281078] dark:text-[#ece5fb]">
                {t('admin.reportDetails')}
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusChip(details.status)}`}
              >
                {t(`admin.reportStatus.${details.status}`)}
              </span>
            </div>

            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-[#8065a8]">{t('report.reportedUser')}</dt>
                <dd className="font-semibold text-[#281078] dark:text-[#ece5fb]">{details.reportedName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#8065a8]">{t('report.reporter')}</dt>
                <dd className="font-semibold text-[#281078] dark:text-[#ece5fb]">{details.reporterName}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#8065a8]">{t('report.category')}</dt>
                <dd className="font-semibold text-[#281078] dark:text-[#ece5fb]">
                  {t(`report.categories.${details.reason}`)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#8065a8]">{t('report.submittedAt')}</dt>
                <dd className="font-semibold text-[#281078] dark:text-[#ece5fb]">
                  {new Date(details.createdAt).toLocaleString()}
                </dd>
              </div>
            </dl>

            {details.description && (
              <div className="mt-4 rounded-xl bg-[#faf4fd] p-3 text-xs text-[#604c85] dark:bg-[#2a2048] dark:text-[#c4b5e4]">
                <p className="mb-1 font-semibold text-[#8065a8]">{t('report.description')}</p>
                {details.description}
              </div>
            )}

            {/* Daxili admin qeydləri — istifadəçilərə görünmür (RLS) */}
            <div className="mt-4">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-[#8065a8]">
                {t('admin.internalNotes')}
              </p>
              {details.notes.length === 0 ? (
                <p className="text-xs text-[#a18bb8]">{t('admin.noNotes')}</p>
              ) : (
                <div className="space-y-2">
                  {details.notes.map(n => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-[#f0e2f7] p-2.5 text-[11px] dark:border-[#3d2f66]"
                    >
                      <p className="text-[#604c85] dark:text-[#c4b5e4]">{n.note}</p>
                      <p className="mt-1 text-[9px] text-[#a18bb8]">
                        {n.adminName} · {new Date(n.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Yeni daxili qeyd + status keçidləri */}
            <textarea
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              rows={2}
              placeholder={t('admin.notePlaceholder')}
              className="mt-4 w-full rounded-xl border border-[#edc4fa] bg-white px-3 py-2.5 text-xs text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
            />

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                onClick={() => setDetails(null)}
                className="rounded-xl border border-[#e8b9f7] px-4 py-2 text-xs font-semibold text-[#8065a8] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#2a2048]"
              >
                {t('common.close')}
              </button>
              {details.status === 'pending' && (
                <button
                  disabled={actionLoading}
                  onClick={() => void updateStatus(details.id, 'reviewing', noteText)}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {t('admin.markReviewing')}
                </button>
              )}
              {(details.status === 'pending' || details.status === 'reviewing') && (
                <>
                  <button
                    disabled={actionLoading}
                    onClick={() => void updateStatus(details.id, 'resolved', noteText)}
                    className="rounded-xl bg-green-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-green-700 disabled:opacity-50"
                  >
                    {t('admin.resolve')}
                  </button>
                  <button
                    disabled={actionLoading}
                    onClick={() => void updateStatus(details.id, 'dismissed', noteText)}
                    className="rounded-xl border border-red-200 px-4 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-200/40 dark:text-red-300 dark:hover:bg-red-500/10"
                  >
                    {t('admin.dismiss')}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// =====================================================================
// SkillProposalsSection — istifadəçilərin göndərdiyi bacarıq təklifləri
// skill_proposals cədvəli (migration 18) + respond_skill_proposal RPC
// (migration 19). RLS: admin bütün təklifləri görür; status yalnız
// SECURITY DEFINER RPC ilə dəyişir — təsdiq olunan bacarıq skills-
// cədvəlinə düşür, hər iki tərəfə bildiriş gedir.
// =====================================================================

type SkillProposal = {
  id: number
  name: string
  category: string
  description: string | null
  status: string
  created_at: string
  proposer?: { full_name: string | null } | null
}

function SkillProposalsSection({ t }: { t: (key: string) => string }) {
  const [proposals, setProposals] = useState<SkillProposal[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadProposals() {
      const { data, error: err } = await supabase
        .from('skill_proposals')
        .select(
          `id,
           name,
           category,
           description,
           status,
           created_at,
           proposer:profiles!skill_proposals_proposed_by_fkey ( full_name )`
        )
        .eq('status', 'pending')
        .order('created_at', { ascending: true })

      if (cancelled) return
      if (err) {
        setError(err.message)
      } else {
        setProposals((data ?? []) as unknown as SkillProposal[])
      }
      setLoading(false)
    }

    void loadProposals()

    return () => {
      cancelled = true
    }
  }, [])

  async function handleRespond(id: number, decision: 'approved' | 'rejected') {
    setActionLoading(id)
    setError('')

    const { error: err } = await supabase.rpc('respond_skill_proposal', {
      p_proposal_id: id,
      p_decision: decision,
    })

    if (err) {
      setError(err.message)
    } else {
      // Siyahını yenilə — qəbul/red olunan təklif siyahıdan çıxır
      const { data, error: reloadErr } = await supabase
        .from('skill_proposals')
        .select(
          `id,
           name,
           category,
           description,
           status,
           created_at,
           proposer:profiles!skill_proposals_proposed_by_fkey ( full_name )`
        )
        .eq('status', 'pending')
        .order('created_at', { ascending: true })

      if (reloadErr) {
        setError(reloadErr.message)
      } else {
        setProposals((data ?? []) as unknown as SkillProposal[])
      }
    }
    setActionLoading(null)
  }

  if (loading) return <p className="mt-3 text-sm text-[#8065a8]">{t('common.loading')}</p>
  if (error) return <p className="mt-3 text-sm text-red-600">{error}</p>
  if (proposals.length === 0)
    return <p className="mt-3 text-sm text-[#8065a8]">{t('admin.noProposals')}</p>

  return (
    <div className="mt-3 space-y-3">
      {proposals.map((proposal) => (
        <article
          key={proposal.id}
          className="rounded-xl border border-[#ead0f6] bg-white p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#281078]">
                {proposal.name}
                <span className="ml-2 rounded-full bg-[#f4e1fb] px-2.5 py-0.5 text-[10px] font-semibold text-[#8b20d5]">
                  {proposal.category}
                </span>
              </h3>
              {proposal.description && (
                <p className="mt-2 text-xs text-[#604c85]">{proposal.description}</p>
              )}
              <p className="mt-1 text-[10px] text-[#a18bb8]">
                {t('admin.proposalBy')}: {proposal.proposer?.full_name?.trim() || '—'} ·{' '}
                {new Date(proposal.created_at).toLocaleString()}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                disabled={actionLoading === proposal.id}
                onClick={() => handleRespond(proposal.id, 'approved')}
                className="rounded-lg bg-green-600 px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-green-700 disabled:opacity-50"
              >
                ✓ {t('admin.proposalApprove')}
              </button>
              <button
                disabled={actionLoading === proposal.id}
                onClick={() => handleRespond(proposal.id, 'rejected')}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-[10px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                ✕ {t('admin.proposalReject')}
              </button>
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}

// =====================================================================
// PendingReviewSection — pending_review statuslu dərslərin admin paneli
// Migration 15-dəki get_pending_review_lessons və resolve_pending_lesson
// RPC-lərini istifadə edir.
// =====================================================================

type PendingReviewLesson = {
  lesson_request_id: number
  teacher_name: string
  student_name: string
  skill_name: string
  duration_hours: number
  lesson_started_at: string
  teacher_attendance_pct: number
  student_attendance_pct: number
  blocking_reason: string
}

function PendingReviewSection({ t }: { t: (key: string) => string }) {
  const [lessons, setLessons] = useState<PendingReviewLesson[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadLessons() {
      const { data, error: err } = await supabase.rpc('get_pending_review_lessons')
      if (cancelled) return
      if (err) {
        setError(err.message)
      } else {
        setLessons((data ?? []) as PendingReviewLesson[])
      }
      setLoading(false)
    }

    void loadLessons()

    return () => {
      cancelled = true
    }
  }, [])

  async function handleResolve(lessonId: number, action: 'complete' | 'cancel') {
    setActionLoading(lessonId)
    const { error: err } = await supabase.rpc('resolve_pending_lesson', {
      p_request_id: lessonId,
      p_action: action,
      p_note: null,
    })
    if (err) {
      setError(err.message)
    } else {
      // Reload after resolve
      const { data } = await supabase.rpc('get_pending_review_lessons')
      setLessons((data ?? []) as PendingReviewLesson[])
    }
    setActionLoading(null)
  }

  if (loading) return <p className="mt-3 text-sm text-[#8065a8]">{t('common.loading')}</p>
  if (error) return <p className="mt-3 text-sm text-red-600">{error}</p>
  if (lessons.length === 0)
    return <p className="mt-3 text-sm text-[#8065a8]">{t('admin.noPendingReview')}</p>

  return (
    <div className="mt-3 space-y-3">
      {lessons.map((lesson) => (
        <article
          key={lesson.lesson_request_id}
          className="rounded-xl border border-amber-200 bg-amber-50 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#281078]">
                {lesson.skill_name} — {lesson.duration_hours}h
              </h3>
              <p className="mt-1 text-xs text-[#604c85]">
                {t('admin.teacher')}: {lesson.teacher_name} ·{' '}
                {t('admin.student')}: {lesson.student_name}
              </p>
              <p className="mt-1 text-[10px] text-[#a18bb8]">
                {new Date(lesson.lesson_started_at).toLocaleString()}
              </p>
              <div className="mt-2 flex gap-4 text-[10px]">
                <span className="text-[#8065a8]">
                  {t('admin.teacherAttendance')}: {lesson.teacher_attendance_pct}%
                </span>
                <span className="text-[#8065a8]">
                  {t('admin.studentAttendance')}: {lesson.student_attendance_pct}%
                </span>
              </div>
              <p className="mt-1 text-[10px] font-semibold text-red-600">
                {t('admin.blockingReason')}: {lesson.blocking_reason}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                disabled={actionLoading === lesson.lesson_request_id}
                onClick={() => handleResolve(lesson.lesson_request_id, 'complete')}
                className="rounded-lg bg-green-600 px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-green-700 disabled:opacity-50"
              >
                {t('admin.approveCredit')}
              </button>
              <button
                disabled={actionLoading === lesson.lesson_request_id}
                onClick={() => handleResolve(lesson.lesson_request_id, 'cancel')}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-[10px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                {t('admin.cancelLesson')}
              </button>
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}
