import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  blockChatUser,
  chatErrorText,
  reportChatMessage,
  type ChatReportReason,
} from '../lib/chatService'
import { emitDataChanged } from '../lib/dataEvents'

const REASONS: ChatReportReason[] = [
  'spam',
  'harassment',
  'abusive_language',
  'suspicious_behavior',
  'other',
]

type Props = {
  reportedUserId: string
  reportedUserName: string
  messageId?: number | null
  requestId?: string | null
  onClose: () => void
  onSubmitted?: (alsoBlocked: boolean) => void
}

export default function ChatReportModal({
  reportedUserId,
  reportedUserName,
  messageId = null,
  requestId = null,
  onClose,
  onSubmitted,
}: Props) {
  const { t } = useTranslation()
  const [reason, setReason] = useState<ChatReportReason>('spam')
  const [description, setDescription] = useState('')
  const [alsoBlock, setAlsoBlock] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return

    setSubmitting(true)
    setError('')

    try {
      await reportChatMessage({
        reportedUserId,
        reason,
        description,
        messageId,
        requestId,
      })

      if (alsoBlock) {
        await blockChatUser(reportedUserId)
        emitDataChanged('chat')
      }

      setDone(true)
      onSubmitted?.(alsoBlock)
    } catch (err) {
      setError(chatErrorText(err, t))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="of-scroll-contain fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={() => !submitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-report-title"
        onClick={e => e.stopPropagation()}
        className="of-card relative my-auto w-full max-w-md p-6 shadow-[var(--shadow-modal)]"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label={t('common.close')}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-soft)] text-lg text-[var(--text-primary)]"
        >
          ×
        </button>

        <h2
          id="chat-report-title"
          className="pr-6 text-lg font-bold text-[var(--text-primary)]"
        >
          {t('chat.report.title', { name: reportedUserName })}
        </h2>

        <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
          {t('chat.report.subtitle')}
        </p>

        {done ? (
          <div className="mt-5 space-y-4">
            <div role="status" className="of-banner of-banner-success text-xs">
              {t('chat.report.success')}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="of-btn of-btn-primary h-10 px-5 text-xs"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label
                htmlFor="chat-report-reason"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
              >
                {t('chat.report.reasonLabel')}
              </label>
              <select
                id="chat-report-reason"
                value={reason}
                onChange={e => setReason(e.target.value as ChatReportReason)}
                className="of-input h-10 w-full px-3 text-xs"
              >
                {REASONS.map(r => (
                  <option key={r} value={r}>
                    {t(`chat.report.reason_${r}`)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="chat-report-desc"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]"
              >
                {t('chat.report.descLabel')}
              </label>
              <textarea
                id="chat-report-desc"
                rows={3}
                maxLength={500}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder={t('chat.report.descPlaceholder')}
                className="of-input w-full resize-none px-3.5 py-2.5 text-xs"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-[var(--bg-soft)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={e => setAlsoBlock(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              <span>{t('chat.report.alsoBlock', { name: reportedUserName })}</span>
            </label>

            {error && (
              <div role="alert" className="of-banner of-banner-danger text-xs">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="of-btn of-btn-outline-primary h-10 px-4 text-xs"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="of-btn of-btn-outline-danger h-10 px-5 text-xs"
              >
                {submitting
                  ? t('chat.report.submitting')
                  : t('chat.report.submitBtn')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
