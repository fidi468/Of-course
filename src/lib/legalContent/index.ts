/**
 * legalContent — 6 hüquqi sənədin 4 dillik gövdə mətnləri (Faza 4).
 *
 * QAYDA: sənəd gövdəsi dildən-dilə dəyişir (AZ orijinal, EN/RU/TR tərcümə);
 * başlıq, versiya, "son yenilənmə" və badge-lər i18n açarlarından gəlir.
 * legalReview bayraqları bütün dillərdə EYNİ — [⚖] maddələr dildən asılı
 * olmayaraq yoxlama tələb edir.
 *
 * Sənədlərin hüquqi icması bitməyib: LegalDocPage sayəsində hər səhifədə
 * "hüquqi baxış" disclaimer-i görünür — sənədlər təsdiqlənmiş kimi təqdim
 * EDİLMİR (məxfilik/reklam iddiası yoxdur).
 */

import type { LegalSection } from '../../components/LegalDocPage'
import { TERMS_CONTENT } from './terms'
import { PRIVACY_CONTENT } from './privacy'
import { COOKIE_CONTENT } from './cookiePolicy'
import { COMMUNITY_CONTENT } from './community'
import { SAFETY_CONTENT } from './safety'
import { COPYRIGHT_CONTENT } from './copyright'

export type LegalDocKey =
  | 'terms'
  | 'privacy'
  | 'cookie'
  | 'community'
  | 'safety'
  | 'copyright'

const DOCS: Record<LegalDocKey, Record<string, LegalSection[]>> = {
  terms: TERMS_CONTENT,
  privacy: PRIVACY_CONTENT,
  cookie: COOKIE_CONTENT,
  community: COMMUNITY_CONTENT,
  safety: SAFETY_CONTENT,
  copyright: COPYRIGHT_CONTENT,
}

/**
 * Seçilmiş dilə uyğun sənəd gövdəsi.
 * Dil versiyası yoxdursa (yeni dil əlavə olunubsa) AZ fallback işləyir.
 */
export function legalSections(doc: LegalDocKey, language: string): LegalSection[] {
  const content = DOCS[doc]
  return content[language] ?? content.az
}
