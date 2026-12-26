import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../hooks/useAuth'
import {
  chatErrorText,
  ensureChatPreferences,
  fetchMyBlockedUsers,
  fetchMyMessageRequests,
  unblockChatUser,
  updateChatPreferences,
  type BlockedUserItem,
  type IncomingMessageRequest,
  type WhoCanMessage,
} from '../lib/chatService'
import { emitDataChanged, useDataChanged } from '../lib/dataEvents'
import { formatDMY } from '../lib/azDate'

const PRIVACY_OPTIONS: WhoCanMessage[] = [
  'everyone',
  'teachers_only',
  'lesson_connected',
  'nobody',
]

export default function ChatPrivacySettings() {
  const { t } = useTranslation()
  const { user } = useAuth()

  const [whoCanMessage, setWhoCanMessage] = useState<WhoCanMessage>('everyone')
  const [notifEnabled, setNotifEnabled] = useState(true)
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([])
  const [pendingRequests, setPendingRequests] = useState<IncomingMessageRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [unblockingId, setUnblockingId] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)
  const [error, setError] = useState('')

  const loadAll = useCallback(async () => {
    await Promise.resolve()
    if (!user) return

    setLoading(true)
    setError('')
    try {
      const [prefs, blocked, reqs] = await Promise.all([
        ensureChatPreferences(),
        fetchMyBlockedUsers(),
        fetchMyMessageRequests(),
      ])
      setWhoCanMessage(prefs.who_can_message)
      setNotifEnabled(prefs.message_notifications_enabled)
      setBlockedUsers(blocked)
      setPendingRequests(reqs.incoming)
    } catch (err) {
      setError(chatErrorText(err, t))
    } finally {
      setLoading(false)
    }
  }, [user, t])

  useEffect(() => {
    let ignore = false
    async function run() {
      await Promise.resolve()
      if (!ignore) await loadAll()
    }
    void run()
    return () => {
      ignore = true
    }
  }, [loadAll])

  useDataChanged(['chat'], () => {
    void loadAll()
  })

  async function savePreferences(
    nextWho: WhoCanMessage,
    nextNotif: boolean
  ) {
    if (!user) return
    setSaving(true)
    setError('')
    setSavedNotice(false)
    try {
      const updated = await updateChatPreferences(nextWho, nextNotif)
      setWhoCanMessage(updated.who_can_message)
      setNotifEnabled(updated.message_notifications_enabled)
      setSavedNotice(true)
    } catch (err) {
      setError(chatErrorText(err, t))
    } finally {
      setSaving(false)
    }
  }

  async function handleUnblock(targetId: string) {
    if (unblockingId) return
    setUnblockingId(targetId)
    setError('')
    try {
      await unblockChatUser(targetId)
      setBlockedUsers(prev => prev.filter(item => item.blocked_user_id !== targetId))
      emitDataChanged('chat')
    } catch (err) {
      setError(chatErrorText(err, t))
    } finally {
      setUnblockingId(null)
    }
  }

  if (!user) return null

  return (
    <section
      id="messaging-privacy"
      className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--primary)]">
            {t('chat.privacy.eyebrow')}
          </span>
          <h2 className="mt-1 text-base font-bold text-[var(--text-primary)]">
            {t('chat.privacy.title')}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {t('chat.privacy.subtitle')}
          </p>
        </div>

        <Link
          to={pendingRequests.length > 0 ? '/messages?tab=requests' : '/messages'}
          className="of-btn of-btn-outline-primary h-9 px-3.5 text-xs"
        >
          {pendingRequests.length > 0
            ? t('chat.privacy.viewRequestsCount', { count: pendingRequests.length })
            : t('chat.privacy.openMessages')}
        </Link>
      </div>

      {loading ? (
        <p className="mt-4 text-xs text-[var(--text-secondary)]">
          {t('common.loading')}
        </p>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Who can send message requests */}
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              {t('chat.privacy.whoCanMessageLabel')}
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PRIVACY_OPTIONS.map(opt => {
                const selected = whoCanMessage === opt
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setWhoCanMessage(opt)
                      void savePreferences(opt, notifEnabled)
                    }}
                    className={`rounded-xl border-2 p-3 text-left transition ${
                      selected
                        ? 'border-[var(--primary)] bg-[var(--bg-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-soft)]'
                    }`}
                  >
                    <p className="text-xs font-bold text-[var(--text-primary)]">
                      {t(`chat.privacy.option_${opt}`)}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-4 text-[var(--text-secondary)]">
                      {t(`chat.privacy.option_${opt}_hint`)}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Message notifications switch */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-soft)] px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {t('chat.privacy.notificationsLabel')}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {t('chat.privacy.notificationsHint')}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={notifEnabled}
              aria-label={t('chat.privacy.notificationsLabel')}
              disabled={saving}
              onClick={() => {
                const next = !notifEnabled
                setNotifEnabled(next)
                void savePreferences(whoCanMessage, next)
              }}
              className={`relative h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-50 ${
                notifEnabled
                  ? 'border-[var(--primary)] bg-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--bg-card)]'
              }`}
            >
              <span
                className={`absolute top-0.5 h-4.5 w-4.5 rounded-full shadow transition-all ${
                  notifEnabled
                    ? 'left-[22px] bg-white'
                    : 'left-0.5 bg-[var(--text-secondary)]'
                }`}
              />
            </button>
          </div>

          {/* Pending requests preview */}
          {pendingRequests.length > 0 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  {t('chat.privacy.pendingRequestsTitle', {
                    count: pendingRequests.length,
                  })}
                </p>
                <Link
                  to="/messages?tab=requests"
                  className="text-xs font-semibold text-[var(--primary)] hover:underline"
                >
                  {t('chat.privacy.manageRequests')} →
                </Link>
              </div>
            </div>
          )}

          {/* Blocked users list */}
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              {t('chat.privacy.blockedTitle')} ({blockedUsers.length})
            </p>
            {blockedUsers.length === 0 ? (
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                {t('chat.privacy.blockedEmpty')}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {blockedUsers.map(item => (
                  <li
                    key={item.blocked_user_id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--bg-soft)] text-xs font-bold text-[var(--primary)]">
                        {item.avatar_url ? (
                          <img
                            src={item.avatar_url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          (item.full_name || 'U').charAt(0).toUpperCase()
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {item.full_name || t('skills.user')}
                        </p>
                        <p className="text-[10px] text-[var(--text-secondary)]">
                          {formatDMY(new Date(item.created_at))}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={unblockingId === item.blocked_user_id}
                      onClick={() => void handleUnblock(item.blocked_user_id)}
                      className="of-btn of-btn-outline-primary h-8 px-3 text-xs"
                    >
                      {unblockingId === item.blocked_user_id
                        ? '…'
                        : t('chat.privacy.unblockBtn')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {savedNotice && !saving && (
            <p
              role="status"
              className="text-xs font-medium text-[var(--success-text)]"
            >
              ✓ {t('chat.privacy.saved')}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-[var(--danger-text)]"
            >
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
