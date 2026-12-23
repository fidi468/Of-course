/**
 * CookiePolicy — Cookie Siyasəti v1.0 məzmunu (4 dil).
 * AZ — orijinal; EN/RU/TR — etibarlı tərcümələr.
 */

import type { LegalSection } from '../../components/LegalDocPage'

export const COOKIE_CONTENT: Record<string, LegalSection[]> = {
  az: [
    {
      title: '1. Kukilər nədir?',
      body: [
        'Kuki — veb-saytın brauzerinizdə (və ya brauzerin yerli yaddaşında) saxladığı kiçik mətn fayllarıdır. Onlar saytın düzgün işləməsini, seçimlərinizi xatırlamasını və istifadə təcrübəsini yaxşılaşdırmasını təmin edir.',
        'Of Course daxil ola bilməyiniz üçün mütləq zəruri olan kukilərdən başqa heç bir qeyri-zəruri kuki sizin razılığınız olmadan aktivləşdirilmir. Bu razılığı ilk səfərdə göstərilən bannerdə verirsiniz və istənilən vaxt "Cookie tənzimləmələri" bölməsindən dəyişə bilərsiniz.',
      ],
    },
    {
      title: '2. Kateqoriyalar',
      body: [
        'Zəruri (Essential) kukilər — deaktiv edilə bilməz. Bunlar: giriş sessiyasının idarə olunması (Supabase Auth), təhlükəsizlik yoxlamaları (CAPTCHA, sürə limiti), hüquqi razılıq qeydlərinizin saxlanması və səhifədaxili yönləndirmələrin yadda saxlanması.',
        'Funksional (Functional) yaddaş — razılıq verəndə aktivləşir: aydın/qaranlıq tema seçimi, dil seçimi, Bilo köməkçisinin irəliləyişi, brauzer bildirişləri üstünlüyü. Razılıq olmadan bu seçimləri istifadə etsəniz, onlar yalnız cari sessiya üçün yadda saxlanılır və brauzeri bağlayan kimi silinir.',
        'Analitik (Analytics) — razılıq verəndə aktivləşir: saytın hansı bölmələrinin istifadə olunduğunu öyrənmək üçün hadisə sayğları (məsələn, qeydiyyat, axtarış). Analitikada telefon, e-poçt və digər şəxsi məlumatlar işlənmir.',
      ],
    },
    {
      title: '3. Yadda saxlanan elementlərin tam siyahısı',
      body: [
        'ofcourse-cookie-consent (zəruri) — razılıq qeydiniz: versiya, seçilmiş kateqoriyalar, qərar vaxtı. Sizin seçimlərinizi tətbiq etmək üçün lazımdır; silinərsə banner yenidən göstərilir.',
        'Supabase Auth sessiya kukiləri (zəruri) — hesabınıza daxil olma vəziyyətini qoruyur, yalnız icazə verilmiş əməliyyatların icrasına imkan verir.',
        'Tema və dil seçimi (funksional) — ofcourse-theme və i18next_lng elementləri seçimlərinizi xatırlayır; razılıq verəndə brauzerdə saxlanılır.',
        'Bilo və səyahət irəliləyişi (funksional) — köməkçi məsləhətləri bir dəfə göstərməmək üçün irəliləyiş qeydi.',
        'ofcourse-spa-dest (zəruri, sessiya bitəndə silinir) — dərin keçid linklərinin düzgün açılması üçün yönləndirmə yaddaşı.',
      ],
    },
    {
      title: '4. Razılığın idarə olunması',
      body: [
        'İlk səfərdə 3 seçim təklif olunur: bütün kukiləri qəbul etmək, yalnız zəruriləri saxlamaq və ya kateqoriyaları bir-bir seçmək. "Yalnız zəruri" seçimi qeyri-zəruri kateqoriyaları deaktiv etməklə bərabər tutulur — imtina heç vaxt gizli variant deyil.',
        'Seçiminizi sonradan dəyişmək üçün istənilən vaxt "Cookie tənzimləmələri" səhifəsindən istifadə edin. Razılığın versiyası, vaxtı və seçilmiş kateqoriyalar hesabınızda da saxlanılır (giriş etmişsinizsə) — bu qeydlər Məxfilik Siyasətimizə uyğun işlənir.',
        'Bu siyasət dəyişəndə versiya nömrəsi artırılır və qeyri-zəruri kukilərin istifadəsi üçün lazımi hallarda yenidən razılıq istənilir.',
      ],
      legalReview: true,
    },
    {
      title: '5. Üçüncü tərəf kukiləri',
      body: [
        'Video dərs otaqları Jitsi Meet (meet.jit.si) tərəfindən təmin olunur. Dərs otağına qoşulanda Jitsi öz texniki kukilərini və yerli yaddaş elementlərini istifadə edə bilər — bunlar Of Course-un nəzarətində deyil, Jitsi-nin öz məxfilik qaydalarına tabedir.',
        'CAPTCHA (aktivdirsə) Cloudflare Turnstile tərəfindən təmin olunur və avtomatik istifadəni ayırd etmək üçün zəruri texniki məlumatlar ötürülür.',
      ],
      legalReview: true,
    },
    {
      title: '6. Bu siyasətin dəyişdirilməsi',
      body: [
        'Bu sənəd vaxtaşırı yenilənə bilər. Hazırkı versiya həmişə bu səhifədə yayımlanır. Suallarınız üçün platformadaxili şikayət və əlaqə kanallarından istifadə edə bilərsiniz.',
      ],
    },
  ],
  en: [
    {
      title: '1. What are cookies?',
      body: [
        'Cookies are small text files a website stores in your browser (or the browser\'s local storage). They keep the site working correctly, remember your choices and improve the experience.',
        'Of Course does not activate any non-essential cookie without your consent except the ones strictly required for you to log in. You give this consent in the banner shown on your first visit and can change it any time in the "Cookie settings" section.',
      ],
    },
    {
      title: '2. Categories',
      body: [
        'Essential cookies — cannot be disabled. They cover: login session management (Supabase Auth), security checks (CAPTCHA, rate limits), storage of your legal-consent records and saving in-page navigation state.',
        'Functional storage — activates with consent: light/dark theme choice, language choice, the Bilo assistant\'s progress, browser-notification preference. Without consent these choices are kept only for the current session and are deleted when you close the browser.',
        'Analytics — activates with consent: event counters to learn which parts of the site are used (e.g. registrations, searches). Analytics never processes phone, email or other personal data.',
      ],
    },
    {
      title: '3. Full list of stored items',
      body: [
        'ofcourse-cookie-consent (essential) — your consent record: version, chosen categories, decision time. Needed to apply your choices; if removed, the banner shows again.',
        'Supabase Auth session cookies (essential) — keep your logged-in state and allow only authorised operations.',
        'Theme and language choice (functional) — ofcourse-theme and i18next_lng remember your preferences; stored in the browser with consent.',
        'Bilo and tour progress (functional) — a progress record so assistant tips are shown only once.',
        'ofcourse-spa-dest (essential, cleared when the session ends) — redirect memory so deep links open correctly.',
      ],
    },
    {
      title: '4. Managing consent',
      body: [
        'On the first visit you get 3 options: accept all cookies, keep only essentials, or choose categories one by one. Choosing "essential only" equals deactivating all non-essential categories — refusal is never a hidden option.',
        'To change your decision later use the "Cookie settings" page at any time. The consent version, time and chosen categories are also stored in your account (if logged in) — these records are processed according to our Privacy Policy.',
        'When this policy changes the version number increases and, where required for non-essential cookies, consent is requested again.',
      ],
      legalReview: true,
    },
    {
      title: '5. Third-party cookies',
      body: [
        'Video lesson rooms are provided by Jitsi Meet (meet.jit.si). When joining a room, Jitsi may use its own technical cookies and local-storage items — these are outside Of Course\'s control and subject to Jitsi\'s own privacy rules.',
        'CAPTCHA (when enabled) is provided by Cloudflare Turnstile and transfers the technical data required to distinguish automatic use.',
      ],
      legalReview: true,
    },
    {
      title: '6. Changes to this policy',
      body: [
        'This document may be updated periodically. The current version is always published on this page. For questions use the in-platform complaint and contact channels.',
      ],
    },
  ],
  ru: [
    {
      title: '1. Что такое cookie?',
      body: [
        'Cookie — небольшие текстовые файлы, которые сайт сохраняет в вашем браузере (или его локальном хранилище). Они обеспечивают корректную работу сайта, запоминают ваши выборы и улучшают опыт использования.',
        'Of Course не активирует ни один необязательный cookie без вашего согласия, кроме абсолютно необходимых для входа. Согласие вы даёте в баннере при первом посещении и можете изменить в любое время в разделе «Настройки cookie».',
      ],
    },
    {
      title: '2. Категории',
      body: [
        'Обязательные (Essential) cookie — не могут быть отключены. Это: управление сессией входа (Supabase Auth), проверки безопасности (CAPTCHA, лимиты частоты), хранение записей о ваших согласиях и сохранение навигационного состояния.',
        'Функциональное хранилище (Functional) — активируется с согласием: выбор светлой/тёмной темы, выбор языка, прогресс помощника Bilo, предпочтения браузерных уведомлений. Без согласия эти выборы сохраняются только на текущую сессию и удаляются при закрытии браузера.',
        'Аналитика (Analytics) — активируется с согласием: счётчики событий, чтобы понять, какие части сайта используются (например, регистрации, поиски). В аналитике телефон, почта и другие личные данные не обрабатываются.',
      ],
    },
    {
      title: '3. Полный список сохраняемых элементов',
      body: [
        'ofcourse-cookie-consent (обязательный) — ваша запись согласия: версия, выбранные категории, время решения. Нужен для применения ваших выборов; при удалении баннер показывается снова.',
        'Сессионные cookie Supabase Auth (обязательные) — поддерживают состояние входа в аккаунт и позволяют выполнять только разрешённые операции.',
        'Выбор темы и языка (функциональный) — элементы ofcourse-theme и i18next_lng запоминают ваши предпочтения; сохраняются в браузере при согласии.',
        'Прогресс Bilo и тура (функциональный) — запись прогресса, чтобы подсказки помощника показывались один раз.',
        'ofcourse-spa-dest (обязательный, удаляется по окончании сессии) — память перенаправления для корректного открытия глубоких ссылок.',
      ],
    },
    {
      title: '4. Управление согласием',
      body: [
        'При первом посещении предлагаются 3 варианта: принять все cookie, сохранить только обязательные или выбрать категории по отдельности. Выбор «только обязательные» равнозначен отключению всех необязательных категорий — отказ никогда не является скрытым вариантом.',
        'Чтобы изменить решение, в любое время используйте страницу «Настройки cookie». Версия, время и выбранные категории согласия сохраняются и в вашем аккаунте (если вы авторизованы) — эти записи обрабатываются согласно нашей Политике конфиденциальности.',
        'При изменении политики номер версии увеличивается и там, где это требуется для необязательных cookie, согласие запрашивается повторно.',
      ],
      legalReview: true,
    },
    {
      title: '5. Сторонние cookie',
      body: [
        'Комнаты видеоуроков предоставляются Jitsi Meet (meet.jit.si). При подключении к комнате Jitsi может использовать свои технические cookie и элементы локального хранилища — они не контролируются Of Course и подчиняются правилам конфиденциальности самого Jitsi.',
        'CAPTCHA (если включена) предоставляется Cloudflare Turnstile и передаёт технические данные, необходимые для отличия автоматического использования.',
      ],
      legalReview: true,
    },
    {
      title: '6. Изменение политики',
      body: [
        'Документ может периодически обновляться. Текущая версия всегда публикуется на этой странице. Для вопросов используйте внутренние каналы жалоб и связи.',
      ],
    },
  ],
  tr: [
    {
      title: '1. Çerezler nedir?',
      body: [
        'Çerezler, web sitesinin tarayıcınızda (veya tarayıcının yerel belleğinde) sakladığı küçük metin dosyalarıdır. Sitenin doğru çalışmasını, seçimlerinizi hatırlamasını ve deneyimin iyileşmesini sağlarlar.',
        'Of Course, girişiniz için mutlaka gerekli olanlar dışında hiçbir zorunlu olmayan çerezi onayınız olmadan etkinleştirmez. Bu onayı ilk ziyarette gösterilen bannerda verirsiniz ve "Çerez ayarları" bölümünden dilediğiniz zaman değiştirebilirsiniz.',
      ],
    },
    {
      title: '2. Kategoriler',
      body: [
        'Zorunlu (Essential) çerezler — devre dışı bırakılamaz. Bunlar: giriş oturumunun yönetimi (Supabase Auth), güvenlik kontrolleri (CAPTCHA, hız limiti), hukuki onay kayıtlarınızın saklanması ve sayfa içi yönlendirmelerin hatırlanması.',
        'İşlevsel bellek (Functional) — onay verdiğinizde etkinleşir: açık/koyu tema seçimi, dil seçimi, Bilo asistanının ilerleyişi, tarayıcı bildirim tercihleri. Onay olmadan bu seçimleri kullanırsanız yalnızca cari oturum için saklanır ve tarayıcıyı kapatınca silinir.',
        'Analitik (Analytics) — onay verdiğinizde etkinleşir: sitenin hangi bölümlerinin kullanıldığını anlamak için olay sayaçları (örn. kayıt, arama). Analitikte telefon, e-posta ve diğer kişisel veriler işlenmez.',
      ],
    },
    {
      title: '3. Saklanan öğelerin tam listesi',
      body: [
        'ofcourse-cookie-consent (zorunlu) — onay kaydınız: sürüm, seçilen kategoriler, karar zamanı. Seçimlerinizi uygulamak için gereklidir; silinirse banner yeniden gösterilir.',
        'Supabase Auth oturum çerezleri (zorunlu) — hesabınıza giriş durumunu korur, yalnızca izin verilen işlemlerin yapılmasına imkân verir.',
        'Tema ve dil seçimi (işlevsel) — ofcourse-theme ve i18next_lng öğeleri tercihlerinizi hatırlar; onayla tarayıcıda saklanır.',
        'Bilo ve tur ilerleyişi (işlevsel) — asistan ipuçlarının yalnızca bir kez gösterilmesi için ilerleme kaydı.',
        'ofcourse-spa-dest (zorunlu, oturum bitince silinir) — derin bağlantıların doğru açılması için yönlendirme belleği.',
      ],
    },
    {
      title: '4. Onayın yönetimi',
      body: [
        'İlk ziyarette 3 seçenek sunulur: tüm çerezleri kabul etmek, yalnızca zorunluları saklamak veya kategorileri tek tek seçmek. "Yalnızca zorunlu" seçimi tüm zorunlu olmayan kategorileri devre dışı bırakmaya eşittir — ret asla gizli bir seçenek değildir.',
        'Kararınızı sonradan değiştirmek için dilediğiniz zaman "Çerez ayarları" sayfasını kullanın. Onayın sürümü, zamanı ve seçilen kategorileri hesabınızda da saklanır (giriş yaptıysanız) — bu kayıtlar Gizlilik Politikamıza uygun işlenir.',
        'Bu politika değiştiğinde sürüm numarası artırılır ve zorunlu olmayan çerezlerin kullanımı için gerekli hallerde onay yeniden istenir.',
      ],
      legalReview: true,
    },
    {
      title: '5. Üçüncü taraf çerezleri',
      body: [
        'Video ders odaları Jitsi Meet (meet.jit.si) tarafından sağlanır. Odaya katıldığınızda Jitsi kendi teknik çerezlerini ve yerel bellek öğelerini kullanabilir — bunlar Of Course\'un denetiminde değildir ve Jitsi\'nin kendi gizlilik kurallarına tabidir.',
        'CAPTCHA (etkinse) Cloudflare Turnstile tarafından sağlanır ve otomatik kullanımı ayırt etmek için gerekli teknik verileri iletir.',
      ],
      legalReview: true,
    },
    {
      title: '6. Bu politikanın değiştirilmesi',
      body: [
        'Bu belge dönemsel olarak güncellenebilir. Geçerli sürüm her zaman bu sayfada yayımlanır. Sorularınız için platforma içi şikâyet ve iletişim kanallarını kullanabilirsiniz.',
      ],
    },
  ],
}
