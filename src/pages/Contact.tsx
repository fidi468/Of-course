/**
 * Contact — Əlaqə forması (Faza 12).
 * Backend: bilo_questions cədvəli (qonaq INSERT policy-si mövcud —
 * 41_bilo_questions.sql) — dəstək komandası Admin paneldə cavablandırır.
 *
 * Təhlükəsizlik:
 *   - Dəstək e-poçtu VITE_SUPPORT_EMAIL env-dən gəlir — UYDURMA ünvan YOXDU:
 *     env təyin edilməyibsə '—' placeholder göstərilir (infoNote izahı ilə)
 *   - Klient tərəfli gündəlik limit (3 mesaj/e-poçt) + DB tərəfli validation
 */

import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'
import Seo from '../components/Seo'

const DAILY_LIMIT = 3
const LIMIT_KEY = 'ofcourse-contact-log'

/** Gündəlik göndərmə sayğacı — localStorage (essential consent olmadan da
 *  işləməsi üçün sessionStorage fallback-i yoxdur; qeyd yalnız saydır) */
function sendsToday(): number {
  try {
    const today = new Date().toISOString().slice(0, 10)
    const log = JSON.parse(localStorage.getItem(LIMIT_KEY) ?? '{}') as {
      date?: string
      count?: number
    }
    if (log.date !== today) return 0
    return log.count ?? 0
  } catch {
    return 0
  }
}

function recordSend() {
  try {
    const today = new Date().toISOString().slice(0, 10)
    const count = sendsToday() + 1
    localStorage.setItem(
      LIMIT_KEY,
      JSON.stringify({ date: today, count })
    )
  } catch {
    // ignore
  }
}

export default function Contact() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL ?? ''

  function validate(): boolean {
    if (name.trim().length < 2) {
      setError(t('contact.errorName'))
      return false
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError(t('contact.errorEmail'))
      return false
    }
    if (message.trim().length < 10) {
      setError(t('contact.errorLength'))
      return false
    }
    if (message.trim().length > 500) {
      setError(t('contact.errorMessage'))
      return false
    }
    return true
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (sendsToday() >= DAILY_LIMIT) {
      setError(t('contact.tooMany'))
      return
    }

    if (!validate()) return

    setSending(true)

    try {
      // Mesaj admin panelinə düşür — ad + e-poçt mesajın başlığında
      const contactHeader = `[Əlaqə] ${name.trim()} <${email.trim()}>:`
      const question = `${contactHeader} ${message.trim()}`.slice(0, 500)

      const { error: insertError } = await supabase
        .from('bilo_questions')
        .insert({
          question,
          lang: i18n.resolvedLanguage ?? 'az',
          ...(user ? { user_id: user.id } : {}),
        })

      if (insertError) {
        console.error('Contact form error:', insertError.message)
        setError(t('contact.errorSend'))
        return
      }

      recordSend()
      setSuccess(true)
      setName('')
      setEmail('')
      setMessage('')
    } catch (err) {
      console.error('Contact form exception:', err)
      setError(t('contact.errorSend'))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mx-auto max-w-[720px] px-4 py-10">
      <Seo titleKey="seo.contactTitle" descKey="seo.contactDesc" path="/contact" />

      <h1 className="text-3xl font-extrabold text-[var(--text-primary)] sm:text-4xl">
        {t('contact.title')}
      </h1>
      <p className="mt-3 text-lg text-[var(--text-secondary)]">
        {t('contact.subtitle')}
      </p>

      {supportEmail && (
        <p className="mt-4 rounded-xl border-2 border-[var(--border)] bg-[var(--bg-soft)] px-4 py-3 text-sm text-[var(--text-secondary)]">
          {t('contact.infoNote', { email: supportEmail })}
        </p>
      )}

      {success ? (
        <div className="mt-8 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] px-6 py-8 text-center">
          <p className="text-3xl" aria-hidden="true">✅</p>
          <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
            {t('contact.success')}
          </p>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            {t('contact.successNote')}
          </p>
          <button
            type="button"
            onClick={() => setSuccess(false)}
            className="of-btn of-btn-outline-primary mt-6 px-6 py-2.5 text-sm"
          >
            {t('contact.formTitle')}
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="mt-8 space-y-5 rounded-2xl border-2 border-[var(--border)] bg-[var(--bg-card)] p-6"
          noValidate
        >
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            {t('contact.formTitle')}
          </h2>

          <div>
            <label htmlFor="contact-name" className="block text-sm mb-2 text-[var(--text-primary)]">
              {t('contact.name')}
            </label>
            <input
              id="contact-name"
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              autoComplete="name"
              maxLength={80}
              className="of-input w-full h-[52px] px-5 text-base"
            />
          </div>

          <div>
            <label htmlFor="contact-email" className="block text-sm mb-2 text-[var(--text-primary)]">
              {t('contact.email')}
            </label>
            <input
              id="contact-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              className="of-input w-full h-[52px] px-5 text-base"
            />
          </div>

          <div>
            <label htmlFor="contact-message" className="block text-sm mb-2 text-[var(--text-primary)]">
              {t('contact.message')}
            </label>
            <textarea
              id="contact-message"
              value={message}
              onChange={e => setMessage(e.target.value)}
              rows={5}
              maxLength={500}
              placeholder={t('contact.messagePlaceholder')}
              className="of-input w-full resize-none px-4 py-3 text-sm"
            />
            <p className="mt-1 text-right text-[10px] text-[var(--text-secondary)]">
              {message.length}/500
            </p>
          </div>

          {error && (
            <p role="alert" className="text-xs text-[var(--danger-text)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={sending}
            className="of-btn of-btn-primary w-full h-[54px] text-sm"
          >
            {sending ? t('contact.sending') : t('contact.send')}
          </button>
        </form>
      )}
    </div>
  )
}
