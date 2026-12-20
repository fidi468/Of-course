/**
 * LessonMaterials — dərs materialları paneli (Feature 1.3 + Feature 6: PDF).
 *
 * Müəllim:
 *  - dərs qeydləri, xarici keçid (link), ev tapşırığı və qısa xülasə əlavə edir
 *  - PDF fayl yükləyir (max 10MB, MIME + magic bytes yoxlaması ilə)
 *  - öz materiallarını redaktə/silə, öz PDF-i yenidən yükləyə bilər
 * Tələbə:
 *  - materialları görür, PDF-i görüb endirir
 *  - ev tapşırığını "tamamlandı" işarələyir
 *
 * Təhlükəsizlik:
 *  - RLS yalnız dərs iştirakçılarına SELECT/INSERT icazəsi verir (migration 27)
 *  - PDF: private bucket 'lesson-files' + storage RLS (migration 38);
 *    fayl yolu server tərəfindən qurulan '{requestId}/{materialId}.pdf' —
 *    müştəri özbaşına ad yaza bilməz; baxış/endirmə imzalı URL ilə
 *  - homework_done yalnız set_homework_done RPC-i ilə (tələbə) dəyişir
 * Bu komponent YALNIZ dərs iştirakçısı üçün render olunan səhifələrdə
 * istifadə olunur (Sessions, LessonRoom).
 */

import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useTranslation } from 'react-i18next'
import {
  MAX_PDF_SIZE_BYTES,
  validatePdfFile,
  humanSize,
} from '../lib/uploadConfig'

export type MaterialKind = 'note' | 'link' | 'homework' | 'summary' | 'pdf'

export type LessonMaterial = {
  id: number
  lesson_request_id: number
  author_id: string
  kind: MaterialKind
  title: string
  content: string
  url: string | null
  homework_done: boolean
  file_path: string | null
  file_name: string | null
  file_size: number | null
  file_mime: string | null
  created_at: string
}

const KINDS: MaterialKind[] = ['note', 'link', 'homework', 'summary', 'pdf']

const KIND_STYLES: Record<MaterialKind, string> = {
  note: 'bg-[#f4e1fb] text-[#8b20d5]',
  link: 'bg-[#e0f0fe] text-[#1d6fa5]',
  homework: 'bg-[#fdf3d8] text-[#a16207]',
  summary: 'bg-[#e5f7ec] text-[#1e7d43]',
  pdf: 'bg-[#ffe9e0] text-[#c2410c]',
}

const BUCKET = 'lesson-files'

/** Bucket xətası → "schema missing" mesajı */
function isMissingSchema(message: string, code?: string) {
  return code === '42P01' || code === '404' || message.includes('does not exist') ||
    message.toLowerCase().includes('bucket not found') || message.toLowerCase().includes('bucket is disabled')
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
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')

  // PDF preview
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null)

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
        if (isMissingSchema(error.message, error.code)) {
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

  async function refreshList() {
    const { data } = await supabase
      .from('lesson_materials')
      .select('*')
      .eq('lesson_request_id', requestId)
      .order('created_at', { ascending: true })
    setMaterials((data ?? []) as unknown as LessonMaterial[])
  }

  /** PDF yükləmə: row yarat → yol yaz → storage-a yüklə */
  async function uploadPdf(file: File, displayTitle: string) {
    setAdding(true)
    setAddError('')

    const check = await validatePdfFile(file)
    if (!check.ok) {
      // zərərli/yanlış fayl cəhdi jurnala düşür (Feature 6: nəzərə al)
      void supabase.rpc('log_security_event', {
        p_event_type: 'malicious_file_blocked',
        p_resource_type: 'lesson_material',
        p_details: { reason: check.reason, name: file.name.slice(0, 100), size: file.size },
        p_severity: 'warning',
      })
      setAdding(false)
      setAddError(t(`materials.pdfErrors.${check.reason}`))
      return
    }

    // 1) Fayl yolu (klient tərəfində): {requestId}/{uuid}.pdf
    //    Miqrasiya 38-in CHECK-i pdf sətirlərində file_path-i INSERT zamanı
    //    tələb edir — ona görə yol dərhal, sətirlə birlikdə yazılır.
    const randSuffix =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    const path = `${requestId}/${randSuffix}.pdf`

    // 2) DB sətri (file_path ilə — CHECK-ə uyğun)
    const { data: row, error: insertError } = await supabase
      .from('lesson_materials')
      .insert({
        lesson_request_id: requestId,
        kind: 'pdf',
        title: displayTitle || check.safeName,
        content: content.trim(),
        file_name: check.safeName,
        file_size: check.size,
        file_mime: 'application/pdf',
        file_path: path,
      })
      .select('id')
      .single()

    if (insertError || !row) {
      setAdding(false)
      if (isMissingSchema(insertError?.message ?? '', insertError?.code)) {
        setSchemaMissing(true)
      } else {
        setAddError(insertError?.message ?? t('materials.pdfErrors.uploadFailed'))
      }
      return
    }

    // 3) Storage-a yüklə (private bucket, RLS: yalnız müəllif)
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: 'application/pdf', upsert: false })

    setAdding(false)

    if (uploadError) {
      // uğursuz yükləmədə DB sətirini təmizlə
      await supabase.from('lesson_materials').delete().eq('id', row.id)
      if (isMissingSchema(uploadError.message, uploadError.name as string | undefined)) {
        setSchemaMissing(true)
      } else {
        setAddError(uploadError.message)
      }
      return
    }

    setPdfFile(null)
    setTitle('')
    setContent('')
    setKind('note')
    await refreshList()
  }

  /** Mövcud PDF-i yenidən yüklə (yalnız müəllif, eyni yol üzərinə) */
  async function replacePdf(material: LessonMaterial, file: File) {
    if (!material.file_path) return
    setAdding(true)
    setAddError('')

    const check = await validatePdfFile(file)
    if (!check.ok) {
      setAdding(false)
      setAddError(t(`materials.pdfErrors.${check.reason}`))
      return
    }

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(material.file_path, file, {
        contentType: 'application/pdf',
        upsert: true,
      })

    setAdding(false)

    if (uploadError) {
      setAddError(uploadError.message)
      return
    }

    await supabase
      .from('lesson_materials')
      .update({ file_name: check.safeName, file_size: check.size })
      .eq('id', material.id)

    await refreshList()
  }

  /** Material sil: PDF-də əvvəl storage obyekti, sonra DB sətri
   *  (storage DELETE policy material sətirinə baxır) */
  async function handleDelete(material: LessonMaterial) {
    setAddError('')

    if (material.kind === 'pdf' && material.file_path) {
      const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .remove([material.file_path])
      if (storageError) {
        setAddError(storageError.message)
        return
      }
    }

    const { error } = await supabase
      .from('lesson_materials')
      .delete()
      .eq('id', material.id)

    if (error) {
      setAddError(error.message)
      return
    }

    setMaterials(prev => prev.filter(m => m.id !== material.id))
  }

  /** İmzalı URL (private bucket üçün) */
  async function signedUrl(material: LessonMaterial, download: boolean): Promise<string | null> {
    if (!material.file_path) return null
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(material.file_path, 300, download ? { download: material.file_name ?? undefined } : undefined)
    if (error || !data?.signedUrl) {
      setAddError(error?.message ?? t('materials.pdfErrors.urlFailed'))
      return null
    }
    return data.signedUrl
  }

  async function openPreview(material: LessonMaterial) {
    const link = await signedUrl(material, false)
    if (link) setPreview({ name: material.file_name ?? material.title, url: link })
  }

  async function download(material: LessonMaterial) {
    const link = await signedUrl(material, true)
    if (link) {
      const a = document.createElement('a')
      a.href = link
      a.download = material.file_name ?? 'material.pdf'
      document.body.appendChild(a)
      a.click()
      a.remove()
    }
  }

  async function handleAdd() {
    if (adding) return
    if (!title.trim() && kind !== 'link' && kind !== 'pdf') {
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
    if (kind === 'pdf') {
      if (!pdfFile) {
        setAddError(t('materials.pdfErrors.noFile'))
        return
      }
      await uploadPdf(pdfFile, title.trim())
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
      if (isMissingSchema(error.message, error.code)) {
        setSchemaMissing(true)
      } else {
        setAddError(error.message)
      }
      return
    }

    await refreshList()
    setTitle('')
    setContent('')
    setUrl('')
    setKind('note')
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
                      {m.kind === 'pdf' ? '📄 ' : ''}{t(`materials.kind.${m.kind}`)}
                    </span>
                    {m.kind === 'homework' && m.homework_done && (
                      <span className="rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-[9px] font-bold text-green-700">
                        ✓ {t('materials.done')}
                      </span>
                    )}
                    {m.kind === 'pdf' && m.file_size !== null && (
                      <span className="text-[9px] text-[#a18bb8]">
                        {humanSize(m.file_size)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-[#24105c] dark:text-[#ece5fb]">
                    {m.kind === 'pdf' ? (m.file_name ?? m.title) : m.title}
                  </p>
                </div>

                {isTeacher && (
                  <div className="flex shrink-0 items-center gap-2">
                    {m.kind === 'pdf' && (
                      <label className="cursor-pointer text-[10px] font-medium text-[#c0a8d6] transition hover:text-[#8b20d5]" title={t('materials.replacePdf')}>
                        ⟳ {t('materials.replacePdf')}
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          className="hidden"
                          onChange={e => {
                            const f = e.target.files?.[0]
                            if (f) void replacePdf(m, f)
                            e.target.value = ''
                          }}
                        />
                      </label>
                    )}
                    <button
                      onClick={() => void handleDelete(m)}
                      className="text-[10px] font-medium text-[#c0a8d6] transition hover:text-red-500"
                      aria-label={t('materials.delete')}
                    >
                      {t('materials.delete')}
                    </button>
                  </div>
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

              {m.kind === 'pdf' && m.file_path && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => void openPreview(m)}
                    className="rounded-full bg-[#9225d8] px-3.5 py-1.5 text-[10px] font-semibold text-white transition hover:bg-[#781bc0]"
                  >
                    {t('materials.previewPdf')}
                  </button>
                  <button
                    onClick={() => void download(m)}
                    className="rounded-full border border-[#edc4fa] px-3.5 py-1.5 text-[10px] font-semibold text-[#8b20d5] transition hover:bg-[#faf4fd]"
                  >
                    ⬇ {t('materials.downloadPdf')}
                  </button>
                </div>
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

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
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
                {k === 'pdf' ? '📄 ' : ''}{t(`materials.kind.${k}`)}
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

          {kind === 'pdf' && (
            <div className="mt-2">
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={e => {
                  setPdfFile(e.target.files?.[0] ?? null)
                  if (e.target.files?.[0] && !title.trim()) {
                    setTitle(e.target.files[0].name.replace(/\.pdf$/i, '').slice(0, 200))
                  }
                }}
                className="w-full rounded-lg border border-[#e8b9f7] bg-white px-3 py-2 text-[11px] text-[#291078] file:mr-2 file:rounded-md file:border-0 file:bg-[#f4e1fb] file:px-2.5 file:py-1 file:text-[10px] file:font-semibold file:text-[#8b20d5]"
              />
              <p className="mt-1 text-[9px] text-[#a18bb8]">
                {t('materials.pdfHint', { size: humanSize(MAX_PDF_SIZE_BYTES) })}
              </p>
            </div>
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

      {/* PDF PREVIEW MODALI — imzalı URL, iframe daxilində */}
      {preview && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 px-2 py-4"
          onClick={() => setPreview(null)}
        >
          <div
            className="flex h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white p-3 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-2 pb-2">
              <p className="truncate text-sm font-bold text-[#24105c]">
                📄 {preview.name}
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-[#edc4fa] px-3 py-1 text-[10px] font-semibold text-[#8b20d5]"
                >
                  {t('materials.openInTab')}
                </a>
                <button
                  onClick={() => setPreview(null)}
                  className="rounded-full px-2 text-xl leading-none text-[#9b8ab5] hover:text-[#6b1fb0]"
                  aria-label={t('common.close')}
                >
                  ×
                </button>
              </div>
            </div>
            <iframe
              src={preview.url}
              title={preview.name}
              className="h-full w-full flex-1 rounded-xl border border-[#f0e2fa]"
              /* PDF-in öz renderinə icazə: brauzer təbii PDF göstəricisindən istifadə */
            />
          </div>
        </div>
      )}
    </div>
  )
}
