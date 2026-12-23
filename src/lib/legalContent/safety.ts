/**
 * ReportingSafety — Şikayətlər və Təhlükəsizlik Siyasəti v1.0 (4 dil).
 * AZ — orijinal; EN/RU/TR — etibarlı tərcümələr.
 */

import type { LegalSection } from '../../components/LegalDocPage'

export const SAFETY_CONTENT: Record<string, LegalSection[]> = {
  az: [
    {
      title: '1. Təhlükəsizlik prinsiplərimiz',
      body: [
        'Platformanın təhlükəsizliyi üç əsas prinsipə dayanır: proaktiv qorunma (telefon təsdiqi, CAPTCHA, inam sistemi), sürətli müdaxilə (şikayətlərin ən qısa vaxtda araşdırılması) və şəffaflıq (hər qərarın qeydə alınması).',
        'Hesabınızın təhlükəsizliyi üçün şifrənizi heç kimlə paylaşmayın, şübhəli linklərə klikləməyin. Hesabınızdan şübhəli fəaliyyət görsəniz, dərhal bizə bildirin.',
      ],
    },
    {
      title: '2. Nəyi şikayət etmək olar?',
      body: [
        'İstifadəçilər başqa istifadəçiləri, dərs otağındakı davranışı, materialları və platforma rəylərini (spam, saxta məzmun, təhqir və s.) şikayət edə bilər.',
        'Şikayət səbəbləri: spam, saxta hesab, təqib/narahatedici davranış, uyğunsuz məzmun, aldadıcılıq, platformadan kənar ödəniş təklifi və digər.',
        'Yanlış məlumatla qəsdən şikayət etmək (məsələn, rəqib istifadəçini sıxışdırmaq məqsədilə) özü qayda pozuntusudur.',
      ],
    },
    {
      title: '3. Şikayət necə göndərilir?',
      body: [
        'Seanslar səhifəsində dərs kartındakı "Şikayət et" düyməsindən, rəylər bölməsində rəy kartındakı şikayət düyməsindən və ya istifadəçi profilindən şikayət göndərə bilərsiniz.',
        'Şikayət zamanı səbəb seçmək və qısa izah yazmaq kifayətdir — şahid materialları (ekran görüntüsü və s.) sistem tələb etmir, lakin araşdırma daha sürətlə aparılır.',
      ],
    },
    {
      title: '4. Araşdırma prosesi',
      body: [
        'Şikayət göndərilən kimi statusu "gözləmədə" olur və admin panelinə düşür. Admin şikayəti "baxılır" statusuna keçirir, daxili qeydlər aparır və tərəflərin platformadaxili məlumatlarını (davamiyyət, bildirişlər, əməliyyat tarixçəsi) yoxlayır.',
        'Araşdırma zamanı adminin istifadəçinin telefon nömrəsinə baxması yalnız təhlükəsizlik insidenti və ya şikayət araşdırması səbəbi ilə mümkündür; hər baxış avtomatik jurnala yazılır.',
        'Nəticə: şikayət "həll edildi" (tədbir görüldü) və ya "əsassız" elan olunur. Qərar hər iki halda qeydə alınır və saxlanılır.',
      ],
      legalReview: true,
    },
    {
      title: '5. Tədbirlər və inam sistemi',
      body: [
        'Tədbirlər: xəbərdarlıq, məzmunun gizlədilməsi, inam səviyyəsinin azaldılması, müvəqqəti dayandırma (suspension), ağır hallarda hesabın bağlanması. Azyaşlılara qarşı istənilən şübhəli hadisə dərhal müvafiq orqanlara bildirilir.',
        'Dayandırılmış istifadəçi dərs sorğusu yarada və qəbul edə bilmir; dayandırma müddəti bitdikdə avtomatik qüvvədən düşür.',
      ],
      legalReview: true,
    },
    {
      title: '6. Hüquqi öhdəliklər',
      body: [
        'Qanun tələb etdiyi hallarda (o cümlədən cinayət təhlükəsi daşıyan məzmun) biz məlumatı müvafiq səlahiyyətli orqanlara təqdim etmək hüququnu saxlayırıq.',
        'Bu siyasət İstifadə Şərtləri və İcma Qaydalarının tərkib hissəsidir.',
      ],
      legalReview: true,
    },
  ],
  en: [
    {
      title: '1. Our safety principles',
      body: [
        'Platform safety rests on three principles: proactive protection (phone verification, CAPTCHA, trust system), rapid response (complaints investigated as quickly as possible) and transparency (every decision is recorded).',
        'For your account security never share your password and do not click suspicious links. If you see suspicious activity in your account, notify us immediately.',
      ],
    },
    {
      title: '2. What can be reported?',
      body: [
        'Users can report other users, behaviour in the lesson room, materials and platform reviews (spam, fake content, insults, etc.).',
        'Report reasons: spam, fake account, stalking/harassment, inappropriate content, fraud, off-platform payment offers, and other.',
        'Deliberately reporting with false information (for example to pressure a rival user) is itself a rule violation.',
      ],
    },
    {
      title: '3. How to submit a report',
      body: [
        'You can report from the "Report" button on a lesson card in the Sessions page, from a review card in the Reviews section, or from a user profile.',
        'Choosing a reason and writing a short explanation is enough — evidence (screenshots, etc.) is not required by the system, but it makes the investigation faster.',
      ],
    },
    {
      title: '4. Investigation process',
      body: [
        'Once submitted, a report gets the "pending" status and lands in the admin panel. The administrator moves it to "under review", keeps internal notes and checks both parties\' in-platform data (attendance, notifications, transaction history).',
        'During an investigation an administrator can view a user\'s phone number only for a security incident or a complaint investigation; every access is automatically logged.',
        'Outcome: the report is either "resolved" (action taken) or declared "unfounded". The decision is recorded and stored in both cases.',
      ],
      legalReview: true,
    },
    {
      title: '5. Actions and the trust system',
      body: [
        'Actions: warning, hiding content, lowering the trust level, temporary suspension, and closing the account in severe cases. Any suspicious event involving minors is immediately reported to the relevant authorities.',
        'A suspended user cannot create or accept lesson requests; the suspension expires automatically when its term ends.',
      ],
      legalReview: true,
    },
    {
      title: '6. Legal obligations',
      body: [
        'Where the law requires it (including content posing a criminal threat) we reserve the right to provide data to the relevant competent authorities.',
        'This policy is an integral part of the Terms of Service and Community Guidelines.',
      ],
      legalReview: true,
    },
  ],
  ru: [
    {
      title: '1. Наши принципы безопасности',
      body: [
        'Безопасность платформы опирается на три принципа: проактивная защита (подтверждение телефона, CAPTCHA, система доверия), быстрое реагирование (жалобы рассматриваются как можно быстрее) и прозрачность (каждое решение фиксируется).',
        'Для безопасности аккаунта никогда не делитесь паролем и не нажимайте на подозрительные ссылки. Заметив подозрительную активность в аккаунте, немедленно сообщите нам.',
      ],
    },
    {
      title: '2. Что можно пожаловать?',
      body: [
        'Пользователи могут пожаловаться на других пользователей, поведение в комнате урока, материалы и отзывы о платформе (спам, поддельный контент, оскорбления и т.д.).',
        'Причины жалоб: спам, поддельный аккаунт, преследование/домогательство, недопустимый контент, мошенничество, предложение оплаты вне платформы и другое.',
        'Умышленная жалоба с ложными данными (например, для давления на конкурента) сама является нарушением правил.',
      ],
    },
    {
      title: '3. Как отправить жалобу',
      body: [
        'Пожаловаться можно через кнопку «Пожаловаться» на карточке урока на странице Сеансов, через кнопку на карточке отзыва в разделе Отзывов или из профиля пользователя.',
        'Достаточно выбрать причину и написать краткое объяснение — доказательства (скриншоты и т.п.) система не требует, но расследование идёт быстрее с ними.',
      ],
    },
    {
      title: '4. Процесс расследования',
      body: [
        'После отправки жалоба получает статус «в ожидании» и попадает в админ-панель. Администратор переводит её в «рассматривается», ведёт внутренние заметки и проверяет внутриплатформенные данные сторон (посещаемость, уведомления, история операций).',
        'Во время расследования администратор может просмотреть номер телефона пользователя только по причине инцидента безопасности или рассмотрения жалобы; каждый просмотр автоматически журналируется.',
        'Результат: жалоба «решена» (приняты меры) или признана «необоснованной». В обоих случаях решение фиксируется и сохраняется.',
      ],
      legalReview: true,
    },
    {
      title: '5. Меры и система доверия',
      body: [
        'Меры: предупреждение, скрытие контента, понижение уровня доверия, временная приостановка, в тяжёлых случаях — закрытие аккаунта. Любое подозрительное событие в отношении несовершеннолетних немедленно сообщается соответствующим органам.',
        'Приостановленный пользователь не может создавать и принимать запросы на уроки; приостановка автоматически истекает по окончании срока.',
      ],
      legalReview: true,
    },
    {
      title: '6. Юридические обязательства',
      body: [
        'В случаях, требуемых законом (включая контент, представляющий уголовную угрозу), мы сохраняем право передать данные соответствующим компетентным органам.',
        'Эта политика является неотъемлемой частью Условий использования и Правил сообщества.',
      ],
      legalReview: true,
    },
  ],
  tr: [
    {
      title: '1. Güvenlik ilkelerimiz',
      body: [
        'Platformanın güvenliği üç temel ilkeye dayanır: proaktif koruma (telefon doğrulaması, CAPTCHA, güven sistemi), hızlı müdahale (şikâyetlerin en kısa sürede incelenmesi) ve şeffaflık (her kararın kayda alınması).',
        'Hesabınızın güvenliği için şifrenizi kimseyle paylaşmayın, şüpheli bağlantılara tıklamayın. Hesabınızda şüpheli bir etkinlik görürseniz derhal bize bildirin.',
      ],
    },
    {
      title: '2. Neyi şikâyet edilebilir?',
      body: [
        'Kullanıcılar diğer kullanıcıları, ders odasındaki davranışı, materyalleri ve platforma yorumlarını (spam, sahte içerik, hakaret vb.) şikâyet edebilir.',
        'Şikâyet sebepleri: spam, sahte hesap, takip/rahatsız edici davranış, uygunsuz içerik, dolandırıcılık, platforma dışı ödeme teklifi ve diğer.',
        'Yanlış bilgiyle kasıtlı şikâyet (örneğin rakip kullanıcıyı baskılamak amacıyla) kendisi kural ihlalidir.',
      ],
    },
    {
      title: '3. Şikâyet nasıl gönderilir?',
      body: [
        'Seanslar sayfasındaki ders kartındaki "Şikâyet et" düğmesinden, yorumlar bölümünde yorum kartındaki şikâyet düğmesinden veya kullanıcı profilinden şikâyet gönderebilirsiniz.',
        'Sebep seçmek ve kısa açıklama yazmak yeterlidir — kanıt (ekran görüntüsü vb.) sistem zorunlu tutmaz; ancak inceleme daha hızlı yürür.',
      ],
    },
    {
      title: '4. İnceleme süreci',
      body: [
        'Gönderilen şikâyet "beklemede" statüsü alır ve yönetim paneline düşer. Yönetici şikâyeti "inceleniyor" statüsüne geçirir, iç notlar tutar ve tarafların platforma içi verilerini (katılım, bildirimler, işlem geçmişi) kontrol eder.',
        'İnceleme sırasında yöneticinin kullanıcının telefon numarasına bakması yalnızca güvenlik olayı veya şikâyet incelemesi sebebiyle mümkündür; her erişim otomatik günlüğe yazılır.',
        'Sonuç: şikâyet "çözüldü" (önlem alındı) veya "esassız" ilan edilir. Her iki durumda da karar kayda alınır ve saklanır.',
      ],
      legalReview: true,
    },
    {
      title: '5. Önlemler ve güven sistemi',
      body: [
        'Önlemler: uyarı, içeriğin gizlenmesi, güven düzeyinin düşürülmesi, geçici askıya alma, ağır hallerde hesabın kapatılması. Reşit olmayanlara yönelik herhangi bir şüpheli olay derhal ilgili mercilere bildirilir.',
        'Askıya alınan kullanıcı ders talebi oluşturamaz ve kabul edemez; askıya alma süresi bitince otomatik kalkar.',
      ],
      legalReview: true,
    },
    {
      title: '6. Hukuki yükümlülükler',
      body: [
        'Yasanın gerektirdiği hallerde (cinai tehdit taşıyan içerik dahil) verileri ilgili yetkili mercilere sunma hakkını saklı tutuyoruz.',
        'Bu politika, Kullanım Koşulları ve Topluluk Kurallarının ayrılmaz parçasıdır.',
      ],
      legalReview: true,
    },
  ],
}
