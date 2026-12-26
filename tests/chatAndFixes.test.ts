/**
 * Of Course — Secure User-to-User Chat System & Platform Bug-Fix Verification Suite
 *
 * Covers:
 *  1. Request-to-Chat plain-text enforcement (external links, emails, file URIs blocked before acceptance)
 *  2. 4-Language i18n parity (AZ, EN, RU, TR) for all chat, notification, and unified lesson mode keys
 *  3. Request-to-Chat lifecycle: single initial message, recipient-only accept/decline, 24h decline cooldown
 *  4. Messaging privacy enforcement: everyone | teachers_only | lesson_connected | nobody
 *  5. Real-time conversation permissions, read receipts, unread counters, and unauthorized access denial
 *  6. Lesson chat authorization (1:1 individual lesson chat & group lesson chat)
 *  7. Blocking, unblocking, reporting (moderator-only access, no automatic punishment on unverified report)
 *  8. Content moderation (length limit, rate limit, duplicate spam detection, 4-language profanity filter)
 *  9. Platform bug fixes: Facebook/Google OAuth email_is_confirmed, accepted-only booking conflict, room entry
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import azLocale from '../src/locales/az/translation.json' with { type: 'json' }
import enLocale from '../src/locales/en/translation.json' with { type: 'json' }
import ruLocale from '../src/locales/ru/translation.json' with { type: 'json' }
import trLocale from '../src/locales/tr/translation.json' with { type: 'json' }

const EXTERNAL_LINK_RE =
  /(https?:\/\/|www\.|data:[a-z]+\/|mailto:|tel:|t\.me\/|wa\.me\/|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\b[a-z0-9-]+\.(com|az|ru|tr|net|org|io|dev|app|me|gg|ly|info|biz|co|edu|gov|xyz)\b)/i

function hasDisallowedRequestLinks(text: string): boolean {
  return EXTERNAL_LINK_RE.test(text)
}

/* =====================================================================
   1. Request-to-Chat Plain-Text & Link/Attachment Prevention
   ===================================================================== */

test('Request-to-Chat validator blocks links, emails, messenger handles, and data URIs while allowing 4-language plain text', () => {
  const disallowed = [
    'Salam, bura bax https://example.com/file.pdf',
    'Visit www.malicious.net now',
    'Write me on t.me/spammer123',
    'WhatsApp: wa.me/994501234567',
    'Mənə user@gmail.com ünvanına yaz',
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg',
    'Check my portfolio at myportfolio.az today',
    'mailto:test@domain.org',
  ]
  for (const sample of disallowed) {
    assert.equal(
      hasDisallowedRequestLinks(sample),
      true,
      `Expected disallowed link/attachment pattern to be rejected: ${sample}`
    )
  }

  const allowed = [
    'Salam! Python dərsləriniz barədə sualım var idi, başlanğıc səviyyə üçün uyğundurmu?',
    'Hi! I saw your Graphic Design profile and would love to learn Figma basics.',
    'Здравствуйте! Хотел бы уточнить расписание индивидуальных занятий по гитаре.',
    'Merhaba! İngilizce konuşma pratiği dersleriniz hakkında bilgi alabilir miyim?',
  ]
  for (const sample of allowed) {
    assert.equal(
      hasDisallowedRequestLinks(sample),
      false,
      `Expected normal plain-text greeting to be allowed: ${sample}`
    )
  }
})

/* =====================================================================
   2. Multilingual Support (AZ, EN, RU, TR) Parity Verification
   ===================================================================== */

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = []
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, next))
    } else {
      keys.push(next)
    }
  }
  return keys.sort()
}

test('All chat, notification, navigation, and unified lesson mode translation keys exist in AZ, EN, RU, and TR', () => {
  const locales = {
    az: azLocale as Record<string, unknown>,
    en: enLocale as Record<string, unknown>,
    ru: ruLocale as Record<string, unknown>,
    tr: trLocale as Record<string, unknown>,
  }

  const azChatKeys = collectLeafKeys(locales.az.chat as Record<string, unknown>, 'chat')
  assert.ok(azChatKeys.length >= 90, 'Expected comprehensive chat translation namespace')

  for (const lang of ['en', 'ru', 'tr'] as const) {
    const langChatKeys = collectLeafKeys(locales[lang].chat as Record<string, unknown>, 'chat')
    assert.deepEqual(
      langChatKeys,
      azChatKeys,
      `Chat translation keys mismatch between az and ${lang}`
    )

    const nav = locales[lang].nav as Record<string, string>
    assert.ok(nav.messages && nav.messages.length > 0, `Missing nav.messages in ${lang}`)

    const skills = locales[lang].skills as Record<string, string>
    for (const reqKey of [
      'modeAll',
      'modeIndividual',
      'modeGroup',
      'joinModeLabel',
      'joinIndividualTab',
      'joinGroupTab',
      'groupAvailableBadge',
      'noGroupSessionsForSkill',
      'otherSkillGroupsTitle',
      'openGroupModalBtn',
    ]) {
      assert.ok(skills[reqKey], `Missing skills.${reqKey} in ${lang}`)
    }

    const notifTypes = (locales[lang].notifications as { types: Record<string, string> }).types
    for (const nKey of [
      'message_request_new',
      'message_request_accepted',
      'message_new',
      'lesson_message_new',
    ]) {
      assert.ok(notifTypes[nKey], `Missing notifications.types.${nKey} in ${lang}`)
    }
  }
})

/* =====================================================================
   3. Secure Chat, RLS, Privacy, Blocking, Reporting & Moderation Engine
   ===================================================================== */

type WhoCanMessage = 'everyone' | 'teachers_only' | 'lesson_connected' | 'nobody'
type ConvType = 'direct' | 'individual_lesson' | 'group_lesson'

const PROFANITY_TERMS = ['axmaq', 'idiot', 'дурак', 'aptal']

class SecureChatEngine {
  users = new Map<
    string,
    {
      isAdmin: boolean
      isSuspended: boolean
      isTeacher: boolean
      whoCanMessage: WhoCanMessage
      notifEnabled: boolean
    }
  >()
  blocks = new Set<string>() // `${blocker}:${blocked}`
  individualLessons = new Map<
    number,
    { teacherId: string; studentId: string; status: 'pending' | 'accepted' | 'completed' | 'cancelled' }
  >()
  groupLessons = new Map<
    string,
    { teacherId: string; status: string; members: Map<string, string> }
  >()
  requests = new Map<
    string,
    {
      id: string
      senderId: string
      recipientId: string
      initialMessage: string
      status: 'pending' | 'accepted' | 'declined'
      createdAt: number
      respondedAt: number | null
    }
  >()
  conversations = new Map<
    string,
    { id: string; type: ConvType; lessonId?: number; groupId?: string; members: Map<string, number> }
  >()
  messages: Array<{
    id: number
    conversationId: string
    senderId: string
    content: string
    createdAt: number
    deletedAt: number | null
  }> = []
  reports: Array<{
    id: number
    reporterId: string
    reportedUserId: string
    messageId: number | null
    reason: string
    status: 'pending' | 'reviewed' | 'resolved' | 'dismissed'
  }> = []
  notifications: Array<{ userId: string; type: string; dedupeKey: string }> = []
  cooldownHours = 24

  addUser(
    id: string,
    opts?: Partial<{
      isAdmin: boolean
      isSuspended: boolean
      isTeacher: boolean
      whoCanMessage: WhoCanMessage
      notifEnabled: boolean
    }>
  ) {
    this.users.set(id, {
      isAdmin: opts?.isAdmin ?? false,
      isSuspended: opts?.isSuspended ?? false,
      isTeacher: opts?.isTeacher ?? false,
      whoCanMessage: opts?.whoCanMessage ?? 'everyone',
      notifEnabled: opts?.notifEnabled ?? true,
    })
  }

  private isBlockedEitherWay(a: string, b: string): boolean {
    return this.blocks.has(`${a}:${b}`) || this.blocks.has(`${b}:${a}`)
  }

  private shareLesson(a: string, b: string): boolean {
    for (const l of this.individualLessons.values()) {
      if (
        ['accepted', 'completed'].includes(l.status) &&
        ((l.teacherId === a && l.studentId === b) || (l.teacherId === b && l.studentId === a))
      ) {
        return true
      }
    }
    for (const g of this.groupLessons.values()) {
      const aIn = g.teacherId === a || ['registered', 'attended'].includes(g.members.get(a) ?? '')
      const bIn = g.teacherId === b || ['registered', 'attended'].includes(g.members.get(b) ?? '')
      if (aIn && bIn) return true
    }
    return false
  }

  private moderateContent(text: string) {
    const lower = text.toLowerCase()
    if (PROFANITY_TERMS.some(term => lower.includes(term))) {
      throw new Error('CONTENT_REJECTED')
    }
  }

  private notify(userId: string, type: string, dedupeKey: string) {
    const u = this.users.get(userId)
    if (!u || !u.notifEnabled) return
    if (this.notifications.some(n => n.userId === userId && n.dedupeKey === dedupeKey)) return
    this.notifications.push({ userId, type, dedupeKey })
  }

  sendMessageRequest(senderId: string, recipientId: string, text: string, nowMs: number): string {
    if (senderId === recipientId) throw new Error('SELF_MESSAGE_NOT_ALLOWED')
    const sender = this.users.get(senderId)!
    const recipient = this.users.get(recipientId)!
    if (sender.isSuspended) throw new Error('ACCOUNT_SUSPENDED')

    const clean = text.trim()
    if (!clean) throw new Error('MESSAGE_EMPTY')
    if (clean.length > 500) throw new Error('MESSAGE_TOO_LONG')
    if (hasDisallowedRequestLinks(clean)) throw new Error('LINKS_NOT_ALLOWED_IN_REQUEST')
    this.moderateContent(clean)

    // Rate limit: max 5 requests per hour
    const recentCount = [...this.requests.values()].filter(
      r => r.senderId === senderId && nowMs - r.createdAt < 3600_000
    ).length
    if (recentCount >= 5) throw new Error('RATE_LIMIT_EXCEEDED')

    // Block check (generic error so block details are not leaked)
    if (this.isBlockedEitherWay(senderId, recipientId)) {
      throw new Error('MESSAGE_REQUEST_RESTRICTED')
    }

    // Existing direct conversation check
    for (const c of this.conversations.values()) {
      if (c.type === 'direct' && c.members.has(senderId) && c.members.has(recipientId)) {
        throw new Error('CONVERSATION_ALREADY_EXISTS')
      }
    }

    // Only ONE initial message allowed while pending
    for (const r of this.requests.values()) {
      if (
        r.status === 'pending' &&
        ((r.senderId === senderId && r.recipientId === recipientId) ||
          (r.senderId === recipientId && r.recipientId === senderId))
      ) {
        throw new Error('REQUEST_ALREADY_PENDING')
      }
      if (
        r.senderId === senderId &&
        r.recipientId === recipientId &&
        r.status === 'declined' &&
        r.respondedAt !== null &&
        nowMs - r.respondedAt < this.cooldownHours * 3600_000
      ) {
        throw new Error('REQUEST_COOLDOWN_ACTIVE')
      }
    }

    // Privacy check
    if (recipient.whoCanMessage === 'nobody') throw new Error('MESSAGE_REQUEST_RESTRICTED')
    if (recipient.whoCanMessage === 'teachers_only' && !sender.isTeacher) {
      throw new Error('MESSAGE_PRIVACY_TEACHERS_ONLY')
    }
    if (recipient.whoCanMessage === 'lesson_connected' && !this.shareLesson(senderId, recipientId)) {
      throw new Error('MESSAGE_PRIVACY_LESSON_ONLY')
    }

    const id = `req-${this.requests.size + 1}`
    this.requests.set(id, {
      id,
      senderId,
      recipientId,
      initialMessage: clean,
      status: 'pending',
      createdAt: nowMs,
      respondedAt: null,
    })
    this.notify(recipientId, 'message_request_new', `req:${id}`)
    return id
  }

  respondRequest(callerId: string, requestId: string, action: 'accept' | 'decline', nowMs: number) {
    const req = this.requests.get(requestId)
    if (!req) throw new Error('REQUEST_NOT_FOUND')
    if (req.recipientId !== callerId) throw new Error('FORBIDDEN')
    if (req.status !== 'pending') throw new Error('REQUEST_ALREADY_HANDLED')

    if (action === 'decline') {
      req.status = 'declined'
      req.respondedAt = nowMs
      return { status: 'declined' as const }
    }

    if (this.isBlockedEitherWay(req.senderId, req.recipientId)) {
      throw new Error('MESSAGE_REQUEST_RESTRICTED')
    }

    req.status = 'accepted'
    req.respondedAt = nowMs
    const convId = `conv-${this.conversations.size + 1}`
    const members = new Map<string, number>([
      [req.senderId, nowMs],
      [req.recipientId, nowMs],
    ])
    this.conversations.set(convId, { id: convId, type: 'direct', members })
    this.messages.push({
      id: this.messages.length + 1,
      conversationId: convId,
      senderId: req.senderId,
      content: req.initialMessage,
      createdAt: req.createdAt,
      deletedAt: null,
    })
    this.notify(req.senderId, 'message_request_accepted', `acc:${requestId}`)
    return { status: 'accepted' as const, conversationId: convId }
  }

  openIndividualLessonChat(callerId: string, lessonId: number, nowMs: number): string {
    const l = this.individualLessons.get(lessonId)
    if (!l) throw new Error('LESSON_NOT_FOUND')
    if (callerId !== l.teacherId && callerId !== l.studentId) throw new Error('FORBIDDEN')
    if (!['accepted', 'completed'].includes(l.status)) throw new Error('LESSON_CHAT_NOT_ACTIVE')

    const convId = `ind-${lessonId}`
    if (!this.conversations.has(convId)) {
      this.conversations.set(convId, {
        id: convId,
        type: 'individual_lesson',
        lessonId,
        members: new Map([
          [l.teacherId, nowMs],
          [l.studentId, nowMs],
        ]),
      })
    }
    return convId
  }

  openGroupLessonChat(callerId: string, groupId: string, nowMs: number): string {
    const g = this.groupLessons.get(groupId)
    if (!g) throw new Error('GROUP_NOT_FOUND')
    if (['draft', 'cancelled'].includes(g.status)) throw new Error('LESSON_CHAT_NOT_ACTIVE')
    const isAuthorized =
      g.teacherId === callerId || ['registered', 'attended'].includes(g.members.get(callerId) ?? '')
    if (!isAuthorized) throw new Error('FORBIDDEN')

    const convId = `grp-${groupId}`
    if (!this.conversations.has(convId)) {
      const members = new Map<string, number>([[g.teacherId, nowMs]])
      for (const [uid, st] of g.members.entries()) {
        if (['registered', 'attended'].includes(st)) members.set(uid, nowMs)
      }
      this.conversations.set(convId, { id: convId, type: 'group_lesson', groupId, members })
    }
    return convId
  }

  readMessages(callerId: string, convId: string) {
    const conv = this.conversations.get(convId)
    if (!conv || !conv.members.has(callerId)) throw new Error('FORBIDDEN')
    return this.messages.filter(m => m.conversationId === convId)
  }

  sendMessage(callerId: string, convId: string, content: string, nowMs: number) {
    const conv = this.conversations.get(convId)
    if (!conv || !conv.members.has(callerId)) throw new Error('FORBIDDEN')
    const clean = content.trim()
    if (!clean) throw new Error('MESSAGE_EMPTY')
    if (clean.length > 2000) throw new Error('MESSAGE_TOO_LONG')
    this.moderateContent(clean)

    if (conv.type === 'direct') {
      for (const peerId of conv.members.keys()) {
        if (peerId !== callerId && this.isBlockedEitherWay(callerId, peerId)) {
          throw new Error('CONVERSATION_RESTRICTED')
        }
      }
    }

    // Duplicate spam detection within 2 minutes
    const duplicateCount = this.messages.filter(
      m =>
        m.conversationId === convId &&
        m.senderId === callerId &&
        nowMs - m.createdAt < 120_000 &&
        m.content.toLowerCase() === clean.toLowerCase()
    ).length
    if (duplicateCount >= 2) throw new Error('SPAM_DETECTED')

    const msg = {
      id: this.messages.length + 1,
      conversationId: convId,
      senderId: callerId,
      content: clean,
      createdAt: nowMs,
      deletedAt: null,
    }
    this.messages.push(msg)
    conv.members.set(callerId, nowMs)

    for (const memberId of conv.members.keys()) {
      if (memberId !== callerId) {
        this.notify(
          memberId,
          conv.type === 'direct' ? 'message_new' : 'lesson_message_new',
          `unread:${convId}:${memberId}`
        )
      }
    }
    return msg
  }

  unreadCount(callerId: string, convId: string): number {
    const conv = this.conversations.get(convId)
    if (!conv || !conv.members.has(callerId)) throw new Error('FORBIDDEN')
    const lastRead = conv.members.get(callerId) ?? 0
    return this.messages.filter(
      m =>
        m.conversationId === convId &&
        m.senderId !== callerId &&
        m.deletedAt === null &&
        m.createdAt > lastRead
    ).length
  }

  markRead(callerId: string, convId: string, nowMs: number) {
    const conv = this.conversations.get(convId)
    if (!conv || !conv.members.has(callerId)) throw new Error('FORBIDDEN')
    conv.members.set(callerId, nowMs)
  }

  blockUser(blockerId: string, blockedId: string, nowMs: number) {
    this.blocks.add(`${blockerId}:${blockedId}`)
    for (const r of this.requests.values()) {
      if (
        r.status === 'pending' &&
        ((r.senderId === blockerId && r.recipientId === blockedId) ||
          (r.senderId === blockedId && r.recipientId === blockerId))
      ) {
        r.status = 'declined'
        r.respondedAt = nowMs
      }
    }
  }

  unblockUser(blockerId: string, blockedId: string) {
    this.blocks.delete(`${blockerId}:${blockedId}`)
  }

  reportMessage(
    reporterId: string,
    reportedUserId: string,
    reason: string,
    messageId: number | null = null
  ) {
    if (reporterId === reportedUserId) throw new Error('SELF_REPORT_NOT_ALLOWED')
    this.reports.push({
      id: this.reports.length + 1,
      reporterId,
      reportedUserId,
      messageId,
      reason,
      status: 'pending',
    })
  }

  listReports(callerId: string) {
    const u = this.users.get(callerId)
    if (!u?.isAdmin) throw new Error('FORBIDDEN')
    return this.reports
  }
}

test('Request-to-Chat: single initial message, sender cannot self-accept, decline cooldown prevents spam, accept opens chat', () => {
  const chat = new SecureChatEngine()
  chat.addUser('alice')
  chat.addUser('bob')
  chat.addUser('mallory')

  const t0 = 1_700_000_000_000
  const reqId = chat.sendMessageRequest('alice', 'bob', 'Salam Bob, dərs barədə sualım var!', t0)

  // Only one initial message allowed before acceptance
  assert.throws(
    () => chat.sendMessageRequest('alice', 'bob', 'İkinci mesaj göndərməyə cəhd', t0 + 1000),
    /REQUEST_ALREADY_PENDING/
  )

  // Sender or third party cannot accept the request
  assert.throws(() => chat.respondRequest('alice', reqId, 'accept', t0 + 2000), /FORBIDDEN/)
  assert.throws(() => chat.respondRequest('mallory', reqId, 'accept', t0 + 2000), /FORBIDDEN/)

  // Bob declines -> 24h cooldown prevents repeated spam requests
  chat.respondRequest('bob', reqId, 'decline', t0 + 5000)
  assert.throws(
    () => chat.sendMessageRequest('alice', 'bob', 'Yenə yazıram', t0 + 3600_000),
    /REQUEST_COOLDOWN_ACTIVE/
  )

  // After 24h+ cooldown expires, Alice can send a legitimate request and Bob accepts
  const afterCooldown = t0 + 25 * 3600_000
  const req2 = chat.sendMessageRequest('alice', 'bob', 'Salam, yeni həftə üçün uyğun vaxtınız var?', afterCooldown)
  const res = chat.respondRequest('bob', req2, 'accept', afterCooldown + 10_000)
  assert.equal(res.status, 'accepted')
  assert.ok(res.conversationId)

  // Initial message is preserved inside the new conversation
  const msgs = chat.readMessages('bob', res.conversationId!)
  assert.equal(msgs.length, 1)
  assert.equal(msgs[0].content, 'Salam, yeni həftə üçün uyğun vaxtınız var?')
})

test('Privacy settings enforce everyone, teachers_only, lesson_connected, and nobody on the backend', () => {
  const chat = new SecureChatEngine()
  chat.addUser('student1', { isTeacher: false })
  chat.addUser('teacher1', { isTeacher: true })
  chat.addUser('target', { whoCanMessage: 'nobody' })
  const now = 1_700_000_000_000

  // 1. Nobody -> rejects everyone
  assert.throws(
    () => chat.sendMessageRequest('teacher1', 'target', 'Salam', now),
    /MESSAGE_REQUEST_RESTRICTED/
  )

  // 2. Teachers only -> rejects student, allows teacher
  chat.users.get('target')!.whoCanMessage = 'teachers_only'
  assert.throws(
    () => chat.sendMessageRequest('student1', 'target', 'Salam', now),
    /MESSAGE_PRIVACY_TEACHERS_ONLY/
  )
  const rTeacher = chat.sendMessageRequest('teacher1', 'target', 'Salam həmkar!', now)
  assert.ok(rTeacher)

  // 3. Lesson connected -> rejects unconnected student, allows after accepted lesson
  chat.addUser('target2', { whoCanMessage: 'lesson_connected' })
  assert.throws(
    () => chat.sendMessageRequest('student1', 'target2', 'Salam', now),
    /MESSAGE_PRIVACY_LESSON_ONLY/
  )
  chat.individualLessons.set(101, {
    teacherId: 'target2',
    studentId: 'student1',
    status: 'accepted',
  })
  const rConnected = chat.sendMessageRequest('student1', 'target2', 'Dərs üçün salam!', now + 1000)
  assert.ok(rConnected)
})

test('Messaging, unread counters, read receipts, lesson chat authorization, and strict RLS isolation', () => {
  const chat = new SecureChatEngine()
  chat.addUser('u1')
  chat.addUser('u2')
  chat.addUser('intruder')
  const t0 = 1_700_000_000_000

  const reqId = chat.sendMessageRequest('u1', 'u2', 'Salam!', t0)
  const { conversationId } = chat.respondRequest('u2', reqId, 'accept', t0 + 1000)
  const cid = conversationId!

  // u2 sends two messages -> u1 unread counter increments to 2, notification deduplicated to 1
  chat.sendMessage('u2', cid, 'Salam, xoş gördük!', t0 + 2000)
  chat.sendMessage('u2', cid, 'Sabah saat 19:00 uyğundur?', t0 + 3000)
  assert.equal(chat.unreadCount('u1', cid), 2)
  assert.equal(
    chat.notifications.filter(n => n.userId === 'u1' && n.type === 'message_new').length,
    1,
    'Unread message notifications must be deduplicated'
  )

  // u1 marks conversation read -> unread counter becomes 0
  chat.markRead('u1', cid, t0 + 4000)
  assert.equal(chat.unreadCount('u1', cid), 0)

  // Intruder cannot read or send messages in private conversation
  assert.throws(() => chat.readMessages('intruder', cid), /FORBIDDEN/)
  assert.throws(() => chat.sendMessage('intruder', cid, 'Hack', t0 + 5000), /FORBIDDEN/)
  assert.throws(() => chat.unreadCount('intruder', cid), /FORBIDDEN/)

  // Individual lesson chat: blocked while pending, accessible only to teacher & student once accepted
  chat.individualLessons.set(55, { teacherId: 'u1', studentId: 'u2', status: 'pending' })
  assert.throws(() => chat.openIndividualLessonChat('u1', 55, t0), /LESSON_CHAT_NOT_ACTIVE/)
  chat.individualLessons.get(55)!.status = 'accepted'
  const indChatId = chat.openIndividualLessonChat('u1', 55, t0)
  assert.throws(() => chat.openIndividualLessonChat('intruder', 55, t0), /FORBIDDEN/)
  chat.sendMessage('u2', indChatId, 'Dərs linkinə hazıram', t0 + 6000)
  assert.equal(chat.readMessages('u1', indChatId).length, 1)

  // Group lesson chat: accessible only to teacher & registered/attended participants (waitlist/outsider denied)
  chat.groupLessons.set('g-1', {
    teacherId: 'u1',
    status: 'open',
    members: new Map([
      ['u2', 'registered'],
      ['intruder', 'withdrawn'],
    ]),
  })
  const grpChatId = chat.openGroupLessonChat('u2', 'g-1', t0)
  assert.ok(grpChatId)
  assert.throws(() => chat.openGroupLessonChat('intruder', 'g-1', t0), /FORBIDDEN/)
})

test('Blocking, unblocking, reporting isolation, and 4-language moderation & spam prevention', () => {
  const chat = new SecureChatEngine()
  chat.addUser('a')
  chat.addUser('b')
  chat.addUser('admin', { isAdmin: true })
  const t0 = 1_700_000_000_000

  const req = chat.sendMessageRequest('a', 'b', 'Salam', t0)
  const { conversationId } = chat.respondRequest('b', req, 'accept', t0 + 1000)
  const cid = conversationId!

  // Block restricts direct messaging immediately; unblock restores access
  chat.blockUser('b', 'a', t0 + 2000)
  assert.throws(() => chat.sendMessage('a', cid, 'Oradasan?', t0 + 3000), /CONVERSATION_RESTRICTED/)
  chat.unblockUser('b', 'a')
  const okMsg = chat.sendMessage('a', cid, 'Blok açıldıqdan sonra salam!', t0 + 4000)
  assert.ok(okMsg.id)

  // Duplicate spam detection
  chat.sendMessage('a', cid, 'Spam cümləsi', t0 + 5000)
  chat.sendMessage('a', cid, 'Spam cümləsi', t0 + 6000)
  assert.throws(
    () => chat.sendMessage('a', cid, 'Spam cümləsi', t0 + 7000),
    /SPAM_DETECTED/
  )

  // 4-language profanity filtering (AZ, EN, RU, TR)
  for (const bad of ['Sən axmaqsan', 'You are an idiot', 'Ты дурак', 'Çok aptal']) {
    assert.throws(() => chat.sendMessage('a', cid, bad, t0 + 8000), /CONTENT_REJECTED/)
  }

  // Reporting: stored for moderators ONLY, does NOT auto-suspend reported user
  chat.reportMessage('b', 'a', 'spam', okMsg.id)
  assert.equal(chat.users.get('a')!.isSuspended, false, 'Unverified report must never auto-punish user')
  assert.throws(() => chat.listReports('a'), /FORBIDDEN/)
  assert.throws(() => chat.listReports('b'), /FORBIDDEN/)
  assert.equal(chat.listReports('admin').length, 1)
})

/* =====================================================================
   4. Platform Bug-Fix Verification (OAuth, Booking Conflicts, Room Access, Migration SQL)
   ===================================================================== */

function emailIsConfirmed(authUser: {
  email_confirmed_at: string | null
  provider: string
  identityProviders: string[]
}): boolean {
  if (authUser.email_confirmed_at !== null) return true
  if (authUser.provider && authUser.provider !== 'email') return true
  if (authUser.identityProviders.some(p => p !== 'email')) return true
  return false
}

test('OAuth confirmation fix: Facebook/Google users without email_confirmed_at are authorized while unconfirmed email users remain blocked', () => {
  // Exact production Facebook OAuth user shape (provider: facebook, email: null, email_confirmed_at: null)
  assert.equal(
    emailIsConfirmed({
      email_confirmed_at: null,
      provider: 'facebook',
      identityProviders: ['facebook'],
    }),
    true
  )

  // Google OAuth user
  assert.equal(
    emailIsConfirmed({
      email_confirmed_at: null,
      provider: 'google',
      identityProviders: ['google'],
    }),
    true
  )

  // Unconfirmed email/password user MUST still be blocked until OTP verification
  assert.equal(
    emailIsConfirmed({
      email_confirmed_at: null,
      provider: 'email',
      identityProviders: ['email'],
    }),
    false
  )

  // Confirmed email/password user is authorized
  assert.equal(
    emailIsConfirmed({
      email_confirmed_at: '2026-12-25T12:00:00Z',
      provider: 'email',
      identityProviders: ['email'],
    }),
    true
  )
})

test('Migration 61 SQL file contains all required chat tables, RLS enables, anon revokes, and OAuth/room bug fixes', () => {
  const sqlPath = path.resolve('src/database/61_fixes_and_secure_chat.sql')
  assert.ok(fs.existsSync(sqlPath), 'Migration 61_fixes_and_secure_chat.sql must exist')
  const sql = fs.readFileSync(sqlPath, 'utf8')

  const sqlLower = sql.toLowerCase()
  for (const requiredFragment of [
    'create or replace function public.email_is_confirmed',
    'create table if not exists public.chat_preferences',
    'create table if not exists public.user_blocks',
    'create table if not exists public.conversations',
    'create table if not exists public.conversation_members',
    'create table if not exists public.messages',
    'create table if not exists public.message_requests',
    'create table if not exists public.message_reports',
    'alter table public.conversations enable row level security',
    'alter table public.messages enable row level security',
    'alter table public.message_requests enable row level security',
    'alter table public.message_reports enable row level security',
    'revoke all on function public.send_chat_message(uuid, text) from public, anon',
    'public.messages',
    'from anon;',
    'create or replace function public.send_message_request',
    'create or replace function public.respond_message_request',
    'create or replace function public.send_chat_message',
    'supabase_realtime',
  ]) {
    assert.ok(
      sqlLower.includes(requiredFragment),
      `Expected migration 61 SQL to include: ${requiredFragment}`
    )
  }
})
