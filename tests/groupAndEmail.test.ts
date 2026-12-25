/**
 * Of Course — Automated Test Suite (Spec Section 21)
 * Covers:
 *   1. Diacritic-insensitive AZ/TR/EN/RU search normalization ("sexsi" ↔ "şəxsi", "proqramlasdirma" ↔ "proqramlaşdırma")
 *   2. Group Lesson Domain & Credit Economy Simulator (all 15 Spec Section 21 Group Lesson test cases)
 *   3. Smart Email Notification Service & Queue Simulator with MOCKED email delivery
 *      (all 11 Spec Section 21 Email Notification test cases — zero real emails sent)
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeSearchText, slugifySkill } from '../src/lib/skillI18n.ts'
import {
  ACCENT,
  BG_WHITE,
  BRAND,
  buildEmail,
  computeRetryBackoffMinutes,
  dispatchQueueRowEmail,
  sendCreditNotificationEmail,
  sendEmail,
  sendGroupConfirmationEmail,
  sendLessonCancellationEmail,
  sendLessonConfirmationEmail,
  sendLessonReminderEmail,
  type FetchLike,
  type ProviderConfig,
  type QueueRow,
} from '../supabase/functions/send-emails/emailService.ts'

/* =====================================================================
   PART 0 — Diacritic-Insensitive Azerbaijani Search Normalization Tests
   ===================================================================== */

test('Search normalization matches sexsi -> şəxsi and proqramlasdirma -> proqramlaşdırma', () => {
  assert.equal(normalizeSearchText('sexsi'), normalizeSearchText('Şəxsi'))
  assert.equal(normalizeSearchText('proqramlasdirma'), normalizeSearchText('Proqramlaşdırma'))
  assert.equal(normalizeSearchText('Ingilis dili'), normalizeSearchText('İngilis dili'))
  assert.equal(normalizeSearchText('muhasibatliq'), normalizeSearchText('Mühasibatlıq'))
  assert.equal(slugifySkill('Şəxsi inkişaf'), 'sexsi-inkisaf')
  assert.equal(slugifySkill('Proqramlaşdırma'), 'proqramlasdirma')
})

/* =====================================================================
   PART A — Group Lesson Domain & Credit Economy Tests (15 Required Cases)
   ===================================================================== */

type GroupStatus =
  | 'draft'
  | 'open'
  | 'waiting_for_participants'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'

type ParticipantStatus = 'registered' | 'withdrawn' | 'attended' | 'absent'

class GroupLearningEngine {
  balances = new Map<string, number>()
  individualLessons: Array<{ id: number; lesson_type: 'individual'; teacherId: string; studentId: string; durationHours: number }> = []
  groups = new Map<
    string,
    {
      id: string
      lesson_type: 'group'
      teacherId: string
      title: string
      min: number
      max: number
      creditCost: number
      scheduledAt: number
      deadlineAt: number
      proposedAt: number | null
      cancelReason: string | null
      status: GroupStatus
      roomName: string
      settlementDone: boolean
    }
  >()
  participants = new Map<
    string,
    Map<
      string,
      {
        status: ParticipantStatus
        rescheduleResponse: 'accept' | 'decline' | null
        settled: boolean
        settledAmount: number
      }
    >
  >()
  waitlist = new Map<string, Set<string>>()
  notifications: Array<{ userId: string; type: string; groupId: string }> = []

  createUser(id: string, starterCredits = 3) {
    this.balances.set(id, starterCredits)
  }

  createIndividualLesson(teacherId: string, studentId: string, durationHours = 1) {
    if (teacherId === studentId) throw new Error('OWN_LESSON')
    if ((this.balances.get(studentId) ?? 0) < durationHours) throw new Error('INSUFFICIENT_CREDITS')
    const row = {
      id: this.individualLessons.length + 1,
      lesson_type: 'individual' as const,
      teacherId,
      studentId,
      durationHours,
    }
    this.individualLessons.push(row)
    return row
  }

  createGroupLesson(opts: {
    id: string
    teacherId: string
    title: string
    min?: number
    max?: number
    creditCost?: number
    scheduledAt: number
    publish?: boolean
  }) {
    const min = opts.min ?? 3
    const max = opts.max ?? 6
    if (min < 2 || max < min) throw new Error('INVALID_CAPACITY')
    const g = {
      id: opts.id,
      lesson_type: 'group' as const,
      teacherId: opts.teacherId,
      title: opts.title,
      min,
      max,
      creditCost: opts.creditCost ?? 1,
      scheduledAt: opts.scheduledAt,
      deadlineAt: opts.scheduledAt - 24 * 3600_000,
      proposedAt: null,
      cancelReason: null,
      status: (opts.publish ?? true ? 'open' : 'draft') as GroupStatus,
      roomName: `oc-group-${opts.id}`,
      settlementDone: false,
    }
    this.groups.set(g.id, g)
    this.participants.set(g.id, new Map())
    this.waitlist.set(g.id, new Set())
    return g
  }

  private activeRegisteredCount(groupId: string) {
    const map = this.participants.get(groupId)!
    return [...map.values()].filter(p => p.status === 'registered').length
  }

  registerStudent(groupId: string, userId: string, nowMs: number) {
    const g = this.groups.get(groupId)!
    if (g.teacherId === userId) throw new Error('OWN_LESSON')
    if (!['open', 'waiting_for_participants', 'confirmed'].includes(g.status)) throw new Error('NOT_OPEN')
    if (g.status === 'open' && nowMs > g.deadlineAt) throw new Error('DEADLINE_PASSED')
    const pMap = this.participants.get(groupId)!
    const existing = pMap.get(userId)
    if (existing && existing.status !== 'withdrawn') throw new Error('ALREADY_REGISTERED')
    if (this.activeRegisteredCount(groupId) >= g.max) throw new Error('GROUP_FULL')
    if ((this.balances.get(userId) ?? 0) < g.creditCost) throw new Error('INSUFFICIENT_CREDITS')

    // IMPORTANT: Registration does NOT deduct credits!
    this.waitlist.get(groupId)!.delete(userId)
    pMap.set(userId, { status: 'registered', rescheduleResponse: null, settled: false, settledAmount: 0 })
  }

  joinWaitlist(groupId: string, userId: string) {
    const g = this.groups.get(groupId)!
    if (g.teacherId === userId) throw new Error('OWN_LESSON')
    const pMap = this.participants.get(groupId)!
    if (pMap.get(userId)?.status === 'registered') throw new Error('ALREADY_REGISTERED')
    const wl = this.waitlist.get(groupId)!
    wl.add(userId)
    const regCount = this.activeRegisteredCount(groupId)
    if (regCount < g.max && regCount + wl.size >= g.min) {
      for (const wUser of wl) {
        this.notifications.push({ userId: wUser, type: 'group_interest_ready', groupId })
      }
    }
  }

  validateDeadline(groupId: string) {
    const g = this.groups.get(groupId)!
    const count = this.activeRegisteredCount(groupId)
    if (count >= g.min) {
      g.status = 'confirmed'
    } else {
      g.status = 'waiting_for_participants'
    }
    return g.status
  }

  confirmLesson(groupId: string, callerId: string) {
    const g = this.groups.get(groupId)!
    if (g.teacherId !== callerId) throw new Error('FORBIDDEN')
    if (this.activeRegisteredCount(groupId) < g.min) throw new Error('MIN_NOT_REACHED')
    g.status = 'confirmed'
  }

  proposeReschedule(groupId: string, callerId: string, newScheduledAt: number) {
    const g = this.groups.get(groupId)!
    if (g.teacherId !== callerId) throw new Error('FORBIDDEN')
    g.proposedAt = newScheduledAt
    for (const p of this.participants.get(groupId)!.values()) {
      if (p.status === 'registered') p.rescheduleResponse = null
    }
  }

  respondReschedule(groupId: string, userId: string, accept: boolean) {
    const g = this.groups.get(groupId)!
    if (!g.proposedAt) throw new Error('NO_PROPOSAL')
    const pMap = this.participants.get(groupId)!
    const part = pMap.get(userId)
    if (!part || part.status !== 'registered') throw new Error('NOT_REGISTERED')
    part.rescheduleResponse = accept ? 'accept' : 'decline'

    const reg = [...pMap.entries()].filter(([, v]) => v.status === 'registered')
    const pending = reg.filter(([, v]) => v.rescheduleResponse === null).length
    const yes = reg.filter(([, v]) => v.rescheduleResponse === 'accept').length

    if (pending === 0 && (yes >= g.min || (g.status === 'waiting_for_participants' && yes === reg.length))) {
      for (const [, v] of reg) {
        if (v.rescheduleResponse === 'decline') v.status = 'withdrawn'
        else v.rescheduleResponse = null
      }
      g.scheduledAt = g.proposedAt
      g.deadlineAt = g.proposedAt - 24 * 3600_000
      g.proposedAt = null
      g.status = yes >= g.min ? 'confirmed' : 'open'
    }
  }

  cancelLesson(groupId: string, callerId: string, reason: string) {
    const g = this.groups.get(groupId)!
    if (g.teacherId !== callerId) throw new Error('FORBIDDEN')
    if (g.status === 'completed' || g.status === 'cancelled') throw new Error('COMPLETED_OR_CANCELLED')
    g.status = 'cancelled'
    g.cancelReason = reason
  }

  startLesson(groupId: string) {
    const g = this.groups.get(groupId)!
    if (g.status !== 'confirmed') throw new Error('NOT_CONFIRMED')
    g.status = 'in_progress'
  }

  getRoom(groupId: string, callerId: string) {
    const g = this.groups.get(groupId)!
    if (!['confirmed', 'in_progress'].includes(g.status)) throw new Error('ROOM_NOT_OPEN')
    if (g.teacherId === callerId) return g.roomName
    const p = this.participants.get(groupId)!.get(callerId)
    if (p && ['registered', 'attended'].includes(p.status)) return g.roomName
    throw new Error('ROOM_ACCESS_DENIED')
  }

  markAttendance(groupId: string, callerId: string, studentId: string, present: boolean) {
    const g = this.groups.get(groupId)!
    if (g.teacherId !== callerId) throw new Error('FORBIDDEN')
    if (g.status !== 'in_progress' || g.settlementDone) throw new Error('ATTENDANCE_ONLY_IN_PROGRESS')
    const p = this.participants.get(groupId)!.get(studentId)
    if (!p || p.status === 'withdrawn') throw new Error('QEYDIYYAT_TAPILMADI')
    p.status = present ? 'attended' : 'absent'
  }

  completeLesson(groupId: string, callerId: string) {
    const g = this.groups.get(groupId)!
    if (g.teacherId !== callerId) throw new Error('FORBIDDEN')
    if (g.status !== 'in_progress') throw new Error('ONLY_IN_PROGRESS')
    if (g.settlementDone) throw new Error('ALREADY_SETTLED')

    let totalEarned = 0
    for (const [uid, p] of this.participants.get(groupId)!.entries()) {
      if (p.status === 'attended' && !p.settled) {
        const bal = this.balances.get(uid) ?? 0
        const pay = Math.min(bal, g.creditCost)
        this.balances.set(uid, bal - pay)
        p.settled = true
        p.settledAmount = pay
        totalEarned += pay
      }
    }
    this.balances.set(g.teacherId, (this.balances.get(g.teacherId) ?? 0) + totalEarned)
    g.status = 'completed'
    g.settlementDone = true
    return totalEarned
  }
}

test('Group Lesson Test 1 & 2: Create individual lesson and group lesson coexist cleanly', () => {
  const eng = new GroupLearningEngine()
  eng.createUser('teacher1', 3)
  eng.createUser('student1', 3)

  const ind = eng.createIndividualLesson('teacher1', 'student1', 1)
  assert.equal(ind.lesson_type, 'individual')
  assert.equal(eng.balances.get('student1'), 3, 'Individual booking must not deduct credits immediately')

  const grp = eng.createGroupLesson({
    id: 'g1',
    teacherId: 'teacher1',
    title: 'Python for Beginners',
    scheduledAt: Date.now() + 72 * 3600_000,
  })
  assert.equal(grp.lesson_type, 'group')
  assert.equal(grp.min, 3)
  assert.equal(grp.max, 6)
  assert.equal(grp.status, 'open')
})

test('Group Lesson Test 3, 4, 5, 6: Register student (0 credit deducted), prevent duplicate, prevent self-registration, enforce max capacity', () => {
  const eng = new GroupLearningEngine()
  eng.createUser('t1', 3)
  for (let i = 1; i <= 5; i++) eng.createUser(`s${i}`, 3)
  const start = Date.now() + 72 * 3600_000
  eng.createGroupLesson({ id: 'g1', teacherId: 't1', title: 'React Group', min: 2, max: 3, creditCost: 1.5, scheduledAt: start })

  // Prevent teacher self-registration
  assert.throws(() => eng.registerStudent('g1', 't1', Date.now()), /OWN_LESSON/)

  // Register student — credits remain 3!
  eng.registerStudent('g1', 's1', Date.now())
  assert.equal(eng.balances.get('s1'), 3)

  // Prevent duplicate registration
  assert.throws(() => eng.registerStudent('g1', 's1', Date.now()), /ALREADY_REGISTERED/)

  // Fill to max capacity (3)
  eng.registerStudent('g1', 's2', Date.now())
  eng.registerStudent('g1', 's3', Date.now())

  // Enforce maximum capacity
  assert.throws(() => eng.registerStudent('g1', 's4', Date.now()), /GROUP_FULL/)
})

test('Group Lesson Test 7, 8, 9: Validate minimum participants, reschedule group lesson, and cancel group lesson', () => {
  const eng = new GroupLearningEngine()
  eng.createUser('t1', 3)
  for (let i = 1; i <= 4; i++) eng.createUser(`s${i}`, 3)
  const start = Date.now() + 72 * 3600_000
  eng.createGroupLesson({ id: 'g1', teacherId: 't1', title: 'SQL Mastery', min: 3, max: 5, scheduledAt: start })

  eng.registerStudent('g1', 's1', Date.now())
  eng.registerStudent('g1', 's2', Date.now())

  // Cannot confirm before min participants reached
  assert.throws(() => eng.confirmLesson('g1', 't1'), /MIN_NOT_REACHED/)

  // At deadline with 2 < 3 participants -> transitions to waiting_for_participants, NOT individual!
  assert.equal(eng.validateDeadline('g1'), 'waiting_for_participants')
  assert.equal(eng.groups.get('g1')!.lesson_type, 'group')

  // Reschedule: s3 joins, teacher proposes new time, 3 accept & 1 declines -> new time confirmed, decliner withdrawn with 3 credits intact!
  eng.registerStudent('g1', 's3', Date.now())
  eng.registerStudent('g1', 's4', Date.now())
  const newStart = Date.now() + 120 * 3600_000
  eng.proposeReschedule('g1', 't1', newStart)
  eng.respondReschedule('g1', 's1', true)
  eng.respondReschedule('g1', 's2', true)
  eng.respondReschedule('g1', 's3', true)
  eng.respondReschedule('g1', 's4', false)

  assert.equal(eng.groups.get('g1')!.scheduledAt, newStart)
  assert.equal(eng.groups.get('g1')!.status, 'confirmed')
  assert.equal(eng.balances.get('s4'), 3)

  // Cancel lesson -> preserves all balances and prevents completion
  eng.cancelLesson('g1', 't1', 'Müəllimin şəxsi səbəbi')
  assert.equal(eng.groups.get('g1')!.status, 'cancelled')
  assert.equal(eng.balances.get('s1'), 3)
  assert.throws(() => eng.completeLesson('g1', 't1'), /ONLY_IN_PROGRESS/)
})

test('Group Lesson Test 10 & 11: Validate waitlist interest threshold & authorized Jitsi room access', () => {
  const eng = new GroupLearningEngine()
  eng.createUser('t1', 3)
  for (let i = 1; i <= 4; i++) eng.createUser(`s${i}`, 3)
  eng.createGroupLesson({ id: 'g1', teacherId: 't1', title: 'UI Design', min: 3, max: 4, scheduledAt: Date.now() + 72 * 3600_000 })

  // Waitlist/interest does not deduct credits and is separate from booking
  eng.joinWaitlist('g1', 's1')
  eng.joinWaitlist('g1', 's2')
  eng.joinWaitlist('g1', 's3')
  assert.equal(eng.balances.get('s1'), 3)
  assert.ok(eng.notifications.some(n => n.type === 'group_interest_ready' && n.userId === 's1'))

  // Students confirm registration
  eng.registerStudent('g1', 's1', Date.now())
  eng.registerStudent('g1', 's2', Date.now())
  eng.registerStudent('g1', 's3', Date.now())

  // Room closed before confirmation
  assert.throws(() => eng.getRoom('g1', 's1'), /ROOM_NOT_OPEN/)

  eng.confirmLesson('g1', 't1')
  // Teacher and registered student get unique Jitsi room
  assert.equal(eng.getRoom('g1', 't1'), 'oc-group-g1')
  assert.equal(eng.getRoom('g1', 's1'), 'oc-group-g1')
  // Unauthorized student s4 is denied!
  assert.throws(() => eng.getRoom('g1', 's4'), /ROOM_ACCESS_DENIED/)
})

test('Group Lesson Test 12, 13, 14, 15: Verify attendance, no credit transfer before completion, atomic transfer after completion, and idempotency', () => {
  const eng = new GroupLearningEngine()
  eng.createUser('t1', 3)
  eng.createUser('s1', 3)
  eng.createUser('s2', 3)
  eng.createUser('s3', 3)
  eng.createGroupLesson({ id: 'g1', teacherId: 't1', title: 'TypeScript Pro', min: 2, max: 5, creditCost: 1, scheduledAt: Date.now() + 72 * 3600_000 })

  eng.registerStudent('g1', 's1', Date.now())
  eng.registerStudent('g1', 's2', Date.now())
  eng.registerStudent('g1', 's3', Date.now())
  eng.confirmLesson('g1', 't1')
  eng.startLesson('g1')

  // Test 14: No credit transfer before completion (even during confirmed & in_progress!)
  assert.equal(eng.balances.get('t1'), 3)
  assert.equal(eng.balances.get('s1'), 3)
  assert.equal(eng.balances.get('s2'), 3)
  assert.equal(eng.balances.get('s3'), 3)

  // Test 12: Mark attendance — s1 & s2 attended, s3 absent
  eng.markAttendance('g1', 't1', 's1', true)
  eng.markAttendance('g1', 't1', 's2', true)
  eng.markAttendance('g1', 't1', 's3', false)

  // Test 13: Complete lesson -> s1 (-1), s2 (-1), s3 (0, absent!), teacher (+2)
  const earned = eng.completeLesson('g1', 't1')
  assert.equal(earned, 2)
  assert.equal(eng.balances.get('s1'), 2)
  assert.equal(eng.balances.get('s2'), 2)
  assert.equal(eng.balances.get('s3'), 3, 'Absent student must not be charged')
  assert.equal(eng.balances.get('t1'), 5, 'Teacher earns exact sum of attended students')

  // Test 15: Idempotent — second completion attempt cannot duplicate transfers!
  assert.throws(() => eng.completeLesson('g1', 't1'), /ONLY_IN_PROGRESS|ALREADY_SETTLED/)
  assert.equal(eng.balances.get('t1'), 5)
  assert.equal(eng.balances.get('s1'), 2)
})

/* =====================================================================
   PART B — Smart Email Notification Tests with Mocked Delivery (11 Cases)
   ===================================================================== */

type PrefRecord = {
  email_notifications_enabled: boolean
  lesson_confirmation_notifications: boolean
  lesson_reminder_notifications: boolean
  lesson_cancellation_notifications: boolean
  group_confirmation_notifications: boolean
  group_reminder_notifications: boolean
  credit_notifications: boolean
}

class EmailQueueSimulator {
  prefs = new Map<string, PrefRecord>()
  emails = new Map<string, { email: string; lang: 'az' | 'en' | 'ru' | 'tr' }>()
  queue: Array<QueueRow & { idempotency_key: string; status: 'pending' | 'sent' | 'failed'; scheduled_at: number }> = []

  enqueue(userId: string, eventType: string, payload: Record<string, unknown>, idempotencyKey: string) {
    const p = this.prefs.get(userId)
    if (p && !p.email_notifications_enabled) return false
    if (p) {
      if (eventType === 'lesson_accepted' && !p.lesson_confirmation_notifications) return false
      if (eventType.startsWith('lesson_reminder') && !p.lesson_reminder_notifications) return false
      if (eventType.endsWith('_cancelled') && !p.lesson_cancellation_notifications) return false
      if (eventType === 'group_confirmed' && !p.group_confirmation_notifications) return false
      if (eventType.startsWith('group_reminder') && !p.group_reminder_notifications) return false
      if (eventType === 'credit_transaction' && !p.credit_notifications) return false
    }
    if (this.queue.some(q => q.idempotency_key === idempotencyKey)) return false
    const u = this.emails.get(userId)!
    this.queue.push({
      id: this.queue.length + 1,
      user_id: userId,
      event_type: eventType,
      recipient_email: u.email,
      lang: u.lang,
      payload,
      attempts: 0,
      idempotency_key: idempotencyKey,
      status: 'pending',
      scheduled_at: Date.now(),
    })
    return true
  }
}

const MOCK_CFG: ProviderConfig = {
  provider: 'resend',
  apiKey: 're_test_mock_key_never_real',
  fromEmail: 'notifications@ofcourse.az',
  fromName: 'Of Course',
}

test('Email Test 1, 2, 7, 8: Master switch, individual preferences, disabled notifications, and duplicate prevention', () => {
  const sim = new EmailQueueSimulator()
  sim.emails.set('u1', { email: 'student@outlook.com', lang: 'az' })
  sim.prefs.set('u1', {
    email_notifications_enabled: false,
    lesson_confirmation_notifications: true,
    lesson_reminder_notifications: true,
    lesson_cancellation_notifications: true,
    group_confirmation_notifications: true,
    group_reminder_notifications: true,
    credit_notifications: true,
  })

  // Master switch OFF -> nothing enqueued
  assert.equal(sim.enqueue('u1', 'group_confirmed', { title: 'Python' }, 'group_confirmed:u1:g1'), false)
  assert.equal(sim.queue.length, 0)

  // Turn master ON, disable credit_notifications individually
  sim.prefs.get('u1')!.email_notifications_enabled = true
  sim.prefs.get('u1')!.credit_notifications = false
  assert.equal(sim.enqueue('u1', 'credit_transaction', { amount: 3, balance: 3 }, 'credit:1'), false)

  // Enabled group_confirmed goes through once, duplicate idempotency_key is blocked
  assert.equal(sim.enqueue('u1', 'group_confirmed', { title: 'Python' }, 'group_confirmed:u1:g1'), true)
  assert.equal(sim.enqueue('u1', 'group_confirmed', { title: 'Python' }, 'group_confirmed:u1:g1'), false)
  assert.equal(sim.queue.length, 1)
})

test('Email Test 3, 4, 5: Correct recipient (Gmail/Outlook/any), 4 languages (AZ/EN/RU/TR), branding (#8321D4/#EFC9F8), and mocked provider delivery', async () => {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = []
  const mockFetch: FetchLike = async (input, init) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body ?? '{}')) })
    return new Response(JSON.stringify({ id: 'mock_msg_123' }), { status: 200 })
  }

  const langs = [
    { lang: 'az', expectedSubj: 'Qrup dərsiniz təsdiqləndi!', expectedFooter: 'Tənzimləmələr → Bildirişlər', to: 'ayla@gmail.com' },
    { lang: 'en', expectedSubj: 'Your group lesson is confirmed!', expectedFooter: 'Settings → Notifications', to: 'john@outlook.com' },
    { lang: 'ru', expectedSubj: 'Ваше групповое занятие подтверждено!', expectedFooter: 'Настройки → Уведомления', to: 'ivan@mail.ru' },
    { lang: 'tr', expectedSubj: 'Grup dersiniz onaylandı!', expectedFooter: 'Ayarlar → Bildirimler', to: 'deniz@yandex.com.tr' },
  ] as const

  for (const item of langs) {
    const row: QueueRow = {
      id: 1,
      user_id: 'u1',
      event_type: 'group_confirmed',
      recipient_email: item.to,
      lang: item.lang,
      payload: { title: 'Python Başlanğıc', scheduled_at: '2026-12-28T15:00:00Z', url: '/groups/123' },
    }
    const built = buildEmail(row)
    assert.equal(built.subject, item.expectedSubj)
    assert.ok(built.html.includes(BRAND), 'Must use primary brand color #8321D4')
    assert.ok(built.html.includes(ACCENT), 'Must use accent brand color #EFC9F8')
    assert.ok(built.html.includes(BG_WHITE), 'Must use white background #FFFFFF')
    assert.ok(built.html.includes(item.expectedFooter), `Must localize footer for ${item.lang}`)
    assert.ok(built.html.includes('/profile#notifications'), 'Must include preferences link')

    const res = await sendGroupConfirmationEmail(row, MOCK_CFG, mockFetch)
    assert.equal(res.provider, 'resend')
  }

  assert.equal(calls.length, 4)
  assert.deepEqual(calls[0].body.to, ['ayla@gmail.com'])
  assert.deepEqual(calls[1].body.to, ['john@outlook.com'])

  // Also verify Brevo & SendGrid provider abstractions work via mockFetch without rewriting logic
  const brevoRes = await sendEmail(
    { to: 'any@customdomain.az', subject: 'Test', html: '<p>Hi</p>' },
    { ...MOCK_CFG, provider: 'brevo' },
    async () => new Response(JSON.stringify({ messageId: 'br_1' }), { status: 201 })
  )
  assert.equal(brevoRes.provider, 'brevo')

  const sgRes = await sendLessonConfirmationEmail(
    { id: 2, user_id: 'u2', event_type: 'lesson_accepted', recipient_email: 'user@proton.me', lang: 'en', payload: {} },
    { ...MOCK_CFG, provider: 'sendgrid' },
    async () => new Response(null, { status: 202 })
  )
  assert.equal(sgRes.provider, 'sendgrid')
})

test('Email Test 6: Failed delivery retry and backoff progression', async () => {
  const failingFetch: FetchLike = async () => new Response('Rate limit exceeded', { status: 429 })

  await assert.rejects(
    () =>
      dispatchQueueRowEmail(
        { id: 9, user_id: 'u1', event_type: 'lesson_accepted', recipient_email: 'a@b.com', lang: 'az', payload: {} },
        MOCK_CFG,
        failingFetch
      ),
    /resend_429/
  )

  assert.equal(computeRetryBackoffMinutes(1), 2)
  assert.equal(computeRetryBackoffMinutes(2), 2)
  assert.equal(computeRetryBackoffMinutes(3), 5)
  assert.equal(computeRetryBackoffMinutes(4), 15)
})

test('Email Test 9, 10, 11: Scheduled reminders (24h/1h), cancellation emails with reason, and credit confirmation emails', async () => {
  const sentPayloads: Array<Record<string, unknown>> = []
  const mockFetch: FetchLike = async (_url, init) => {
    sentPayloads.push(JSON.parse(String(init?.body ?? '{}')))
    return new Response(JSON.stringify({ id: 'ok' }), { status: 200 })
  }

  // Test 9: 24h & 1h reminders
  await sendLessonReminderEmail(
    {
      id: 10,
      user_id: 'u1',
      event_type: 'group_reminder_24h',
      recipient_email: 'student@example.com',
      lang: 'az',
      payload: { title: ' UI/UX Qrupu ', scheduled_at: '2026-12-27T16:00:00Z', url: '/groups/g9' },
    },
    MOCK_CFG,
    mockFetch
  )
  await sendLessonReminderEmail(
    {
      id: 11,
      user_id: 'u1',
      event_type: 'lesson_reminder_1h',
      recipient_email: 'student@example.com',
      lang: 'en',
      payload: { scheduled_at: '2026-12-26T12:00:00Z', url: '/lessons/5/room' },
    },
    MOCK_CFG,
    mockFetch
  )
  assert.equal(sentPayloads[0].subject, 'Dərsinizə 24 saat qaldı.')
  assert.equal(sentPayloads[1].subject, 'Your lesson starts in 1 hour.')

  // Test 10: Cancellation email includes lesson title, cancellation reason, credit notice, and alternative lessons link
  await sendLessonCancellationEmail(
    {
      id: 12,
      user_id: 'u1',
      event_type: 'group_cancelled',
      recipient_email: 'student@example.com',
      lang: 'az',
      payload: {
        title: 'Data Analitika',
        cancel_reason: 'Minimum iştirakçı toplanmadı',
        url: '/groups',
      },
    },
    MOCK_CFG,
    mockFetch
  )
  const cancelHtml = String(sentPayloads[2].html)
  assert.ok(cancelHtml.includes('Data Analitika'))
  assert.ok(cancelHtml.includes('Minimum iştirakçı toplanmadı'))
  assert.ok(cancelHtml.includes('Kredit balansınız dəyişməyib'))

  // Test 11: Credit confirmation email includes transaction amount and updated balance
  await sendCreditNotificationEmail(
    {
      id: 13,
      user_id: 'u1',
      event_type: 'credit_transaction',
      recipient_email: 'teacher@example.com',
      lang: 'az',
      payload: { amount: 3, balance: 8, note: 'Qrup dərsi: Data Analitika (3 iştirakçı)', url: '/wallet' },
    },
    MOCK_CFG,
    mockFetch
  )
  const creditHtml = String(sentPayloads[3].html)
  assert.equal(sentPayloads[3].subject, 'Kredit balansınız yeniləndi.')
  assert.ok(creditHtml.includes('+3'))
  assert.ok(creditHtml.includes('<b>8</b>'))
})
