/**
 * Copyright — Müəllif Hüququ və Əqli Mülkiyyət Siyasəti v1.0 (4 dil).
 * AZ — orijinal; EN/RU/TR — etibarlı tərcümələr.
 */

import type { LegalSection } from '../../components/LegalDocPage'

export const COPYRIGHT_CONTENT: Record<string, LegalSection[]> = {
  az: [
    {
      title: '1. Sizin məzmununuz',
      body: [
        'Platformaya yüklədiyiniz materialların (qeydlər, PDF fayllar, profil mətnləri, portfoliolar) müəllif hüququ sizə qalır. Yükləməklə siz platformaya bu materialları dərs iştirakçılarına göstərmək və texniki saxlama üçün məhdud lisenziya verirsiniz — materialın özü heç vaxt platformanın mülkiyyətinə keçmir.',
      ],
      legalReview: true,
    },
    {
      title: '2. Yalnız sizə məxsus məzmun yükləyin',
      body: [
        'Dərs materiallarını yükləyərkən müəllif hüququ ilə qorunan başqa şəxslərin əsərlərini (kitablar, tədris materialları, ödənişli kursların məzmunu və s.) icazəsiz yükləmək qadağandır.',
        'Maraqlarınızı pozan materiallar barədə bildiriş (takedown) göndərə bilərsiniz: şikayət mexanizmi vasitəsilə materialın URL-i, əsərin təsviri və səlahiyyətinizi əks etdirən məlumatları göndərin.',
      ],
      legalReview: true,
    },
    {
      title: '3. Bildirişlərin (takedown) icrası',
      body: [
        'Etibarlı bildiriş daxil olanda material araşdırılma müddətinə gizlədilə bilər və yükləyən istifadəçidən izahat tələb olunur. Araşdırma nəticəsində material silinir və ya bərpa olunur.',
        'Əsassız bildirişlər (rəqibi sıxışdırmaq məqsədilə) İcma Qaydalarının pozuntusu kimi qiymətləndirilir.',
      ],
      legalReview: true,
    },
    {
      title: '4. Platformanın məzmunu',
      body: [
        'Of Course adı, loqosu, dizayn elementləri və platformanın öz tərtibatları platformanın əqli mülkiyyətidir; onları icazəsız kommersiya məqsədilə istifadə etmək qadağandır.',
        'Video dərs otaqlarında aparılan söhbətlərin və dərslərin məzmunu istifadəçilərə aiddir; platforma bu məzmuna nəzarət etmir və onun üçün cavabdeh deyil.',
      ],
    },
    {
      title: '5. Dərs otağı xəbərdarlığı',
      body: [
        'Dərs otağına hər daxil olma zamanı xatırladılır: platforma dərslərin və söhbətlərin bütün məzmununa nəzarət etmir; davranışa, paylaşdığınız məlumata və müəllif hüquqlarına riayətə görə məsuliyyət iştirakçılara aiddir. Platformanın təhlükəsizlik öhdəlikləri və şikayət araşdırma hüququ qüvvədə qalır.',
      ],
    },
    {
      title: '6. Bu siyasətin dəyişdirilməsi',
      body: [
        'Bu siyasət dəyişəndə versiya nömrəsi artırılır və yeni versiya bu səhifədə dərc olunur. Bu sənəd İstifadə Şərtlərinin tərkib hissəsidir.',
      ],
    },
  ],
  en: [
    {
      title: '1. Your content',
      body: [
        'You keep the copyright of materials you upload to the platform (notes, PDF files, profile texts, portfolios). By uploading you grant the platform a limited licence to show these materials to lesson participants and store them technically — the material itself never becomes the property of the platform.',
      ],
      legalReview: true,
    },
    {
      title: '2. Upload only content you own',
      body: [
        'When uploading lesson materials it is prohibited to upload other people\'s copyright-protected works without permission (books, teaching materials, paid course content, etc.).',
        'You can send a takedown notice about materials infringing your interests: via the complaint mechanism, including the material\'s URL, a description of the work and information about your authority.',
      ],
      legalReview: true,
    },
    {
      title: '3. Processing takedown notices',
      body: [
        'On receiving a valid notice the material can be hidden for the investigation period and the uploader is asked for an explanation. Following the investigation the material is removed or restored.',
        'Unfounded notices (aimed at pressuring a competitor) are treated as a violation of the Community Guidelines.',
      ],
      legalReview: true,
    },
    {
      title: '4. Platform content',
      body: [
        'The Of Course name, logo, design elements and the platform\'s own developments are the platform\'s intellectual property; unauthorised commercial use is prohibited.',
        'The content of chats and lessons in video lesson rooms belongs to users; the platform does not monitor this content and is not responsible for it.',
      ],
    },
    {
      title: '5. Lesson-room notice',
      body: [
        'Every entry to the lesson room reminds you: the platform does not monitor all content of lessons and chats; responsibility for conduct, the data you share and copyright compliance lies with participants. The platform\'s security obligations and the right to investigate complaints remain in force.',
      ],
    },
    {
      title: '6. Changes to this policy',
      body: [
        'When this policy changes the version number increases and the new version is published on this page. This document is an integral part of the Terms of Service.',
      ],
    },
  ],
  ru: [
    {
      title: '1. Ваш контент',
      body: [
        'Авторские права на загруженные вами материалы (заметки, PDF-файлы, тексты профиля, портфолио) остаются за вами. Загружая, вы даёте платформе ограниченную лицензию показывать эти материалы участникам урока и технически хранить их — сам материал никогда не переходит в собственность платформы.',
      ],
      legalReview: true,
    },
    {
      title: '2. Загружайте только свой контент',
      body: [
        'При загрузке материалов уроков запрещено без разрешения загружать защищённые авторским правом произведения других лиц (книги, учебные материалы, содержимое платных курсов и т.д.).',
        'О материалах, нарушающих ваши интересы, можно отправить уведомление (takedown): через механизм жалоб, указав URL материала, описание произведения и сведения о ваших полномочиях.',
      ],
      legalReview: true,
    },
    {
      title: '3. Обработка уведомлений (takedown)',
      body: [
        'Получив обоснованное уведомление, платформа может скрыть материал на время расследования и запросить объяснение у загрузившего. По результатам расследования материал удаляется или восстанавливается.',
        'Необоснованные уведомления (с целью давления на конкурента) рассматриваются как нарушение Правил сообщества.',
      ],
      legalReview: true,
    },
    {
      title: '4. Контент платформы',
      body: [
        'Название Of Course, логотип, элементы дизайна и собственные разработки платформы являются интеллектуальной собственностью платформы; несанкционированное коммерческое использование запрещено.',
        'Содержимое чатов и уроков в комнатах видеоуроков принадлежит пользователям; платформа не контролирует этот контент и не несёт за него ответственность.',
      ],
    },
    {
      title: '5. Уведомление в комнате урока',
      body: [
        'При каждом входе в комнату урока напоминается: платформа не контролирует всё содержание уроков и чатов; ответственность за поведение, публикуемые данные и соблюдение авторских прав несут участники. Обязательства платформы по безопасности и право расследовать жалобы остаются в силе.',
      ],
    },
    {
      title: '6. Изменение политики',
      body: [
        'При изменении политики номер версии увеличивается, и новая версия публикуется на этой странице. Этот документ является неотъемлемой частью Условий использования.',
      ],
    },
  ],
  tr: [
    {
      title: '1. Sizin içeriğiniz',
      body: [
        'Platformaya yüklediğiniz materyallerin (notlar, PDF dosyaları, profil metinleri, portföyler) telif hakkı sizde kalır. Yükleyerek platformaya bu materyalleri ders katılımcılarına gösterme ve teknik olarak saklama için sınırlı bir lisans verirsiniz — materyalin kendisi hiçbir zaman platformanın mülkiyetine geçmez.',
      ],
      legalReview: true,
    },
    {
      title: '2. Yalnızca size ait içeriği yükleyin',
      body: [
        'Ders materyalleri yüklerken başkalarının telifle korunan eserlerini (kitaplar, öğretim materyalleri, ücretli kurs içerikleri vb.) izinsiz yüklemek yasaktır.',
        'Haklarınızı ihlal eden materyaller hakkında bildirim (takedown) gönderebilirsiniz: şikâyet mekanizması aracılığıyla materyalin URL\'sini, eserin tanımını ve yetkinizi gösteren bilgileri gönderin.',
      ],
      legalReview: true,
    },
    {
      title: '3. Bildirimlerin (takedown) işlenmesi',
      body: [
        'Geçerli bir bildirim alındığında materyal inceleme süresince gizlenebilir ve yükleyen kullanıcıdan açıklama istenir. İnceleme sonucunda materyal silinir veya geri yüklenir.',
        'Esassız bildirimler (rakibi baskılamak amacıyla) Topluluk Kurallarının ihlali olarak değerlendirilir.',
      ],
      legalReview: true,
    },
    {
      title: '4. Platformanın içeriği',
      body: [
        'Of Course adı, logosu, tasarım öğeleri ve platformanın kendi geliştirmeleri platformanın fikri mülkiyetidir; izinsiz ticari kullanım yasaktır.',
        'Video ders odalarında yapılan sohbetlerin ve derslerin içeriği kullanıcılara aittir; platforma bu içeriği denetlemez ve bundan sorumlu değildir.',
      ],
    },
    {
      title: '5. Ders odası uyarısı',
      body: [
        'Ders odasına her girişte hatırlatılır: platforma derslerin ve sohbetlerin tüm içeriğini denetlemez; davranıştan, paylaştığınız verilerden ve telif haklarına uymaktan katılımcılar sorumludur. Platformanın güvenlik yükümlülükleri ve şikâyet inceleme hakkı yürürlükte kalır.',
      ],
    },
    {
      title: '6. Bu politikanın değiştirilmesi',
      body: [
        'Bu politika değiştiğinde sürüm numarası artırılır ve yeni sürüm bu sayfada yayımlanır. Bu belge Kullanım Koşullarının ayrılmaz parçasıdır.',
      ],
    },
  ],
}
