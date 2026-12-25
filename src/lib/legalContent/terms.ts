/**
 * Terms — İstifadə Şərtləri v1.1 məzmunu (4 dil).
 * AZ mətn sənədin orijinalıdır (docs/legal-review-checklist.md-yə uyğun).
 * EN/RU/TR — etibarlı tərcümələr; legalReview bayraqları bütün dillərdə eyni.
 * [⚖] = hüquqi yoxlama tələb edən maddə.
 */

import type { LegalSection } from '../../components/LegalDocPage'

export const TERMS_CONTENT: Record<string, LegalSection[]> = {
  az: [
    {
      title: '1. Xidmətin mahiyyəti',
      body: [
        'Of Course — gənclərin bilik və bacarıqlarını paylaşdığı kredit əsaslı mübadilə platformasıdır. Platformada istifadəçilər həm öyrənən, həm də öyrədən rolunda iştirak edə bilərlər.',
        'Kreditlər rəsmi valyuta DEYİL, pul vahidi DEYİL və real ödəniş vasitəsi kimi qəbul olunmur. Kreditlər yalnız platforma daxilində dərs mübadiləsi üçün istifadə olunur və nağdlaşdırıla bilməz.',
      ],
    },
    {
      title: '2. Hesab, qeydiyyat və TELEFON TƏSDİQİ',
      body: [
        'Hesab yaratmaq üçün etibarlı e-poçt ünvanı və şifrə tələb olunur. E-poçt ünvanınızı təsdiqləməlisiniz.',
        'Qeydiyyat eyni zamanda Azərbaycan (+994) mobil nömrəsinin SMS OTP kodu ilə təsdiqini tələb edir. Telefon təsdiqlənməyən hesab tam aktivləşmir: dərs sorğusu yaratmaq, sorğuları qəbul etmək və kredit/abunəlik əməliyyatları aparmaq mümkün deyil. Mövcud istifadəçilər növbəti girişdə nömrələrini əlavə edib təsdiqləyirlər.',
        'Bir mobil nömrə yalnız bir hesaba bağlana bilər. Hər istifadəçi yalnız bir hesab yarada bilər; saxta, təkrar və ya başqasının adından açılmış hesablar admin tərəfindən dayandırıla bilər.',
        'Şifrənizin məxfiliyini qorumaq sizin məsuliyyətinizdir. Hesabınızdan başqa şəxs tərəfindən istifadə olunduğunu görsəniz, dərhal bizə bildirin.',
      ],
      legalReview: true,
    },
    {
      title: '3. İctimaiyyət üçün açıq profil',
      body: [
        'Adınız, profil şəkliniz, bio mətniniz, əlavə etdiyiniz bacarıqlar və aldığınız dərs rəyləri platformanın digər istifadəçilərinə görünür.',
        'Telefon nömrəniz profilinizdə GÖSTƏRİLMİR: o, yalnız təsdiq məqsədilə saxlanılır və yalnız səlahiyyətli admin tərəfindən, təhlükəsizlik insidenti və ya şikayət araşdırması zamanı, hər baxış jurnala yazılmaqla baxıla bilər (ətraflı: Məxfilik Siyasəti).',
      ],
    },
    {
      title: '4. Dərslər, dərs otağı və davranış qaydaları',
      body: [
        'Video dərslərdə iştirak edən hər iki tərəf bir-birinə hörmət göstərməlidir. Təhqir, təhdid, narahatedici davranış, diskriminasiya və uyğunsuz məzmun qadağandır (İcma Qaydaları).',
        'Dərs otağına daxil olarkən göstərilən bildirişə əsasən: platforma dərslərin və dərs otağı söhbətlərinin bütün məzmununa nəzarət etmir; davranışa, paylaşdığınız məlumata və müəllif hüquqlarına riayətə görə məsuliyyət iştirakçılara aiddir. Platformanın təhlükəsizlik öhdəlikləri və şikayət araşdırma hüququ qüvvədə qalır.',
        'Dərs otağında icazəsiz səs, video və ekran yazısı almaq qadağandır. Qaydaları pozan iştirakçılar barədə şikayət göndərilə bilər və admin müvafiq tədbir görür.',
      ],
      legalReview: true,
    },
    {
      title: '5. Dərs materialları (PDF daxil)',
      body: [
        'Müəllim dərs üçün qeydlər, keçidlər, ev tapşırıqları və PDF fayllar əlavə edə bilər. Materiallar yalnız həmin dərsin iştirakçılarına görünür; müəllif öz materialını yeniləyə və silə bilər.',
        'PDF yükləmə limiti və fayl növü yoxlamaları tətbiq olunur; müəllif hüququ ilə qorunan məzmunu icazəsiz yükləmək qadağandır (Müəllif Hüququ Siyasəti).',
      ],
    },
    {
      title: '6. Kredit sistemi',
      body: [
        'Qeydiyyatdan keçən hər yeni istifadəçi başlanğıc hədiyyə olaraq dərhal 3 saatlıq kredit alır. Dərs verdikdə kredit qazanırsınız, dərs aldığınızda xərcləyirsiniz.',
        'Kredit balansı mənfiyə düşə bilməz. Dərs sorğusu yaratmaq üçün balansınız sorğunun müddətindən az olmamalıdır.',
        'Kredit köçürməsi dərsin avtomatik tamamlanmasından sonra və yalnız bir dəfə həyata keçirilir. Mübahisəli hallarda kredit köçürməsi müvəqqəti dayandırılır və admin qərarı gözləyir.',
      ],
    },
    {
      title: '7. Abunəlik və ləğv',
      body: [
        'Platforma Freemium (pulsuz), Premium və Premium Plus paketləri təklif edir. Paketlər fərqli kredit bonusları və aktiv bacarıq limitləri verir.',
        'Abunəliyi istənilən vaxt ləğv edə bilərsiniz; ləğv cari ödəniş dövrünün sonunda qüvvəyə minir. Ödəniş uğursuz olarsa, hesab avtomatik Freemium-a keçir.',
      ],
    },
    {
      title: '8. Platforma rəyləri',
      body: [
        'Giriş etmiş istifadəçilər platforma haqqında 1-5 ulduzla qiymətləndirmə və rəy yazmaq imkanına malikdir; hər istifadəçi yalnız bir rəy saxlayır və onu redaktə edə/silə bilər.',
        'Rəylər real hesablardan gəlir; şəxsi məlumatlar rəylərdə göstərilmir. Qaydalara zidd rəylər admin tərəfindən səbəb göstərilməklə gizlədilə bilər.',
      ],
    },
    {
      title: '9. Cookie və razılıqlar',
      body: [
        'Platforma zəruri, funksional və analitik kukilərdən istifadə edir; qeyri-zəruri kateqoriyalar yalnız sizin razılığınızla aktivləşir. Ətraflı: Cookie Siyasəti və "Cookie tənzimləmələri" bölməsi.',
        'Qeydiyyat və sənəd versiyaları dəyişdikdə yeni versiyaya razılıq tələb olunur; razılıq verməmək halında hesabdan istifadə dayandırıla bilər.',
      ],
    },
    {
      title: '10. Yaş həddi və azyaşlıların qorunması',
      body: [
        'Platformadan istifadə üçün minimum yaş 13-dür. 18 yaşından kiçik istifadəçilər valideyn və ya qanuni nümayəndənin razılığı ilə platformadan istifadə etməlidirlər.',
        'Azyaşlılara qarşı hər hansı şübhəli davranış dərhal aşkarlanaraq hesab dayandırılır və müvafiq orqanlara bildirilir.',
      ],
      legalReview: true,
    },
    {
      title: '11. Şikayətlər və mübahisələr',
      body: [
        'İstifadəçi profillərini, dərs iştirakçılarını, materialları və rəyləri şikayət edə bilərsiniz. Şikayətlər admin panelində nəzərdən keçirilir; qərarlar admin qeydləri ilə saxlanılır (Şikayətlər və Təhlükəsizlik Siyasəti).',
        'Dərsin keyfiyyəti ilə bağlı mübahisə halında admin hər iki tərəfin davamiyyət məlumatlarını nəzərə alaraq kreditin köçürülməsi və ya geri qaytarılması barədə qərar verir.',
      ],
    },
    {
      title: '12. Məsuliyyətin məhdudlaşdırılması',
      body: [
        'Of Course dərslərin keyfiyyətinə, tərəflər arası razılaşmaların icrasına və istifadəçilərin bir-birlərinə qarşı davranışlarına görə məsuliyyət daşımır.',
        'Platforma "olduğu kimi" təqdim olunur; fasiləsiz işləmə təmin edilmir. Texniki nasazlıqlar nəticəsində yaranan itkilər üçün platformanın məsuliyyəti hesabınızdakı kredit həcmi ilə məhdudlaşır.',
      ],
      legalReview: true,
    },
    {
      title: '13. Şərtlərin dəyişdirilməsi',
      body: [
        'Bu şərtlər vaxtaşırı yenilənə bilər. Maddi dəyişikliklərdə versiya artırılır və növbəti girişdə yeni versiyanı qəbul etmək tələb olunur; qəbul etməyən istifadəçilər hesabdan istifadəni dayandıra bilərlər.',
        'Bu şərtlərlə bağlı suallarınız üçün platformadaxili şikayət mexanizmindən istifadə edə bilərsiniz.',
      ],
    },
  ],
  en: [
    {
      title: '1. Nature of the service',
      body: [
        'Of Course is a credit-based exchange platform where young people share knowledge and skills. Users can take part both as learners and as teachers.',
        'Credits are NOT official currency, NOT money and are not accepted as a means of payment. Credits are used only for lesson exchange within the platform and cannot be cashed out.',
      ],
    },
    {
      title: '2. Account, registration and PHONE VERIFICATION',
      body: [
        'Creating an account requires a valid email address and a password. You must confirm your email address.',
        'Registration also requires confirmation of an Azerbaijani (+994) mobile number via SMS OTP. An unverified phone means the account is not fully activated: creating lesson requests, accepting requests and credit/subscription operations are unavailable. Existing users add and verify their numbers at the next login.',
        'One mobile number can be linked to one account only. Each user may create one account only; fake, duplicate or impersonated accounts may be suspended by the administration.',
        'Protecting your password is your responsibility. If you notice your account being used by someone else, notify us immediately.',
      ],
      legalReview: true,
    },
    {
      title: '3. Public profile',
      body: [
        'Your name, profile photo, bio, the skills you add and the lesson reviews you receive are visible to other users of the platform.',
        'Your phone number is NOT shown on your profile: it is stored for verification purposes only and can be viewed only by an authorised administrator during a security incident or a complaint investigation, with every access written to an audit log (see: Privacy Policy).',
      ],
    },
    {
      title: '4. Lessons, the lesson room and conduct rules',
      body: [
        'Both participants of a video lesson must treat each other with respect. Insults, threats, harassing behaviour, discrimination and inappropriate content are prohibited (Community Guidelines).',
        'As stated in the notice shown when joining the lesson room: the platform does not monitor all content of lessons and lesson-room chats; responsibility for conduct, the data you share and copyright compliance lies with participants. The platform\'s security obligations and the right to investigate complaints remain in force.',
        'Recording audio, video or the screen inside the lesson room without permission is prohibited. Rule violations can be reported and the administration takes appropriate action.',
      ],
      legalReview: true,
    },
    {
      title: '5. Lesson materials (including PDF)',
      body: [
        'A teacher can add notes, links, homework and PDF files for a lesson. Materials are visible only to that lesson\'s participants; the author can update and delete their own materials.',
        'PDF upload limits and file-type checks are enforced; uploading copyright-protected content without permission is prohibited (Copyright Policy).',
      ],
    },
    {
      title: '6. Credit system',
      body: [
        'Every newly registered user immediately receives 3 hours of credit as a starting gift. You earn credits by teaching and spend them when taking lessons.',
        'The credit balance cannot go negative. To create a lesson request your balance must be at least the duration of the request.',
        'The credit transfer happens after the lesson is auto-completed and only once. In disputed cases the transfer is paused until an administrative decision.',
      ],
    },
    {
      title: '7. Subscriptions and cancellation',
      body: [
        'The platform offers Freemium (free), Premium and Premium Plus plans. Plans provide different credit bonuses and active-skill limits.',
        'You can cancel your subscription at any time; cancellation takes effect at the end of the current billing period. If a payment fails, the account automatically moves to Freemium.',
      ],
    },
    {
      title: '8. Platform reviews',
      body: [
        'Logged-in users can rate the platform with 1-5 stars and write a review; each user keeps one review and can edit or delete it.',
        'Reviews come from real accounts; personal data is not shown in reviews. Reviews that violate the rules can be hidden by the administration with a stated reason.',
      ],
    },
    {
      title: '9. Cookies and consents',
      body: [
        'The platform uses essential, functional and analytics cookies; non-essential categories are activated only with your consent. See the Cookie Policy and the "Cookie settings" section.',
        'When registration and document versions change, consent to the new version is required; refusal may result in suspension of account use.',
      ],
    },
    {
      title: '10. Minimum age and protection of minors',
      body: [
        'The minimum age to use the platform is 13. Users under 18 must use the platform with the consent of a parent or legal guardian.',
        'Any suspicious behaviour towards minors is detected immediately: the account is suspended and the relevant authorities are notified.',
      ],
      legalReview: true,
    },
    {
      title: '11. Complaints and disputes',
      body: [
        'You can report user profiles, lesson participants, materials and reviews. Complaints are reviewed in the admin panel; decisions are stored with administrative notes (Reporting & Safety Policy).',
        'In a lesson-quality dispute the administration considers attendance data of both parties and decides on transferring or refunding the credit.',
      ],
    },
    {
      title: '12. Limitation of liability',
      body: [
        'Of Course is not liable for the quality of lessons, the performance of agreements between parties, or users\' behaviour towards each other.',
        'The platform is provided "as is"; uninterrupted operation is not guaranteed. For losses caused by technical failures the platform\'s liability is limited to the amount of credits in your account.',
      ],
      legalReview: true,
    },
    {
      title: '13. Changes to these terms',
      body: [
        'These terms may be updated over time. For material changes the version number increases and acceptance of the new version is required at the next login; users who do not accept can stop using the account.',
        'For questions about these terms use the in-platform complaint mechanism.',
      ],
    },
  ],
  ru: [
    {
      title: '1. Суть сервиса',
      body: [
        'Of Course — платформа обмена на основе кредитов, где молодёжь делится знаниями и навыками. Пользователи могут участвовать и как изучающие, и как преподаватели.',
        'Кредиты НЕ являются официальной валютой, НЕ являются деньгами и не принимаются как средство платежа. Кредиты используются только для обмена уроками внутри платформы и не могут быть обналичены.',
      ],
    },
    {
      title: '2. Аккаунт, регистрация и ПОДТВЕРЖДЕНИЕ ТЕЛЕФОНА',
      body: [
        'Для создания аккаунта требуются действующий адрес электронной почты и пароль. Адрес электронной почты необходимо подтвердить.',
        'Регистрация также требует подтверждения мобильного номера Азербайджана (+994) через SMS OTP. Неподтверждённый телефон означает, что аккаунт полностью не активирован: создание запросов на уроки, приём запросов и кредитные/подписочные операции недоступны. Существующие пользователи добавляют и подтверждают номер при следующем входе.',
        'Один мобильный номер привязывается только к одному аккаунту. Каждый пользователь может создать только один аккаунт; поддельные, повторные или созданные от чужого имени аккаунты могут быть приостановлены администрацией.',
        'Защита пароля — ваша ответственность. Если вы заметили, что аккаунтом пользуется кто-то другой, немедленно сообщите нам.',
      ],
      legalReview: true,
    },
    {
      title: '3. Публичный профиль',
      body: [
        'Ваше имя, фото профиля, био, добавленные навыки и полученные отзывы об уроках видны другим пользователям платформы.',
        'Ваш номер телефона НЕ отображается в профиле: он хранится только для подтверждения и может быть просмотрен только уполномоченным администратором при инциденте безопасности или рассмотрении жалобы, причём каждый просмотр записывается в журнал аудита (подробнее: Политика конфиденциальности).',
      ],
    },
    {
      title: '4. Уроки, комната урока и правила поведения',
      body: [
        'Оба участника видеоурока должны относиться друг к другу с уважением. Оскорбления, угрозы, домогающееся поведение, дискриминация и недопустимый контент запрещены (Правила сообщества).',
        'Согласно уведомлению при входе в комнату урока: платформа не контролирует всё содержание уроков и чатов комнаты; ответственность за поведение, публикуемые данные и соблюдение авторских прав несут участники. Обязательства платформы по безопасности и право расследовать жалобы остаются в силе.',
        'Записывать звук, видео или экран в комнате урока без разрешения запрещено. О нарушителях можно сообщить, и администрация принимает меры.',
      ],
      legalReview: true,
    },
    {
      title: '5. Материалы уроков (включая PDF)',
      body: [
        'Преподаватель может добавлять заметки, ссылки, домашние задания и PDF-файлы. Материалы видны только участникам данного урока; автор может обновлять и удалять свои материалы.',
        'Действуют лимиты загрузки PDF и проверка типов файлов; загрузка защищённого авторским правом контента без разрешения запрещена (Политика авторского права).',
      ],
    },
    {
      title: '6. Кредитная система',
      body: [
        'Каждый новый зарегистрированный пользователь сразу получает 3 часа кредита в качестве стартового подарка. Преподавая — зарабатываете кредиты, изучая — тратите.',
        'Кредитный баланс не может быть отрицательным. Для создания запроса на урок баланс должен покрывать длительность запроса.',
        'Перевод кредита происходит после автозавершения урока и только один раз. В спорных случаях перевод приостанавливается до решения администрации.',
      ],
    },
    {
      title: '7. Подписки и отмена',
      body: [
        'Платформа предлагает тарифы Freemium (бесплатный), Premium и Premium Plus. Тарифы дают разные кредитные бонусы и лимиты активных навыков.',
        'Отменить подписку можно в любое время; отмена вступает в силу в конце текущего расчётного периода. При неоплате аккаунт автоматически переводится на Freemium.',
      ],
    },
    {
      title: '8. Отзывы о платформе',
      body: [
        'Авторизованные пользователи могут оценить платформу 1-5 звёздами и написать отзыв; у каждого пользователя один отзыв, который можно изменить или удалить.',
        'Отзывы приходят от реальных аккаунтов; личные данные в отзывах не публикуются. Нарушающие правила отзывы могут быть скрыты администрацией с указанием причины.',
      ],
    },
    {
      title: '9. Cookie и согласия',
      body: [
        'Платформа использует обязательные, функциональные и аналитические cookie; необязательные категории активируются только с вашего согласия. Подробнее: Политика cookie и раздел «Настройки cookie».',
        'При изменении регистрации и версий документов требуется согласие с новой версией; отказ может привести к приостановке использования аккаунта.',
      ],
    },
    {
      title: '10. Возрастное ограничение и защита несовершеннолетних',
      body: [
        'Минимальный возраст для использования платформы — 13 лет. Пользователи младше 18 лет должны использовать платформу с согласия родителя или законного представителя.',
        'Любое подозрительное поведение в отношении несовершеннолетних немедленно выявляется: аккаунт приостанавливается, соответствующие органы уведомляются.',
      ],
      legalReview: true,
    },
    {
      title: '11. Жалобы и споры',
      body: [
        'Вы можете пожаловаться на профили пользователей, участников уроков, материалы и отзывы. Жалобы рассматриваются в админ-панели; решения сохраняются с административными заметками (Политика жалоб и безопасности).',
        'В споре о качестве урока администрация учитывает данные посещаемости обеих сторон и решает вопрос о переводе или возврате кредита.',
      ],
    },
    {
      title: '12. Ограничение ответственности',
      body: [
        'Of Course не несёт ответственности за качество уроков, исполнение договорённостей между сторонами и поведение пользователей друг к другу.',
        'Платформа предоставляется «как есть»; бесперебойная работа не гарантируется. Ответственность платформы за потери из-за технических сбоев ограничена объёмом кредитов на вашем аккаунте.',
      ],
      legalReview: true,
    },
    {
      title: '13. Изменение условий',
      body: [
        'Эти условия могут периодически обновляться. При существенных изменениях номер версии увеличивается, и принятие новой версии требуется при следующем входе; несогласные пользователи могут прекратить использование аккаунта.',
        'По вопросам, связанным с этими условиями, используйте внутренний механизм жалоб платформы.',
      ],
    },
  ],
  tr: [
    {
      title: '1. Hizmetin mahiyeti',
      body: [
        'Of Course, gençlerin bilgi ve becerilerini paylaştığı kredi tabanlı bir takas platformasıdır. Platformada kullanıcılar hem öğrenen hem de öğreten rolünde yer alabilir.',
        'Krediler resmî para birimi DEĞİLDİR, para değildir ve ödeme aracı olarak kabul edilmez. Krediler yalnızca platforma içi ders takası için kullanılır ve nakde çevrilemez.',
      ],
    },
    {
      title: '2. Hesap, kayıt ve TELEFON DOĞRULAMASI',
      body: [
        'Hesap oluşturmak için geçerli bir e-posta adresi ve şifre gerekir. E-posta adresinizi doğrulamanız gerekir.',
        'Kayıt aynı zamanda Azerbaycan (+994) cep numarasının SMS OTP ile doğrulanmasını gerektirir. Telefonu doğrulanmamış hesap tam etkinleşmez: ders talebi oluşturma, talepleri kabul etme ve kredi/abonelik işlemleri yapılamaz. Mevcut kullanıcılar sonraki girişte numaralarını ekleyip doğrular.',
        'Bir cep numarası yalnızca bir hesaba bağlanabilir. Her kullanıcı yalnızca bir hesap oluşturabilir; sahte, mükerrer veya başkası adına açılan hesaplar yönetim tarafından askıya alınabilir.',
        'Şifrenizin gizliliğini korumak sizin sorumluluğunuzdur. Hesabınızın başkası tarafından kullanıldığını görürseniz derhal bize bildirin.',
      ],
      legalReview: true,
    },
    {
      title: '3. Herkese açık profil',
      body: [
        'Adınız, profil fotoğrafınız, biyografiniz, eklediğiniz beceriler ve aldığınız ders yorumları platformadaki diğer kullanıcılara görünür.',
        'Telefon numaranız profilinizde GÖSTERİLMEZ: yalnızca doğrulama amacıyla saklanır ve yalnızca yetkili yönetici tarafından, güvenlik olayı veya şikâyet incelemesi sırasında, her erişim günlüğe yazılmak suretiyle görülebilir (ayrıntı: Gizlilik Politikası).',
      ],
    },
    {
      title: '4. Dersler, ders odası ve davranış kuralları',
      body: [
        'Video derse katılan iki taraf da birbirine saygı göstermelidir. Hakaret, tehdit, rahatsız edici davranış, ayrımcılık ve uygunsuz içerik yasaktır (Topluluk Kuralları).',
        'Ders odasına girişte gösterilen bildirim uyarınca: platforma derslerin ve ders odası sohbetlerinin tüm içeriğini denetlemez; davranıştan, paylaştığınız verilerden ve telif haklarına uymaktan katılımcılar sorumludur. Platformanın güvenlik yükümlülükleri ve şikâyet inceleme hakkı yürürlükte kalır.',
        'Ders odasında izinsiz ses, video ve ekran kaydı almak yasaktır. Kural ihlalleri bildirilebilir ve yönetim gerekli önlemi alır.',
      ],
      legalReview: true,
    },
    {
      title: '5. Ders materyalleri (PDF dahil)',
      body: [
        'Öğretmen ders için notlar, bağlantılar, ödevler ve PDF dosyaları ekleyebilir. Materyaller yalnızca o dersin katılımcılarına görünür; yazar kendi materyalini güncelleyip silebilir.',
        'PDF yükleme limitleri ve dosya türü kontrolleri uygulanır; telifle korunan içeriği izinsiz yüklemek yasaktır (Telif Hakkı Politikası).',
      ],
    },
    {
      title: '6. Kredi sistemi',
      body: [
        'Kayıt olan her yeni kullanıcı başlangıç hediyesi olarak anında 3 saatlik kredi alır. Ders verirken kredi kazanırsınız, ders alırken harcarsınız.',
        'Kredi bakiyesi negatife düşemez. Ders talebi oluşturmak için bakiyeniz talebin süresinden az olmamalıdır.',
        'Kredi transferi ders otomatik tamamlandıktan sonra ve yalnızca bir kez yapılır. İhtilaflı durumlarda transfer yönetim kararı beklemek üzere duraklatılır.',
      ],
    },
    {
      title: '7. Abonelik ve iptal',
      body: [
        'Platforma Freemium (ücretsiz), Premium ve Premium Plus paketleri sunar. Paketler farklı kredi bonusları ve etkin beceri limitleri sağlar.',
        'Aboneliği dilediğiniz zaman iptal edebilirsiniz; iptal cari fatura döneminin sonunda geçerli olur. Ödeme başarısız olursa hesap otomatik Freemium\'a geçer.',
      ],
    },
    {
      title: '8. Platforma yorumları',
      body: [
        'Giriş yapmış kullanıcılar platformayı 1-5 yıldızla değerlendirip yorum yazabilir; her kullanıcı yalnızca bir yorum tutar ve onu düzenleyebilir/silebilir.',
        'Yorumlar gerçek hesaplardan gelir; kişisel veriler yorumlarda gösterilmez. Kurallara aykırı yorumlar gerekçe belirtilerek yönetim tarafından gizlenebilir.',
      ],
    },
    {
      title: '9. Çerezler ve onaylar',
      body: [
        'Platforma zorunlu, işlevsel ve analitik çerezler kullanır; zorunlu olmayan kategoriler yalnızca sizin onayınızla etkinleşir. Ayrıntı: Çerez Politikası ve "Çerez ayarları" bölümü.',
        'Kayıt ve belge sürümleri değiştiğinde yeni sürüme onay gerekir; onay vermemek halinde hesabın kullanımı durdurulabilir.',
      ],
    },
    {
      title: '10. Yaş sınırı ve reşit olmayanların korunması',
      body: [
        'Platformayı kullanmak için asgari yaş 13\'tür. 18 yaşından küçük kullanıcılar ebeveyn veya yasal temsilci onayıyla platformayı kullanmalıdır.',
        'Reşit olmayanlara yönelik herhangi bir şüpheli davranış derhal tespit edilir; hesap askıya alınır ve ilgili mercilere bildirilir.',
      ],
      legalReview: true,
    },
    {
      title: '11. Şikâyetler ve uyuşmazlıklar',
      body: [
        'Kullanıcı profillerini, ders katılımcılarını, materyalleri ve yorumları şikâyet edebilirsiniz. Şikâyetler yönetim panelinde incelenir; kararlar yönetim notlarıyla saklanır (Şikâyet ve Güvenlik Politikası).',
        'Ders kalitesiyle ilgili uyuşmazlıkta yönetim iki tarafın katılım verilerini dikkate alarak kredinin aktarılması veya iadesi hakkında karar verir.',
      ],
    },
    {
      title: '12. Sorumluluğun sınırlanması',
      body: [
        'Of Course derslerin kalitesinden, taraflar arası anlaşmaların ifasından ve kullanıcıların birbirine karşı davranışlarından sorumlu değildir.',
        'Platforma "olduğu gibi" sunulur; kesintisiz çalışma garanti edilmez. Teknik arızalardan doğan kayıplar için platformanın sorumluluğu hesabınızdaki kredi tutarıyla sınırlıdır.',
      ],
      legalReview: true,
    },
    {
      title: '13. Koşulların değiştirilmesi',
      body: [
        'Bu koşullar zaman zaman güncellenebilir. Önemli değişikliklerde sürüm numarası artırılır ve sonraki girişte yeni sürümün kabulü istenir; kabul etmeyen kullanıcılar hesabı kullanmayı bırakabilir.',
        'Bu koşullarla ilgili sorularınız için platforma içi şikâyet mekanizmasını kullanabilirsiniz.',
      ],
    },
  ],
}
