/**
 * uploadConfig — fayl yükləmə limitləri və yoxlamaları (Feature 6: PDF).
 *
 * Konfiqurasiya edilə bilən limit: buradan dəyişilir (DB tərəfində 25MB
 * sərt limit var — migration 38; brauzer tərəfində məsləhət görülən 10MB).
 * Bucket: 'lesson-files' (private, yalnız application/pdf — migration 38).
 */

/** PDF maksimum ölçüsü (bayt) — server bucket limiti ilə eyni: 10 MB */
export const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024

/** Yalnız icazəli MIME tipi */
export const PDF_MIME = 'application/pdf'

/** Fayl imzası (magic bytes): %PDF- */
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46] // "%PDF"

export type PdfValidationResult =
  | { ok: true; safeName: string; size: number }
  | { ok: false; reason: 'notPdfMime' | 'badSignature' | 'tooLarge' | 'empty' }

/** Fayl adının təhlükəsizləşdirilməsi (göstəriş üçün) */
export function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[/\\?%*:|"<>]/g, '_')
    // \p{Cc} = Unicode "Control" kateqoriyası (idarə simvolları)
    .replace(/\p{Cc}/gu, '')
    .replace(/\.{2,}/g, '.')
    .trim()
  return (cleaned || 'material.pdf').slice(0, 200)
}

/**
 * PDF yoxlaması: MIME tipi + MAGIC BYTES (%PDF-) + ölçü.
 * Magic bytes oxunuşu brauzerdə FileReader ilə — serverə heç nə
 * göndərilməzdən ƏVVƏL saxta fayl tutulur.
 */
export function validatePdfFile(file: File): Promise<PdfValidationResult> {
  if (!file) {
    return Promise.resolve({ ok: false, reason: 'empty' })
  }
  if (file.type !== PDF_MIME) {
    return Promise.resolve({ ok: false, reason: 'notPdfMime' })
  }
  if (file.size <= 0) {
    return Promise.resolve({ ok: false, reason: 'empty' })
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    return Promise.resolve({ ok: false, reason: 'tooLarge' })
  }

  // Magic bytes: ilk 4 bayt "%PDF" olmalıdır
  return new Promise(resolve => {
    const reader = new FileReader()
    reader.onload = () => {
      const bytes = new Uint8Array(reader.result as ArrayBuffer, 0, 4)
      const matches = PDF_MAGIC.every((b, i) => bytes[i] === b)
      resolve(matches ? { ok: true, safeName: sanitizeFileName(file.name), size: file.size } : { ok: false, reason: 'badSignature' })
    }
    reader.onerror = () => resolve({ ok: false, reason: 'badSignature' })
    reader.readAsArrayBuffer(file.slice(0, 8))
  })
}

/** Bayt → insan oxunulu ölçü */
export function humanSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}
