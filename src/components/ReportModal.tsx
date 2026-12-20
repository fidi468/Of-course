/**
 * ReportModal — başqa istifadəçini şikayət etmə forması.
 * submit_report RPC (migration 06) istifadə olunur:
 *   - rate limit: 5 şikayət/saat (server tərəfdə)
 *   - özünü şikayət etmək RPC-də qadağan
 *   - dayandırılmış istifadəçi şikayət edə bilməz
 */

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'

const CATEGORIES = [
  'spam',
  'fake_account',
  'harassment',
  'inappropriate_content',
  'scam',
  'off_platform_payment',
  'other',
] as const

export default function ReportModal({
  reportedId,
  reportedName,
  onClose,
}: {
  reportedId: string
  reportedName: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [category, setCategory] = useState<string>('spam')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSubmitting(true)
    setError('')

    const { error: rpcErr } = await supabase.rpc('submit_report', {
      p_reported_id: reportedId,
      p_reason: category,
      p_description: description.trim() || null,
    })

    setSubmitting(false)

    if (rpcErr) {
      setError(rpcErr.message)
    } else {
      setSuccess(true)
      // Modalı 1.5 san sonra bağla (istifadəçi təsdiqi görsün)
      setTimeout(onClose, 1500)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-[#221840]">
        {success ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100 dark:bg-green-500/20">
              <span className="text-2xl">✓</span>
            </div>
            <p className="mt-3 text-sm font-semibold text-green-700 dark:text-green-300">
              {t('report.success')}
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#281078] dark:text-[#ece5fb]">
                  {t('report.title')}
                </h3>
                <p className="mt-1 text-xs text-[#8065a8] dark:text-[#a795cd]">
                  {t('report.reporting')}: <strong>{reportedName}</strong>
                </p>
              </div>
              <button
                onClick={onClose}
                aria-label={t('common.close')}
                className="rounded-lg px-2 py-1 text-xs text-[#8065a8] transition hover:bg-[#faf4fd] dark:text-[#a795cd] dark:hover:bg-[#2a2048]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#281078] dark:text-[#ece5fb]">
                  {t('report.category')}
                </label>
                <select
                  value={category}
                  onChange={e => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#edc4fa] bg-white px-3 py-2.5 text-sm text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
                >
                  {CATEGORIES.map(c => (
                    <option key={c} value={c}>
                      {t(`report.categories.${c}`)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#281078] dark:text-[#ece5fb]">
                  {t('report.description')}
                </label>
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder={t('report.descriptionPlaceholder')}
                  className="w-full rounded-xl border border-[#edc4fa] bg-white px-3 py-2.5 text-sm text-[#291078] outline-none focus:border-[#9225d8] dark:border-[#3d2f66] dark:bg-[#2a2048] dark:text-[#ece5fb]"
                />
                <p className="mt-1 text-[10px] text-[#a18bb8] dark:text-[#8d7cb4]">
                  {t('report.descriptionHint')}
                </p>
              </div>

              {error && (
                <p className="text-xs text-red-600 dark:text-red-300">{error}</p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#e8b9f7] px-4 py-2 text-xs font-semibold text-[#8065a8] transition hover:bg-[#faf4fd] dark:border-[#3d2f66] dark:text-[#a795cd] dark:hover:bg-[#2a2048]"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                >
                  {submitting ? t('common.saving') : t('report.submit')}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
