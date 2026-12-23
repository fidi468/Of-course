/**
 * ClassroomWarningModal — dərs otağına daxil olarkən göstərilən
 * məlumatlandırıcı bildiriş (Feature 5).
 *
 * - Mətn qanuni cəhətdən MÜTLƏQ məsuliyyətdən imtina ifadəsi YOXDUR:
 *   "məsuliyyət daşıyırlar" + "platformanın öhdəlikləri qüvvədə qalır".
 * - İstifadəçi tanışlığını təsdiqlir → versiya + təsdiq vaxtı
 *   classroom_acknowledgments cədvəlinə yazılır (migration 37).
 * - Mətn dəyişəndə CLASSROOM_NOTICE_VERSION artırılır → hər kəs üçün
 *   yenidən təsdiq tələb olunur.
 */

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabaseClient'
import { CLASSROOM_NOTICE_VERSION } from '../lib/legal'

type Props = {
  userId: string
  /** Təsdiqləndikdən sonra otaq göstərilməyə davam edir */
  onAcknowledged: () => void
  /** Bağlamağa icazə — çıxış düyməsi Sessions-a qayıdır */
  onLeave: () => void
}

export default function ClassroomWarningModal({ userId, onAcknowledged, onLeave }: Props) {
  const { t } = useTranslation()
  const [checking, setChecking] = useState(true)
  const [saving, setSaving] = useState(false)
  const [needsAck, setNeedsAck] = useState(false)

  // Bu versiya üçün əvvəlki təsdiqi yoxla
  useEffect(() => {
    let ignore = false

    async function check() {
      const { data, error } = await supabase
        .from('classroom_acknowledgments')
        .select('id')
        .eq('user_id', userId)
        .eq('notice_version', CLASSROOM_NOTICE_VERSION)
        .limit(1)

      if (ignore) return
      setChecking(false)

      if (error) {
        // Cədvəl yoxdursa (migration 37 tətbiq edilməyibsə) — otağı bloklama
        onAcknowledged()
        return
      }

      setNeedsAck((data ?? []).length === 0)
      if ((data ?? []).length > 0) onAcknowledged()
    }

    void check()
    return () => {
      ignore = true
    }
    // onAcknowledged referansı hər renderdə dəyişə bilər — yalnız bir dəfə yoxla
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  async function acknowledge() {
    setSaving(true)
    const { error } = await supabase.from('classroom_acknowledgments').insert({
      user_id: userId,
      notice_version: CLASSROOM_NOTICE_VERSION,
    })
    setSaving(false)

    // 23505 = artıq təsdiqlənib (paralel tab) → uğur kimi qəbul et
    if (error && error.code !== '23505') {
      return
    }
    setNeedsAck(false)
    onAcknowledged()
  }

  if (checking) {
    return (
      <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#14062e]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#4d3d78] border-t-[#b895e8]" />
      </div>
    )
  }

  if (!needsAck) return null

  return (
    <div
      className="of-scroll-contain fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#14062e]/95 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="classroom-warning-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#1e0b3f] p-6 shadow-2xl sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-xl">
            ⚠️
          </span>
          <h2
            id="classroom-warning-title"
            className="text-lg font-bold text-white"
          >
            {t('classroomWarning.title')}
          </h2>
        </div>

        {/* Mətn — istifadəçi tələbi ilə DƏYİŞİLMƏZDİR */}
        <p className="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-4 text-sm leading-6 text-purple-100">
          {t('classroomWarning.text')}
        </p>

        <p className="mt-3 text-[11px] leading-4 text-purple-300/70">
          {t('classroomWarning.confirmNote')}
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse">
          <button
            onClick={() => void acknowledge()}
            disabled={saving}
            className="rounded-xl bg-[#9225d8] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#781bc0] disabled:opacity-60"
          >
            {saving ? t('common.loading') : t('classroomWarning.agree')}
          </button>
          <button
            onClick={onLeave}
            className="rounded-xl border border-white/15 px-6 py-3 text-sm font-semibold text-purple-200 transition hover:bg-white/5"
          >
            {t('classroomWarning.leave')}
          </button>
        </div>
      </div>
    </div>
  )
}
