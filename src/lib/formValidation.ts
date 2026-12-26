/**
 * formValidation — brauzerin daxili (native) forma yoxlaması mesajlarını
 * saytın seçilmiş dilinə çevirir.
 *
 * Problem: `required`, `minLength`, `type="email"` kimi xüsusiyyətlər
 * brauzerin ÖZ dilində mesaj göstərir ("Please fill out this field").
 * Sayt Azərbaycan dilində olsa da, ingilis brauzerdə xəta ingiliscə
 * çıxırdı. Bu qlobal qat `invalid` hadisəsini tutub mesajı i18next ilə
 * cari dilə uyğunlaşdırır.
 *
 * İş prinsipi:
 * - `invalid` hadisəsi bubble OLmur → capture mərhələsində document-ə
 *   qoşulur (bütün formalar, dinamik elementlər daxil)
 * - valueMissing / tooShort / typeMismatch → lokalizə mesaj
 * - `input`/`change` hadisəsində köhnə customValidity təmizlənir ki,
 *   istifadəçi sahəni düzəltdikdə yoxlama yenidən işə düşsün
 */

import type { TFunction } from 'i18next'

import i18n from '../i18n'

type ValidityTarget = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

function localizedMessage(el: ValidityTarget): string {
  const v = el.validity

  if (v.valueMissing) {
    // Checkbox/radio üçün fərqli, daha dəqiq mesaj
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
      return i18n.t('errors.fieldRequiredCheckbox')
    }
    return i18n.t('errors.fieldRequired')
  }

  if (v.tooShort) {
    const min =
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
        ? el.minLength
        : 0
    if (min > 0) return i18n.t('errors.tooShort', { min })
  }

  if (v.typeMismatch) {
    if (el instanceof HTMLInputElement && el.type === 'url') {
      return i18n.t('errors.invalidUrl')
    }
    return i18n.t('errors.invalidEmail')
  }

  // Qalan hallar (rangeOverflow və s.) — brauzer mesajı qalsın
  return ''
}

function onInvalid(event: Event): void {
  const el = event.target as ValidityTarget | null
  if (!el || !('validity' in el) || !('setCustomValidity' in el)) return

  // Başqa kod tərəfindən qoyulmuş customValidity-yə toxunmur
  if (el.dataset.customValidity === '1') return

  const message = localizedMessage(el)
  el.setCustomValidity(message)
}

function clearCustomValidity(event: Event): void {
  const el = event.target as ValidityTarget | null
  if (!el || !('setCustomValidity' in el)) return
  if (el.dataset.customValidity === '1') return

  el.setCustomValidity('')
}

/** qlobal dinləyiciləri qoşur; cleanup funksiyası qaytarır */
export function installLocalizedFormValidation(): () => void {
  document.addEventListener('invalid', onInvalid, true)
  document.addEventListener('input', clearCustomValidity, true)
  document.addEventListener('change', clearCustomValidity, true)

  return () => {
    document.removeEventListener('invalid', onInvalid, true)
    document.removeEventListener('input', clearCustomValidity, true)
    document.removeEventListener('change', clearCustomValidity, true)
  }
}

/**
 * dbErrorText — Supabase/Postgres-in xam ingiliscə xətalarını istifadəçiyə
 * başa düşülən mesaja çevirir. `t` — useTranslation-dən gələn tərcümə
 * funksiyası; xəta tanınmırsa generic mesaj qaytarır.
 */
export function dbErrorText(
  error: unknown,
  t: TFunction<'translation', undefined>,
  fallbackKey = 'errors.generic'
): string {
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : ''
  const message = raw.toLowerCase()

  if (!message) return t(fallbackKey)

  if (
    message.includes('duplicate key') ||
    message.includes('unique constraint') ||
    message.includes('already exists')
  ) {
    return t('errors.duplicate')
  }

  if (
    message.includes('row-level security') ||
    message.includes('permission denied') ||
    message.includes('violates row-level') ||
    message.includes('forbidden') ||
    message.includes('e-poçt təsdiqlənməyib')
  ) {
    return t('errors.permission')
  }

  /* Migrasiya 51 & 57/60 — toqquşma və balans xəta kodları */
  if (message.includes('booking_conflict') || message.includes('schedule_conflict')) {
    return t('errors.bookingConflict')
  }
  if (message.includes('escrow_insufficient')) {
    return t('errors.escrowInsufficient')
  }
  if (message.includes('trial_teacher_limit')) {
    return t('errors.trialTeacherLimit')
  }
  if (message.includes('trial_limit')) {
    return t('errors.trialLimit')
  }
  if (message.includes('trial_duration')) {
    return t('errors.trialDuration')
  }
  if (message.includes('cancel_after_start')) {
    return t('errors.cancelAfterStart')
  }
  if (
    message.includes('insufficient_credits') ||
    message.includes('kifayət qədər kredit') ||
    message.includes('krediti çatmır')
  ) {
    return t('errors.insufficientCredits')
  }

  /* Migrasiya 57 — qrup dərsləri xəta kodları */
  if (message.includes('own_lesson')) {
    return t('errors.groupOwnLesson')
  }
  if (message.includes('not_open')) {
    return t('errors.groupNotOpen')
  }
  if (message.includes('deadline_passed')) {
    return t('errors.groupDeadline')
  }
  if (message.includes('already_registered')) {
    return t('errors.groupAlreadyRegistered')
  }
  if (message.includes('group_full')) {
    return t('errors.groupFull')
  }
  if (message.includes('min_not_reached')) {
    return t('errors.groupMinNotReached')
  }
  if (message.includes('completed_or_cancelled') || message.includes('reschedule_not_allowed')) {
    return t('errors.groupClosed')
  }
  if (message.includes('no_proposal')) {
    return t('errors.groupNoProposal')
  }
  if (message.includes('not_registered') || message.includes('qeydiyyat_tapilmadi')) {
    return t('errors.groupNotRegistered')
  }
  if (message.includes('attendance_only_in_progress') || message.includes('only_in_progress')) {
    return t('errors.groupOnlyInProgress')
  }
  if (message.includes('already_settled')) {
    return t('errors.groupSettled')
  }
  if (message.includes('room_not_open')) {
    return t('errors.roomNotOpen')
  }
  if (message.includes('room_access_denied')) {
    return t('errors.roomDenied')
  }

  if (message.includes('network') || message.includes('fetch')) {
    return t('errors.network')
  }

  return t(fallbackKey)
}
