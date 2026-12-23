/**
 * Privacy — Məxfilik Siyasəti v1.1 məzmunu (4 dil).
 * AZ — orijinal; EN/RU/TR — etibarlı tərcümələr.
 */

import type { LegalSection } from '../../components/LegalDocPage'

export const PRIVACY_CONTENT: Record<string, LegalSection[]> = {
  az: [
    {
      title: '1. Topladığımız məlumatlar',
      body: [
        'Hesab məlumatları: ad və soyad, e-poçt ünvanı, təsdiqlənmiş mobil telefon nömrəsi (+994, SMS OTP ilə), universitet, bio mətn, könüllü əlavə etdiyiniz profil şəkli.',
        'Platforma məlumatları: əlavə etdiyiniz bacarıqlar, yaratdığınız dərs sorğuları, dərs davamiyyəti qeydləri (qoşulma/çıxma vaxtı), aldığınız və yazdığınız rəylər, dərs materiallarınız, kredit əməliyyatları, hüquqi razılıq qeydləri (sənəd, versiya, tarix).',
        'Texniki məlumatlar: dil seçimi, giriş sessiyası, cookie razılıq seçiminiz. Qeydiyyat və OTP göndərmə zamanı CAPTCHA yoxlaması üçün Cloudflare Turnstile istifadə olunur.',
      ],
    },
    {
      title: '2. TELEFON NÖMRƏSİ — saxlanma və çıxış qaydaları',
      body: [
        'Telefon nömrəniz profildə YOX, ayrıca məxfi cədvəldə saxlanılır. Onu yalnız siz və səlahiyyətli admin görə bilər; başqa istifadəçilər üçün o, heç bir sorğuda görünmür.',
        'Admin nömrənizə YALNIZ üç səbəblə baxa bilər: təhlükəsizlik insidenti, şikayət araşdırması və ya əsaslandırılmış əlaqə ehtiyacı. Hər baxış avtomatik olaraq audit jurnalına yazılır: kim, hansı səbəblə, nə vaxt baxıb. Bu jurnalın özü də yalnız adminlərə açıqdır.',
        'Nömrəniz e-poçt təsdiqi, hesabın təhlükəsizliyi və spamın qarşısının alınması üçün istifadə olunur. Nömrəniz heç vaxt ictimai profildə, rəylərdə və ya analitikada göstərilmir.',
      ],
      legalReview: true,
    },
    {
      title: '3. Məlumatları necə istifadə edirik',
      body: [
        'Məlumatlar hesabın işləməsi, dərslərin təşkili, kredit əməliyyatlarının aparılması, bildirişlərin göndərilməsi və platformanın təhlükəsizliyinin təmin edilməsi üçün istifadə olunur.',
        'E-poçt ünvanınız hesabın təsdiqlənməsi, şifrə bərpası və dərs xatırlatmaları üçün istifadə olunur — reklam göndərilmir.',
        'Hüquqi razılıq qeydləriniz (hansı sənədin hansı versiyasını nə vaxt qəbul etmisiniz) qanuni sübut dəyəri daşıdığı üçün dəyişilməz şəkildə saxlanılır.',
      ],
    },
    {
      title: '4. Analitika və məxfilik',
      body: [
        'Platformanın inkişafı üçün ümumi hadisə statistikası toplanır: qeydiyyatlar, bacarıq axtarışları, dərs sorğuları, tamamlanan dərslər, abunəlik alışları və təqvimə əlavə etmələr.',
        'Analitikada ad, e-poçt, telefon və digər şəxsi məlumatlar ÖTÜRÜLMÜR — yalnız hadisə növü və tarixi saxlanılır.',
        'Analitik hadisələri yalnız cookie razılığında aktivləşir; razılığı geri çəksəniz, yeni hadisələr yazılmır.',
      ],
    },
    {
      title: '5. Cookie razılıq qeydləri',
      body: [
        'Cookie seçiminizin vaxtı, versiyası və seçilmiş kateqoriyalar brauzerinizdə və (giriş etmişsinizsə) hesabınızda saxlanılır. Ətraflı siyahı Cookie Siyasətindədir.',
      ],
    },
    {
      title: '6. Üçüncü tərəf xidmətləri',
      body: [
        'Verilənlər bazası, autentifikasiya və fayl saxlama Supabase; SMS OTP ötürülməsi Supabase-in qoşduğu SMS provayderi (o cümlədən Twilio/Vonage/MessageBird/Textlocal); video dərslər Jitsi Meet; insan yoxlanışı Cloudflare Turnstile; yerləşdirmə Render tərəfindən təmin olunur. Bu xidmətlər yalnız platformanın işləməsi üçün zəruri olan məlumatları alır.',
        'Bu xidmətlərin bir qismi Azərbaycan sərhədlərindən kənarda yerləşə bilər; nömrəniz yalnız OTP çatdırılma məqsədilə onlara ötürülür.',
      ],
      legalReview: true,
    },
    {
      title: '7. Məlumatların saxlanması və təhlükəsizliyi',
      body: [
        'Məlumatlar şifrəli bağlantı (HTTPS) üzərindən ötürülür və Supabase verilənlər bazasında sətir səviyyəli təhlükəsizlik (RLS) qaydaları ilə qorunur.',
        'Bildiriş tarixçəsi avtomatik təmizlənir (oxunmuşlar 7 gün, oxunmamışlar 30 gün sonra). Şübhəli hadisələrin qeydləri təhlükəsizlik auditi üçün saxlanılır.',
        'Verilənlər bazasının müntəzəm ehtiyat nüsxələri saxlanılır; fəlakət halında bərpa planı tətbiq olunur.',
      ],
      legalReview: true,
    },
    {
      title: '8. Sizin hüquqlarınız',
      body: [
        'Profil məlumatlarınızı istənilən vaxt profil səhifəsindən dəyişə bilərsiniz; rəylərinizi redaktə və silə bilərsiniz.',
        'Hesabın silinməsi, telefon nömrənizin silinməsi və ya üzərinizdə saxlanan məlumatlar barədə məlumat almaq istəyiniz üçün platformadaxili şikayət mexanizmindən istifadə edin. Sorğular 30 gün ərzində cavablandırılır. Hesab silinəndə profil, bacarıqlar, rəylər və nömrə qeydləri birlikdə silinir; qanuni qeydlərin (razılıq tarixçəsi, təhlükəsizlik jurnalı) bir qismi qanuni öhdəliklərə uyğun saxlanıla bilər.',
      ],
      legalReview: true,
    },
    {
      title: '9. Uşaqların məxfiliyi',
      body: [
        'Platforma 13 yaşdan kiçik istifadəçilər üçün nəzərdə tutulmayıb. Bu yaş qrupuna aid hesabların aşkarlanması halında məlumatlar silinir.',
      ],
      legalReview: true,
    },
    {
      title: '10. Siyasətin yenilənməsi',
      body: [
        'Bu siyasət vaxtaşırı yenilənir. Maddi dəyişikliklərdə versiya artır və növbəti girişdə yeni versiyanı qəbul etmək tələb olunur.',
      ],
    },
  ],
  en: [
    {
      title: '1. Data we collect',
      body: [
        'Account data: first and last name, email address, verified mobile phone number (+994, via SMS OTP), university, bio text, and the profile photo you add voluntarily.',
        'Platform data: the skills you add, lesson requests you create, attendance records (join/leave times), reviews you receive and write, your lesson materials, credit transactions and legal-consent records (document, version, date).',
        'Technical data: language choice, login session and your cookie-consent choice. Cloudflare Turnstile is used for CAPTCHA checks during registration and OTP sending.',
      ],
    },
    {
      title: '2. PHONE NUMBER — storage and access rules',
      body: [
        'Your phone number is NOT in the profile; it is stored in a separate private table. Only you and an authorised administrator can see it; for other users it never appears in any query.',
        'An administrator can view your number ONLY for three reasons: a security incident, a complaint investigation, or a justified need to contact you. Every access is automatically written to the audit log: who, with what reason and when. That log itself is also visible only to administrators.',
        'Your number is used for email confirmation, account security and spam prevention. Your number is never shown on public profiles, in reviews or in analytics.',
      ],
      legalReview: true,
    },
    {
      title: '3. How we use data',
      body: [
        'Data is used to operate your account, organise lessons, process credit transactions, send notifications and keep the platform secure.',
        'Your email address is used for account confirmation, password recovery and lesson reminders — no advertising is sent.',
        'Your legal-consent records (which document version you accepted and when) are stored immutably because they carry legal evidential value.',
      ],
    },
    {
      title: '4. Analytics and privacy',
      body: [
        'For product development we collect aggregate event statistics: registrations, skill searches, lesson requests, completed lessons, subscription purchases and calendar exports.',
        'Name, email, phone and other personal data are NEVER passed to analytics — only the event type and timestamp are stored.',
        'Analytics events activate only with cookie consent; if you withdraw consent, no new events are written.',
      ],
    },
    {
      title: '5. Cookie consent records',
      body: [
        'The time, version and chosen categories of your cookie decision are stored in your browser and (if you are logged in) in your account. The full list is in the Cookie Policy.',
      ],
    },
    {
      title: '6. Third-party services',
      body: [
        'Database, authentication and file storage — Supabase; SMS OTP delivery — the SMS provider connected to Supabase (including Twilio/Vonage/MessageBird/Textlocal); video lessons — Jitsi Meet; human verification — Cloudflare Turnstile; hosting — Render. These services receive only the data necessary for the platform to function.',
        'Some of these services may be located outside Azerbaijan; your number is transferred to them only for OTP delivery.',
      ],
      legalReview: true,
    },
    {
      title: '7. Data retention and security',
      body: [
        'Data is transmitted over an encrypted connection (HTTPS) and protected by row-level security (RLS) rules in the Supabase database.',
        'Notification history is cleaned automatically (read items after 7 days, unread after 30). Records of suspicious events are kept for the security audit.',
        'Regular database backups are stored; a recovery plan is applied in case of disaster.',
      ],
      legalReview: true,
    },
    {
      title: '8. Your rights',
      body: [
        'You can change your profile data at any time from the profile page; you can edit and delete your reviews.',
        'To delete your account, remove your phone number, or request information about the data held about you, use the in-platform complaint mechanism. Requests are answered within 30 days. When an account is deleted, the profile, skills, reviews and phone records are removed together; some legal records (consent history, security log) may be retained under legal obligations.',
      ],
      legalReview: true,
    },
    {
      title: '9. Children\'s privacy',
      body: [
        'The platform is not intended for users under 13. If accounts belonging to this age group are discovered, the data is deleted.',
      ],
      legalReview: true,
    },
    {
      title: '10. Updates to this policy',
      body: [
        'This policy is updated periodically. For material changes the version increases and acceptance of the new version is required at the next login.',
      ],
    },
  ],
  ru: [
    {
      title: '1. Собираемые данные',
      body: [
        'Данные аккаунта: имя и фамилия, адрес электронной почты, подтверждённый мобильный номер (+994, через SMS OTP), университет, био, добровольно добавленное фото профиля.',
        'Данные платформы: добавленные навыки, созданные запросы на уроки, записи посещаемости (время входа/выхода), полученные и написанные отзывы, материалы уроков, кредитные операции, записи о согласиях (документ, версия, дата).',
        'Технические данные: выбор языка, сессия входа, выбор согласия cookie. Для CAPTCHA при регистрации и отправке OTP используется Cloudflare Turnstile.',
      ],
    },
    {
      title: '2. НОМЕР ТЕЛЕФОНА — хранение и доступ',
      body: [
        'Ваш номер телефона хранится НЕ в профиле, а в отдельной приватной таблице. Его видите только вы и уполномоченный администратор; для других пользователей он не появляется ни в одном запросе.',
        'Администратор может просмотреть ваш номер ТОЛЬКО по трём причинам: инцидент безопасности, рассмотрение жалобы или обоснованная необходимость связаться. Каждый просмотр автоматически записывается в журнал аудита: кто, по какой причине и когда. Этот журнал тоже доступен только администраторам.',
        'Номер используется для подтверждения электронной почты, безопасности аккаунта и защиты от спама. Номер никогда не отображается в публичных профилях, отзывах и аналитике.',
      ],
      legalReview: true,
    },
    {
      title: '3. Как мы используем данные',
      body: [
        'Данные используются для работы аккаунта, организации уроков, проведения кредитных операций, отправки уведомлений и обеспечения безопасности платформы.',
        'Ваш адрес электронной почты используется для подтверждения аккаунта, восстановления пароля и напоминаний об уроках — реклама не рассылается.',
        'Записи о согласиях (какая версия какого документа и когда принята) хранятся неизменяемо, поскольку имеют юридическую доказательную ценность.',
      ],
    },
    {
      title: '4. Аналитика и конфиденциальность',
      body: [
        'Для развития платформы собирается агрегированная статистика событий: регистрации, поиск навыков, запросы уроков, завершённые уроки, покупки подписок и экспорт в календарь.',
        'Имя, электронная почта, телефон и другие личные данные в аналитику НЕ передаются — сохраняются только тип события и время.',
        'Аналитические события активируются только с согласием cookie; при отзыве согласия новые события не записываются.',
      ],
    },
    {
      title: '5. Записи о согласии cookie',
      body: [
        'Время, версия и выбранные категории вашего решения хранятся в браузере и (если вы авторизованы) в аккаунте. Полный список — в Политике cookie.',
      ],
    },
    {
      title: '6. Сторонние сервисы',
      body: [
        'База данных, аутентификация и хранение файлов — Supabase; доставка SMS OTP — SMS-провайдер, подключённый к Supabase (в том числе Twilio/Vonage/MessageBird/Textlocal); видеоуроки — Jitsi Meet; проверка «человек ли вы» — Cloudflare Turnstile; хостинг — Render. Эти сервисы получают только данные, необходимые для работы платформы.',
        'Часть сервисов может располагаться за пределами Азербайджана; ваш номер передаётся им только для доставки OTP.',
      ],
      legalReview: true,
    },
    {
      title: '7. Хранение данных и безопасность',
      body: [
        'Данные передаются по шифрованному соединению (HTTPS) и защищены правилами безопасности на уровне строк (RLS) в базе данных Supabase.',
        'История уведомлений очищается автоматически (прочитанные — через 7 дней, непрочитанные — через 30). Записи о подозрительных событиях хранятся для аудита безопасности.',
        'Регулярные резервные копии базы данных сохраняются; при сбое применяется план восстановления.',
      ],
      legalReview: true,
    },
    {
      title: '8. Ваши права',
      body: [
        'Вы можете изменить данные профиля в любое время на странице профиля; редактировать и удалять свои отзывы.',
        'Для удаления аккаунта, удаления номера телефона или получения информации о хранимых данных используйте внутренний механизм жалоб. Запросы рассматриваются в течение 30 дней. При удалении аккаунта профиль, навыки, отзывы и записи номера удаляются вместе; часть юридических записей (история согласий, журнал безопасности) может сохраняться согласно юридическим обязательствам.',
      ],
      legalReview: true,
    },
    {
      title: '9. Конфиденциальность детей',
      body: [
        'Платформа не предназначена для пользователей младше 13 лет. При обнаружении аккаунтов этой возрастной группы данные удаляются.',
      ],
      legalReview: true,
    },
    {
      title: '10. Обновление политики',
      body: [
        'Политика периодически обновляется. При существенных изменениях версия увеличивается, и принятие новой версии требуется при следующем входе.',
      ],
    },
  ],
  tr: [
    {
      title: '1. Topladığımız veriler',
      body: [
        'Hesap verileri: ad ve soyad, e-posta adresi, doğrulanmış cep numarası (+994, SMS OTP ile), üniversite, biyografi, isteğe bağlı eklediğiniz profil fotoğrafı.',
        'Platforma verileri: eklediğiniz beceriler, oluşturduğunuz ders talepleri, katılım kayıtları (katılma/ayrılma zamanı), aldığınız ve yazdığınız yorumlar, ders materyalleriniz, kredi işlemleri, hukuki onay kayıtları (belge, sürüm, tarih).',
        'Teknik veriler: dil seçimi, giriş oturumu, çerez onay seçiminiz. Kayıt ve OTP gönderiminde CAPTCHA kontrolü için Cloudflare Turnstile kullanılır.',
      ],
    },
    {
      title: '2. TELEFON NUMARASI — saklama ve erişim kuralları',
      body: [
        'Telefon numaranız profilde DEĞİL, ayrı gizli bir tabloda saklanır. Onu yalnızca siz ve yetkili yönetici görebilir; diğer kullanıcılar için hiçbir sorguda görünmez.',
        'Yönetici numaranıza YALNIZCA üç sebeple bakabilir: güvenlik olayı, şikâyet incelemesi veya gerekçeli iletişim ihtiyacı. Her erişim otomatik olarak denetim günlüğüne yazılır: kim, hangi sebeple, ne zaman baktı. Bu günlük de yalnızca yöneticilere açıktır.',
        'Numaranız e-posta doğrulaması, hesap güvenliği ve spam önleme için kullanılır. Numaranız hiçbir zaman herkese açık profilde, yorumlarda veya analizlerde gösterilmez.',
      ],
      legalReview: true,
    },
    {
      title: '3. Verileri nasıl kullanıyoruz',
      body: [
        'Veriler; hesabın çalışması, derslerin organizasyonu, kredi işlemleri, bildirim gönderimi ve platformanın güvenliğinin sağlanması için kullanılır.',
        'E-posta adresiniz hesap doğrulaması, şifre sıfırlama ve ders hatırlatmaları için kullanılır — reklam gönderilmez.',
        'Hukuki onay kayıtlarınız (hangi belgenin hangi sürümünü ne zaman kabul ettiğiniz) hukuki ispat değeri taşıdığından değiştirilemez şekilde saklanır.',
      ],
    },
    {
      title: '4. Analiz ve gizlilik',
      body: [
        'Platformanın gelişimi için toplu olay istatistikleri toplanır: kayıtlar, beceri aramaları, ders talepleri, tamamlanan dersler, abonelik satın alımları ve takvime eklemeler.',
        'Analize ad, e-posta, telefon ve diğer kişisel veriler AKTARILMAZ — yalnızca olay türü ve zaman damgası saklanır.',
        'Analitik olaylar yalnızca çerez onayıyla etkinleşir; onayı geri çekerseniz yeni olay yazılmaz.',
      ],
    },
    {
      title: '5. Çerez onay kayıtları',
      body: [
        'Çerez kararınızın zamanı, sürümü ve seçilen kategorileri tarayıcınızda ve (giriş yaptıysanız) hesabınızda saklanır. Tam liste Çerez Politikasındadır.',
      ],
    },
    {
      title: '6. Üçüncü taraf hizmetler',
      body: [
        'Veritabanı, kimlik doğrulama ve dosya saklama — Supabase; SMS OTP iletimi — Supabase\'in bağladığı SMS sağlayıcısı (Twilio/Vonage/MessageBird/Textlocal dahil); video dersler — Jitsi Meet; insan doğrulaması — Cloudflare Turnstile; barındırma — Render. Bu hizmetler yalnızca platformanın çalışması için gerekli verileri alır.',
        'Bu hizmetlerin bir kısmı Azerbaycan sınırları dışında bulunabilir; numaranız yalnızca OTP teslimi amacıyla onlara iletilir.',
      ],
      legalReview: true,
    },
    {
      title: '7. Verilerin saklanması ve güvenliği',
      body: [
        'Veriler şifreli bağlantı (HTTPS) üzerinden iletilir ve Supabase veritabanında satır düzeyi güvenlik (RLS) kurallarıyla korunur.',
        'Bildirim geçmişi otomatik temizlenir (okunanlar 7 gün, okunmayanlar 30 gün sonra). Şüpheli olay kayıtları güvenlik denetimi için saklanır.',
        'Veritabanının düzenli yedekleri saklanır; felaket durumunda kurtarma planı uygulanır.',
      ],
      legalReview: true,
    },
    {
      title: '8. Haklarınız',
      body: [
        'Profil verilerinizi dilediğiniz zaman profil sayfasından değiştirebilirsiniz; yorumlarınızı düzenleyip silebilirsiniz.',
        'Hesabınızı silmek, telefon numaranızı silmek veya hakkınızda tutulan veriler hakkında bilgi almak için platforma içi şikâyet mekanizmasını kullanın. Talepler 30 gün içinde yanıtlanır. Hesap silindiğinde profil, beceriler, yorumlar ve numara kayıtları birlikte silinir; hukuki kayıtların (onay geçmişi, güvenlik günlüğü) bir bölümü yasal yükümlülüklere uygun olarak saklanabilir.',
      ],
      legalReview: true,
    },
    {
      title: '9. Çocukların gizliliği',
      body: [
        'Platforma 13 yaşından küçük kullanıcılar için tasarlanmamıştır. Bu yaş grubuna ait hesaplar tespit edilirse veriler silinir.',
      ],
      legalReview: true,
    },
    {
      title: '10. Politikanın güncellenmesi',
      body: [
        'Bu politika dönemsel olarak güncellenir. Önemli değişikliklerde sürüm artar ve sonraki girişte yeni sürümün kabulü istenir.',
      ],
    },
  ],
}
