/**
 * legal.ts — hüquqi sənədlərin versiya reyestri və razılıq köməkçiləri.
 *
 * Versiya strategiyası (sənəd başına):
 *   Hər sənədin öz versiyası var. Sənəd maddi dəyişiklik edildikdə
 *   versiya artırılır → növbəti girişdə YALNIZ dəyişən sənədlər üçün
 *   yenidən razılıq tələb olunur (useDocumentGate).
 *   document_consents cədvəlində (migration 37) hər versiya ayrıca
 *   sətir kimi qeyd olunur — köhnə qeydlər heç vaxt üzərinə yazılmır.
 *
 * DİQQƏT: DB-dəki document_versions cədvəli (migration 37) bu konstantlarla
 * SINXRON saxlanılmalıdır (seed dəyərləri eynidir).
 */

export const TERMS_VERSION = '1.1'
export const PRIVACY_VERSION = '1.1'
export const COMMUNITY_GUIDELINES_VERSION = '1.0'
export const COOKIE_POLICY_VERSION = '1.0'
export const REPORTING_SAFETY_VERSION = '1.0'
export const COPYRIGHT_VERSION = '1.0'

/** Dərs otağı xəbərdarlığının versiyası (mətn dəyişəndə artırılır) */
export const CLASSROOM_NOTICE_VERSION = '1.0'

export type DocumentType =
  | 'terms'
  | 'privacy'
  | 'cookie_policy'
  | 'community_guidelines'
  | 'reporting_safety'
  | 'copyright'

/** Sənəd reyestri — marşrut + başlıq açarı + versiya */
export const LEGAL_DOCUMENTS: ReadonlyArray<{
  type: DocumentType
  path: string
  version: string
}> = [
  { type: 'terms', path: '/terms', version: TERMS_VERSION },
  { type: 'privacy', path: '/privacy', version: PRIVACY_VERSION },
  { type: 'cookie_policy', path: '/cookies', version: COOKIE_POLICY_VERSION },
  { type: 'community_guidelines', path: '/community-guidelines', version: COMMUNITY_GUIDELINES_VERSION },
  { type: 'reporting_safety', path: '/safety', version: REPORTING_SAFETY_VERSION },
  { type: 'copyright', path: '/copyright', version: COPYRIGHT_VERSION },
]

/**
 * Qeydiyyat və girişdə MƏCBURİ razılıq tələb edən sənədlər.
 * (cookie_policy razılığı banner üzərindən — ayrıca idarə olunur)
 */
export const REQUIRED_CONSENT_DOCS: ReadonlyArray<DocumentType> = [
  'terms',
  'privacy',
  'community_guidelines',
]

export function getDocumentVersion(type: DocumentType): string {
  return LEGAL_DOCUMENTS.find(d => d.type === type)?.version ?? '1.0'
}

/** Köhnə user_legal_consents cütlüyü üçün (26 uyğunluğu) */
export type LegalConsentPayload = {
  terms_version: string
  privacy_version: string
  language: string
  accepted_at: string
}

/** Qeydiyyat metadata-sı üçün hazır razılıq obyekti (UTC vaxt ilə) */
export function buildConsentPayload(language: string): {
  legal_consent: LegalConsentPayload
  document_consents: Array<{ type: DocumentType; version: string; accepted_at: string }>
} {
  const accepted_at = new Date().toISOString()
  return {
    legal_consent: {
      terms_version: TERMS_VERSION,
      privacy_version: PRIVACY_VERSION,
      language,
      accepted_at,
    },
    document_consents: REQUIRED_CONSENT_DOCS.map(type => ({
      type,
      version: getDocumentVersion(type),
      accepted_at,
    })),
  }
}
