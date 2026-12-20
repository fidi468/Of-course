/**
 * legal.ts — hüquqi razılıq sabitləri və köməkçiləri (Feature 3).
 *
 * Versiya strategiyası: sənədlər maddi dəyişiklikə qədər eyni versiyada
 * qalır. Maddi yeniləmədə versiya nömrəsi artırılır → bütün istifadəçilər
 * növbəti girişdə yenilənmiş sənədləri yenidən qəbul etməli olur.
 * Köhnə razılıq qeydləri user_legal_consents cədvəlində tarixçə kimi qalır
 * (append-only, üzərinə yazılmır).
 */

export const TERMS_VERSION = '1.0'
export const PRIVACY_VERSION = '1.0'

export type LegalConsentPayload = {
  terms_version: string
  privacy_version: string
  language: string
  accepted_at: string
}

/** Qeydiyyat metadata-sı üçün hazır razılıq obyekti (UTC vaxt ilə) */
export function buildConsentPayload(language: string): LegalConsentPayload {
  return {
    terms_version: TERMS_VERSION,
    privacy_version: PRIVACY_VERSION,
    language,
    accepted_at: new Date().toISOString(),
  }
}
