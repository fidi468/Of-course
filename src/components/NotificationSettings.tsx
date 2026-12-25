/**
 * NotificationSettings — Profile → Tənzimləmələr → Bildirişlər (Part B).
 *
 * - Master switch: e-poçt bildirişləri AÇIQ / BAĞLI
 * - Hər hadisə növü ayrıca konfiqurasiya (notification_preferences)
 * - E-poçt dili seçimi (profiles.preferred_language → e-poçt şablonu)
 * - RLS: istifadəçi YALNIZ öz sətirini görə/dəyişə bilər; sətir
 *   yoxdursa ensure_notification_prefs RPC ilə yaranır (standartlarla)
 * - 4 dil (AZ / EN / RU / TR); tam responsiv; controlled React state
 */

import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'

type Prefs = {
  email_notifications_enabled: boolean
  lesson_request_notifications: boolean
  lesson_confirmation_notifications: boolean
  lesson_reminder_notifications: boolean
  lesson_cancellation_notifications: boolean
  lesson_rescheduling_notifications: boolean
  lesson_completion_notifications: boolean
  group_participant_notifications: boolean
  group_confirmation_notifications: boolean
  group_reminder_notifications: boolean
  group_rescheduling_notifications: boolean
  group_cancellation_notifications: boolean
  waitlist_notifications: boolean
  credit_notifications: boolean
  message_notifications: boolean
}

const DEFAULTS: Prefs = {
  email_notifications_enabled: true,
  lesson_request_notifications: true,
  lesson_confirmation_notifications: true,
  lesson_reminder_notifications: true,
  lesson_cancellation_notifications: true,
  lesson_rescheduling_notifications: true,
  lesson_completion_notifications: true,
  group_participant_notifications: true,
  group_confirmation_notifications: true,
  group_reminder_notifications: true,
  group_rescheduling_notifications: true,
  group_cancellation_notifications: true,
  waitlist_notifications: true,
  credit_notifications: true,
  message_notifications: true,
}

const SECTIONS: { titleKey: string; items: { key: keyof Prefs; labelKey: string; hintKey: string }[] }[] = [
  {
    titleKey: 'notifSettings.section_lessons',
    items: [
      { key: 'lesson_request_notifications', labelKey: 'notifSettings.pref_lesson_request', hintKey: 'notifSettings.pref_lesson_request_hint' },
      { key: 'lesson_confirmation_notifications', labelKey: 'notifSettings.pref_lesson_confirm', hintKey: 'notifSettings.pref_lesson_confirm_hint' },
      { key: 'lesson_reminder_notifications', labelKey: 'notifSettings.pref_lesson_reminder', hintKey: 'notifSettings.pref_lesson_reminder_hint' },
      { key: 'lesson_cancellation_notifications', labelKey: 'notifSettings.pref_lesson_cancel', hintKey: 'notifSettings.pref_lesson_cancel_hint' },
      { key: 'lesson_rescheduling_notifications', labelKey: 'notifSettings.pref_lesson_resched', hintKey: 'notifSettings.pref_lesson_resched_hint' },
      { key: 'lesson_completion_notifications', labelKey: 'notifSettings.pref_lesson_complete', hintKey: 'notifSettings.pref_lesson_complete_hint' },
    ],
  },
  {
    titleKey: 'notifSettings.section_groups',
    items: [
      { key: 'group_participant_notifications', labelKey: 'notifSettings.pref_group_participant', hintKey: 'notifSettings.pref_group_participant_hint' },
      { key: 'group_confirmation_notifications', labelKey: 'notifSettings.pref_group_confirm', hintKey: 'notifSettings.pref_group_confirm_hint' },
      { key: 'group_reminder_notifications', labelKey: 'notifSettings.pref_group_reminder', hintKey: 'notifSettings.pref_group_reminder_hint' },
      { key: 'group_rescheduling_notifications', labelKey: 'notifSettings.pref_group_resched', hintKey: 'notifSettings.pref_group_resched_hint' },
      { key: 'group_cancellation_notifications', labelKey: 'notifSettings.pref_group_cancel', hintKey: 'notifSettings.pref_group_cancel_hint' },
      { key: 'waitlist_notifications', labelKey: 'notifSettings.pref_waitlist', hintKey: 'notifSettings.pref_waitlist_hint' },
    ],
  },
  {
    titleKey: 'notifSettings.section_credits',
    items: [
      { key: 'credit_notifications', labelKey: 'notifSettings.pref_credit', hintKey: 'notifSettings.pref_credit_hint' },
      { key: 'message_notifications', labelKey: 'notifSettings.pref_message', hintKey: 'notifSettings.pref_message_hint' },
    ],
  },
]

export default function NotificationSettings() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()

  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS)
  const [lang, setLang] = useState(i18n.resolvedLanguage?.slice(0, 2) ?? 'az')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    await Promise.resolve()
    setLoading(true)
    try {
      const { error: ensureErr } = await supabase.rpc('ensure_notification_prefs', {
        p_user_id: user.id,
      })
      if (ensureErr) throw ensureErr

      const { data, error: err } = await supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', user.id)
        .single()
      if (err) throw err
      if (data) {
        const next: Prefs = { ...DEFAULTS }
        for (const k of Object.keys(DEFAULTS) as (keyof Prefs)[]) {
          if (typeof (data as Record<string, unknown>)[k] === 'boolean') {
            next[k] = Boolean((data as Record<string, unknown>)[k])
          }
        }
        setPrefs(next)
      }

      const { data: prof } = await supabase
        .from('profiles')
        .select('preferred_language')
        .eq('id', user.id)
        .single()
      if (prof?.preferred_language) setLang(prof.preferred_language)
    } catch {
      setError(t('notifSettings.load_error'))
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

  async function save(next: Prefs, nextLang?: string) {
    if (!user) return
    setSaving(true)
    setError(null)
    try {
      const { error: err } = await supabase
        .from('notification_preferences')
        .update(next)
        .eq('user_id', user.id)
      if (err) throw err

      const { error: err2 } = await supabase
        .from('profiles')
        .update({ preferred_language: nextLang ?? lang })
        .eq('id', user.id)
      if (err2) throw err2

      setSavedAt(new Date().toLocaleTimeString())
    } catch {
      setError(t('notifSettings.save_error'))
    } finally {
      setSaving(false)
    }
  }

  function toggle(key: keyof Prefs) {
    const next = { ...prefs, [key]: !prefs[key] }
    setPrefs(next)
    void save(next)
  }

  function toggleMaster() {
    const next = { ...prefs, email_notifications_enabled: !prefs.email_notifications_enabled }
    setPrefs(next)
    void save(next)
  }

  if (!user) return null

  const masterOn = prefs.email_notifications_enabled

  return (
    <section id="notifications" className="rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-5">
      <h2 className="text-sm font-bold text-[var(--text-primary)]">✉️ {t('notifSettings.title')}</h2>
      <p className="mt-1 text-xs text-[var(--text-secondary)]">{t('notifSettings.subtitle')}</p>

      {loading ? (
        <p className="mt-4 text-xs text-[var(--text-secondary)]">{t('common.loading')}</p>
      ) : (
        <>
          {/* Master switch */}
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border-2 border-[var(--primary)] bg-[var(--bg-soft)] px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {t('notifSettings.master')}:{' '}
                <span className={masterOn ? 'text-[var(--success-text)]' : 'text-[var(--danger-text)]'}>
                  {masterOn ? t('notifSettings.on') : t('notifSettings.off')}
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{t('notifSettings.master_hint')}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={masterOn}
              aria-label={t('notifSettings.master')}
              onClick={toggleMaster}
              disabled={saving}
              className={`relative h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-50 ${
                masterOn
                  ? 'border-[var(--primary)] bg-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--bg-card)]'
              }`}
            >
              <span
                className={`absolute top-0.5 h-4.5 w-4.5 rounded-full shadow transition-all ${
                  masterOn
                    ? 'left-[22px] bg-white'
                    : 'left-0.5 bg-[var(--text-secondary)]'
                }`}
              />
            </button>
          </div>

          {/* E-poçt dili */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-primary)]">{t('notifSettings.email_lang')}</span>
            <select
              value={lang}
              onChange={e => {
                const v = e.target.value
                setLang(v)
                void save(prefs, v)
              }}
              disabled={saving || !masterOn}
              aria-label={t('notifSettings.email_lang')}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-primary)] disabled:opacity-50"
            >
              <option value="az">Azərbaycanca</option>
              <option value="en">English</option>
              <option value="ru">Русский</option>
              <option value="tr">Türkçe</option>
            </select>
          </div>

          {/* Hər hadisə növü */}
          <div className={masterOn ? '' : 'pointer-events-none opacity-50'}>
            {SECTIONS.map(section => (
              <div key={section.titleKey} className="mt-5">
                <h3 className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                  {t(section.titleKey)}
                </h3>
                <ul className="mt-2 space-y-1">
                  {section.items.map(item => (
                    <li
                      key={item.key}
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 transition hover:bg-[var(--bg-soft)]"
                    >
                      <label className="min-w-0 flex-1 cursor-pointer pr-3" htmlFor={`nf-${item.key}`}>
                        <span className="block text-xs font-medium text-[var(--text-primary)]">
                          {t(item.labelKey)}
                        </span>
                        <span className="block text-[11px] text-[var(--text-secondary)]">
                          {t(item.hintKey)}
                        </span>
                      </label>
                      <input
                        id={`nf-${item.key}`}
                        type="checkbox"
                        checked={prefs[item.key]}
                        onChange={() => toggle(item.key)}
                        disabled={saving}
                        className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--primary)]"
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <p className="mt-4 text-[11px] text-[var(--text-secondary)]">
            {t('notifSettings.security_note')}
          </p>

          {savedAt && !saving && (
            <p className="mt-2 text-xs font-medium text-[var(--success-text)]" role="status">
              ✓ {t('notifSettings.saved')} ({savedAt})
            </p>
          )}
          {error && (
            <p className="mt-2 text-xs font-medium text-[var(--danger-text)]" role="alert">
              {error}
            </p>
          )}
          {saving && <p className="mt-2 text-xs text-[var(--text-secondary)]">…</p>}
        </>
      )}
    </section>
  )
}
