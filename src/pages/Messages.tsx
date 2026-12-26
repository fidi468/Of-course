import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import {
  MESSAGE_MAX_LENGTH,
  blockChatUser,
  chatErrorText,
  deleteChatMessage,
  fetchConversationMessages,
  fetchMyConversations,
  fetchMyMessageRequests,
  markConversationRead,
  openGroupLessonChat,
  openIndividualLessonChat,
  respondMessageRequest,
  sendChatMessage,
  unblockChatUser,
  type ChatMessage,
  type ConversationSummary,
  type IncomingMessageRequest,
  type OutgoingMessageRequest,
} from '../lib/chatService'
import { emitDataChanged } from '../lib/dataEvents'
import { formatRelativeTime, TIME_LOCALES } from '../lib/notificationBits'
import { normalizeSearchText, skillName } from '../lib/skillI18n'
import { formatDMY } from '../lib/azDate'
import ChatReportModal from '../components/ChatReportModal'
import Seo from '../components/Seo'

type LeftTab = 'all' | 'direct' | 'lessons' | 'requests'

type ReportContext = {
  reportedUserId: string
  reportedUserName: string
  messageId?: number | null
  requestId?: string | null
}

function initialsOf(name: string | null | undefined): string {
  return (
    (name ?? '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(p => p.charAt(0).toUpperCase())
      .join('') || 'U'
  )
}

function formatMessageClock(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function Messages() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const locale = TIME_LOCALES[i18n.resolvedLanguage ?? 'az'] ?? 'az-AZ'

  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [incomingReqs, setIncomingReqs] = useState<IncomingMessageRequest[]>([])
  const [outgoingReqs, setOutgoingReqs] = useState<OutgoingMessageRequest[]>([])
  const [loadingOverview, setLoadingOverview] = useState(true)
  const [overviewError, setOverviewError] = useState('')

  const initialTab = searchParams.get('tab') === 'requests' ? 'requests' : 'all'
  const [tab, setTab] = useState<LeftTab>(initialTab)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(
    searchParams.get('c')
  )

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [composerText, setComposerText] = useState('')
  const [sending, setSending] = useState(false)
  const [actionError, setActionError] = useState('')
  const [actionNotice, setActionNotice] = useState('')
  const [busyReqId, setBusyReqId] = useState<string | null>(null)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [reportTarget, setReportTarget] = useState<ReportContext | null>(null)

  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  const refreshOverview = useCallback(async () => {
    await Promise.resolve()
    if (!user) return
    try {
      const [convs, reqs] = await Promise.all([
        fetchMyConversations(),
        fetchMyMessageRequests(),
      ])
      setConversations(convs)
      setIncomingReqs(reqs.incoming)
      setOutgoingReqs(reqs.outgoing)
      setOverviewError('')
    } catch (err) {
      setOverviewError(chatErrorText(err, t))
    } finally {
      setLoadingOverview(false)
    }
  }, [user, t])

  // Deep link handling: ?lesson=<id> or ?group=<uuid> or ?c=<uuid> or ?tab=requests
  useEffect(() => {
    if (!user) return
    let ignore = false

    async function init() {
      await Promise.resolve()
      const lessonParam = searchParams.get('lesson')
      const groupParam = searchParams.get('group')
      const convParam = searchParams.get('c')
      const tabParam = searchParams.get('tab')

      try {
        if (lessonParam && !Number.isNaN(Number(lessonParam))) {
          const cid = await openIndividualLessonChat(Number(lessonParam))
          if (!ignore) {
            setSelectedId(cid)
            setTab('lessons')
            setSearchParams({ c: cid }, { replace: true })
          }
        } else if (groupParam) {
          const cid = await openGroupLessonChat(groupParam)
          if (!ignore) {
            setSelectedId(cid)
            setTab('lessons')
            setSearchParams({ c: cid }, { replace: true })
          }
        } else if (tabParam === 'requests') {
          if (!ignore) setTab('requests')
        } else if (convParam) {
          if (!ignore) setSelectedId(convParam)
        }
      } catch (err) {
        if (!ignore) setActionError(chatErrorText(err, t))
      }

      if (!ignore) {
        await refreshOverview()
      }
    }

    void init()
    return () => {
      ignore = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  const selectedConversation = useMemo(
    () => conversations.find(c => c.id === selectedId) ?? null,
    [conversations, selectedId]
  )

  const loadSelectedMessages = useCallback(
    async (convId: string, silent = false) => {
      await Promise.resolve()
      if (!silent) setLoadingMessages(true)
      try {
        const list = await fetchConversationMessages(convId)
        setMessages(list)
        await markConversationRead(convId)
        emitDataChanged('chat')
        setConversations(prev =>
          prev.map(c => (c.id === convId ? { ...c, unread_count: 0 } : c))
        )
      } catch (err) {
        setActionError(chatErrorText(err, t))
      } finally {
        if (!silent) setLoadingMessages(false)
      }
    },
    [t]
  )

  useEffect(() => {
    if (!selectedId || !user) return
    const activeConvId = selectedId
    let ignore = false

    async function run() {
      await Promise.resolve()
      if (!ignore) {
        await loadSelectedMessages(activeConvId)
      }
    }

    void run()
    return () => {
      ignore = true
    }
  }, [selectedId, user, loadSelectedMessages])

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, selectedId])

  // Supabase Realtime for active conversation + overview updates
  useEffect(() => {
    if (!user) return

    let channel: ReturnType<typeof supabase.channel> | null = null
    try {
      channel = supabase
        .channel(`chat-live-${user.id}-${selectedId ?? 'none'}-${Math.random().toString(36).slice(2, 7)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'messages' },
          payload => {
            const row = (payload.new ?? payload.old) as { conversation_id?: string } | null
            if (selectedId && row?.conversation_id === selectedId) {
              void loadSelectedMessages(selectedId, true)
            }
            void refreshOverview()
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'message_requests' },
          () => {
            void refreshOverview()
            emitDataChanged('chat')
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'conversation_members' },
          () => {
            void refreshOverview()
          }
        )
        .subscribe()
    } catch {
      // Realtime fallback safe
    }

    return () => {
      if (channel) void supabase.removeChannel(channel)
    }
  }, [user, selectedId, loadSelectedMessages, refreshOverview])

  function conversationDisplayTitle(c: ConversationSummary): string {
    if (c.type === 'group_lesson') {
      return c.lesson_title || t('chat.groupLessonChat')
    }
    return c.peer?.full_name || t('skills.user')
  }

  function conversationSubtitle(c: ConversationSummary): string {
    if (c.type === 'individual_lesson') {
      return c.lesson_title
        ? `${t('chat.badgeIndividualLesson')} · ${skillName(c.lesson_title, t)}`
        : t('chat.badgeIndividualLesson')
    }
    if (c.type === 'group_lesson') {
      return c.group_skill_name
        ? `${t('chat.badgeGroupLesson')} · ${skillName(c.group_skill_name, t)}`
        : t('chat.badgeGroupLesson')
    }
    return t('chat.badgeDirect')
  }

  const filteredConversations = useMemo(() => {
    const q = normalizeSearchText(search).trim()
    return conversations.filter(c => {
      if (tab === 'direct' && c.type !== 'direct') return false
      if (
        tab === 'lessons' &&
        c.type !== 'individual_lesson' &&
        c.type !== 'group_lesson'
      ) {
        return false
      }
      if (!q) return true
      const hay = normalizeSearchText(
        `${conversationDisplayTitle(c)} ${c.lesson_title ?? ''} ${c.last_message_preview ?? ''}`
      )
      return hay.includes(q)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, tab, search, t])

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unread_count, 0),
    [conversations]
  )

  async function handleSendMessage(e?: FormEvent) {
    e?.preventDefault()
    if (!selectedConversation || sending) return
    const clean = composerText.trim()
    if (!clean) return

    setSending(true)
    setActionError('')
    try {
      await sendChatMessage(selectedConversation.id, clean)
      setComposerText('')
      await loadSelectedMessages(selectedConversation.id, true)
      await refreshOverview()
    } catch (err) {
      setActionError(chatErrorText(err, t))
    } finally {
      setSending(false)
    }
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSendMessage()
    }
  }

  async function handleDeleteMessage(msgId: number) {
    setActionError('')
    try {
      await deleteChatMessage(msgId)
      if (selectedId) await loadSelectedMessages(selectedId, true)
    } catch (err) {
      setActionError(chatErrorText(err, t))
    }
  }

  async function handleRespondRequest(
    req: IncomingMessageRequest,
    action: 'accept' | 'decline'
  ) {
    if (busyReqId) return
    setBusyReqId(req.id)
    setActionError('')
    setActionNotice('')
    try {
      const res = await respondMessageRequest(req.id, action)
      emitDataChanged('chat')
      await refreshOverview()
      if (action === 'accept' && res.conversation_id) {
        setTab('all')
        setSelectedId(res.conversation_id)
        setSearchParams({ c: res.conversation_id }, { replace: true })
        setActionNotice(t('chat.requests.acceptedNotice'))
      } else {
        setActionNotice(t('chat.requests.declinedNotice'))
      }
    } catch (err) {
      setActionError(chatErrorText(err, t))
    } finally {
      setBusyReqId(null)
    }
  }

  async function handleBlockFromRequest(req: IncomingMessageRequest) {
    if (busyReqId) return
    setBusyReqId(req.id)
    setActionError('')
    try {
      await blockChatUser(req.sender_id)
      emitDataChanged('chat')
      await refreshOverview()
      setActionNotice(t('chat.blockedNotice'))
    } catch (err) {
      setActionError(chatErrorText(err, t))
    } finally {
      setBusyReqId(null)
    }
  }

  async function handleToggleBlockPeer(conv: ConversationSummary) {
    if (!conv.peer) return
    setOptionsOpen(false)
    setActionError('')
    try {
      if (conv.i_blocked_peer) {
        await unblockChatUser(conv.peer.id)
        setActionNotice(t('chat.unblockedNotice'))
      } else {
        await blockChatUser(conv.peer.id)
        setActionNotice(t('chat.blockedNotice'))
      }
      emitDataChanged('chat')
      await refreshOverview()
    } catch (err) {
      setActionError(chatErrorText(err, t))
    }
  }

  function selectConversation(convId: string) {
    setSelectedId(convId)
    setOptionsOpen(false)
    setActionError('')
    if (tab === 'requests') setTab('all')
    setSearchParams({ c: convId }, { replace: true })
  }

  const peerLastReadMs = selectedConversation?.peer?.last_read_at
    ? new Date(selectedConversation.peer.last_read_at).getTime()
    : 0

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[var(--bg-page)] px-3 py-5 text-[var(--text-primary)] sm:px-6">
      <Seo
        titleKey="chat.seoTitle"
        descKey="chat.seoDesc"
        path="/messages"
      />

      <div className="mx-auto max-w-[1200px]">
        {/* Top bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">
              {t('chat.title')}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              {t('chat.subtitle')}
            </p>
          </div>

          <Link
            to="/profile#messaging-privacy"
            className="of-btn of-btn-outline-primary h-9 px-3.5 text-xs"
          >
            {t('chat.privacyBtn')}
          </Link>
        </div>

        {overviewError && (
          <div role="alert" className="of-banner of-banner-danger mb-3 text-xs">
            {overviewError}
          </div>
        )}
        {actionError && (
          <div role="alert" className="of-banner of-banner-danger mb-3 text-xs">
            {actionError}
          </div>
        )}
        {actionNotice && (
          <div role="status" className="of-banner of-banner-success mb-3 text-xs">
            ✓ {actionNotice}
          </div>
        )}

        {/* Pending requests quick alert banner when not on requests tab */}
        {incomingReqs.length > 0 && tab !== 'requests' && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--primary)] bg-[var(--bg-soft)] px-4 py-3">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              {t('chat.requests.bannerText', { count: incomingReqs.length })}
            </p>
            <button
              type="button"
              onClick={() => {
                setTab('requests')
                setSelectedId(null)
              }}
              className="of-btn of-btn-primary h-8 px-3.5 text-xs"
            >
              {t('chat.requests.viewBtn')}
            </button>
          </div>
        )}

        {/* Main 2-panel container */}
        <div className="of-card grid min-h-[600px] grid-cols-1 overflow-hidden md:grid-cols-[340px_1fr] lg:grid-cols-[370px_1fr]">
          {/* LEFT PANEL */}
          <aside
            className={`flex flex-col border-b-2 border-[var(--border)] bg-[var(--bg-card)] md:border-b-0 md:border-r-2 ${
              selectedId && tab !== 'requests' ? 'hidden md:flex' : 'flex'
            }`}
          >
            {/* Search */}
            <div className="border-b border-[var(--border)] p-3.5">
              <div className="flex h-10 items-center rounded-xl border-2 border-[var(--border)] bg-[var(--bg-page)] px-3">
                <span className="pr-2 text-[var(--text-secondary)]" aria-hidden="true">
                  ⌕
                </span>
                <input
                  type="search"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={t('chat.searchPlaceholder')}
                  aria-label={t('chat.searchPlaceholder')}
                  className="of-search-input h-full min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none"
                />
              </div>

              {/* Filter Tabs: All | Personal | Lesson Chats | Requests */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', t('chat.tabs.all'), totalUnread],
                    ['direct', t('chat.tabs.personal'), 0],
                    ['lessons', t('chat.tabs.lessons'), 0],
                    ['requests', t('chat.tabs.requests'), incomingReqs.length],
                  ] as [LeftTab, string, number][]
                ).map(([key, label, badge]) => {
                  const active = tab === key
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setTab(key)
                        if (key === 'requests') setSelectedId(null)
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-[var(--primary)] text-[var(--primary-contrast)]'
                          : 'bg-[var(--bg-soft)] text-[var(--text-primary)] hover:brightness-95'
                      }`}
                    >
                      <span>{label}</span>
                      {badge > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                            active
                              ? 'bg-white text-[var(--primary)]'
                              : 'bg-[var(--primary)] text-white'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Conversation List OR Requests Summary */}
            <div className="of-scroll-contain flex-1 overflow-y-auto">
              {loadingOverview ? (
                <p className="p-6 text-center text-xs text-[var(--text-secondary)]">
                  {t('common.loading')}
                </p>
              ) : tab === 'requests' ? (
                <div className="p-4 text-xs text-[var(--text-secondary)]">
                  <p className="font-semibold text-[var(--text-primary)]">
                    {t('chat.requests.sidebarTitle')}
                  </p>
                  <p className="mt-1 leading-5">
                    {t('chat.requests.sidebarHint')}
                  </p>
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="px-5 py-12 text-center">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    {t('chat.emptyListTitle')}
                  </p>
                  <p className="mt-1.5 text-xs leading-5 text-[var(--text-secondary)]">
                    {t('chat.emptyListHint')}
                  </p>
                  <Link
                    to="/skills"
                    className="of-btn of-btn-outline-primary mt-4 h-9 px-4 text-xs"
                  >
                    {t('nav.skills')}
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {filteredConversations.map(c => {
                    const isSelected = c.id === selectedId
                    const title = conversationDisplayTitle(c)
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => selectConversation(c.id)}
                          className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--bg-soft)] ${
                            isSelected ? 'bg-[var(--bg-soft)]' : ''
                          }`}
                        >
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary)] text-xs font-bold text-[var(--primary-contrast)]">
                            {c.type === 'group_lesson' ? (
                              <span>👥</span>
                            ) : c.peer?.avatar_url ? (
                              <img
                                src={c.peer.avatar_url}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              initialsOf(title)
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-bold text-[var(--text-primary)]">
                                {title}
                              </span>
                              <span className="shrink-0 text-[10px] text-[var(--text-secondary)]">
                                {c.last_message_at
                                  ? formatRelativeTime(c.last_message_at, locale)
                                  : ''}
                              </span>
                            </div>

                            <span className="mt-0.5 block truncate text-[10px] font-semibold text-[var(--primary)]">
                              {conversationSubtitle(c)}
                            </span>

                            <div className="mt-1 flex items-center justify-between gap-2">
                              <span className="truncate text-xs text-[var(--text-secondary)]">
                                {c.last_message_preview || t('chat.noMessagesYet')}
                              </span>
                              {c.unread_count > 0 && (
                                <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[var(--primary)] px-1.5 text-[10px] font-bold text-white">
                                  {c.unread_count}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </aside>

          {/* RIGHT PANEL */}
          <section
            className={`flex min-h-[540px] flex-col bg-[var(--bg-page)] ${
              !selectedId && tab !== 'requests' ? 'hidden md:flex' : 'flex'
            }`}
          >
            {tab === 'requests' ? (
              /* MESSAGE REQUESTS INTERFACE (Spec #4 & #6) */
              <div className="of-scroll-contain flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="of-chip of-chip-warning text-xs">
                      {t('chat.requests.pendingBadge')}
                    </span>
                    <h2 className="mt-2 text-lg font-bold text-[var(--text-primary)]">
                      {t('chat.requests.title')}
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {t('chat.requests.subtitle')}
                    </p>
                  </div>
                </div>

                {/* Incoming Requests */}
                <div className="mt-5 space-y-3.5">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                    {t('chat.requests.incomingTitle')} ({incomingReqs.length})
                  </h3>

                  {incomingReqs.length === 0 ? (
                    <div className="rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg-card)] px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
                      {t('chat.requests.emptyIncoming')}
                    </div>
                  ) : (
                    incomingReqs.map(req => (
                      <article
                        key={req.id}
                        className="rounded-2xl border-2 border-[var(--primary)]/40 bg-[var(--bg-card)] p-4 shadow-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <Link
                            to={`/profile/${req.sender_id}`}
                            className="flex items-center gap-2.5 hover:underline"
                          >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary)] text-xs font-bold text-white">
                              {req.sender_avatar ? (
                                <img
                                  src={req.sender_avatar}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                initialsOf(req.sender_name)
                              )}
                            </span>
                            <div>
                              <p className="text-sm font-bold text-[var(--text-primary)]">
                                {req.sender_name || t('skills.user')}
                              </p>
                              <p className="text-[11px] text-[var(--text-secondary)]">
                                {formatDMY(new Date(req.created_at))} ·{' '}
                                {formatRelativeTime(req.created_at, locale)}
                              </p>
                            </div>
                          </Link>

                          <span className="of-chip of-chip-warning text-[11px]">
                            {t('chat.requests.statusPending')}
                          </span>
                        </div>

                        <div className="mt-3 rounded-xl bg-[var(--bg-soft)] p-3.5 text-xs leading-5 text-[var(--text-primary)]">
                          {req.initial_message}
                        </div>

                        <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={busyReqId === req.id}
                            onClick={() =>
                              setReportTarget({
                                reportedUserId: req.sender_id,
                                reportedUserName:
                                  req.sender_name || t('skills.user'),
                                requestId: req.id,
                              })
                            }
                            className="of-btn of-btn-outline-danger h-9 px-3 text-xs"
                          >
                            {t('chat.actions.report')}
                          </button>

                          <button
                            type="button"
                            disabled={busyReqId === req.id}
                            onClick={() => void handleBlockFromRequest(req)}
                            className="of-btn of-btn-outline-primary h-9 px-3 text-xs"
                          >
                            {t('chat.actions.block')}
                          </button>

                          <button
                            type="button"
                            disabled={busyReqId === req.id}
                            onClick={() =>
                              void handleRespondRequest(req, 'decline')
                            }
                            className="of-btn of-btn-outline-primary h-9 px-4 text-xs"
                          >
                            {t('chat.actions.decline')}
                          </button>

                          <button
                            type="button"
                            disabled={busyReqId === req.id}
                            onClick={() =>
                              void handleRespondRequest(req, 'accept')
                            }
                            className="of-btn of-btn-primary h-9 px-5 text-xs"
                          >
                            {busyReqId === req.id
                              ? '…'
                              : t('chat.actions.accept')}
                          </button>
                        </div>
                      </article>
                    ))
                  )}
                </div>

                {/* Outgoing Pending Requests */}
                {outgoingReqs.length > 0 && (
                  <div className="mt-7 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                      {t('chat.requests.outgoingTitle')} ({outgoingReqs.length})
                    </h3>
                    {outgoingReqs.map(req => (
                      <article
                        key={req.id}
                        className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/profile/${req.recipient_id}`}
                            className="text-xs font-bold text-[var(--primary)] hover:underline"
                          >
                            {req.recipient_name || t('skills.user')}
                          </Link>
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            {t('chat.requests.waitingRecipient')}
                          </span>
                        </div>
                        <p className="mt-2 rounded-xl bg-[var(--bg-soft)] p-3 text-xs text-[var(--text-primary)]">
                          {req.initial_message}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            ) : !selectedConversation ? (
              /* Empty conversation selection */
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--bg-soft)] text-2xl text-[var(--primary)]">
                  💬
                </div>
                <h2 className="mt-3 text-base font-bold text-[var(--text-primary)]">
                  {t('chat.selectConversationTitle')}
                </h2>
                <p className="mt-1 max-w-sm text-xs leading-5 text-[var(--text-secondary)]">
                  {t('chat.selectConversationHint')}
                </p>
              </div>
            ) : (
              /* ACTIVE CONVERSATION VIEW */
              <>
                {/* Conversation Header */}
                <header className="flex items-center justify-between gap-3 border-b-2 border-[var(--border)] bg-[var(--bg-card)] px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(null)
                        setSearchParams({}, { replace: true })
                      }}
                      className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-semibold md:hidden"
                    >
                      ← {t('common.back')}
                    </button>

                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--primary)] text-xs font-bold text-white">
                      {selectedConversation.type === 'group_lesson' ? (
                        <span>👥</span>
                      ) : selectedConversation.peer?.avatar_url ? (
                        <img
                          src={selectedConversation.peer.avatar_url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        initialsOf(conversationDisplayTitle(selectedConversation))
                      )}
                    </div>

                    <div className="min-w-0">
                      {selectedConversation.peer ? (
                        <Link
                          to={`/profile/${selectedConversation.peer.id}`}
                          className="block truncate text-sm font-bold text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
                        >
                          {conversationDisplayTitle(selectedConversation)}
                        </Link>
                      ) : (
                        <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                          {conversationDisplayTitle(selectedConversation)}
                        </p>
                      )}
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {conversationSubtitle(selectedConversation)}
                        {selectedConversation.type === 'group_lesson' &&
                          ` · ${t('chat.membersCount', {
                            count: selectedConversation.member_count,
                          })}`}
                      </p>
                    </div>
                  </div>

                  {/* Conversation Options */}
                  <div className="relative flex items-center gap-2">
                    {selectedConversation.type === 'individual_lesson' &&
                      selectedConversation.lesson_request_id && (
                        <Link
                          to={`/lessons/${selectedConversation.lesson_request_id}/room`}
                          className="of-btn of-btn-outline-primary h-8 px-3 text-xs"
                        >
                          {t('liveLesson.joinShort')}
                        </Link>
                      )}

                    {selectedConversation.type === 'group_lesson' &&
                      selectedConversation.group_lesson_id && (
                        <Link
                          to={`/groups/${selectedConversation.group_lesson_id}`}
                          className="of-btn of-btn-outline-primary h-8 px-3 text-xs"
                        >
                          {t('groups.open_detail')}
                        </Link>
                      )}

                    {selectedConversation.peer && (
                      <>
                        <button
                          type="button"
                          onClick={() => setOptionsOpen(v => !v)}
                          aria-label={t('chat.optionsAria')}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-card)] text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--bg-soft)]"
                        >
                          ⋯
                        </button>

                        {optionsOpen && (
                          <div className="absolute right-0 top-full z-30 mt-1.5 w-48 rounded-xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-1.5 shadow-[var(--shadow-popover)]">
                            {selectedConversation.type === 'direct' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleToggleBlockPeer(selectedConversation)
                                }
                                className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-soft)]"
                              >
                                {selectedConversation.i_blocked_peer
                                  ? t('chat.privacy.unblockBtn')
                                  : t('chat.actions.block')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setOptionsOpen(false)
                                setReportTarget({
                                  reportedUserId: selectedConversation.peer!.id,
                                  reportedUserName:
                                    selectedConversation.peer!.full_name ||
                                    t('skills.user'),
                                })
                              }}
                              className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--danger-text)] hover:bg-[var(--danger-bg)]"
                            >
                              {t('chat.actions.report')}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </header>

                {/* Messages History */}
                <div className="of-scroll-contain flex-1 space-y-3 overflow-y-auto p-4">
                  {loadingMessages ? (
                    <p className="py-10 text-center text-xs text-[var(--text-secondary)]">
                      {t('common.loading')}
                    </p>
                  ) : messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
                      {t('chat.noMessagesYet')}
                    </div>
                  ) : (
                    messages.map(msg => {
                      const isMine = msg.sender_id === user?.id
                      const isDeleted = Boolean(msg.deleted_at)
                      const isRead =
                        isMine &&
                        peerLastReadMs >= new Date(msg.created_at).getTime()

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${
                            isMine ? 'items-end' : 'items-start'
                          }`}
                        >
                          {selectedConversation.type === 'group_lesson' &&
                            !isMine && (
                              <span className="mb-0.5 px-1 text-[10px] font-semibold text-[var(--text-secondary)]">
                                {msg.sender?.full_name || t('skills.user')}
                              </span>
                            )}

                          <div
                            className={`group relative max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-5 sm:max-w-[70%] ${
                              isDeleted
                                ? 'border border-[var(--border)] bg-[var(--bg-soft)] italic text-[var(--text-secondary)]'
                                : isMine
                                  ? 'bg-[var(--primary)] text-[var(--primary-contrast)]'
                                  : 'border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">
                              {isDeleted ? t('chat.messageDeleted') : msg.content}
                            </p>

                            <div
                              className={`mt-1 flex items-center justify-end gap-2 text-[10px] ${
                                isMine && !isDeleted
                                  ? 'text-white/80'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              <span>{formatMessageClock(msg.created_at)}</span>
                              {isMine &&
                                !isDeleted &&
                                selectedConversation.type !== 'group_lesson' && (
                                  <span
                                    title={
                                      isRead
                                        ? t('chat.readStatus')
                                        : t('chat.sentStatus')
                                    }
                                  >
                                    {isRead ? '✓✓' : '✓'}
                                  </span>
                                )}

                              {!isDeleted && isMine && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMessage(msg.id)}
                                  className="underline opacity-75 hover:opacity-100"
                                >
                                  {t('common.delete')}
                                </button>
                              )}

                              {!isDeleted && !isMine && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReportTarget({
                                      reportedUserId: msg.sender_id,
                                      reportedUserName:
                                        msg.sender?.full_name ||
                                        selectedConversation.peer?.full_name ||
                                        t('skills.user'),
                                      messageId: msg.id,
                                    })
                                  }
                                  className="underline opacity-75 hover:opacity-100"
                                >
                                  {t('chat.actions.report')}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Message Composer */}
                <div className="border-t-2 border-[var(--border)] bg-[var(--bg-card)] p-3">
                  {selectedConversation.is_restricted ? (
                    <div className="rounded-xl bg-[var(--bg-soft)] px-4 py-3 text-center text-xs text-[var(--text-secondary)]">
                      {selectedConversation.i_blocked_peer
                        ? t('chat.composerBlockedByMe')
                        : t('chat.errors.conversationRestricted')}
                    </div>
                  ) : (
                    <form
                      onSubmit={handleSendMessage}
                      className="flex items-end gap-2"
                    >
                      <textarea
                        rows={1}
                        maxLength={MESSAGE_MAX_LENGTH}
                        value={composerText}
                        onChange={e => setComposerText(e.target.value)}
                        onKeyDown={handleComposerKeyDown}
                        placeholder={t('chat.composerPlaceholder')}
                        aria-label={t('chat.composerPlaceholder')}
                        className="of-input max-h-32 min-h-[42px] flex-1 resize-y px-3.5 py-2.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={sending || composerText.trim().length === 0}
                        className="of-btn of-btn-primary h-[42px] px-5 text-xs"
                      >
                        {sending ? '…' : t('chat.sendBtn')}
                      </button>
                    </form>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </div>

      {reportTarget && (
        <ChatReportModal
          reportedUserId={reportTarget.reportedUserId}
          reportedUserName={reportTarget.reportedUserName}
          messageId={reportTarget.messageId}
          requestId={reportTarget.requestId}
          onClose={() => setReportTarget(null)}
          onSubmitted={alsoBlocked => {
            if (alsoBlocked) void refreshOverview()
          }}
        />
      )}
    </div>
  )
}
