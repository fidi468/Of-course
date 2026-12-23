/**
 * Mərkəzləşdirilmiş sosial media konfiqurasiyası — Of Course.
 *
 * BÜTÜN rəsmi sosial hesablar TƏK YERDƏ saxlanılır (faq URL, footer,
 * "Let's Connect!" bölməsi və gələcək istifadələr buradan oxuyur).
 * Yeni platforma əlavə ediləndə yalnız bu faylı dəyişmək kifayətdir.
 *
 * Rəsmi hesablar (2026):
 *   Instagram — @ofcourse.az
 *   TikTok    — @ofcourse.az
 *   Facebook  — Ofcourse Az
 *
 * Qeyd: izləyici sayı və sosial statistika YOXDUR — uydurulmur.
 */

export type SocialPlatform = 'instagram' | 'tiktok' | 'facebook'

export interface SocialAccount {
  /** Daxili identifikator — ikon seçimi üçün */
  id: SocialPlatform
  /** Platforma adı (tərcümə olunmur — brend adıdır) */
  name: string
  /** Göstərilən hesab adı (@ istifadəçi adı və ya səhifə adı) */
  handle: string
  /** Rəsmi profil URL-i */
  url: string
  /** Footer aria-label üçün i18n açarı (footer.follow*) */
  ariaLabelKey: string
}

export const SOCIAL_ACCOUNTS: readonly SocialAccount[] = [
  {
    id: 'instagram',
    name: 'Instagram',
    handle: '@ofcourse.az',
    url: 'https://www.instagram.com/ofcourse.az/',
    ariaLabelKey: 'footer.followInstagram',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    handle: '@ofcourse.az',
    url: 'https://www.tiktok.com/@ofcourse.az',
    ariaLabelKey: 'footer.followTiktok',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    handle: 'Ofcourse Az',
    url: 'https://www.facebook.com/share/1KdZHpFTnD/',
    ariaLabelKey: 'footer.followFacebook',
  },
] as const

/** Xarici keçidlərin təhlükəsiz açılışı üçün vahid rel atributu */
export const SOCIAL_LINK_REL = 'noopener noreferrer'
