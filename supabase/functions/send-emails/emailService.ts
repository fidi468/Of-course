// Of Course — Smart Email Service Abstraction & Branded Templates (AZ / EN / RU / TR)
// Provayder müstəqil modul: Resend (tövsiyə olunan əsas seçim), Brevo və ya SendGrid.
// Həm Deno Edge Function (send-emails), həm də Node avtomatlaşdırılmış testləri tərəfindən
// eyni kod olaraq istifadə olunur (testlərdə mock fetch ötürülür — real e-poçt göndərilmir).

export const SITE = "https://www.ofcourse.az";
export const BRAND = "#8321D4";
export const ACCENT = "#EFC9F8";
export const BG_WHITE = "#FFFFFF";

export type SupportedLang = "az" | "en" | "ru" | "tr";
export type EmailProviderName = "resend" | "brevo" | "sendgrid";

export interface EmailPayload {
  title?: string;
  scheduled_at?: string | null;
  proposed_scheduled_at?: string | null;
  cancel_reason?: string | null;
  skill_name?: string;
  amount?: number | string;
  balance?: number | string;
  note?: string | null;
  url?: string;
  lang?: string;
  [key: string]: unknown;
}

export interface QueueRow {
  id: number;
  user_id: string;
  event_type: string;
  recipient_email: string;
  lang?: string | null;
  subject?: string | null;
  payload?: EmailPayload | null;
  attempts?: number | null;
}

export interface ProviderConfig {
  provider: EmailProviderName;
  apiKey: string;
  fromEmail: string;
  fromName: string;
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
}

export type FetchLike = typeof fetch;

export const esc = (s: unknown): string =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    (({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>)[c] ?? c)
  );

export function normalizeLang(lang?: string | null): SupportedLang {
  if (lang === "en" || lang === "ru" || lang === "tr" || lang === "az") return lang;
  return "az";
}

export function fmtDate(d: unknown, lang: SupportedLang): string {
  if (!d) return "";
  try {
    const dt = new Date(String(d));
    if (Number.isNaN(dt.getTime())) return String(d);
    const loc = { az: "az-AZ", en: "en-GB", ru: "ru-RU", tr: "tr-TR" }[lang] || "az-AZ";
    return dt.toLocaleString(loc, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(d);
  }
}

interface ChromeCopy {
  tagline: string;
  footerPrefix: string;
  footerLink: string;
  reasonLabel: string;
  proposedLabel: string;
}

const CHROME: Record<SupportedLang, ChromeCopy> = {
  az: {
    tagline: "Bilik paylaş · Vaxtını kreditə çevir",
    footerPrefix: "Bu avtomatik bildirişdir. Bildiriş tərcihlərini dəyiş:",
    footerLink: "Tənzimləmələr → Bildirişlər",
    reasonLabel: "Səbəb",
    proposedLabel: "Təklif olunan vaxt",
  },
  en: {
    tagline: "Share knowledge · Turn your time into credits",
    footerPrefix: "This is an automated notification. Manage your email preferences:",
    footerLink: "Settings → Notifications",
    reasonLabel: "Reason",
    proposedLabel: "Proposed time",
  },
  ru: {
    tagline: "Делитесь знаниями · Превращайте время в кредиты",
    footerPrefix: "Это автоматическое уведомление. Изменить настройки уведомлений:",
    footerLink: "Настройки → Уведомления",
    reasonLabel: "Причина",
    proposedLabel: "Предложенное время",
  },
  tr: {
    tagline: "Bilgini paylaş · Zamanını krediye dönüştür",
    footerPrefix: "Bu otomatik bir bildirimdir. Bildirim tercihlerini yönet:",
    footerLink: "Ayarlar → Bildirimler",
    reasonLabel: "Sebep",
    proposedLabel: "Önerilen zaman",
  },
};

interface TemplateDef {
  s: string;
  t: string;
  b: (p: EmailPayload) => string;
  btn: string;
}

function reasonBlock(p: EmailPayload, lang: SupportedLang): string {
  const r = String(p.cancel_reason ?? "").trim();
  if (!r) return "";
  return `<br><span><b>${esc(CHROME[lang].reasonLabel)}:</b> ${esc(r)}</span>`;
}

function proposedBlock(p: EmailPayload, lang: SupportedLang): string {
  if (!p.proposed_scheduled_at) return "";
  return `<br><span><b>${esc(CHROME[lang].proposedLabel)}:</b> ${esc(fmtDate(p.proposed_scheduled_at, lang))}</span>`;
}

const T: Record<SupportedLang, Record<string, TemplateDef>> = {
  az: {
    group_participant_joined: { s: "Qrup dərsiniz üçün yeni iştirakçı qoşuldu.", t: "Yeni iştirakçı", b: (p) => `«${esc(p.title)}» dərsinizə yeni iştirakçı qoşuldu.`, btn: "Dərsi idarə et" },
    group_participant_left:   { s: "İştirakçı qrup dərsindən çıxdı", t: "İştirakçı çıxdı", b: (p) => `«${esc(p.title)}» dərsindən bir iştirakçı çıxdı.`, btn: "Dərsi idarə et" },
    group_reached_min:        { s: "Qrup dərsiniz minimum iştirakçıya çatdı!", t: "Minimum hədəf qarşılandı", b: (p) => `«${esc(p.title)}» dərsiniz minimum iştirakçı sayına çatdı. Dərsi təsdiqləyə bilərsiniz.`, btn: "Təsdiq et" },
    group_confirmed:          { s: "Qrup dərsiniz təsdiqləndi!", t: "Qrup dərsi təsdiqləndi", b: (p) => `«${esc(p.title)}» dərsi təsdiqləndi. Vaxt: ${esc(fmtDate(p.scheduled_at, "az"))}.`, btn: "Dərsə keçid" },
    group_waiting:            { s: "Qrup dərsinizdə minimum iştirakçı toplanmadı", t: "İştirakçılar gözlənilir", b: (p) => `«${esc(p.title)}» dərsi üçün qeydiyyat müddəti bitdi, lakin minimum iştirakçı toplanmadı. Yeni vaxt təklif edə və ya cəriməsiz çıxa bilərsiniz.`, btn: "Dərsə bax" },
    group_reminder_24h:       { s: "Dərsinizə 24 saat qaldı.", t: "Dərsinizə 24 saat qaldı", b: (p) => `«${esc(p.title)}» dərsi 24 saatdan sonra başlayır: ${esc(fmtDate(p.scheduled_at, "az"))}.`, btn: "Dərsə hazırlaş" },
    group_reminder_1h:        { s: "Dərsinizə 1 saat qaldı.", t: "Dərsinizə 1 saat qaldı", b: (p) => `«${esc(p.title)}» dərsi 1 saatdan sonra başlayır. Otağa vaxtında qoşulun.`, btn: "Otağa keç" },
    group_reschedule_proposed:{ s: "Dərsinizin vaxtı dəyişdirilməsi təklif olunur", t: "Yeni vaxt təklifi", b: (p) => `«${esc(p.title)}» dərsi üçün müəllim yeni vaxt təklif etdi.${proposedBlock(p, "az")}<br>Zəhmət olmasa təklifi nəzərdən keçirib qəbul və ya rədd edin.`, btn: "Təklifə bax" },
    group_reschedule_applied: { s: "Dərsinizin vaxtı dəyişdirildi.", t: "Yeni vaxt təsdiqləndi", b: (p) => `«${esc(p.title)}» dərsinin yeni vaxtı təsdiqləndi: ${esc(fmtDate(p.scheduled_at, "az"))}.`, btn: "Təqvimi aç" },
    group_cancelled:          { s: "Qrup dərsi ləğv edildi", t: "Qrup dərsi ləğv edildi", b: (p) => `«${esc(p.title)}» dərsi ləğv edildi.${reasonBlock(p, "az")}<br>Kredit balansınız dəyişməyib. Digər qrup və fərdi dərslərə nəzər sala bilərsiniz.`, btn: "Alternativ dərslər" },
    group_completed:          { s: "Qrup dərsi tamamlandı", t: "Tamamlandı", b: (p) => `«${esc(p.title)}» qrup dərsi tamamlandı. Təcrübənizi qiymətləndirin!`, btn: "Rəy yaz" },
    group_seat_available:     { s: "Qrup dərsində yer açıldı!", t: "Boş yer mövcuddur", b: (p) => `«${esc(p.title)}» dərsində yeni boş yer açıldı — qeydiyyatınızı indi təsdiqləyə bilərsiniz.`, btn: "Qeydiyyatı təsdiqlə" },
    group_interest_ready:     { s: "Maraqlandığınız qrup dərsində kifayət qədər maraq toplandı!", t: "Qrup dolmağa hazırdır", b: (p) => `Maraq siyahısında olduğunuz «${esc(p.title)}» dərsi üçün kifayət qədər tələbə maraq göstərdi. Qeydiyyatınızı təsdiqləyərək yerinizi tutun.`, btn: "Qeydiyyatı təsdiqlə" },
    lesson_request:           { s: "Yeni dərs sorğusu", t: "Yeni dərs sorğusu", b: () => `Sizə yeni fərdi dərs sorğusu göndərildi.`, btn: "Sorğuya bax" },
    lesson_accepted:          { s: "Dərs sorğunuz qəbul edildi!", t: "Rezervasiya təsdiqləndi", b: (p) => `Dərs sorğunuz təsdiqləndi. Vaxt: ${esc(fmtDate(p.scheduled_at, "az"))}.`, btn: "Seansa bax" },
    lesson_rejected:          { s: "Dərs sorğunuz rədd edildi", t: "Sorğu rədd edildi", b: () => `Dərs sorğunuz qəbul edilmədi. Kataloqdan başqa müəllim seçə bilərsiniz.`, btn: "Müəllimlərə bax" },
    lesson_cancelled:         { s: "Dərs ləğv edildi", t: "Dərs ləğv edildi", b: (p) => `Planlaşdırılan dərs seansı ləğv edildi.${reasonBlock(p, "az")}<br>Kredit balansınız qorunub saxlanıldı.`, btn: "Alternativ dərslər" },
    lesson_completed:         { s: "Dərs seansınız tamamlandı", t: "Tamamlandı", b: () => `Dərs seansınız uğurla tamamlandı. Müəllim haqqında rəy yaza bilərsiniz.`, btn: "Seanslara keç" },
    lesson_reminder_24h:      { s: "Dərsinizə 24 saat qaldı.", t: "24 saat qaldı", b: (p) => `Planlaşdırılan dərs seansınıza 24 saat qaldı: ${esc(fmtDate(p.scheduled_at, "az"))}.`, btn: "Seansa bax" },
    lesson_reminder_1h:       { s: "Dərsinizə 1 saat qaldı.", t: "1 saat qaldı", b: () => `Dərs seansınız 1 saatdan sonra başlayır. Video otağa vaxtında qoşulun.`, btn: "Otağa keç" },
    credit_transaction:       { s: "Kredit balansınız yeniləndi.", t: "Kredit əməliyyatı", b: (p) => `Əməliyyat məbləği: <b>${Number(p.amount) > 0 ? "+" : ""}${esc(p.amount)}</b> kredit${p.note ? ` — ${esc(p.note)}` : ""}.<br>Yenilənmiş balans: <b>${esc(p.balance)}</b> kredit.`, btn: "Pulqabını aç" },
    new_message:              { s: "Yeni mesajınız var", t: "Yeni bildiriş", b: () => `Platformada sizin üçün yeni mesaj və ya ünsiyyət yeniliyi var.`, btn: "Platformanı aç" },
    _generic:                 { s: "Of Course bildirişi", t: "Bildiriş", b: () => `Sizin üçün yeni platforma yeniliyi var.`, btn: "Platformaya keç" },
  },
  en: {
    group_participant_joined: { s: "A new participant joined your group.", t: "New participant", b: (p) => `A new participant joined your group lesson “${esc(p.title)}”.`, btn: "Manage lesson" },
    group_participant_left:   { s: "A participant left your group lesson", t: "Participant left", b: (p) => `A participant withdrew from “${esc(p.title)}”.`, btn: "Manage lesson" },
    group_reached_min:        { s: "Your group lesson reached the minimum participant count!", t: "Minimum reached", b: (p) => `“${esc(p.title)}” has reached the minimum participant threshold. You can confirm it now.`, btn: "Confirm lesson" },
    group_confirmed:          { s: "Your group lesson is confirmed!", t: "Group lesson confirmed", b: (p) => `“${esc(p.title)}” is confirmed for ${esc(fmtDate(p.scheduled_at, "en"))}.`, btn: "Open lesson" },
    group_waiting:            { s: "Your group lesson has not reached minimum participants yet", t: "Waiting for participants", b: (p) => `The registration deadline for “${esc(p.title)}” passed before reaching the minimum participant count. You may reschedule or withdraw without credit penalty.`, btn: "Review lesson" },
    group_reminder_24h:       { s: "Your lesson starts in 24 hours.", t: "24 hours until your lesson", b: (p) => `“${esc(p.title)}” starts in 24 hours: ${esc(fmtDate(p.scheduled_at, "en"))}.`, btn: "View lesson" },
    group_reminder_1h:        { s: "Your lesson starts in 1 hour.", t: "1 hour until your lesson", b: (p) => `“${esc(p.title)}” starts in 1 hour. Join the video room on time.`, btn: "Join room" },
    group_reschedule_proposed:{ s: "A new schedule has been proposed for your lesson", t: "Reschedule proposal", b: (p) => `The teacher proposed a new schedule for “${esc(p.title)}”.${proposedBlock(p, "en")}<br>Please review and accept or decline the proposal.`, btn: "Review proposal" },
    group_reschedule_applied: { s: "Your lesson schedule has changed.", t: "New schedule confirmed", b: (p) => `“${esc(p.title)}” is now scheduled for ${esc(fmtDate(p.scheduled_at, "en"))}.`, btn: "Open lesson" },
    group_cancelled:          { s: "Group lesson cancelled", t: "Group lesson cancelled", b: (p) => `“${esc(p.title)}” was cancelled.${reasonBlock(p, "en")}<br>Your credit balance remains untouched. Explore alternative lessons on Of Course.`, btn: "Find alternative lessons" },
    group_completed:          { s: "Group lesson completed", t: "Lesson completed", b: (p) => `“${esc(p.title)}” has been completed. Please share your feedback!`, btn: "Submit feedback" },
    group_seat_available:     { s: "New available seat in group lesson!", t: "Seat available", b: (p) => `A seat opened in “${esc(p.title)}” — confirm your registration now.`, btn: "Confirm registration" },
    group_interest_ready:     { s: "Sufficient interest collected for your waitlist lesson!", t: "Ready for registration", b: (p) => `Enough students expressed interest in “${esc(p.title)}”. Confirm your registration to secure your seat.`, btn: "Confirm registration" },
    lesson_request:           { s: "New lesson request", t: "New lesson request", b: () => `You received a new individual lesson request.`, btn: "View request" },
    lesson_accepted:          { s: "Your lesson booking is confirmed!", t: "Booking confirmed", b: (p) => `Your lesson request was accepted for ${esc(fmtDate(p.scheduled_at, "en"))}.`, btn: "View session" },
    lesson_rejected:          { s: "Your lesson request was declined", t: "Request declined", b: () => `Your lesson request could not be accepted. Browse other available teachers.`, btn: "Browse teachers" },
    lesson_cancelled:         { s: "Lesson cancelled", t: "Lesson cancelled", b: (p) => `A scheduled lesson was cancelled.${reasonBlock(p, "en")}<br>Your credit balance is preserved.`, btn: "Find alternative lessons" },
    lesson_completed:         { s: "Your lesson is completed", t: "Lesson completed", b: () => `Your lesson session is completed. You can now leave feedback for your teacher.`, btn: "Open sessions" },
    lesson_reminder_24h:      { s: "Your lesson starts in 24 hours.", t: "24 hours left", b: (p) => `Your scheduled lesson starts in 24 hours: ${esc(fmtDate(p.scheduled_at, "en"))}.`, btn: "View session" },
    lesson_reminder_1h:       { s: "Your lesson starts in 1 hour.", t: "1 hour left", b: () => `Your lesson starts in 1 hour. Join the video room on time.`, btn: "Join room" },
    credit_transaction:       { s: "Your credit balance has been updated.", t: "Credit transaction", b: (p) => `Transaction amount: <b>${Number(p.amount) > 0 ? "+" : ""}${esc(p.amount)}</b> credits${p.note ? ` — ${esc(p.note)}` : ""}.<br>Updated balance: <b>${esc(p.balance)}</b> credits.`, btn: "Open wallet" },
    new_message:              { s: "You have a new message", t: "Communication update", b: () => `You have a new message or communication update on Of Course.`, btn: "Open platform" },
    _generic:                 { s: "Of Course notification", t: "Notification", b: () => `You have a new update on Of Course.`, btn: "Open platform" },
  },
  ru: {
    group_participant_joined: { s: "Новый участник присоединился к вашей группе.", t: "Новый участник", b: (p) => `К групповому занятию «${esc(p.title)}» присоединился новый участник.`, btn: "Управлять занятием" },
    group_participant_left:   { s: "Участник покинул групповое занятие", t: "Участник вышел", b: (p) => `Участник отменил запись на «${esc(p.title)}».`, btn: "Управлять занятием" },
    group_reached_min:        { s: "Ваша группа набрала минимум участников!", t: "Минимум достигнут", b: (p) => `Занятие «${esc(p.title)}» набрало минимальное число участников. Вы можете подтвердить проведение.`, btn: "Подтвердить" },
    group_confirmed:          { s: "Ваше групповое занятие подтверждено!", t: "Групповое занятие подтверждено", b: (p) => `Занятие «${esc(p.title)}» подтверждено. Время: ${esc(fmtDate(p.scheduled_at, "ru"))}.`, btn: "Открыть занятие" },
    group_waiting:            { s: "Групповое занятие пока не набрало минимум участников", t: "Ожидание участников", b: (p) => `Срок регистрации на «${esc(p.title)}» истёк, но минимум участников не набран. Можно перенести время или выйти без потери кредитов.`, btn: "Перейти к занятию" },
    group_reminder_24h:       { s: "До вашего занятия осталось 24 часа.", t: "Осталось 24 часа", b: (p) => `Занятие «${esc(p.title)}» начнётся через 24 часа: ${esc(fmtDate(p.scheduled_at, "ru"))}.`, btn: "Подготовиться" },
    group_reminder_1h:        { s: "До вашего занятия остался 1 час.", t: "Остался 1 час", b: (p) => `Занятие «${esc(p.title)}» начнётся через 1 час. Присоединяйтесь к комнате вовремя.`, btn: "Войти в комнату" },
    group_reschedule_proposed:{ s: "Предложено новое время проведения занятия", t: "Предложение переноса", b: (p) => `Преподаватель предложил новое расписание для «${esc(p.title)}».${proposedBlock(p, "ru")}<br>Пожалуйста, примите или отклоните предложение.`, btn: "Рассмотреть предложение" },
    group_reschedule_applied: { s: "Расписание вашего занятия изменено.", t: "Новое время подтверждено", b: (p) => `Новое время занятия «${esc(p.title)}»: ${esc(fmtDate(p.scheduled_at, "ru"))}.`, btn: "Открыть занятие" },
    group_cancelled:          { s: "Групповое занятие отменено", t: "Занятие отменено", b: (p) => `Групповое занятие «${esc(p.title)}» было отменено.${reasonBlock(p, "ru")}<br>Ваш кредитный баланс сохранён. Посмотрите альтернативные занятия на платформе.`, btn: "Найти альтернативы" },
    group_completed:          { s: "Групповое занятие завершено", t: "Завершено", b: (p) => `Групповое занятие «${esc(p.title)}» успешно завершено. Оставьте отзыв о преподавателе!`, btn: "Оставить отзыв" },
    group_seat_available:     { s: "В групповом занятии освободилось место!", t: "Доступно место", b: (p) => `В занятии «${esc(p.title)}» появилось свободное место — подтвердите регистрацию.`, btn: "Подтвердить запись" },
    group_interest_ready:     { s: "Собрано достаточно заявок в листе ожидания!", t: "Группа готова к набору", b: (p) => `Достаточно студентов выразили интерес к «${esc(p.title)}». Подтвердите регистрацию, чтобы занять место.`, btn: "Подтвердить запись" },
    lesson_request:           { s: "Новая заявка на занятие", t: "Новая заявка", b: () => `Вам поступил новый запрос на индивидуальное занятие.`, btn: "Открыть заявку" },
    lesson_accepted:          { s: "Ваше занятие подтверждено!", t: "Бронирование подтверждено", b: (p) => `Ваша заявка на занятие принята. Время: ${esc(fmtDate(p.scheduled_at, "ru"))}.`, btn: "Открыть сеанс" },
    lesson_rejected:          { s: "Заявка на занятие отклонена", t: "Заявка отклонена", b: () => `К сожалению, заявка на занятие была отклонена. Выберите другого преподавателя в каталоге.`, btn: "Смотреть каталог" },
    lesson_cancelled:         { s: "Занятие отменено", t: "Занятие отменено", b: (p) => `Запланированное занятие отменено.${reasonBlock(p, "ru")}<br>Ваш баланс кредитов не изменился.`, btn: "Найти альтернативы" },
    lesson_completed:         { s: "Ваше занятие завершено", t: "Завершено", b: () => `Сеанс успешно завершён. Вы можете оценить занятие и оставить отзыв.`, btn: "Перейти к сеансам" },
    lesson_reminder_24h:      { s: "До вашего занятия осталось 24 часа.", t: "Осталось 24 часа", b: (p) => `Ваше занятие начнётся через 24 часа: ${esc(fmtDate(p.scheduled_at, "ru"))}.`, btn: "Открыть сеанс" },
    lesson_reminder_1h:       { s: "До вашего занятия остался 1 час.", t: "Остался 1 час", b: () => `Занятие начнётся через 1 час. Подключитесь к видеокомнате вовремя.`, btn: "Войти в комнату" },
    credit_transaction:       { s: "Ваш кредитный баланс обновлён.", t: "Операция с кредитами", b: (p) => `Сумма операции: <b>${Number(p.amount) > 0 ? "+" : ""}${esc(p.amount)}</b> кр.${p.note ? ` — ${esc(p.note)}` : ""}.<br>Обновлённый баланс: <b>${esc(p.balance)}</b> кр.`, btn: "Открыть кошелёк" },
    new_message:              { s: "У вас новое сообщение", t: "Новое сообщение", b: () => `На платформе Of Course для вас появилось новое сообщение.`, btn: "Открыть платформу" },
    _generic:                 { s: "Уведомление Of Course", t: "Уведомление", b: () => `У вас новое уведомление на платформе Of Course.`, btn: "Открыть платформу" },
  },
  tr: {
    group_participant_joined: { s: "Grubunuza yeni bir katılımcı katıldı.", t: "Yeni katılımcı", b: (p) => `“${esc(p.title)}” grup dersinize yeni bir katılımcı katıldı.`, btn: "Dersi yönet" },
    group_participant_left:   { s: "Bir katılımcı grup dersinden ayrıldı", t: "Katılımcı ayrıldı", b: (p) => `“${esc(p.title)}” dersinden bir katılımcı ayrıldı.`, btn: "Dersi yönet" },
    group_reached_min:        { s: "Grup dersiniz minimum katılımcı sayısına ulaştı!", t: "Minimum sayıya ulaşıldı", b: (p) => `“${esc(p.title)}” dersi minimum katılımcı sayısına ulaştı. Dersi onaylayabilirsiniz.`, btn: "Dersi onayla" },
    group_confirmed:          { s: "Grup dersiniz onaylandı!", t: "Grup dersi onaylandı", b: (p) => `“${esc(p.title)}” dersi onaylandı. Zaman: ${esc(fmtDate(p.scheduled_at, "tr"))}.`, btn: "Derse git" },
    group_waiting:            { s: "Grup dersiniz henüz minimum katılımcıya ulaşmadı", t: "Katılımcılar bekleniyor", b: (p) => `“${esc(p.title)}” için kayıt süresi doldu ancak minimum katılımcı toplanmadı. Yeni saat önerebilir veya ceza olmadan ayrılabilirsiniz.`, btn: "Dersi incele" },
    group_reminder_24h:       { s: "Dersinize 24 saat kaldı.", t: "24 saat kaldı", b: (p) => `“${esc(p.title)}” dersi 24 saat sonra başlıyor: ${esc(fmtDate(p.scheduled_at, "tr"))}.`, btn: "Derse hazırlan" },
    group_reminder_1h:        { s: "Dersinize 1 saat kaldı.", t: "1 saat kaldı", b: (p) => `“${esc(p.title)}” dersi 1 saat sonra başlıyor. Video odasına zamanında katılın.`, btn: "Odaya katıl" },
    group_reschedule_proposed:{ s: "Dersiniz için yeni bir zaman önerildi", t: "Yeni zaman önerisi", b: (p) => `Öğretmen “${esc(p.title)}” dersi için yeni bir tarih/saat önerdi.${proposedBlock(p, "tr")}<br>Lütfen öneriyi inceleyip kabul veya reddedin.`, btn: "Öneriyi incele" },
    group_reschedule_applied: { s: "Ders programınız değişti.", t: "Yeni zaman onaylandı", b: (p) => `“${esc(p.title)}” dersinin yeni zamanı: ${esc(fmtDate(p.scheduled_at, "tr"))}.`, btn: "Dersi aç" },
    group_cancelled:          { s: "Grup dersi iptal edildi", t: "Grup dersi iptal edildi", b: (p) => `“${esc(p.title)}” dersi iptal edildi.${reasonBlock(p, "tr")}<br>Kredi bakiyeniz korunmuştur. Alternatif derslere göz atabilirsiniz.`, btn: "Alternatif dersler" },
    group_completed:          { s: "Grup dersi tamamlandı", t: "Tamamlandı", b: (p) => `“${esc(p.title)}” dersi başarıyla tamamlandı. Geri bildiriminizi paylaşın!`, btn: "Değerlendir" },
    group_seat_available:     { s: "Grup dersinde yeni kontenjan açıldı!", t: "Boş kontenjan var", b: (p) => `“${esc(p.title)}” dersinde yeni yer açıldı — kaydınızı hemen onaylayın.`, btn: "Kaydı onayla" },
    group_interest_ready:     { s: "Bekleme listesindeki ders için yeterli ilgi toplandı!", t: "Kayıt için hazır", b: (p) => `“${esc(p.title)}” dersi için yeterli öğrenci ilgi gösterdi. Kaydınızı onaylayarak yerinizi ayırtın.`, btn: "Kaydı onayla" },
    lesson_request:           { s: "Yeni ders talebi", t: "Yeni ders talebi", b: () => `Size yeni bir bireysel ders talebi gönderildi.`, btn: "Talebi gör" },
    lesson_accepted:          { s: "Ders rezervasyonunuz onaylandı!", t: "Rezervasyon onaylandı", b: (p) => `Ders talebiniz kabul edildi. Zaman: ${esc(fmtDate(p.scheduled_at, "tr"))}.`, btn: "Seansı gör" },
    lesson_rejected:          { s: "Ders talebiniz reddedildi", t: "Talep reddedildi", b: () => `Ders talebiniz kabul edilemedi. Katalogdan diğer öğretmenleri inceleyebilirsiniz.`, btn: "Öğretmenlere bak" },
    lesson_cancelled:         { s: "Ders iptal edildi", t: "Ders iptal edildi", b: (p) => `Planlanan ders iptal edildi.${reasonBlock(p, "tr")}<br>Kredi bakiyeniz değişmemiştir.`, btn: "Alternatif dersler" },
    lesson_completed:         { s: "Ders seansınız tamamlandı", t: "Tamamlandı", b: () => `Ders seansınız başarıyla tamamlandı. Öğretmeniniz için değerlendirme yazabilirsiniz.`, btn: "Seanslara git" },
    lesson_reminder_24h:      { s: "Dersinize 24 saat kaldı.", t: "24 saat kaldı", b: (p) => `Planlanan dersinize 24 saat kaldı: ${esc(fmtDate(p.scheduled_at, "tr"))}.`, btn: "Seansı gör" },
    lesson_reminder_1h:       { s: "Dersinize 1 saat kaldı.", t: "1 saat kaldı", b: () => `Dersiniz 1 saat sonra başlıyor. Video odasına zamanında katılın.`, btn: "Odaya katıl" },
    credit_transaction:       { s: "Kredi bakiyeniz güncellendi.", t: "Kredi işlemi", b: (p) => `İşlem tutarı: <b>${Number(p.amount) > 0 ? "+" : ""}${esc(p.amount)}</b> kredi${p.note ? ` — ${esc(p.note)}` : ""}.<br>Güncel bakiye: <b>${esc(p.balance)}</b> kredi.`, btn: "Cüzdanı aç" },
    new_message:              { s: "Yeni mesajınız var", t: "İletişim bildirimi", b: () => `Of Course üzerinde yeni bir mesajınız veya iletişim güncellemeniz var.`, btn: "Platformu aç" },
    _generic:                 { s: "Of Course bildirimi", t: "Bildirim", b: () => `Of Course üzerinde yeni bir bildiriminiz var.`, btn: "Platforma git" },
  },
};

export function buildEmail(row: Pick<QueueRow, "event_type" | "lang" | "subject" | "payload">): {
  subject: string;
  html: string;
} {
  const lang = normalizeLang(row.lang ?? (row.payload?.lang as string | undefined));
  const map = T[lang][row.event_type] || T[lang]._generic;
  const chrome = CHROME[lang];
  const p: EmailPayload = row.payload || {};
  const relUrl = typeof p.url === "string" && p.url.startsWith("/") ? p.url : "/groups";
  const url = `${SITE}${relUrl}`;
  const body = map.b(p);

  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:${BG_WHITE};font-family:Inter,'Segoe UI',Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BG_WHITE};padding:24px 12px;">
   <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;border:1px solid ${ACCENT};border-radius:16px;overflow:hidden;background:${BG_WHITE};">
     <tr><td style="background:${BRAND};padding:22px 28px;">
       <span style="font-size:21px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">Of Course</span>
       <span style="display:block;font-size:12px;color:${ACCENT};margin-top:3px;">${esc(chrome.tagline)}</span>
     </td></tr>
     <tr><td style="padding:26px 28px 10px;">
       <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#1c1233;">${esc(map.t)}</h1>
       <p style="margin:0 0 20px;font-size:14px;line-height:1.65;color:#4b4260;">${body}</p>
       <a href="${esc(url)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:10px;">${esc(map.btn)}</a>
     </td></tr>
     <tr><td style="padding:18px 28px 24px;border-top:1px solid #f5ecfc;">
       <p style="margin:0;font-size:11px;line-height:1.6;color:#7d7296;">
         ${esc(chrome.footerPrefix)}
         <a href="${SITE}/profile#notifications" style="color:${BRAND};font-weight:600;text-decoration:underline;">${esc(chrome.footerLink)}</a>
       </p>
     </td></tr>
    </table>
    <p style="max-width:540px;margin:14px auto 0;font-size:11px;color:#a59bb5;">© Of Course — <a href="${SITE}" style="color:${BRAND};text-decoration:none;">ofcourse.az</a></p>
   </td></tr>
  </table></body></html>`;

  return { subject: row.subject || map.s, html };
}

// ---------- Provayder abstraksiyası: Resend / Brevo / SendGrid ----------
export async function sendEmail(
  email: OutgoingEmail,
  config: ProviderConfig,
  fetchImpl: FetchLike = fetch
): Promise<{ id?: string; provider: EmailProviderName }> {
  const { provider, apiKey, fromEmail, fromName } = config;
  const formattedFrom = fromEmail.includes("<") ? fromEmail : `${fromName} <${fromEmail}>`;

  if (provider === "brevo") {
    const res = await fetchImpl("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: fromName, email: fromEmail.replace(/.*<([^>]+)>.*/, "$1") },
        to: [{ email: email.to }],
        subject: email.subject,
        htmlContent: email.html,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`brevo_${res.status}: ${text.slice(0, 300)}`);
    }
    const json = await res.json().catch(() => ({}));
    return { id: json?.messageId, provider: "brevo" };
  }

  if (provider === "sendgrid") {
    const res = await fetchImpl("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: email.to }] }],
        from: { name: fromName, email: fromEmail.replace(/.*<([^>]+)>.*/, "$1") },
        subject: email.subject,
        content: [{ type: "text/html", value: email.html }],
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`sendgrid_${res.status}: ${text.slice(0, 300)}`);
    }
    return { provider: "sendgrid" };
  }

  // Default & tövsiyə olunan provayder: Resend
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: formattedFrom,
      to: [email.to],
      subject: email.subject,
      html: email.html,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`resend_${res.status}: ${text.slice(0, 300)}`);
  }
  const json = await res.json().catch(() => ({}));
  return { id: json?.id, provider: "resend" };
}

// ---------- Spec #13 İxtisaslaşmış E-poçt Servis Funksiyaları ----------
export function sendLessonConfirmationEmail(row: QueueRow, config: ProviderConfig, fetchImpl?: FetchLike) {
  const { subject, html } = buildEmail({ ...row, event_type: "lesson_accepted" });
  return sendEmail({ to: row.recipient_email, subject, html }, config, fetchImpl);
}

export function sendGroupConfirmationEmail(row: QueueRow, config: ProviderConfig, fetchImpl?: FetchLike) {
  const { subject, html } = buildEmail({ ...row, event_type: "group_confirmed" });
  return sendEmail({ to: row.recipient_email, subject, html }, config, fetchImpl);
}

export function sendLessonReminderEmail(row: QueueRow, config: ProviderConfig, fetchImpl?: FetchLike) {
  const { subject, html } = buildEmail(row);
  return sendEmail({ to: row.recipient_email, subject, html }, config, fetchImpl);
}

export function sendLessonCancellationEmail(row: QueueRow, config: ProviderConfig, fetchImpl?: FetchLike) {
  const { subject, html } = buildEmail(row);
  return sendEmail({ to: row.recipient_email, subject, html }, config, fetchImpl);
}

export function sendCreditNotificationEmail(row: QueueRow, config: ProviderConfig, fetchImpl?: FetchLike) {
  const { subject, html } = buildEmail({ ...row, event_type: "credit_transaction" });
  return sendEmail({ to: row.recipient_email, subject, html }, config, fetchImpl);
}

export function dispatchQueueRowEmail(row: QueueRow, config: ProviderConfig, fetchImpl?: FetchLike) {
  switch (row.event_type) {
    case "lesson_accepted":
      return sendLessonConfirmationEmail(row, config, fetchImpl);
    case "group_confirmed":
      return sendGroupConfirmationEmail(row, config, fetchImpl);
    case "lesson_reminder_24h":
    case "lesson_reminder_1h":
    case "group_reminder_24h":
    case "group_reminder_1h":
      return sendLessonReminderEmail(row, config, fetchImpl);
    case "lesson_cancelled":
    case "group_cancelled":
      return sendLessonCancellationEmail(row, config, fetchImpl);
    case "credit_transaction":
      return sendCreditNotificationEmail(row, config, fetchImpl);
    default: {
      const { subject, html } = buildEmail(row);
      return sendEmail({ to: row.recipient_email, subject, html }, config, fetchImpl);
    }
  }
}

export function computeRetryBackoffMinutes(attempts: number): number {
  if (attempts <= 2) return 2;
  if (attempts === 3) return 5;
  return 15;
}
