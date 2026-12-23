/**
 * CommunityGuidelines — İcma Qaydaları v1.0 məzmunu (4 dil).
 * AZ — orijinal; EN/RU/TR — etibarlı tərcümələr.
 */

import type { LegalSection } from '../../components/LegalDocPage'

export const COMMUNITY_CONTENT: Record<string, LegalSection[]> = {
  az: [
    {
      title: '1. Hansı mühit yaradırıq?',
      body: [
        'Of Course — tələbələrin bir-birinə bacarıq öyrətdiyi, qarşılıqlı hörmətə əsaslanan bir icmadır. Hər istifadəçi eyni zamanda həm öyrənən, həm öyrədəndir; ona görə də buradakı qaydalar hər iki rola eyni şəkildə aiddir.',
        'Bu qaydalar dərs otaqları, materiallar, rəylər, bildirişlər, profil məzmunu və platformanın bütün ünsiyyət kanallarına aiddir.',
      ],
    },
    {
      title: '2. Hörmət və davranış',
      body: [
        'Təhqir, zorakılıq, təhdid, diskriminasiya (irq, din, cins, yaşayış yeri, əlillik və s. üzrə), qorxutma və alçaldıcı şərhlər qadağandır.',
        'Başqa istifadəçilərin şəxsi məlumatlarını (telefon, ünvan, şəxsi sosial hesablar) icazəsiz yaymaq, reklam məqsədilə təzyiq etmək qadağandır.',
        'Spam, təkrar mesajlar, eyni məzmunu kütləvi şəkildə göndərmək, saxta hesablar yaratmaq və sistemdən avtomatik istifadə etmək qadağandır.',
      ],
    },
    {
      title: '3. Dərslərdə gözləntilər',
      body: [
        'Dərsə razılaşdırılmış vaxtda qoşulun. Qarşı tərəfə əvvəlcədən xəbər vermədən dərsə gecikmək və ya dərsə qoşulmamaq, o tərəfin vaxtını israf edir — belə davranışlar təkrarlandıqda inam balınızın aşağı düşməsinə səbəb ola bilər.',
        'Dərs otağında icazəsiz səs, video və ya ekran yazısı almaq qadağandır. Yazı yalnız hər iki tərəfin açıq razılığı ilə aparıla bilər.',
        'Dərs materialları (o cümlədən PDF fayllar) yalnız həmin dərsin iştirakçıları üçündür; materialları icazəsiz paylaşmaq Müəllif Hüququ Siyasətimizin pozuntusudur.',
        'Dərs otağında paylaşdığınız hər hansı məzmun üçün məsuliyyət sizə aiddir — platforma dərs məzmununa nəzarət etmir.',
      ],
    },
    {
      title: '4. Rəylər və qiymətləndirmələr',
      body: [
        'Rəyləriniz real təcrübənizə əsaslanmalıdır. Şəxsi məlumat, reklam və ya başqa istifadəçiləri alçaldan məzmun rəy kimi qəbul edilmir və moderatorlar tərəfindən gizlədilə bilər.',
        'Saxta rəy və qiymətləndirmələr (özünü və ya dostunu süni şişirtmək, rəqibi qaraşırmaqlamaq) qadağandır.',
      ],
    },
    {
      title: '5. Nəticələr',
      body: [
        'Bu qaydaların pozuntusu barədə şikayətlər admin tərəfindən araşdırılır. Pozuntunun ağırlığından asılı olaraq: xəbərdarlıq, materialın gizlədilməsi, müəyyən müddətə hesabın dayandırılması və ağır təkrar pozuntularda hesabın birdəfəlik bağlanması tətbiq oluna bilər.',
        'Dayandırma qərarı barədə bildiriş hesab sahibinə çatdırılır; qərardan şikayət etmək mümkündür.',
      ],
      legalReview: true,
    },
    {
      title: '6. Qaydaların dəyişdirilməsi',
      body: [
        'Qaydalar yenilənəndə versiya nömrəsi artırılır və yeni versiya növbəti girişdə yenidən qəbul tələb olunur. Davam etmək üçün yeni versiyanı qəbul etmək lazımdır; qəbul etməyənlər hesabından istifadəni dayandırmaq seçiminə malikdir.',
      ],
    },
  ],
  en: [
    {
      title: '1. What environment do we create?',
      body: [
        'Of Course is a community where students teach each other skills, built on mutual respect. Every user is both a learner and a teacher at the same time; therefore these rules apply equally to both roles.',
        'These rules cover lesson rooms, materials, reviews, notifications, profile content and all communication channels of the platform.',
      ],
    },
    {
      title: '2. Respect and conduct',
      body: [
        'Insults, violence, threats, discrimination (by race, religion, gender, place of residence, disability, etc.), intimidation and demeaning comments are prohibited.',
        'Publishing other users\' personal data (phone, address, private social accounts) without permission and pressure for advertising purposes are prohibited.',
        'Spam, repeated messages, mass-sending the same content, creating fake accounts and automated use of the system are prohibited.',
      ],
    },
    {
      title: '3. Expectations in lessons',
      body: [
        'Join lessons at the agreed time. Being late or not showing up without notifying the other party wastes their time — repeated behaviour can lower your trust level.',
        'Recording audio, video or the screen in the lesson room without permission is prohibited. Recording is allowed only with the explicit consent of both parties.',
        'Lesson materials (including PDF files) are only for the participants of that lesson; sharing them without permission violates our Copyright Policy.',
        'You are responsible for any content you share in the lesson room — the platform does not monitor lesson content.',
      ],
    },
    {
      title: '4. Reviews and ratings',
      body: [
        'Reviews must be based on your real experience. Personal data, advertising or content demeaning other users is not accepted as a review and can be hidden by moderators.',
        'Fake reviews and ratings (artificially inflating yourself or a friend, smearing a competitor) are prohibited.',
      ],
    },
    {
      title: '5. Consequences',
      body: [
        'Reports about violations of these rules are investigated by the administration. Depending on severity: a warning, hiding the content, suspending the account for a period, and for serious repeated violations closing the account permanently.',
        'A suspension notice is delivered to the account owner; the decision can be appealed.',
      ],
      legalReview: true,
    },
    {
      title: '6. Changes to these rules',
      body: [
        'When the rules are updated the version number increases and re-acceptance of the new version is required at the next login. Continuing requires accepting the new version; users who do not accept can stop using their account.',
      ],
    },
  ],
  ru: [
    {
      title: '1. Какую среду мы создаём?',
      body: [
        'Of Course — сообщество, где студенты обучают друг друга навыкам, основанное на взаимном уважении. Каждый пользователь одновременно и изучающий, и преподаватель; поэтому эти правила в равной мере относятся к обеим ролям.',
        'Эти правила охватывают комнаты уроков, материалы, отзывы, уведомления, содержимое профилей и все каналы коммуникации платформы.',
      ],
    },
    {
      title: '2. Уважение и поведение',
      body: [
        'Оскорбления, насилие, угрозы, дискриминация (по расе, религии, полу, месту проживания, инвалидности и т.д.), запугивание и унижающие комментарии запрещены.',
        'Запрещено без разрешения публиковать личные данные других пользователей (телефон, адрес, личные соцсети) и оказывать давление в рекламных целях.',
        'Запрещены спам, повторные сообщения, массовая рассылка одинакового контента, создание поддельных аккаунтов и автоматизированное использование системы.',
      ],
    },
    {
      title: '3. Ожидания на уроках',
      body: [
        'Подключайтесь к уроку в согласованное время. Опоздание или неявка без предупреждения тратит время другой стороны — повторяющееся поведение может снизить ваш уровень доверия.',
        'Записывать звук, видео или экран в комнате урока без разрешения запрещено. Запись возможна только с явного согласия обеих сторон.',
        'Материалы урока (включая PDF) предназначены только участникам этого урока; их несанкционированное распространение нарушает нашу Политику авторского права.',
        'За любой контент, опубликованный вами в комнате урока, отвечаете вы — платформа не контролирует содержимое уроков.',
      ],
    },
    {
      title: '4. Отзывы и оценки',
      body: [
        'Отзывы должны основываться на реальном опыте. Личные данные, реклама или содержание, унижающее других пользователей, не принимаются как отзыв и могут быть скрыты модераторами.',
        'Фальшивые отзывы и оценки (искусственное завышение себя или друга, очернение конкурента) запрещены.',
      ],
    },
    {
      title: '5. Последствия',
      body: [
        'Жалобы о нарушениях этих правил расследуются администрацией. В зависимости от тяжести: предупреждение, скрытие материала, приостановка аккаунта на срок, а при серьёзных повторных нарушениях — постоянное закрытие аккаунта.',
        'Уведомление о приостановке доставляется владельцу аккаунта; решение можно обжаловать.',
      ],
      legalReview: true,
    },
    {
      title: '6. Изменение правил',
      body: [
        'При обновлении правил номер версии увеличивается, и повторное принятие новой версии требуется при следующем входе. Для продолжения нужно принять новую версию; несогласные пользователи могут прекратить использование аккаунта.',
      ],
    },
  ],
  tr: [
    {
      title: '1. Hangi ortamı yaratıyoruz?',
      body: [
        'Of Course, öğrencilerin birbirine beceri öğrettiği, karşılıklı saygıya dayalı bir topluluktur. Her kullanıcı aynı zamanda hem öğrenen hem öğretendir; bu yüzden kurallar her iki role de eşit şekilde uygulanır.',
        'Bu kurallar ders odalarını, materyalleri, yorumları, bildirimleri, profil içeriğini ve platformanın tüm iletişim kanallarını kapsar.',
      ],
    },
    {
      title: '2. Saygı ve davranış',
      body: [
        'Hakaret, şiddet, tehdit, ayrımcılık (ırk, din, cinsiyet, yaşadığı yer, engellilik vb.), korkutma ve aşağılayıcı yorumlar yasaktır.',
        'Diğer kullanıcıların kişisel verilerini (telefon, adres, özel sosyal hesaplar) izinsiz yaymak ve reklam amacıyla baskı uygulamak yasaktır.',
        'Spam, tekrarlanan mesajlar, aynı içeriği toplu göndermek, sahte hesaplar oluşturmak ve sistemi otomatik kullanmak yasaktır.',
      ],
    },
    {
      title: '3. Derslerde beklentiler',
      body: [
        'Derse anlaşılan saatte katılın. Karşı tarafı önceden bilgilendirmeden geç kalmak veya derse katılmamak onun zamanını israf eder — tekrarlanan davranışlar güven puanınızı düşürebilir.',
        'Ders odasında izinsiz ses, video veya ekran kaydı almak yasaktır. Kayıt yalnızca iki tarafın açık onayıyla yapılabilir.',
        'Ders materyalleri (PDF dahil) yalnızca o dersin katılımcıları içindir; materyalleri izinsiz paylaşmak Telif Hakkı Politikamızın ihlalidir.',
        'Ders odasında paylaştığınız her içerikten siz sorumlusunuz — platforma ders içeriğini denetlemez.',
      ],
    },
    {
      title: '4. Yorumlar ve değerlendirmeler',
      body: [
        'Yorumlarınız gerçek deneyiminize dayanmalıdır. Kişisel veri, reklam veya diğer kullanıcıları aşağılayan içerik yorum olarak kabul edilmez ve moderatörler tarafından gizlenebilir.',
        'Sahte yorum ve değerlendirmeler (kendini veya dostunu yapay şişirmek, rakibi karalamak) yasaktır.',
      ],
    },
    {
      title: '5. Sonuçlar',
      body: [
        'Bu kuralların ihlali hakkında şikâyetler yönetim tarafından incelenir. İhlalin ağırlığına göre: uyarı, içeriğin gizlenmesi, hesabın bir süre askıya alınması ve ağır tekrarlanan ihlallerde hesabın kalıcı kapatılması uygulanabilir.',
        'Askıya alma kararı hesap sahibine bildirilir; karara itiraz etmek mümkündür.',
      ],
      legalReview: true,
    },
    {
      title: '6. Kuralların değiştirilmesi',
      body: [
        'Kurallar güncellendiğinde sürüm numarası artırılır ve yeni sürüm sonraki girişte yeniden kabul ettirilir. Devam etmek için yeni sürümü kabul etmek gerekir; kabul etmeyen kullanıcılar hesabını kullanmayı bırakma seçeneğine sahiptir.',
      ],
    },
  ],
}
