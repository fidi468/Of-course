/**
 * AccountDeletion — hesab silmə UI (Faza 14.7 / migration 49).
 * İki addımlı təsdiq (checkbox + düymə) → request_account_deletion RPC.
 * RPC: şəxsi məlumat silinir, profil anonymize olunur, auth.users
 * silinir (kaskad); mümkün olmadırsa profil anonymize qalır.
 * Uğur → signOut + ana səhifə.
 */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'

export default function AccountDeletion() {
  const { signOut } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false)
  const [understood, setUnderstood] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    setDeleting(true)
    setError('')

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'request_account_deletion'
      )

      if (rpcError) {
        console.error('Account deletion error:', rpcError.message)
        setError(t('profile.deleteAccountError'))
        setDeleting(false)
        return
      }

      // RPC true → auth.users silindi; false → profil anonymize qaldı.
      // Hər iki halda sessiya bitir — istifadəçi ana səhifəyə qayıdır.
      void (data as boolean | null)

      await signOut()
      navigate('/', { replace: true })
    } catch (err) {
      console.error('Account deletion exception:', err)
      setError(t('profile.deleteAccountError'))
      setDeleting(false)
    }
  }

  return (
    <>
      {/* TƏHLÜKƏ ZONASI — həmişə görünən xəbərdarlıq bloku */}
      <section className="rounded-2xl border-2 border-[var(--danger-text)]/30 bg-[var(--danger-bg)]/30 p-5">
        <h2 className="text-base font-bold text-[var(--danger-text)]">
          {t('profile.deleteAccountTitle')}
        </h2>
        <p className="mt-1.5 text-xs leading-5 text-[var(--text-secondary)]">
          {t('profile.deleteAccountDesc')}
        </p>
        <button
          type="button"
          onClick={() => {
            setOpen(true)
            setUnderstood(false)
            setError('')
          }}
          className="of-btn of-btn-outline-danger mt-3 px-4 py-2 text-xs"
        >
          {t('profile.deleteAccountTitle')}
        </button>
      </section>

      {/* TƏSDİQ MODALI */}
      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 px-4"
          onClick={() => !deleting && setOpen(false)}
          role="presentation"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[var(--bg-card)] p-6 shadow-[var(--shadow-modal)]"
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
          >
            <h3
              id="delete-dialog-title"
              className="text-lg font-bold text-[var(--danger-text)]"
            >
              {t('profile.deleteAccountTitle')}
            </h3>

            <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">
              {t('profile.deleteAccountDesc')}
            </p>

            <label className="mt-4 flex items-start gap-3 text-xs leading-5 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={understood}
                onChange={e => setUnderstood(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[var(--danger-text)]"
              />
              {t('profile.deleteAccountConfirm')} — 100%
            </label>

            {error && (
              <p role="alert" className="mt-3 text-xs text-[var(--danger-text)]">
                {error}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={deleting}
                className="of-btn of-btn-outline-primary flex-1 px-4 py-2.5 text-sm disabled:opacity-60"
              >
                {t('profile.deleteAccountKeep')}
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={!understood || deleting}
                className="flex-1 rounded-xl bg-[var(--danger-text)] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {deleting ? t('common.loading') : t('profile.deleteAccountConfirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
