# Hüquqi Yoxlama Siyahısı (Legal Review Checklist)

Hüquqi sənədlər **məsləhət xarakterli qaralama**dır və təsdiqlənmiş hüquqi
məsləhət ƏVƏZİNƏ KEÇMİR. Səhifələrdə "⚖ hüquqi yoxlama" nişanı olan maddələr
Azərbaycan qanunvericiliyinə uyğun PEŞƏKAR hüquqi yoxlama tələb edir.

## Siyahı — yoxlanılması lazım olan yerlər

| # | Sənəd | Maddə | Nə üçün yoxlanmalı |
| --- | --- | --- | --- |
| 1 | İstifadə Şərtləri (v1.1) | §2 — Qeydiyyat və TELEFON TƏSDİQİ | Şəxsi məlumatın (telefon) məcburi toplanmasının hüquqi əsası; "Məxfilik siyasəti" ilə istinad uyğunluğu |
| 2 | İstifadə Şərtləri (v1.1) | §4 — Dərs otağı bildirişi | Məsuliyyətin istifadəçiyə keçirilməsi ifadələrinin icra edilə bilməsi; mütləq imtina YOXDUR — amma vəzning doğru olması vacibdir |
| 3 | İstifadə Şərtləri (v1.1) | §10 — Yaş həddi (13 / 18-razılıq) | Azyaşlıların razılıq qaydası — valideyn razılığının forması və sübut mexanizmi |
| 4 | İstifadə Şərtləri (v1.1) | §12 — Məsuliyyətin məhdudlaşdırılması | "Kredit həcmi ilə məhdudlaşır" cümləsinin istehlakçı hüququna uyğunluğu |
| 5 | Məxfilik Siyasəti (v1.1) | §2 — Telefon: saxlanma və admin çıxışı | "Fərdi məlumatlar haqqında" qanuna uyğun emal məqsədi, qoruma tədbirləri, audit jurnalının müddəti |
| 6 | Məxfilik Siyasəti (v1.1) | §6 — Üçüncü tərəf xidmətlər | Xaricə məlumat ötürməsi (Supabase/SMS provayderi) — transborder ötürmə qaydaları |
| 7 | Məxfilik Siyasəti (v1.1) | §7 — Ehtiyat nüsxələr + §8 — Silmə hüquqları | Backup-da saxlanma müddəti; hesab silindikdən sonra qanuni qeydlərin saxlanması ("30 gün" cavab müddəti də yoxlanmalı) |
| 8 | Cookie Siyasəti (v1.0) | §4 — Razılığın idarə olunması | Razılığın geri çəkilməsi/silinməsi qaydalarının tələblərə uyğunluğu (e-kommersiya/ICT xarakterli razılıq normaları) |
| 9 | Cookie Siyasəti (v1.0) | §5 — Üçüncü tərəf kukiləri (Jitsi) | Dərs otağı provayderinin öz cookie/məxfilik öhdəliklərinin istifadəçiyə çatdırılması |
| 10 | İcma Qaydaları (v1.0) | §5 — Nəticələr | Dayandırma qərarlarına etiraz qaydası — prosedural ədalət tələbləri |
| 11 | Şikayətlər və Təhlükəsizlik (v1.0) | §4–6 — Araşdırma, adminin telefon baxışı, hüquqi öhdəliklər | Daxili araşdırma standartları; məlumatın səlahiyyətli orqanlara təqdimi hallarının konkretləşdirilməsi |
| 12 | Müəllif Hüququ (v1.0) | §1–3 — Lisenziya + takedown | Yüklənən materiala "məhdud lisenziya" verilməsinin ölçüsü; takedown prosedurasının müddəti və istək formatı |

## Xüsusi nəzərə alınmalı hallar

- **SMS məlumatı**: OTP mesaj mətni Supabase şablonundadır; mətnə "Bu razılıq
  deyil" (data/consent) ifadəsi əlavə edilməsi bəzi ölkə tənzimləyiciləri tərəfindən
  tələb olunur — Azərbaycan üçün vəkil rəyi alınmalıdır.
- **Xəbərdarlıq mətni**: dərs otağı bildirişi mütləq məsuliyyətdən imtina
  ifadəsi YOXDUR (tələbə uyğun); təsdiqin versiyası və vaxtı saxlanılır
  (classroom_acknowledgments) — sübut dəyəri vəkil tərəfindən qiymətləndirilməlidir.
- **Versiya mexanizmi**: sənəd versiyaları dəyişəndə istifadəçidən YENİDƏN
  razılıq alınır (document_consents append-only) — bu "qəbul etməyən istifadəçi
  çıxış edir" axını ilə birlikdə vəkilə təqdim edilməlidir.

## Südəni düzəlişlər üçün prosedur

1. Mətni redaktə edin → `src/lib/legal.ts` versiyanı artırın (məs. TERMS 1.1 → 1.2)
2. Migration 37-dəki `document_versions` seed-ini eyni dəyərlə yeniləyin
   (və ya `update document_versions set current_version='1.2' where document_type='terms'`)
3. İstifadəçilər növbəti girişdə yenidən razılıq verir; köhnə qeydlər tarixçədə qalır.
