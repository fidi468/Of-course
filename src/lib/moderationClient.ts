/**
 * Moderasiya klient helper-ləri (migrasiya 42_content_moderation.sql).
 *
 * ARXITEKTURA:
 *  - Qərar TAM server tərəfindədir: user_feedback və reviews cədvəllərindəki
 *    BEFORE trigger-lər hər yazıda public.moderate_text() mühərrikini işlədir.
 *    Klient təsdiqləri heç vaxt moderation_status yazmır (sütun-grant bloklayır).
 *  - precheckModeration() yalnız UX üçün önbaxışdır: rədd ediləcək mətn
 *    bazaya yazılmadan istifadəçiyə lokalizə mesaj göstərilir.
 *  - FAIL-SAFE: önbaxış RPC-si xəta/timeout versə null qaytarır → göndərmə
 *    davam edir, çünki server trigger yenə mütləq qərar verir.
 *  - Avatar şəkilləri yalnız submit_avatar_for_moderation() RPC-si ilə
 *    PRIVATE staging-ə düşür; guard trigger birbaşa yazmanı bloklayır.
 */

import { supabase } from './supabaseClient'
import type { TFunction } from 'i18next'

export type ModerationStatus = 'approved' | 'rejected' | 'pending_review'

export type ModerationVerdict = {
  status: ModerationStatus
  reason: string | null
  lang: string | null
  categories: string | null
}

type Localizer = TFunction<'translation', undefined>

/**
 * moderation_reason formasını açır:
 *   'profanity:az_tr:sik' | 'spam:url,contact' | 'caps' | 'admin:...' | 'backfill:existing'
 */
export function parseModerationReason(
  reason: string | null | undefined
): { kind: 'term' | 'spam' | 'caps' | 'admin' | 'backfill' | 'none'; category: string } {
  const r = (reason ?? '').trim()
  if (!r) return { kind: 'none', category: '' }
  if (r.startsWith('admin:')) return { kind: 'admin', category: '' }
  if (r.startsWith('backfill:')) return { kind: 'backfill', category: '' }
  if (r === 'caps') return { kind: 'caps', category: 'caps' }
  if (r.startsWith('spam:')) return { kind: 'spam', category: 'spam' }
  return { kind: 'term', category: r.split(':')[0] ?? '' }
}

const TERM_CATEGORIES = ['profanity', 'insult', 'hate', 'threat', 'sexual']

/** Səbəb kateqoriyasının lokalizə adı (banner mesajına qoyulur). */
export function moderationCategoryText(reason: string | null | undefined, t: Localizer): string {
  const { kind, category } = parseModerationReason(reason)
  if (kind === 'spam') return t('moderation.categories.spam')
  if (kind === 'caps') return t('moderation.categories.caps')
  if (kind === 'admin') return t('moderation.categories.admin')
  if (category && TERM_CATEGORIES.includes(category)) {
    return t(`moderation.categories.${category}`)
  }
  return t('moderation.categories.inappropriate')
}

/** Rədd mesajı (lokalizə olunmuş kateqoriya adı ilə). */
export function moderationRejectedMessage(reason: string | null | undefined, t: Localizer): string {
  return t('moderation.rejectedText', { category: moderationCategoryText(reason, t) })
}

/** Pending (yoxlama gözləyən) məzmun mesajı. */
export function moderationPendingMessage(t: Localizer): string {
  return t('moderation.pendingText')
}

/**
 * Avatar RPC / guard trigger xəta mesajlarını başa düşülən lokalizə mətnə çevirir.
 * Bilinməyən xətalar olduğu kimi göstərilir (məs. şəbəkə xətası).
 */
export function avatarModerationErrorText(message: string, t: Localizer): string {
  const m = message || ''
  if (m.includes('avatar_too_large')) return t('profile.avatar.tooLarge')
  if (m.includes('avatar_invalid_format') || m.includes('avatar_invalid_content')) {
    return t('profile.avatar.invalidFile')
  }
  if (m.includes('avatar_url yalnız moderasiya')) return t('profile.avatar.moderationRequired')
  return m
}

/**
 * Önbaxış: mətni server mühərriki ilə yoxlayır (moderate_text RPC).
 * Xəta/timeout halında null qaytarır — fail-safe (server trigger qərarı verir).
 */
export async function precheckModeration(text: string): Promise<ModerationVerdict | null> {
  const trimmed = text.trim()
  if (!trimmed) return null
  try {
    const { data, error } = await supabase.rpc('moderate_text', { p_text: trimmed })
    if (error || !data) return null
    const v = (Array.isArray(data) ? data[0] : data) as Partial<ModerationVerdict> | undefined
    if (!v || !v.status) return null
    return {
      status: v.status,
      reason: v.reason ?? null,
      lang: v.lang ?? null,
      categories: v.categories ?? null,
    }
  } catch {
    return null
  }
}

/**
 * --------------------------------------------------------------------------
 * AD MODERASİYASI (migrasiya 45_name_moderation.sql)
 * --------------------------------------------------------------------------
 * Qərar server tərəfindədir (guard trigger), klient yalnız önbaxış edir:
 * rədd ediləcək ad formu göndərilmədən istifadəçiyə aydın mesaj göstərilir.
 */

export type NameVerdict = {
  status: 'approved' | 'rejected'
  reason: string | null
  category: string | null
}

/** Adın qəbul kateqoriyasının lokalizə adı (mesaja qoyulur). */
export function nameCategoryText(verdict: NameVerdict, t: Localizer): string {
  const reason = (verdict.reason ?? '').trim()
  const category = (verdict.category ?? '').trim()
  // format:too_long, format:chars ... → format kateqoriyası
  if (reason.startsWith('format:') || category === 'format') {
    return t('moderation.categories.format')
  }
  // moderation:profanity:az_tr:sik → mövcud kateqoriya mətni
  return moderationCategoryText(reason.replace(/^moderation:/, ''), t)
}

/** Rədd edilən ad üçün lokalizə mesaj. */
export function nameRejectedMessage(verdict: NameVerdict, t: Localizer): string {
  return t('moderation.nameRejected', { category: nameCategoryText(verdict, t) })
}

/** Server guard xətasını (ofcourse_name_rejected:reason) mesaja çevirir. */
export function nameModerationErrorText(message: string, t: Localizer): string {
  const m = message || ''
  if (m.includes('ofcourse_name_rejected')) {
    return nameRejectedMessage(
      {
        status: 'rejected',
        reason: m.includes('ofcourse_name_rejected:')
          ? m.slice(m.indexOf('ofcourse_name_rejected:') + 'ofcourse_name_rejected:'.length)
          : 'format:invalid',
        category: null,
      },
      t
    )
  }
  return m
}

/**
 * Ad önbaxışı (precheck_display_name RPC — anon kontekstində də işləyir,
 * yəni qeydiyyatdan əvvəl çağırıla bilər).
 * RPC həmçinin rədd edilən cəhdi security_events-ə QALICI yazır
 * (trigger-dəki audit eyni transaksiyada roll-back olunur).
 * FAIL-SAFE: RPC xəta versə null qaytarır — server trigger yenə qərar verir.
 */
export async function precheckDisplayName(
  name: string
): Promise<NameVerdict | null> {
  const trimmed = name.trim()
  if (!trimmed) return null
  try {
    const { data, error } = await supabase.rpc('precheck_display_name', {
      p_name: trimmed,
    })
    if (error || !data) return null
    const v = (Array.isArray(data) ? data[0] : data) as Partial<NameVerdict> | undefined
    if (!v || !v.status) return null
    return {
      status: v.status,
      reason: v.reason ?? null,
      category: v.category ?? null,
    }
  } catch {
    return null
  }
}
