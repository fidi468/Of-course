/**
 * skillI18n — bazadakı bacarıq adlarını və kateqoriyaları seçilmiş
 * dilə görə göstərir.
 *
 * Niyə lazımdır: `skills` cədvəlində adlar bir dildə (əsasən AZ)
 * saxlanılır — istifadəçi saytın dilini dəyişəndə kataloqda həmin
 * adlar dəyişmirdi. Bu helper tanınan kataloq adlarını/kateqoriyaları
 * `skills.names.<slug>` / `skills.categories.<slug>` açarlarından
 * oxuyur; tərcümə YOXDURSA orijinal adı olduğu kimi qaytarır
 * (istifadəçilərin təklif etdiyi yeni bacarıqlar orijinal saxlanılır).
 *
 * Vacib: YALNIZ göstəriş (display) üçün istifadə edin — bazaya yazılan
 * dəyərlər (payload, insert, filter müqayisəsi) həmişə orijinal
 * `skill.name` / `skill.category` olmalıdır.
 */

import type { TFunction } from 'i18next'

/** Azərbaycan hərflərini ASCII-yə normallaşdıran slug (açar üçün) */
export function slugifySkill(name: string): string {
  return name
    .trim()
    .replace(/İ/g, 'i') // böyük İ: JS toLowerCase onu "i̇" (i+U+0307) edir
    .replace(/I/g, 'i')
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ç/g, 'c')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Bacarıq adını cari dildə qaytarır; tərcümə yoxdursa orijinalı */
export function skillName(name: string, t: TFunction<'translation', undefined>): string {
  const slug = slugifySkill(name)
  if (!slug) return name
  return t(`skills.names.${slug}`, { defaultValue: name })
}

/** Kateqoriyanı cari dildə qaytarır; tərcümə yoxdursa orijinalı */
export function skillCategory(category: string, t: TFunction<'translation', undefined>): string {
  const slug = slugifySkill(category)
  if (!slug) return category
  return t(`skills.categories.${slug}`, { defaultValue: category })
}

/**
 * Axtarış normalizasiyası — diakritiksiz yazılışla da tutuşma:
 * "sexsi" → "şəxsi", "proqramlasdirma" → "proqramlaşdırma",
 * "Ingilis dili" → "İngilis dili" və s.
 * Müqayisə YALNIZ axtarışda istifadə olunur — göstəriş/baza dəyərləri
 * orijinal qalır.
 */
export function normalizeSearchText(s: string): string {
  return s
    .replace(/İ/g, 'i') // böyük İ: JS toLowerCase onu "i̇" (i+U+0307) edir
    .replace(/I/g, 'i')
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ç/g, 'c')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    // qalan aksent işarələri (RU/TR/EN adlarda é→e, ñ→n və s.)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Axtarış üçün: orijinal + tərcümə variantlarını qaytarır
 *  (istənilən dildə yazılan sorğu hər iki variantla tutuşsun).
 *  Variantlar diakritik-normalizə olunur — "sexsi" sorğusu "şəxsi
 *  inkişaf" bacarığını, "proqramlasdirma" isə "Proqramlaşdırma"
 *  kateqoriyasını tapır. */
export function skillNameSearchVariants(
  name: string,
  t: TFunction<'translation', undefined>
): string[] {
  const localized = skillName(name, t)
  const variants = localized === name ? [name] : [name, localized]
  return variants.map(normalizeSearchText)
}

/** Kateqoriya axtarışı üçün: orijinal + cari dildəki kateqoriya tərcüməsini
 *  diakritiksiz normalizə edir ("sexsi" → "Şəxsi inkişaf" / "Personal development",
 *  "proqramlasdirma" → "Proqramlaşdırma" / "Programming"). */
export function skillCategorySearchVariants(
  category: string,
  t: TFunction<'translation', undefined>
): string[] {
  const localized = skillCategory(category, t)
  const variants = localized === category ? [category] : [category, localized]
  return variants.map(normalizeSearchText)
}

/** Axtarış uyğunluğu: orijinal və ya tərcümə variantında keçirsinmi? */
export function skillMatchesQuery(
  text: string,
  query: string,
  t: TFunction<'translation', undefined>
): boolean {
  if (!query) return true
  const q = normalizeSearchText(query)
  return (
    skillNameSearchVariants(text, t).some(v => v.includes(q)) ||
    skillCategorySearchVariants(text, t).some(v => v.includes(q))
  )
}
