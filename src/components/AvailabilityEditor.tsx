/**
 * AvailabilityEditor — istifadəçinin müsait günləri və saatları (Feature 1.1).
 *
 * Profil səhifəsində görünür: istifadəçi həftənin günləri üçün vaxt
 * aralıkları əlavə edir (məs. Bazar ertəsi 14:00–18:00). Bu məlumat
 * dərs sorğusu yaradılan zaman digər istifadəçilərə göstərilir.
 *
 * Təhlükəsizlik: RLS — insert/update/delete yalnız ÖZ sətrlərinə (user_id = auth.uid()),
 * SELECT hər authenticated istifadəçiyə açıqdır (planlaşdırma üçün lazımdır).
 */

import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { useTranslation } from 'react-i18next'

export type AvailabilityRow = {
  id: number
  user_id: string
  weekday: number // 0=Bazar ... 6=Şənbə (JS Date.getDay() uyğun)
  start_time: string // "HH:MM:SS"
  end_time: string
}

// UI sırası: həftə Bazar ertəsindən başlayır (JS indeksləri ilə)
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

export default function AvailabilityEditor() {
  const { user } = useAuth()
  const { t, i18n } = useTranslation()

  const [rows, setRows] = useState<AvailabilityRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [schemaMissing, setSchemaMissing] = useState(false)

  // yeni sətrin forması
  const [newDay, setNewDay] = useState(1)
  const [newStart, setNewStart] = useState('14:00')
  const [newEnd, setNewEnd] = useState('18:00')

  const dateLocale = i18n.resolvedLanguage ?? 'az'

  useEffect(() => {
    if (!user) return

    let ignore = false

    async function load() {
      const { data, error: qError } = await supabase
        .from('user_availability')
        .select('id, user_id, weekday, start_time, end_time')
        .eq('user_id', user!.id)
        .order('weekday')
        .order('start_time')

      if (ignore) return

      if (qError) {
        if (qError.code === '42P01' || qError.message.includes('does not exist')) {
          setSchemaMissing(true)
        } else {
          setError(qError.message)
        }
        setLoading(false)
        return
      }

      setRows((data ?? []) as unknown as AvailabilityRow[])
      setLoading(false)
    }

    void load()

    return () => {
      ignore = true
    }
  }, [user])

  function fmtTime(hhmmss: string) {
    return hhmmss.slice(0, 5)
  }

  function weekdayName(weekday: number) {
    // Indeksler: 0=Bazar ... 6=Şənbə — locale adları
    const base = new Date(2024, 0, 7) // 2024-01-07 = Bazar
    const d = new Date(base)
    d.setDate(base.getDate() + weekday)
    return d.toLocaleDateString(dateLocale, { weekday: 'long' })
  }

  async function handleAdd() {
    if (saving) return
    if (!newStart || !newEnd) {
      setError(t('availability.timeRequired'))
      return
    }
    if (newStart >= newEnd) {
      setError(t('availability.endBeforeStart'))
      return
    }

    setSaving(true)
    setError('')

    const { error: insError } = await supabase
      .from('user_availability')
      .insert({
        user_id: user!.id,
        weekday: newDay,
        start_time: `${newStart}:00`,
        end_time: `${newEnd}:00`,
      })

    setSaving(false)

    if (insError) {
      if (insError.code === '23505') {
        setError(t('availability.duplicate'))
      } else {
        setError(insError.message)
      }
      return
    }

    // Yenilə
    const { data } = await supabase
      .from('user_availability')
      .select('id, user_id, weekday, start_time, end_time')
      .eq('user_id', user!.id)
      .order('weekday')
      .order('start_time')

    setRows((data ?? []) as unknown as AvailabilityRow[])
  }

  async function handleDelete(id: number) {
    const { error: delError } = await supabase
      .from('user_availability')
      .delete()
      .eq('id', id)

    if (delError) {
      setError(delError.message)
      return
    }

    setRows(prev => prev.filter(r => r.id !== id))
  }

  if (schemaMissing) {
    return (
      <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700">
        {t('availability.schemaMissing')}
      </p>
    )
  }

  // Gününlə qruplaşdırılmış göstəriliş
  const grouped = WEEK_ORDER.map(weekday => ({
    weekday,
    items: rows.filter(r => r.weekday === weekday),
  })).filter(g => g.items.length > 0)

  return (
    <div>
      {loading ? (
        <p className="text-sm text-[#89859A]">{t('common.loading')}</p>
      ) : (
        <>
          {grouped.length === 0 ? (
            <div className="rounded-xl bg-[#faf9fd] px-6 py-6 text-center dark:bg-[#2a2048]">
              <p className="text-sm text-[#89859A]">{t('availability.empty')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {grouped.map(group => (
                <div key={group.weekday}>
                  <p className="text-xs font-bold text-[#24105c] dark:text-[#ece5fb]">
                    {weekdayName(group.weekday)}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {group.items.map(item => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-2 rounded-full bg-[#f4e1fb] px-3 py-1.5 text-[11px] font-semibold text-[#8b20d5]"
                      >
                        {fmtTime(item.start_time)}–{fmtTime(item.end_time)}
                        <button
                          onClick={() => void handleDelete(item.id)}
                          className="text-[#c48ad0] transition hover:text-red-500"
                          aria-label={t('availability.delete')}
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* əlavə et */}
          <div className="mt-5 rounded-xl border border-[#F1ECFF] bg-[#faf9fd] p-4 dark:border-[#3d2f66] dark:bg-[#2a2048]">
            <p className="text-xs font-bold text-[#24105c] dark:text-[#ece5fb]">
              {t('availability.addTitle')}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
              <select
                value={newDay}
                onChange={e => setNewDay(Number(e.target.value))}
                className="rounded-lg border border-[#e0d5f5] bg-white px-3 py-2.5 text-xs text-[#291078] outline-none transition focus:border-purple-400"
                aria-label={t('availability.day')}
              >
                {WEEK_ORDER.map(weekday => (
                  <option key={weekday} value={weekday}>
                    {weekdayName(weekday)}
                  </option>
                ))}
              </select>

              <input
                type="time"
                value={newStart}
                onChange={e => setNewStart(e.target.value)}
                className="rounded-lg border border-[#e0d5f5] bg-white px-3 py-2.5 text-xs text-[#291078] outline-none transition focus:border-purple-400"
                aria-label={t('availability.startTime')}
              />

              <input
                type="time"
                value={newEnd}
                onChange={e => setNewEnd(e.target.value)}
                className="rounded-lg border border-[#e0d5f5] bg-white px-3 py-2.5 text-xs text-[#291078] outline-none transition focus:border-purple-400"
                aria-label={t('availability.endTime')}
              />

              <button
                onClick={() => void handleAdd()}
                disabled={saving}
                className="rounded-lg bg-[#9225d8] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#781bc0] disabled:opacity-60"
              >
                {saving ? t('common.loading') : t('availability.addButton')}
              </button>
            </div>

            {error && (
              <p role="alert" className="mt-2 text-[10px] text-red-600">{error}</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}
