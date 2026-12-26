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
import { formatDMY } from '../lib/azDate'
import { useTranslation } from 'react-i18next'
import { nameModerationErrorText } from '../lib/moderationClient'
import PlatformStatsSection from '../components/PlatformStatsSection'
import {
  adminListMessageReports,
  adminResolveMessageReport,
  type AdminMessageReport,
} from '../lib/chatService'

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
  // Telefon nömrəsinə səlahiyyətli baxış (Feature 2 — migration 36)
  const [phoneTarget, setPhoneTarget] = useState<ProfileRow | null>(null)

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

  // Adın moderator tərəfindən dəyişdirilməsi (migrasiya 45):
  // təhqiramiz/qəbahətli adı server qaydalarına uyğun təmiz adla əvəz edir.
  // Yeni ad serverdə YENİDƏN yoxlanır; hər əməliyyat audit jurnalına düşür.
  async function handleRename(userId: string) {
    const newName = window.prompt(t('admin.renamePrompt'))
    if (!newName || !newName.trim()) return
    const reason = window.prompt(t('admin.renameReasonPrompt'))
    if (!reason || !reason.trim()) return

    setActionError('')
    setActionSuccess('')

    const { error } = await supabase.rpc('admin_rename_user', {
      p_user_id: userId,
      p_new_name: newName.trim(),
      p_reason: reason.trim(),
    })

    if (error) {
      setActionError(nameModerationErrorText(error.message, t))
    } else {
      setActionSuccess(t('admin.renameSuccess'))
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
    <div className="mx-auto max-w-5xl px-4 py-8">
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

      {/* Bilo sualları — hazır olmayan sualları cavablandır (migration 41) */}
      <section className="mt-8">
        <h2 className="text-lg font-bold text-[#281078]">
          {t('admin.biloQuestionsTitle')}
        </h2>
        <BiloQuestionsSection t={t} />
      </section>

      {/* Chat Moderation Reports (migration 61) */}
      <section className="mt-8">
        <h2 className="text-lg font-bold text-[#281078]">
          {t('chat.admin.title')}
        </h2>
        <ChatReportsSection t={t} />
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
                        <button
                          onClick={() => handleRename(profile.id)}
                          title={t('admin.renameButton')}
                          className="rounded-lg border border-purple-200 px-2 py-1 text-[9px] font-semibold text-purple-700 hover:bg-purple-50"
                        >
                          ✏️ {t('admin.renameButton')}
                        </button>
                        {profile.id !== user.id && (
                          <button
                            onClick={() => setPhoneTarget(profile)}
                            title={t('admin.phone.viewButton')}
                            className="rounded-lg border border-amber-200 px-2 py-1 text-[9px] font-semibold text-amber-700 hover:bg-amber-50"
                          >
                            📞 {t('admin.phone.viewButton')}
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

      {/* İstifadəçi rəylərinin moderasiyası (Feature 8 — migration 39) */}
      <section className="mt-10">
        <h2 className="text-lg font-bold text-[#281078]">{t('admin.feedbackTitle')}</h2>
        <AdminFeedbackSection t={t} />
      </section>

      {/* Avatar moderasiya kuyu — profil şəkilləri (migration 42) */}
      <section className="mt-10">
        <h2 className="text-lg font-bold text-[#281078]">{t('admin.avatarQueue.title')}</h2>
        <p className="mt-1 text-xs text-[#8065a8]">{t('admin.avatarQueue.subtitle')}</p>
        <AdminAvatarModerationSection t={t} />
      </section>

      {/* Telefon baxış audit jurnalı (Feature 2 — migration 36) */}
      <section className="mt-10">
        <h2 className="text-lg font-bold text-[#281078]">{t('admin.phone.logTitle')}</h2>
        <PhoneAccessLogSection t={t} />
      </section>

      {/* Səlahiyyətli telefon baxışı — səbəb + audit (Feature 2) */}
      {phoneTarget && (
        <AdminPhoneAccess
          target={phoneTarget}
          t={t}
          onClose={() => setPhoneTarget(null)}
        />
      )}
    </div>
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
// BiloQuestionsSection — Bilo köməkçisinə yazılan, əvvəlcədən hazır
// olmayan suallar (migration 30). Cavablandıqdan sonra sual avtomatik
// bilo_faq cədvəlinə düşür — Bilo panelində "hazır suallar" arasında
// hamıya görünür. RLS: admin bütün sualları görür; status yalnız
// answer_bilo_question SECURITY DEFINER RPC ilə dəyişir.
// =====================================================================

type BiloQuestionRow = {
  id: number
  question: string
  lang: string
  answer: string | null
  status: string
  created_at: string
  answered_at: string | null
  asker?: { full_name: string | null } | null
}

const BILO_Q_SELECT = `
  id,
  question,
  lang,
  answer,
  status,
  created_at,
  answered_at,
  asker:profiles!bilo_questions_user_id_fkey ( full_name )
`

function BiloQuestionsSection({ t }: { t: (key: string) => string }) {
  const [pending, setPending] = useState<BiloQuestionRow[]>([])
  const [answered, setAnswered] = useState<BiloQuestionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [sending, setSending] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadQuestions() {
      // Pending + son cavablandırılanlar paralel çəkilir
      const [{ data: pend, error: errPend }, { data: ans, error: errAns }] =
        await Promise.all([
          supabase
            .from('bilo_questions')
            .select(BILO_Q_SELECT)
            .eq('status', 'pending')
            .order('created_at', { ascending: true }),
          supabase
            .from('bilo_questions')
            .select(BILO_Q_SELECT)
            .eq('status', 'answered')
            .order('answered_at', { ascending: false })
            .limit(8),
        ])

      if (cancelled) return

      const firstError = errPend ?? errAns
      if (firstError) {
        setError(firstError.message)
      } else {
        setPending((pend ?? []) as unknown as BiloQuestionRow[])
        setAnswered((ans ?? []) as unknown as BiloQuestionRow[])
      }
      setLoading(false)
    }

    void loadQuestions()

    return () => {
      cancelled = true
    }
  }, [success])

  async function handleAnswer(id: number) {
    const answer = (drafts[id] ?? '').trim()
    if (!answer || sending === id) return

    setSending(id)
    setError('')
    setSuccess('')

    const { error: err } = await supabase.rpc('answer_bilo_question', {
      p_question_id: id,
      p_answer: answer,
    })

    if (err) {
      setError(err.message)
    } else {
      // success dəyişəndə effect siyahını yenidən çəkir
      setSuccess(t('admin.biloAnsweredNow'))
      setDrafts(prev => ({ ...prev, [id]: '' }))
    }
    setSending(null)
  }

  async function handleDelete(id: number) {
    if (deleting === id) return
    if (!window.confirm(t('admin.biloDeleteConfirm'))) return

    setDeleting(id)
    setError('')
    setSuccess('')

    const { error: err } = await supabase.rpc('admin_delete_bilo_question', {
      p_question_id: id,
    })

    if (err) {
      setError(err.message)
    } else {
      // success dəyişəndə effect siyahını yenidən çəkir
      setSuccess(t('admin.biloDeletedNow'))
    }
    setDeleting(null)
  }

  if (loading) return <p className="mt-3 text-sm text-[#8065a8]">{t('common.loading')}</p>

  return (
    <div className="mt-3">
      <p className="mb-3 text-[11px] text-[#8065a8]">{t('admin.biloFaqNote')}</p>

      {error && (
        <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-600">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-3 rounded-xl border border-green-200 bg-green-50 p-3 text-xs text-green-700">
          {success}
        </div>
      )}

      {/* Cavab gözləyən suallar */}
      {pending.length === 0 ? (
        <p className="text-sm text-[#8065a8]">{t('admin.noBiloQuestions')}</p>
      ) : (
        <div className="space-y-3">
          {pending.map(q => (
            <article
              key={q.id}
              className="rounded-xl border border-[#ead0f6] bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="max-w-[70%] min-w-[140px] break-words whitespace-pre-wrap text-sm font-semibold text-[#281078]">
                  {q.question}
                </p>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-[#f4e1fb] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#8b20d5]">
                    {q.lang}
                  </span>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-700">
                    {t('admin.biloPending')}
                  </span>
                  <button
                    onClick={() => void handleDelete(q.id)}
                    disabled={deleting === q.id}
                    title={t('admin.biloDeleteBtn')}
                    className="rounded-lg border border-red-200 px-2 py-1 text-[10px] font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                  >
                    {deleting === q.id ? '…' : `🗑 ${t('admin.biloDeleteBtn')}`}
                  </button>
                </div>
              </div>

              <p className="mt-1.5 text-[10px] text-[#a18bb8]">
                {t('admin.biloBy')}: {q.asker?.full_name?.trim() || t('admin.biloGuest')} ·{' '}
                {new Date(q.created_at).toLocaleString()}
              </p>

              <div className="mt-3">
                <textarea
                  value={drafts[q.id] ?? ''}
                  onChange={e =>
                    setDrafts(prev => ({ ...prev, [q.id]: e.target.value }))
                  }
                  rows={3}
                  maxLength={2000}
                  placeholder={t('admin.biloAnswerPlaceholder')}
                  aria-label={t('admin.biloAnswerPlaceholder')}
                  className="w-full resize-y rounded-xl border border-[#ead0f6] bg-white px-3 py-2 text-xs text-[#3b3155] outline-none transition placeholder:text-[#b49ac5] focus:border-purple-400 dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#d4c9ec]"
                />
                <div className="mt-2 flex justify-end">
                  <button
                    disabled={sending === q.id || !(drafts[q.id] ?? '').trim()}
                    onClick={() => void handleAnswer(q.id)}
                    className="rounded-lg bg-green-600 px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {sending === q.id
                      ? t('common.loading')
                      : `✓ ${t('admin.biloAnswerBtn')}`}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Son cavablandırılanlar */}
      {answered.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[10px] font-bold uppercase tracking-wide text-[#a18bb8]">
            {t('admin.biloAnsweredTitle')}
          </h3>
          <div className="mt-2 space-y-2">
            {answered.map(q => (
              <article
                key={q.id}
                className="rounded-xl border border-green-100 bg-green-50/50 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words whitespace-pre-wrap text-xs font-semibold text-[#281078]">{q.question}</p>
                    <p className="mt-1 break-words whitespace-pre-wrap text-xs text-[#604c85]">{q.answer}</p>
                    <p className="mt-1.5 text-[10px] text-[#a18bb8]">
                      {t('admin.biloAnsweredBy')}:{' '}
                      {new Date(q.answered_at ?? q.created_at).toLocaleString()}
                    </p>
                  </div>
                  <button
                    onClick={() => void handleDelete(q.id)}
                    disabled={deleting === q.id}
                    title={t('admin.biloDeleteBtn')}
                    className="shrink-0 rounded-lg border border-red-200 bg-white px-2 py-1 text-[10px] font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                  >
                    {deleting === q.id ? '…' : `🗑 ${t('admin.biloDeleteBtn')}`}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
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

// =====================================================================
// AdminPhoneAccess — səlahiyyətli telefon baxışı (Feature 2, migration 36)
//   - 3 səbəbdən biri MÜTLƏQ seçilir (insident / şikayət / əlaqə)
//   - admin_view_user_phone RPC: server tərəfdən admin yoxlaması +
//     hər baxış sensitive_access_log-a yazılır
//   - Nömrə yalnız bu modalda görünür, cədvəldə saxlanmır
// =====================================================================

const PHONE_REASONS = ['security_incident', 'complaint_investigation', 'contact_need'] as const

function AdminPhoneAccess({
  target,
  t,
  onClose,
}: {
  target: ProfileRow
  t: (key: string) => string
  onClose: () => void
}) {
  const [reason, setReason] = useState<string>('')
  const [note, setNote] = useState('')
  const [phone, setPhone] = useState<string | null>(null)
  const [attempted, setAttempted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function view() {
    if (!reason || loading) return
    setLoading(true)
    setError('')

    const { data, error: rpcError } = await supabase.rpc('admin_view_user_phone', {
      p_target_user_id: target.id,
      p_reason: reason,
      p_note: note.trim() || null,
    })

    setLoading(false)
    setAttempted(true)

    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setPhone((data as string | null) ?? null)
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 px-4 py-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
        onClick={e => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-[#281078]">
          {t('admin.phone.modalTitle')}
        </h3>
        <p className="mt-1 text-sm font-semibold text-[#604c85]">
          {target.full_name || target.id.slice(0, 8)}
        </p>

        {!attempted ? (
          <>
            <p className="mt-4 text-xs text-[#8065a8]">{t('admin.phone.reasonHint')}</p>
            <div className="mt-3 space-y-2">
              {PHONE_REASONS.map(r => (
                <label
                  key={r}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                    reason === r
                      ? 'border-[#9225d8] bg-[#faf4fd] text-[#861bd2]'
                      : 'border-[#ead0f6] text-[#4a3a6b] hover:bg-[#faf4fd]'
                  }`}
                >
                  <input
                    type="radio"
                    name="phone-reason"
                    checked={reason === r}
                    onChange={() => setReason(r)}
                    className="accent-[#9225d8]"
                  />
                  {t(`admin.phone.reasons.${r}`)}
                </label>
              ))}
            </div>

            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder={t('admin.phone.notePlaceholder')}
              rows={2}
              maxLength={500}
              className="mt-3 w-full rounded-xl border border-[#e8b9f7] px-3 py-2 text-xs focus:border-[#8b20d5] focus:outline-none"
            />

            {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}

            <div className="mt-4 flex gap-2">
              <button
                onClick={() => void view()}
                disabled={!reason || loading}
                className="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-amber-600 disabled:opacity-60"
              >
                {loading ? t('common.loading') : t('admin.phone.viewConfirm')}
              </button>
              <button
                onClick={onClose}
                className="rounded-xl border border-[#ead0f6] px-4 py-2.5 text-xs font-semibold text-[#4a3a6b] hover:bg-[#faf4fd]"
              >
                {t('common.cancel')}
              </button>
            </div>
          </>
        ) : error ? (
          <>
            <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
              {error}
            </p>
            <button
              onClick={onClose}
              className="mt-4 w-full rounded-xl bg-[#9225d8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#781bc0]"
            >
              {t('common.close')}
            </button>
          </>
        ) : (
          <>
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center">
              {phone ? (
                <p className="text-lg font-bold tabular-nums text-[#92400e]">{phone}</p>
              ) : (
                <p className="text-sm font-semibold text-amber-700">
                  {t('admin.phone.noPhone')}
                </p>
              )}
            </div>
            <p className="mt-3 text-[10px] leading-4 text-[#a18bb8]">
              {t('admin.phone.loggedNotice')}
            </p>
            <button
              onClick={onClose}
              className="mt-4 w-full rounded-xl bg-[#9225d8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#781bc0]"
            >
              {t('common.close')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// =====================================================================
// PhoneAccessLogSection — telefon baxışlarının audit jurnalı (Feature 2)
// =====================================================================

type AccessLogRow = {
  id: number
  admin_name: string
  target_name: string
  access_type: string
  reason: string
  note: string | null
  created_at: string
}

function PhoneAccessLogSection({ t }: { t: (key: string) => string }) {
  const [rows, setRows] = useState<AccessLogRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchLog = useCallback(async () => {
    const { data, error: err } = await supabase.rpc('get_sensitive_access_log', {
      p_limit: 10,
    })
    if (err) return { rows: null as AccessLogRow[] | null, error: err }
    return { rows: (data ?? []) as AccessLogRow[], error: null }
  }, [])

  useEffect(() => {
    let ignore = false

    async function load() {
      const { rows, error: err } = await fetchLog()
      if (ignore) return

      setLoading(false)
      if (err) {
        if (err.code === '42P01' || err.message.includes('does not exist')) {
          setError('')
          setRows([])
        } else {
          setError(err.message)
        }
        return
      }
      setRows(rows)
    }

    void load()
    return () => {
      ignore = true
    }
  }, [fetchLog])

  if (loading) {
    return <p className="mt-3 text-sm text-[#8065a8]">{t('common.loading')}</p>
  }
  if (error) {
    return <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>
  }
  if (rows.length === 0) {
    return <p className="mt-3 text-sm text-[#8065a8]">{t('admin.phone.emptyLog')}</p>
  }

  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-[#ead0f6] text-[#8065a8]">
            <th className="py-2 pr-3 font-semibold">{t('admin.phone.colAdmin')}</th>
            <th className="py-2 pr-3 font-semibold">{t('admin.phone.colTarget')}</th>
            <th className="py-2 pr-3 font-semibold">{t('admin.phone.colReason')}</th>
            <th className="py-2 pr-3 font-semibold">{t('admin.phone.colWhen')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.id} className="border-b border-[#f0e2f7]">
              <td className="py-2 pr-3 font-medium text-[#281078]">{r.admin_name || '—'}</td>
              <td className="py-2 pr-3 text-[#604c85]">{r.target_name || '—'}</td>
              <td className="py-2 pr-3">
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-700">
                  {t(`admin.phone.reasons.${r.reason}`)}
                </span>
                {r.access_type === 'phone_view_attempt' && (
                  <span className="ml-1 rounded-full bg-gray-100 px-1.5 py-0.5 text-[8px] font-bold text-gray-500">
                    {t('admin.phone.attempt')}
                  </span>
                )}
              </td>
              <td className="py-2 pr-3 text-[#a18bb8]">
                {new Date(r.created_at).toLocaleString(undefined, {
                  day: '2-digit', month: '2-digit', year: 'numeric',
                  hour: '2-digit', minute: '2-digit',
                })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// =====================================================================
// AdminFeedbackSection — istifadəçi rəylərinin moderasiyası
// (Feature 8 — migration 39)
//   - admin_get_feedback RPC: status filtri, şikayət sayı
//   - admin_set_feedback_status: gizlət (səbəb MÜTLƏQ) / yayımla — audit
//   - feedback_reports: şikayətləri həll et / əsassız elan et
// =====================================================================

type AdminFeedbackRow = {
  id: number
  user_id: string
  author_name: string
  rating: number
  comment: string | null
  status: string
  hidden_reason: string | null
  moderation_status: string | null
  moderation_reason: string | null
  moderation_at: string | null
  is_featured: boolean | null
  created_at: string
  report_count: number
}

function AdminFeedbackSection({ t }: { t: (key: string) => string }) {
  const [rows, setRows] = useState<AdminFeedbackRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  // Moderasiya filtri (migration 42): '' | pending_review | rejected | approved
  const [modFilter, setModFilter] = useState<string>('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [remoderating, setRemoderating] = useState(false)
  const [remoderatedCount, setRemoderatedCount] = useState<number | null>(null)

  const fetchFeedback = useCallback(async () => {
    const { data, error: err } = await supabase.rpc('admin_get_feedback', {
      p_status: statusFilter || null,
      p_moderation: modFilter || null,
    })
    if (err) return { rows: null as AdminFeedbackRow[] | null, error: err }
    return { rows: (data ?? []) as AdminFeedbackRow[], error: null }
  }, [statusFilter, modFilter])

  useEffect(() => {
    let ignore = false

    async function load() {
      const { rows, error: err } = await fetchFeedback()
      if (ignore) return

      setLoading(false)
      if (err) {
        if (err.code === '42P01' || err.message.includes('does not exist')) {
          setRows([])
          setError('')
        } else {
          setError(err.message)
        }
        return
      }
      setError('')
      setRows(rows)
    }

    void load()
    return () => {
      ignore = true
    }
  }, [fetchFeedback])

  async function reload() {
    setLoading(true)
    const { rows, error: err } = await fetchFeedback()
    setLoading(false)
    if (err) {
      setError(err.message)
      return
    }
    setError('')
    setRows(rows)
  }

  async function setStatus(row: AdminFeedbackRow, status: 'hidden' | 'published') {
    let reason: string | null = null
    if (status === 'hidden') {
      reason = window.prompt(t('admin.feedback.hideReasonPrompt'))
      if (!reason || reason.trim().length < 3) return
    }

    setBusyId(row.id)
    const { error: err } = await supabase.rpc('admin_set_feedback_status', {
      p_feedback_id: row.id,
      p_status: status,
      p_reason: reason,
    })
    setBusyId(null)

    if (err) {
      setError(err.message)
      return
    }
    setError('')
    void reload()
  }

  // KALICI silmə (migration 44): səbəb mütləq, audit jurnalına yazılır
  async function handleDelete(row: AdminFeedbackRow) {
    const reason = window.prompt(t('admin.feedback.deleteReasonPrompt'))
    if (!reason || reason.trim().length < 3) return

    setBusyId(row.id)
    const { error: err } = await supabase.rpc('admin_delete_feedback', {
      p_feedback_id: row.id,
      p_reason: reason,
    })
    setBusyId(null)

    if (err) {
      setError(err.message)
      return
    }
    setError('')
    void reload()
  }

  async function resolveReport(reportId: number, status: 'resolved' | 'dismissed') {
    const { error: err } = await supabase.rpc('admin_resolve_feedback_report', {
      p_report_id: reportId,
      p_status: status,
    })
    if (!err) void reload()
  }

  // Moderasiya qərarı: approve | reject | pending (migration 42)
  async function moderate(row: AdminFeedbackRow, action: 'approve' | 'reject' | 'pending') {
    let reason: string | null = null
    if (action === 'reject') {
      reason = window.prompt(t('admin.feedback.rejectReasonPrompt'))
      if (!reason || reason.trim().length < 3) return
    }

    setBusyId(row.id)
    const { error: err } = await supabase.rpc('admin_review_feedback', {
      p_feedback_id: row.id,
      p_action: action,
      p_reason: reason,
    })
    setBusyId(null)

    if (err) {
      setError(err.message)
      return
    }
    setError('')
    void reload()
  }

  // SEÇİLMİŞ RƏY toggle (Faza 9 / migration 47): yalnız published+approved
  async function toggleFeatured(row: AdminFeedbackRow) {
    setBusyId(row.id)
    const { error: err } = await supabase.rpc('admin_toggle_feedback_featured', {
      p_feedback_id: row.id,
      p_featured: !row.is_featured,
    })
    setBusyId(null)

    if (err) {
      setError(err.message.includes('Yalnız yayımlanmış')
        ? t('admin.featureErr')
        : err.message)
      return
    }
    setError('')
    void reload()
  }

  // Mövcud məzmunu mühərriklə yenidən yoxla (backfill-approved satırlar üçün)
  async function remoderate() {
    setRemoderating(true)
    setError('')
    const { data, error: err } = await supabase.rpc('admin_remoderate_content', {
      p_table: 'user_feedback',
    })
    setRemoderating(false)
    if (err) {
      setError(err.message)
      return
    }
    setRemoderatedCount(Number(data ?? 0))
    void reload()
  }

  if (loading) {
    return <p className="mt-3 text-sm text-[#8065a8]">{t('common.loading')}</p>
  }

  return (
    <div className="mt-3">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {[['', 'admin.feedback.filterAll'], ['published', 'admin.feedback.filterPublished'], ['hidden', 'admin.feedback.filterHidden']].map(([val, key]) => (
          <button
            key={val}
            onClick={() => setStatusFilter(val)}
            className={`rounded-full px-3 py-1.5 text-[10px] font-semibold transition ${
              statusFilter === val
                ? 'bg-[#861bd2] text-white'
                : 'border border-[#ead0f6] text-[#8065a8] hover:bg-[#faf4fd]'
            }`}
          >
            {t(key)}
          </button>
        ))}
      </div>

      {/* Moderasiya vəziyyəti filtri (migration 42) */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#a18bb8]">
          {t('admin.feedback.modFilterLabel')}:
        </span>
        {[
          ['', 'admin.feedback.modFilterAll'],
          ['pending_review', 'admin.feedback.modFilterPending'],
          ['rejected', 'admin.feedback.modFilterRejected'],
          ['approved', 'admin.feedback.modFilterApproved'],
        ].map(([val, key]) => (
          <button
            key={val}
            onClick={() => setModFilter(val)}
            className={`rounded-full px-3 py-1.5 text-[10px] font-semibold transition ${
              modFilter === val
                ? 'bg-[#861bd2] text-white'
                : 'border border-[#ead0f6] text-[#8065a8] hover:bg-[#faf4fd]'
            }`}
          >
            {t(key)}
          </button>
        ))}

        <button
          onClick={() => void remoderate()}
          disabled={remoderating}
          className="ml-auto rounded-full border border-[#ead0f6] px-3 py-1.5 text-[10px] font-semibold text-[#8065a8] transition hover:bg-[#faf4fd] disabled:opacity-60"
        >
          {remoderating ? t('common.loading') : `↻ ${t('admin.feedback.remoderate')}`}
        </button>
      </div>

      {remoderatedCount !== null && (
        <p className="mb-3 rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700">
          {t('admin.feedback.remoderateDone').replace('{{count}}', String(remoderatedCount))}
        </p>
      )}

      {error && (
        <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-[#8065a8]">{t('admin.feedback.empty')}</p>
      ) : (
        <div className="space-y-3">
          {rows.map(row => (
            <div key={row.id} className="rounded-xl border border-[#ead0f6] bg-white px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#281078]">
                    {row.is_featured && (
                      <span className="mr-2 rounded-full bg-[#861bd2] px-2 py-0.5 text-[9px] font-bold text-white">
                        ★ {t('admin.featuredBadge')}
                      </span>
                    )}
                    {row.author_name || '—'}
                    <span className="ml-2 text-amber-500">
                      {'★'.repeat(row.rating)}
                      <span className="text-[#e2d5ee]">{'★'.repeat(5 - row.rating)}</span>
                    </span>
                  </p>
                  {row.comment && (
                    <p className="mt-1 break-words whitespace-pre-wrap text-xs leading-5 text-[#604c85]">{row.comment}</p>
                  )}
                  {row.status === 'hidden' && row.hidden_reason && (
                    <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-[10px] text-amber-700">
                      🚫 {t('admin.feedback.hiddenReason')}: {row.hidden_reason}
                    </p>
                  )}
                  {row.moderation_status && row.moderation_status !== 'approved' && (
                    <p className={`mt-1 rounded-lg px-2 py-1 text-[10px] ${
                      row.moderation_status === 'pending_review'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-red-50 text-red-600'
                    }`}>
                      🛡 {t(`admin.feedback.modStatus.${row.moderation_status}`)}
                      {row.moderation_reason ? ` — ${row.moderation_reason}` : ''}
                    </p>
                  )}
                  <p className="mt-1 break-words text-[9px] text-[#a18bb8]">
                    {formatDMY(new Date(row.created_at))}
                    {row.report_count > 0 && (
                      <span className="ml-2 rounded-full bg-red-50 px-1.5 py-0.5 font-bold text-red-600">
                        ⚑ {row.report_count}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <div className="flex gap-1.5">
                    {row.status === 'published' ? (
                      <button
                        onClick={() => void setStatus(row, 'hidden')}
                        disabled={busyId === row.id}
                        className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[9px] font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        {t('admin.feedback.hide')}
                      </button>
                    ) : (
                      <button
                        onClick={() => void setStatus(row, 'published')}
                        disabled={busyId === row.id}
                        className="rounded-lg bg-green-600 px-2.5 py-1.5 text-[9px] font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                      >
                        {t('admin.feedback.publish')}
                      </button>
                    )}
                    <button
                      onClick={() => void handleDelete(row)}
                      disabled={busyId === row.id}
                      title={t('admin.feedback.delete')}
                      className="rounded-lg border border-red-200 px-2.5 py-1.5 text-[9px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                    >
                      🗑 {t('admin.feedback.delete')}
                    </button>
                  </div>

                  {/* Moderasiya qərarları (migration 42) */}
                  <div className="flex gap-1.5">
                    {/* Seçilmiş rəy toggle (Faza 9) */}
                    <button
                      onClick={() => void toggleFeatured(row)}
                      disabled={busyId === row.id}
                      title={row.is_featured ? t('admin.featureOff') : t('admin.featureOn')}
                      className={`rounded-lg px-2.5 py-1.5 text-[9px] font-semibold disabled:opacity-60 ${
                        row.is_featured
                          ? 'bg-[#861bd2] text-white hover:bg-[#7015b5]'
                          : 'border border-[#ead0f6] text-[#8065a8] hover:bg-[#faf4fd]'
                      }`}
                    >
                      ★ {row.is_featured ? t('admin.featureOff') : t('admin.featureOn')}
                    </button>
                    {row.moderation_status !== 'approved' && (
                      <button
                        onClick={() => void moderate(row, 'approve')}
                        disabled={busyId === row.id}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[9px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        ✓ {t('admin.feedback.approve')}
                      </button>
                    )}
                    {row.moderation_status !== 'rejected' && (
                      <button
                        onClick={() => void moderate(row, 'reject')}
                        disabled={busyId === row.id}
                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-[9px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                      >
                        ✕ {t('admin.feedback.reject')}
                      </button>
                    )}
                    {row.moderation_status !== 'pending_review' && (
                      <button
                        onClick={() => void moderate(row, 'pending')}
                        disabled={busyId === row.id}
                        className="rounded-lg border border-[#ead0f6] px-2.5 py-1.5 text-[9px] font-semibold text-[#8065a8] hover:bg-[#faf4fd] disabled:opacity-60"
                      >
                        ⏳ {t('admin.feedback.pendingBtn')}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* rəyə daxil olan şikayətlər (admin RLS ilə görür) */}
              {row.report_count > 0 && (
                <PendingReportsOfFeedback feedbackId={row.id} onDone={reload} resolve={resolveReport} t={t} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function PendingReportsOfFeedback({
  feedbackId,
  onDone,
  resolve,
  t,
}: {
  feedbackId: number
  onDone: () => void
  resolve: (id: number, status: 'resolved' | 'dismissed') => Promise<void>
  t: (key: string) => string
}) {
  const [reports, setReports] = useState<Array<{
    id: number
    reason: string
    description: string | null
    status: string
    reporter: { full_name: string } | null
  }>>([])

  useEffect(() => {
    let ignore = false
    void supabase
      .from('feedback_reports')
      .select('id, reason, description, status, reporter:profiles!feedback_reports_reporter_id_fkey (full_name)')
      .eq('feedback_id', feedbackId)
      .eq('status', 'pending')
      .then(({ data }) => {
        if (!ignore) setReports((data ?? []) as unknown as typeof reports)
      })
    return () => {
      ignore = true
    }
  }, [feedbackId])

  if (reports.length === 0) return null

  return (
    <div className="mt-2 space-y-1.5 rounded-xl border border-red-100 bg-red-50/40 px-3 py-2">
      {reports.map(r => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] text-red-700">
            ⚑ <strong>{r.reporter?.full_name || '—'}</strong>: {t(`admin.feedback.reportReasons.${r.reason}`)}
            {r.description ? ` — ${r.description}` : ''}
          </p>
          <div className="flex gap-1">
            <button
              onClick={async () => {
                await resolve(r.id, 'resolved')
                onDone()
              }}
              className="rounded-md bg-green-600 px-2 py-0.5 text-[8px] font-bold text-white"
            >
              {t('admin.feedback.reportResolved')}
            </button>
            <button
              onClick={async () => {
                await resolve(r.id, 'dismissed')
                onDone()
              }}
              className="rounded-md border border-gray-300 bg-white px-2 py-0.5 text-[8px] font-bold text-gray-600"
            >
              {t('admin.feedback.reportDismissed')}
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

// =====================================================================
// AdminAvatarModerationSection — profil şəkillərinin moderasiya kuyu
// (migration 42): submit_avatar_for_moderation ilə staging-ə düşən
// namizədlər admin təsdiqindən sonra profiles.avatar_url-a keçir.
// RLS + RPC admin yoxlaması: non-admin bu bölmədə yalnız xəta görür.
// =====================================================================

type AdminAvatarRow = {
  id: number
  user_id: string
  author_name: string | null
  image_data: string
  image_hash: string
  status: string
  moderation_reason: string | null
  created_at: string
  moderated_at: string | null
}

function AdminAvatarModerationSection({ t }: { t: (key: string) => string }) {
  const [rows, setRows] = useState<AdminAvatarRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusTab, setStatusTab] = useState<string>('pending_review')
  const [busyId, setBusyId] = useState<number | null>(null)

  const fetchQueue = useCallback(async (tab: string) => {
    const { data, error: err } = await supabase.rpc('admin_get_pending_avatars', {
      p_status: tab,
    })
    if (err) return { rows: null as AdminAvatarRow[] | null, error: err }
    return { rows: (data ?? []) as AdminAvatarRow[], error: null }
  }, [])

  useEffect(() => {
    let ignore = false

    async function load() {
      setLoading(true)
      const { rows: nextRows, error: err } = await fetchQueue(statusTab)
      if (ignore) return

      setLoading(false)
      if (err) {
        // cədvəl yoxdursa (42 işlədilməyibsə) boş göstər; admin-deyilsə xəta
        if (err.code === '42P01' || err.message.includes('does not exist')) {
          setRows([])
          setError('')
        } else {
          setRows([])
          setError(err.message)
        }
        return
      }
      setError('')
      setRows(nextRows)
    }

    void load()
    return () => {
      ignore = true
    }
  }, [fetchQueue, statusTab])

  async function review(row: AdminAvatarRow, action: 'approve' | 'reject') {
    let reason: string | null = null
    if (action === 'reject') {
      reason = window.prompt(t('admin.avatarQueue.rejectReasonPrompt'))
      if (!reason || reason.trim().length < 3) return
    }

    setBusyId(row.id)
    const { error: err } = await supabase.rpc('admin_review_avatar', {
      p_avatar_id: row.id,
      p_action: action,
      p_reason: reason,
    })
    setBusyId(null)

    if (err) {
      setError(err.message)
      return
    }
    setError('')
    const { rows: nextRows } = await fetchQueue(statusTab)
    setRows(nextRows ?? [])
  }

  return (
    <div className="mt-3">
      {/* status tabları */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {[
          ['pending_review', 'admin.avatarQueue.tabPending'],
          ['rejected', 'admin.avatarQueue.tabRejected'],
          ['approved', 'admin.avatarQueue.tabApproved'],
        ].map(([val, key]) => (
          <button
            key={val}
            onClick={() => setStatusTab(val)}
            className={`rounded-full px-3 py-1.5 text-[10px] font-semibold transition ${
              statusTab === val
                ? 'bg-[#861bd2] text-white'
                : 'border border-[#ead0f6] text-[#8065a8] hover:bg-[#faf4fd]'
            }`}
          >
            {t(key)}
          </button>
        ))}
      </div>

      {error && (
        <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>
      )}

      {loading ? (
        <p className="text-sm text-[#8065a8]">{t('common.loading')}</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-[#8065a8]">{t('admin.avatarQueue.empty')}</p>
      ) : (
        <div className="space-y-3">
          {rows.map(row => (
            <div key={row.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-[#ead0f6] bg-white px-4 py-3">
              <img
                src={row.image_data}
                alt=""
                className="h-16 w-16 shrink-0 rounded-full bg-[#f1e4ff] object-cover ring-2 ring-purple-100"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#281078]">
                  {row.author_name || '—'}
                  <span className="ml-2 font-normal text-[#a18bb8]">
                    {row.user_id.slice(0, 8)}…
                  </span>
                </p>
                <p className="mt-0.5 text-[9px] text-[#a18bb8]">
                  {new Date(row.created_at).toLocaleString(undefined, {
                    day: '2-digit', month: '2-digit', year: 'numeric',
                    hour: '2-digit', minute: '2-digit',
                  })}
                  {row.status === 'rejected' && row.moderation_reason && (
                    <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-600">
                      {row.moderation_reason}
                    </span>
                  )}
                </p>
              </div>

              {statusTab === 'pending_review' && (
                <div className="flex shrink-0 gap-1.5">
                  <button
                    onClick={() => void review(row, 'approve')}
                    disabled={busyId === row.id}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[9px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    ✓ {t('admin.avatarQueue.approve')}
                  </button>
                  <button
                    onClick={() => void review(row, 'reject')}
                    disabled={busyId === row.id}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-[9px] font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    ✕ {t('admin.avatarQueue.reject')}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function ChatReportsSection({ t }: { t: (key: string) => string }) {
  const [statusFilter, setStatusFilter] = useState<string>('pending')
  const [rows, setRows] = useState<AdminMessageReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  const loadReports = useCallback(async () => {
    await Promise.resolve()
    setLoading(true)
    setError('')
    try {
      const list = await adminListMessageReports(statusFilter)
      setRows(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    let ignore = false
    async function run() {
      await Promise.resolve()
      if (!ignore) await loadReports()
    }
    void run()
    return () => {
      ignore = true
    }
  }, [loadReports])

  async function resolveReport(
    reportId: number,
    nextStatus: 'reviewed' | 'resolved' | 'dismissed'
  ) {
    const note = window.prompt(t('chat.admin.notePrompt')) ?? ''
    setBusyId(reportId)
    setError('')
    try {
      await adminResolveMessageReport(reportId, nextStatus, note)
      await loadReports()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mt-3">
      <div className="mb-3 flex flex-wrap gap-2">
        {(['pending', 'reviewed', 'resolved', 'dismissed', 'all'] as const).map(st => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-full px-3 py-1.5 text-[10px] font-semibold transition ${
              statusFilter === st
                ? 'bg-[#861bd2] text-white'
                : 'border border-[#ead0f6] text-[#8065a8] hover:bg-[#faf4fd]'
            }`}
          >
            {t(`chat.admin.status_${st}`)}
          </button>
        ))}
      </div>

      {error && (
        <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-[#8065a8]">{t('common.loading')}</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-[#8065a8]">{t('chat.admin.empty')}</p>
      ) : (
        <div className="space-y-3">
          {rows.map(r => (
            <div
              key={r.id}
              className="rounded-xl border border-[#ead0f6] bg-white p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-[#281078]">
                  <span>{r.reporter_name || r.reporter_id.slice(0, 8)}</span>
                  <span className="mx-1.5 text-[#a18bb8]">→</span>
                  <span className="text-red-700">
                    {r.reported_name || r.reported_user_id.slice(0, 8)}
                  </span>
                  <span className="ml-2 rounded-full bg-purple-50 px-2 py-0.5 text-[10px] text-purple-700">
                    {t(`chat.report.reason_${r.reason}`)}
                  </span>
                </div>
                <span className="text-[10px] text-[#a18bb8]">
                  {formatDMY(new Date(r.created_at))} · {t(`chat.admin.status_${r.status}`)}
                </span>
              </div>

              {(r.message_content || r.request_content) && (
                <p className="mt-2 rounded-lg bg-[#faf4fd] px-3 py-2 text-[11px] text-[#604c85]">
                  “{r.message_content ?? r.request_content}”
                </p>
              )}

              {r.description && (
                <p className="mt-1.5 text-[11px] text-[#8065a8]">{r.description}</p>
              )}

              {r.admin_note && (
                <p className="mt-1 text-[10px] italic text-[#8065a8]">
                  {t('chat.admin.noteLabel')}: {r.admin_note}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void resolveReport(r.id, 'reviewed')}
                  className="rounded-lg border border-[#ead0f6] px-3 py-1.5 text-[10px] font-semibold text-[#8065a8] hover:bg-[#faf4fd]"
                >
                  {t('chat.admin.markReviewed')}
                </button>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void resolveReport(r.id, 'resolved')}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-emerald-700"
                >
                  {t('chat.admin.markResolved')}
                </button>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void resolveReport(r.id, 'dismissed')}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-[10px] font-semibold text-gray-600 hover:bg-gray-50"
                >
                  {t('chat.admin.markDismissed')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
