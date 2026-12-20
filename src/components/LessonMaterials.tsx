/**
 * LessonMaterials — dərs materialları paneli (Feature 1.3).
 *
 * Müəllim:
 *  - dərs qeydləri, xarici keçid (link), ev tapşırığı və qısa xülasə əlavə edir
 *  - öz materiallarını redaktə/silə bilər
 * Tələbə:
 *  - materialları görür, ev tapşırığını "tamamlandı" işarələyir
 *  - dərsdən sonra geri qayıdıb materiallara baxa bilər
 *
 * Təhlükəsizlik: RLS yalnız dərs iştirakçılarına SELECT/INSERT icazəsi verir;
 * homework_done yalnız set_homework_done RPC-i ilə (tələbə) dəyişir.
 * Bu komponent YALNIZ dərs iştirakçısı üçün render olunan səhifələrdə
 * istifadə olunur (Sessions, LessonRoom).
 */

import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useTranslation } from 'react-i18next'

export type MaterialKind = 'note' | 'link' | 'homework' | 'summary'

export type LessonMaterial = {
  id: number
  lesson_request_id: number
  author_id: string
  kind: MaterialKind
  title: string
  content: string
  url: string | null
  homework_done: boolean
  created_at: string
}

const KINDS: MaterialKind[] = ['note', 'link', 'homework', 'summary']

const KIND_STYLES: Record<MaterialKind, string> = {
  note: 'bg-[#f4e1fb] text-[#8b20d5]',
  link: 'bg-[#e0f0fe] text-[#1d6fa5]',
  homework: 'bg-[#fdf3d8] text-[#a16207]',
  summary: 'bg-[#e5f7ec] text-[#1e7d43]',
}

type Props = {
  requestId: number
  /** dərsin müəllimi (əlavə/silə bilən) */
  isTeacher: boolean
  /** dərsin tələbəsi (ev tapşırığını işarələyən) */
  isStudent: boolean
}

export default function LessonMaterials({ requestId, isTeacher, isStudent }: Props) {
  const { t } = useTranslation()

  const [materials, setMaterials] = useState<LessonMaterial[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [schemaMissing, setSchemaMissing] = useState(false)

  // əlavə forması
  const [kind, setKind] = useState<MaterialKind>('note')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [url, setUrl] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')

  useEffect(() => {
    let ignore = false

    async function load() {
      const { data, error } = await supabase
        .from('lesson_materials')
        .select('*')
        .eq('lesson_request_id', requestId)
        .order('created_at', { ascending: true })

      if (ignore) return

      if (error) {
        if (error.code === '42P01' || error.message.includes('does not exist')) {
          setSchemaMissing(true)
        } else {
          setLoadError(error.message)
        }
        setLoading(false)
        return
      }

      setMaterials((data ?? []) as unknown as LessonMaterial[])
      setLoading(false)
    }

    void load()

    return () => {
      ignore = true
    }
  }, [requestId])

  async function handleAdd() {
    if (adding) return
    if (!title.trim() && kind !== 'link') {
      setAddError(t('materials.titleRequired'))
      return
    }
    if (kind === 'link' && !url.trim()) {
      setAddError(t('materials.urlRequired'))
      return
    }
    if (url.trim() && !/^https?:\/\/.+/i.test(url.trim())) {
      setAddError(t('materials.urlInvalid'))
      return
    }

    setAdding(true)
    setAddError('')

    const { error } = await supabase.from('lesson_materials').insert({
      lesson_request_id: requestId,
      kind,
      title: title.trim() || t('materials.defaultTitle'),
      content: content.trim(),
      url: url.trim() || null,
    })

    setAdding(false)

    if (error) {
      if (error.code === '42P01' || error.message.includes('does not exist')) {
        setSchemaMissing(true)
      } else {
        setAddError(error.message)
      }
      return
    }

    // Yenilə
    const { data } = await supabase
      .from('lesson_materials')
      .select('*')
      .eq('lesson_request_id', requestId)
      .order('created_at', { ascending: true })

    setMaterials((data ?? []) as unknown as LessonMaterial[])
    setTitle('')
    setContent('')
    setUrl('')
    setKind('note')
  }

  async function handleDelete(id: number) {
    const { error } = await supabase
      .from('lesson_materials')
      .delete()
      .eq('id', id)

    if (error) {
      setAddError(error.message)
      return
    }

    setMaterials(prev => prev.filter(m => m.id !== id))
  }

  async function toggleHomework(material: LessonMaterial) {
    const { error } = await supabase.rpc('set_homework_done', {
      p_material_id: material.id,
      p_done: !material.homework_done,
    })

    if (error) {
      setAddError(error.message)
      return
    }

    setMaterials(prev =>
      prev.map(m =>
        m.id === material.id ? { ...m, homework_done: !m.homework_done } : m
      )
    )
  }

  if (schemaMissing) {
    return (
      <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700">
        {t('materials.schemaMissing')}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {/* Siyahı */}
      {loading ? (
        <p className="py-4 text-center text-xs text-[#8065a8]">{t('common.loading')}</p>
      ) : loadError ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-600">
          {loadError}
        </p>
      ) : materials.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#e6c8f2] bg-[#fcf8fe] px-4 py-8 text-center dark:border-[#3d2f66] dark:bg-[#2a2048]">
          <p className="text-sm text-[#8065a8] dark:text-[#a795cd]">
            {t('materials.empty')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {materials.map(m => (
            <div
              key={m.id}
              className="rounded-xl border border-[#ead0f6] bg-white px-4 py-3 dark:border-[#3d2f66] dark:bg-[#2a2048]"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[9px] font-bold ${KIND_STYLES[m.kind]}`}
                    >
                      {t(`materials.kind.${m.kind}`)}
                    </span>
                    {m.kind === 'homework' && m.homework_done && (
                      <span className="rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-[9px] font-bold text-green-700">
                        ✓ {t('materials.done')}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#24105c] dark:text-[#ece5fb]">
                    {m.title}
                  </p>
                </div>

                {isTeacher && (
                  <button
                    onClick={() => void handleDelete(m.id)}
                    className="text-[10px] font-medium text-[#c0a8d6] transition hover:text-red-500"
                    aria-label={t('materials.delete')}
                  >
                    {t('materials.delete')}
                  </button>
                )}
              </div>

              {m.content && (
                <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-[#604c85] dark:text-[#c4b5e4]">
                  {m.content}
                </p>
              )}

              {m.url && (
                <a
                  href={m.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block break-all text-xs font-semibold text-[#9225d8] underline dark:text-[#d3aefc]"
                >
                  {m.url}
                </a>
              )}

              {m.kind === 'homework' && isStudent && (
                <button
                  onClick={() => void toggleHomework(m)}
                  className={`mt-3 rounded-full px-3 py-1.5 text-[10px] font-semibold transition ${
                    m.homework_done
                      ? 'border border-green-200 bg-[#dcfce7] text-green-700'
                      : 'bg-[#9225d8] text-white hover:bg-[#781bc0]'
                  }`}
                >
                  {m.homework_done
                    ? t('materials.markUndone')
                    : t('materials.markDone')}
                </button>
              )}

              <p className="mt-2 text-[9px] text-[#a18bb8]">
                {new Date(m.created_at).toLocaleString(undefined, {
                  day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
                })}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Əlavə forması — yalnız müəllim */}
      {isTeacher && (
        <div className="rounded-xl border border-[#ead0f6] bg-[#faf4fd] p-4 dark:border-[#3d2f66] dark:bg-[#2a2048]">
          <p className="text-xs font-bold text-[#24105c] dark:text-[#ece5fb]">
            {t('materials.addTitle')}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {KINDS.map(k => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`rounded-lg px-2 py-2 text-[10px] font-semibold transition ${
                  kind === k
                    ? 'bg-[#9225d8] text-white'
                    : 'border border-[#ead0f6] bg-white text-[#8065a8] hover:bg-white dark:border-[#3d2f66] dark:bg-[#221840] dark:text-[#a795cd]'
                }`}
              >
                {t(`materials.kind.${k}`)}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder={t('materials.titlePlaceholder')}
            maxLength={200}
            className="mt-3 w-full rounded-lg border border-[#e8b9f7] bg-white px-3 py-2.5 text-xs text-[#291078] outline-none transition focus:border-[#8b20d5]"
          />

          {kind === 'link' && (
            <input
              type="url"
              value={url}
              onChange={e => setUrl(e.target.value)}
              placeholder="https://..."
              maxLength={1000}
              className="mt-2 w-full rounded-lg border border-[#e8b9f7] bg-white px-3 py-2.5 text-xs text-[#291078] outline-none transition focus:border-[#8b20d5]"
            />
          )}

          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder={t('materials.contentPlaceholder')}
            rows={3}
            maxLength={5000}
            className="mt-2 w-full resize-none rounded-lg border border-[#e8b9f7] bg-white px-3 py-2.5 text-xs text-[#291078] outline-none transition focus:border-[#8b20d5]"
          />

          {addError && (
            <p role="alert" className="mt-2 text-[10px] text-red-600">{addError}</p>
          )}

          <button
            type="button"
            onClick={() => void handleAdd()}
            disabled={adding}
            className="mt-3 w-full rounded-lg bg-[#9225d8] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#781bc0] disabled:opacity-60"
          >
            {adding ? t('common.loading') : t('materials.addButton')}
          </button>
        </div>
      )}
    </div>
  )
}
