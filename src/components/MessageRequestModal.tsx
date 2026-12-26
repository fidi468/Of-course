import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  REQUEST_MAX_LENGTH,
  chatErrorText,
  hasDisallowedRequestLinks,
  sendMessageRequest,
} from '../lib/chatService'
import { emitDataChanged } from '../lib/dataEvents'

type Props = {
  recipientId: string
  recipientName: string
  onClose: () => void
  onSent: () => void
}

export default function MessageRequestModal({
  recipientId,
  recipientName,
  onClose,
  onSent,
}: Props) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const trimmed = text.trim()
  const containsLinks = trimmed.length > 0 && hasDisallowedRequestLinks(trimmed)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (sending || trimmed.length === 0) return

    if (containsLinks) {
      setError(t('chat.errors.linksNotAllowed'))
      return
    }

    setSending(true)
    setError('')

    try {
      await sendMessageRequest(recipientId, trimmed)
      emitDataChanged('chat')
      onSent()
    } catch (err) {
      setError(chatErrorText(err, t))
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      className="of-scroll-contain fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={() => !sending && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="msg-req-modal-title"
        onClick={e => e.stopPropagation()}
        className="of-card relative my-auto w-full max-w-md p-6 shadow-[var(--shadow-modal)]"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={sending}
          aria-label={t('common.close')}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-soft)] text-lg text-[var(--text-primary)] transition hover:brightness-95"
        >
          ×
        </button>

        <span className="of-chip of-chip-info text-xs">
          {t('chat.requestModal.badge')}
        </span>

        <h2
          id="msg-req-modal-title"
          className="mt-3 pr-6 text-lg font-bold text-[var(--text-primary)]"
        >
          {t('chat.requestModal.title', { name: recipientName })}
        </h2>

        <p className="mt-1.5 text-xs leading-5 text-[var(--text-secondary)]">
          {t('chat.requestModal.subtitle')}
        </p>

        <div className="mt-4 rounded-xl bg-[var(--bg-soft)] px-3.5 py-2.5 text-xs leading-5 text-[var(--text-primary)]">
          {t('chat.requestModal.rulesNotice')}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="initial-msg-input"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
            >
              {t('chat.requestModal.messageLabel')}
            </label>
            <textarea
              id="initial-msg-input"
              rows={4}
              maxLength={REQUEST_MAX_LENGTH}
              value={text}
              onChange={e => {
                setText(e.target.value)
                if (error) setError('')
              }}
              placeholder={t('chat.requestModal.placeholder')}
              className="of-input w-full resize-none px-3.5 py-2.5 text-xs leading-5"
              required
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span>{t('chat.requestModal.singleMessageOnly')}</span>
              <span>
                {text.length}/{REQUEST_MAX_LENGTH}
              </span>
            </div>
          </div>

          {containsLinks && (
            <div
              role="alert"
              className="of-banner of-banner-warning text-xs"
            >
              {t('chat.errors.linksNotAllowed')}
            </div>
          )}

          {error && (
            <div role="alert" className="of-banner of-banner-danger text-xs">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="of-btn of-btn-outline-primary h-10 px-4 text-xs"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={sending || trimmed.length === 0 || containsLinks}
              className="of-btn of-btn-primary h-10 px-5 text-xs"
            >
              {sending
                ? t('chat.requestModal.sending')
                : t('chat.requestModal.sendBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
