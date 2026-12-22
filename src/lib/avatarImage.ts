/**
 * Qalereya / kamera seçilmiş şəkil faylını profil üçün hazırlayır:
 * canvas vasitəsilə kiçildir və JPEG data URL (base64) qaytarır.
 *
 * Data URL birbaşa bazaya yazılmır — əvvəlcə submit_avatar_for_moderation()
 * RPC-sinə PRIVATE staging-ə gedir (42_content_moderation.sql), admin
 * təsdiqindən sonra profiles.avatar_url-a düşür.
 *
 * Server limiti: data URL uzunluğu 400.000 simvol (RPC yoxlayır).
 * Böyük şəkillər üçün keyfiyyəti/ölçünü azaldaraq təkrar sıxılır.
 */

const MAX_DIMENSION = 512
const MAX_FILE_BYTES = 10 * 1024 * 1024 // 10 MB
// Server tərəfi (submit_avatar_for_moderation) 400.000 simvol limiti qoyur —
// təhlükəsiz yuxarı hədd ilə önbaxışda yoxlanır
const MAX_DATA_URL_CHARS = 380_000

// keyfiyyət / ölçü cəhdləri — böyükdən kiçiyə
const ATTEMPTS: Array<{ dim: number; quality: number }> = [
  { dim: MAX_DIMENSION, quality: 0.85 },
  { dim: 384, quality: 0.7 },
  { dim: 288, quality: 0.6 },
]

export type AvatarImageResult =
  | { ok: true; dataUrl: string }
  | { ok: false; reason: 'invalid' | 'tooLarge' | 'processing' }

function renderToDataUrl(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): string {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * scale))
  const height = Math.max(1, Math.round(img.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.drawImage(img, 0, 0, width, height)
  return canvas.toDataURL('image/jpeg', quality)
}

export function fileToAvatarDataUrl(file: File): Promise<AvatarImageResult> {
  return new Promise(resolve => {
    if (!file.type.startsWith('image/')) {
      resolve({ ok: false, reason: 'invalid' })
      return
    }

    if (file.size > MAX_FILE_BYTES) {
      resolve({ ok: false, reason: 'tooLarge' })
      return
    }

    const objectUrl = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      try {
        // Server limitinə qədər kiçilərək təkrar sıxılır
        let dataUrl = ''
        for (const attempt of ATTEMPTS) {
          dataUrl = renderToDataUrl(img, attempt.dim, attempt.quality)
          if (dataUrl && dataUrl.length <= MAX_DATA_URL_CHARS) break
        }

        URL.revokeObjectURL(objectUrl)

        if (!dataUrl.startsWith('data:image/')) {
          resolve({ ok: false, reason: 'processing' })
          return
        }

        if (dataUrl.length > MAX_DATA_URL_CHARS) {
          resolve({ ok: false, reason: 'tooLarge' })
          return
        }

        resolve({ ok: true, dataUrl })
      } catch {
        URL.revokeObjectURL(objectUrl)
        resolve({ ok: false, reason: 'processing' })
      }
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve({ ok: false, reason: 'invalid' })
    }

    img.src = objectUrl
  })
}
