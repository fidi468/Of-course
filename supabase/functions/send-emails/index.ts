// Of Course — send-emails Edge Function
// E-poçt növbəsini işləyir: notification_queue (pending) → Resend API.
// Çağırış: cron (pg_net) hər dəqiqə, Authorization: Bearer <service key>.
// RESEND_API_KEY funksiya sirridir (REQUIRES EXTERNAL CONFIGURATION).
// Provayder dəyişərsə: yalnız sendViaProvider() dəyişdirilir.

const SITE = "https://www.ofcourse.az";
const BRAND = "#8321D4";
const ACCENT = "#EFC9F8";

// ---------- yardımcılar ----------
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function fmtDate(d, lang) {
  if (!d) return "";
  try {
    const dt = new Date(d);
    const loc = { az: "az-AZ", en: "en-GB", ru: "ru-RU", tr: "tr-TR" }[lang] || "az-AZ";
    return dt.toLocaleString(loc, {
      weekday: "short", day: "numeric", month: "short",
      hour: "2-digit", minute: "2-digit",
    });
  } catch { return String(d); }
}

// ---------- mətn xəritəsi [lang][event] → {s: subject, t: title, b: body, btn} ----------
const T = {
  az: {
    group_participant_joined: { s: "Qrup dərsinizə yeni iştirakçı qoşuldu", t: "Yeni iştirakçı", b: (p) => `«${esc(p.title)}» dərsinizə yeni iştirakçı qoşuldu.`, btn: "Dərsi idarə et" },
    group_participant_left:   { s: "İştirakçı qrup dərsindən çıxdı", t: "İştirakçı çıxdı", b: (p) => `«${esc(p.title)}» dərsindən bir iştirakçı çıxdı.`, btn: "Dərsi idarə et" },
    group_reached_min:        { s: "Qrup dərsiniz minimum iştirakçıya çatdı!", t: "Minimum hədəf qarşılandı", b: (p) => `«${esc(p.title)}» dərsiniz minimum iştirakçı sayına çatdı. Təsdiqləyə bilərsiniz.`, btn: "Təsdiq et" },
    group_confirmed:          { s: "Qrup dərsiniz təsdiqləndi!", t: "Dərs təsdiqləndi", b: (p) => `«${esc(p.title)}» dərsi təsdiqləndi. Vaxt: ${fmtDate(p.scheduled_at, "az")}.`, btn: "Dərsə keçid" },
    group_waiting:            { s: "Qrup dərsiniz hələ tamamlanmayıb", t: "İştirakçılar gözlənilir", b: (p) => `«${esc(p.title)}» dərsi üçün qeydiyyat müddəti bitdi, amma minimum iştirakçı toplanmadı. Yeni vaxt təklif edə və ya dərsi ləğv edə bilərsiniz.`, btn: "Seçim et" },
    group_reminder_24h:       { s: "Dərsinizə 24 saat qaldı", t: "24 saat qaldı", b: (p) => `«${esc(p.title)}» dərsi 24 saatdan sonra başlayır: ${fmtDate(p.scheduled_at, "az")}.`, btn: "Dərsə hazırlaş" },
    group_reminder_1h:        { s: "Dərsinizə 1 saat qaldı", t: "1 saat qaldı", b: (p) => `«${esc(p.title)}» dərsi 1 saatdan sonra başlayır. Otağa vaxtında qoşulun.`, btn: "Otağa keç" },
    group_reschedule_proposed:{ s: "Dərsinizin vaxtı dəyişdirilməsi təklif olunur", t: "Yeni vaxt təklifi", b: (p) => `«${esc(p.title)}» dərsi üçün yeni vaxt təklif edildi. Cavab verin.`, btn: "Cavab ver" },
    group_reschedule_applied: { s: "Dərsinizin vaxtı dəyişdirildi", t: "Yeni vaxt tətbiq olundu", b: (p) => `«${esc(p.title)}» dərsinin yeni vaxtı: ${fmtDate(p.scheduled_at, "az")}.`, btn: "Təqvimi aç" },
    group_cancelled:          { s: "Qrup dərsi ləğv edildi", t: "Dərs ləğv edildi", b: (p) => `«${esc(p.title)}» dərsi ləğv edildi. Kreditləriniz toxunulmazdır. Alternativ dərslərə baxın.`, btn: "Dərslərə bax" },
    group_completed:          { s: "Qrup dərsi tamamlandı", t: "Dərs tamamlandı", b: (p) => `«${esc(p.title)}» dərsi tamamlandı. Rəyinizi bölüşün!`, btn: "Rəy yaz" },
    group_seat_available:     { s: "Qrup dərsində yer açıldı!", t: "Yer açıldı", b: (p) => `«${esc(p.title)}» dərsində sizin üçün yer açıldı — qeydiyyatınızı təsdiqləyin.`, btn: "Qeydiyyatdan keç" },
    lesson_request:           { s: "Yeni dərs sorğusu", t: "Yeni sorğu", b: () => `Sizə yeni dərs sorğusu göndərildi.`, btn: "Sorğuya bax" },
    lesson_accepted:          { s: "Dərs sorğunuz qəbul edildi!", t: "Sorğu qəbul edildi", b: (p) => `Dərs sorğunuz qəbul edildi. Vaxt: ${fmtDate(p.scheduled_at, "az")}.`, btn: "Dərsə hazırlaş" },
    lesson_rejected:          { s: "Dərs sorğunuz rədd edildi", t: "Sorğu rədd edildi", b: () => `Təəssüf ki, dərs sorğunuz rədd edildi. Digər müəllimlərə baxın.`, btn: "Müəllimlərə bax" },
    lesson_cancelled:         { s: "Dərs ləğv edildi", t: "Dərs ləğv edildi", b: () => `Planlaşdırılan dərs ləğv edildi. Kreditləriniz toxunulmazdır.`, btn: "Dərslərə bax" },
    lesson_reminder_24h:      { s: "Dərsinizə 24 saat qaldı", t: "24 saat qaldı", b: (p) => `Dərsiniz 24 saatdan sonra: ${fmtDate(p.scheduled_at, "az")}.`, btn: "Dərsə hazırlaş" },
    lesson_reminder_1h:       { s: "Dərsinizə 1 saat qaldı", t: "1 saat qaldı", b: () => `Dərsiniz 1 saatdan sonra başlayır. Otağa vaxtında qoşulun.`, btn: "Otağa keç" },
    credit_transaction:       { s: "Kredit balansınız yeniləndi", t: "Kredit əməliyyatı", b: (p) => `Əməliyyat: <b>${Number(p.amount) > 0 ? "+" : ""}${esc(p.amount)}</b> kredit — ${esc(p.note)}.<br>Yeni balans: <b>${esc(p.balance)}</b> kredit.`, btn: "Kabinetə keç" },
    _generic:                 { s: "Of Course bildirişi", t: "Bildiriş", b: () => `Sizin üçün yenilik var.`, btn: "Platformaya keç" },
  },
  en: {
    group_participant_joined: { s: "A new participant joined your group lesson", t: "New participant", b: (p) => `Someone joined your lesson “${esc(p.title)}”.`, btn: "Manage lesson" },
    group_participant_left:   { s: "A participant left your group lesson", t: "Participant left", b: (p) => `A participant left “${esc(p.title)}”.`, btn: "Manage lesson" },
    group_reached_min:        { s: "Your group lesson reached its minimum!", t: "Minimum reached", b: (p) => `“${esc(p.title)}” reached the minimum participant count. You can confirm it now.`, btn: "Confirm" },
    group_confirmed:          { s: "Your group lesson is confirmed!", t: "Lesson confirmed", b: (p) => `“${esc(p.title)}” is confirmed for ${fmtDate(p.scheduled_at, "en")}.`, btn: "Open lesson" },
    group_waiting:            { s: "Your group lesson is still short of participants", t: "Waiting for participants", b: (p) => `Registration for “${esc(p.title)}” closed but the minimum was not reached. Propose a new time or cancel.`, btn: "Choose" },
    group_reminder_24h:       { s: "Your lesson starts in 24 hours", t: "24 hours left", b: (p) => `“${esc(p.title)}” starts in 24 hours: ${fmtDate(p.scheduled_at, "en")}.`, btn: "Get ready" },
    group_reminder_1h:        { s: "Your lesson starts in 1 hour", t: "1 hour left", b: (p) => `“${esc(p.title)}” starts in 1 hour. Join the room on time.`, btn: "Join room" },
    group_reschedule_proposed:{ s: "A new time has been proposed for your lesson", t: "Reschedule proposal", b: (p) => `A new time was proposed for “${esc(p.title)}”. Please respond.`, btn: "Respond" },
    group_reschedule_applied: { s: "Your lesson schedule has changed", t: "New schedule applied", b: (p) => `“${esc(p.title)}” now takes place at ${fmtDate(p.scheduled_at, "en")}.`, btn: "Open calendar" },
    group_cancelled:          { s: "Group lesson cancelled", t: "Lesson cancelled", b: (p) => `“${esc(p.title)}” was cancelled. Your credits are unaffected. Browse alternatives.`, btn: "Browse lessons" },
    group_completed:          { s: "Group lesson completed", t: "Lesson completed", b: (p) => `“${esc(p.title)}” is completed. Share your feedback!`, btn: "Write a review" },
    group_seat_available:     { s: "A seat opened in your group lesson!", t: "Seat available", b: (p) => `A seat opened in “${esc(p.title)}” — confirm your registration.`, btn: "Register" },
    lesson_request:           { s: "New lesson request", t: "New request", b: () => `You received a new lesson request.`, btn: "View request" },
    lesson_accepted:          { s: "Your lesson request was accepted!", t: "Request accepted", b: (p) => `Your lesson request was accepted. Time: ${fmtDate(p.scheduled_at, "en")}.`, btn: "Get ready" },
    lesson_rejected:          { s: "Your lesson request was declined", t: "Request declined", b: () => `Unfortunately your lesson request was declined. Browse other teachers.`, btn: "Browse teachers" },
    lesson_cancelled:         { s: "Lesson cancelled", t: "Lesson cancelled", b: () => `A scheduled lesson was cancelled. Your credits are unaffected.`, btn: "Browse lessons" },
    lesson_reminder_24h:      { s: "Your lesson starts in 24 hours", t: "24 hours left", b: (p) => `Your lesson starts in 24 hours: ${fmtDate(p.scheduled_at, "en")}.`, btn: "Get ready" },
    lesson_reminder_1h:       { s: "Your lesson starts in 1 hour", t: "1 hour left", b: () => `Your lesson starts in 1 hour. Join the room on time.`, btn: "Join room" },
    credit_transaction:       { s: "Your credit balance has been updated", t: "Credit transaction", b: (p) => `Transaction: <b>${Number(p.amount) > 0 ? "+" : ""}${esc(p.amount)}</b> credits — ${esc(p.note)}.<br>New balance: <b>${esc(p.balance)}</b> credits.`, btn: "Open wallet" },
    _generic:                 { s: "Of Course notification", t: "Notification", b: () => `You have a new update.`, btn: "Open platform" },
  },
  ru: {
    group_participant_joined: { s: "Новый участник присоединился к вашей группе", t: "Новый участник", b: (p) => `К занятию «${esc(p.title)}» присоединился новый участник.`, btn: "Управлять" },
    group_participant_left:   { s: "Участник покинул групповое занятие", t: "Участник вышел", b: (p) => `Один участник покинул «${esc(p.title)}».`, btn: "Управлять" },
    group_reached_min:        { s: "Ваша группа набрала минимум участников!", t: "Минимум достигнут", b: (p) => `«${esc(p.title)}» набрало минимум участников. Можно подтвердить.`, btn: "Подтвердить" },
    group_confirmed:          { s: "Ваше групповое занятие подтверждено!", t: "Занятие подтверждено", b: (p) => `«${esc(p.title)}» подтверждено. Время: ${fmtDate(p.scheduled_at, "ru")}.`, btn: "Открыть" },
    group_waiting:            { s: "Ваша группа ещё не набрана", t: "Ждём участников", b: (p) => `Регистрация на «${esc(p.title)}» закрыта, минимум не собран. Предложите новое время или отмените.`, btn: "Выбрать" },
    group_reminder_24h:       { s: "До вашего занятия 24 часа", t: "Осталось 24 часа", b: (p) => `«${esc(p.title)}» начнётся через 24 часа: ${fmtDate(p.scheduled_at, "ru")}.`, btn: "Подготовиться" },
    group_reminder_1h:        { s: "До вашего занятия 1 час", t: "Остался 1 час", b: (p) => `«${esc(p.title)}» начнётся через час. Присоединитесь вовремя.`, btn: "Войти" },
    group_reschedule_proposed:{ s: "Для вашего занятия предложено новое время", t: "Предложение переноса", b: (p) => `Для «${esc(p.title)}» предложено новое время. Ответьте, пожалуйста.`, btn: "Ответить" },
    group_reschedule_applied: { s: "Время вашего занятия изменено", t: "Перенос применён", b: (p) => `«${esc(p.title)}» теперь пройдёт: ${fmtDate(p.scheduled_at, "ru")}.`, btn: "Календарь" },
    group_cancelled:          { s: "Групповое занятие отменено", t: "Занятие отменено", b: (p) => `«${esc(p.title)}» отменено. Ваши кредиты не затронуты.`, btn: "Смотреть" },
    group_completed:          { s: "Групповое занятие завершено", t: "Занятие завершено", b: (p) => `«${esc(p.title)}» завершено. Поделитесь впечатлениями!`, btn: "Отзыв" },
    group_seat_available:     { s: "В группе освободилось место!", t: "Место свободно", b: (p) => `В «${esc(p.title)}» освободилось место — подтвердите регистрацию.`, btn: "Записаться" },
    lesson_request:           { s: "Новая заявка на занятие", t: "Новая заявка", b: () => `Вам отправлена новая заявка на занятие.`, btn: "Смотреть" },
    lesson_accepted:          { s: "Ваша заявка принята!", t: "Заявка принята", b: (p) => `Ваша заявка принята. Время: ${fmtDate(p.scheduled_at, "ru")}.`, btn: "Подготовиться" },
    lesson_rejected:          { s: "Ваша заявка отклонена", t: "Заявка отклонена", b: () => `К сожалению, заявка отклонена. Посмотрите других преподавателей.`, btn: "Смотреть" },
    lesson_cancelled:         { s: "Занятие отменено", t: "Отменено", b: () => `Запланированное занятие отменено. Ваши кредиты не затронуты.`, btn: "Смотреть" },
    lesson_reminder_24h:      { s: "До вашего занятия 24 часа", t: "24 часа", b: (p) => `Занятие через 24 часа: ${fmtDate(p.scheduled_at, "ru")}.`, btn: "Подготовиться" },
    lesson_reminder_1h:       { s: "До вашего занятия 1 час", t: "1 час", b: () => `Занятие начнётся через час. Присоединитесь вовремя.`, btn: "Войти" },
    credit_transaction:       { s: "Ваш кредитный баланс обновлён", t: "Операция с кредитами", b: (p) => `Операция: <b>${Number(p.amount) > 0 ? "+" : ""}${esc(p.amount)}</b> — ${esc(p.note)}.<br>Новый баланс: <b>${esc(p.balance)}</b>.`, btn: "Кошелёк" },
    _generic:                 { s: "Уведомление Of Course", t: "Уведомление", b: () => `У вас новое обновление.`, btn: "Открыть" },
  },
  tr: {
    group_participant_joined: { s: "Grup dersinize yeni katılımcı katıldı", t: "Yeni katılımcı", b: (p) => `“${esc(p.title)}” dersinize yeni bir katılımcı katıldı.`, btn: "Dersi yönet" },
    group_participant_left:   { s: "Bir katılımcı grup dersinden ayrıldı", t: "Katılımcı ayrıldı", b: (p) => `“${esc(p.title)}” dersinden bir katılımcı ayrıldı.`, btn: "Dersi yönet" },
    group_reached_min:        { s: "Grubunuz minimum katılımcıya ulaştı!", t: "Minimum karşılandı", b: (p) => `“${esc(p.title)}” dersi minimum katılımcıya ulaştı. Onaylayabilirsiniz.`, btn: "Onayla" },
    group_confirmed:          { s: "Grup dersiniz onaylandı!", t: "Ders onaylandı", b: (p) => `“${esc(p.title)}” dersi onaylandı. Saat: ${fmtDate(p.scheduled_at, "tr")}.`, btn: "Derse git" },
    group_waiting:            { s: "Grubunuz henüz tamamlanmadı", t: "Katılımcılar bekleniyor", b: (p) => `“${esc(p.title)}” dersi için kayıt kapandı ama minimum sağlanmadı. Yeni zaman önerin veya iptal edin.`, btn: "Seç" },
    group_reminder_24h:       { s: "Dersinize 24 saat kaldı", t: "24 saat kaldı", b: (p) => `“${esc(p.title)}” dersi 24 saat sonra: ${fmtDate(p.scheduled_at, "tr")}.`, btn: "Hazırlan" },
    group_reminder_1h:        { s: "Dersinize 1 saat kaldı", t: "1 saat kaldı", b: (p) => `“${esc(p.title)}” dersi 1 saat sonra başlıyor. Zamanında katılın.`, btn: "Odaya gir" },
    group_reschedule_proposed:{ s: "Dersiniz için yeni saat önerildi", t: "Yeni saat önerisi", b: (p) => `“${esc(p.title)}” dersi için yeni saat önerildi. Lütfen yanıtlayın.`, btn: "Yanıtla" },
    group_reschedule_applied: { s: "Dersinizin saati değişti", t: "Yeni saat uygulandı", b: (p) => `“${esc(p.title)}” dersi artık: ${fmtDate(p.scheduled_at, "tr")}.`, btn: "Takvim" },
    group_cancelled:          { s: "Grup dersi iptal edildi", t: "Ders iptal", b: (p) => `“${esc(p.title)}” dersi iptal edildi. Kredileriniz etkilenmez.`, btn: "Derslere bak" },
    group_completed:          { s: "Grup dersi tamamlandı", t: "Ders tamamlandı", b: (p) => `“${esc(p.title)}” dersi tamamlandı. Deneyiminizi paylaşın!`, btn: "Yorum yaz" },
    group_seat_available:     { s: "Grup dersinde yer açıldı!", t: "Yer var", b: (p) => `“${esc(p.title)}” dersinde sizin için yer açıldı — kaydınızı onaylayın.`, btn: "Kaydol" },
    lesson_request:           { s: "Yeni ders talebi", t: "Yeni talep", b: () => `Yeni bir ders talebi aldınız.`, btn: "Talebe bak" },
    lesson_accepted:          { s: "Ders talebiniz kabul edildi!", t: "Talep kabul", b: (p) => `Ders talebiniz kabul edildi. Saat: ${fmtDate(p.scheduled_at, "tr")}.`, btn: "Hazırlan" },
    lesson_rejected:          { s: "Ders talebiniz reddedildi", t: "Talep reddi", b: () => `Maalesef talebiniz reddedildi. Diğer öğretmenlere bakın.`, btn: "Öğretmenler" },
    lesson_cancelled:         { s: "Ders iptal edildi", t: "İptal", b: () => `Planlanan ders iptal edildi. Kredileriniz etkilenmez.`, btn: "Derslere bak" },
    lesson_reminder_24h:      { s: "Dersinize 24 saat kaldı", t: "24 saat", b: (p) => `Dersiniz 24 saat sonra: ${fmtDate(p.scheduled_at, "tr")}.`, btn: "Hazırlan" },
    lesson_reminder_1h:       { s: "Dersinize 1 saat kaldı", t: "1 saat", b: () => `Dersiniz 1 saat sonra başlıyor. Zamanında katılın.`, btn: "Odaya gir" },
    credit_transaction:       { s: "Kredi bakiyeniz güncellendi", t: "Kredi işlemi", b: (p) => `İşlem: <b>${Number(p.amount) > 0 ? "+" : ""}${esc(p.amount)}</b> kredi — ${esc(p.note)}.<br>Yeni bakiye: <b>${esc(p.balance)}</b>.`, btn: "Cüzdana git" },
    _generic:                 { s: "Of Course bildirimi", t: "Bildirim", b: () => `Yeni bir güncellemeniz var.`, btn: "Platforma git" },
  },
};

function buildEmail(row) {
  const lang = ["az", "en", "ru", "tr"].includes(row.lang) ? row.lang : "az";
  const map = T[lang][row.event_type] || T[lang]._generic;
  const p = row.payload || {};
  const url = p.url ? SITE + p.url : SITE + "/groups";
  const body = map.b(p);
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#ffffff;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
   <tr><td align="center">
    <table role="presentation" width="100%" style="max-width:520px;border:1px solid #efe6fb;border-radius:14px;overflow:hidden;">
     <tr><td style="background:${BRAND};padding:22px 28px;">
       <span style="font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">Of Course</span>
       <span style="display:block;font-size:11px;color:${ACCENT};margin-top:2px;">Bilik paylaş · Vaxtını kreditə çevir</span>
     </td></tr>
     <tr><td style="padding:26px 28px 8px;">
       <h1 style="margin:0 0 10px;font-size:20px;line-height:1.3;color:#1c1233;">${esc(map.t)}</h1>
       <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#4b4260;">${body}</p>
       <a href="${url}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:11px 22px;border-radius:9px;">${esc(map.btn)}</a>
     </td></tr>
     <tr><td style="padding:18px 28px 26px;">
       <p style="margin:0;font-size:11px;line-height:1.6;color:#8a80a3;">
         Bu avtomatik bildirişdir. Bildiriş tercihlerini dəyiş:
         <a href="${SITE}/profile#notifications" style="color:${BRAND};">Tənzimləmələr → Bildirişlər</a>
       </p>
     </td></tr>
    </table>
    <p style="max-width:520px;margin:14px auto 0;font-size:10px;color:#b3aabf;">© Of Course — ofcourse.az</p>
   </td></tr>
  </table></body></html>`;
  return { subject: row.subject || map.s, html };
}

// ---------- provayder abstraksiyası (dəyişə bilər) ----------
async function sendViaProvider(apiKey, { to, subject, html }) {
  const from = Deno.env.get("RESEND_FROM") || "Of Course <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`resend_${res.status}: ${text.slice(0, 300)}`);
  }
  return res.json();
}

// ---------- əsas işləyici ----------
Deno.serve(async (req) => {
  // AUTENTİFİKASİYA (env-asılı deyil — açarın ÖZÜ yoxlanılır):
  // təqdim olunan açarla PostgREST-ə sorğu — app_settings cədvəli
  // RLS-də "using (false)" olduğundan YALNIZ service role sətir görür.
  // anon/authenticated açar → boş massiv → 401.
  const auth = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const url = Deno.env.get("SUPABASE_URL") || "";
  if (!auth || !url) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  }

  const headers = {
    "Authorization": `Bearer ${auth}`,
    "apikey": auth,
    "Content-Type": "application/json",
  };

  const probe = await fetch(`${url}/rest/v1/app_settings?select=key&limit=1`, {
    headers: { "Authorization": `Bearer ${auth}`, apikey: auth },
  });
  let probeRows: unknown = null;
  try { probeRows = await probe.json(); } catch { /* boş */ }
  if (!probe.ok || !Array.isArray(probeRows) || probeRows.length === 0) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  }

  // konfiqurasiya yoxdursa — sətirləri pending saxla (backlog axar)
  const apiKey = Deno.env.get("RESEND_API_KEY") || "";
  if (!apiKey) {
    return new Response(
      JSON.stringify({ processed: 0, skipped: "RESEND_API_KEY konfiqurasiya edilməyib" }),
      { status: 200 },
    );
  }

  let limit = 8;
  try { const b = await req.json(); if (b && b.limit) limit = Math.min(25, b.limit); } catch {}

  // 1) növbədən götür
  const claim = await fetch(`${url}/rest/v1/notification_queue?` +
    new URLSearchParams({
      status: "in.(pending,processing)",
      attempts: "lt.5",
      scheduled_at: `lte.${new Date().toISOString()}`,
      order: "scheduled_at.asc",
      limit: String(limit),
      select: "id,user_id,event_type,recipient_email,lang,payload,attempts",
    }), { headers });
  const rows = await claim.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    return new Response(JSON.stringify({ processed: 0 }), { status: 200 });
  }

  const results = { sent: 0, failed: 0 };
  for (const row of rows) {
    try {
      const { subject, html } = buildEmail(row);
      await sendViaProvider(apiKey, { to: row.recipient_email, subject, html });

      await fetch(`${url}/rest/v1/notification_queue?id=eq.${row.id}`, {
        method: "PATCH", headers,
        body: JSON.stringify({ status: "sent", sent_at: new Date().toISOString(), error_message: null }),
      });
      results.sent++;
    } catch (err) {
      const attempts = (row.attempts || 0) + 1;
      const backoffMin = attempts <= 2 ? 2 : attempts === 3 ? 5 : 15;
      await fetch(`${url}/rest/v1/notification_queue?id=eq.${row.id}`, {
        method: "PATCH", headers,
        body: JSON.stringify({
          status: attempts >= 5 ? "failed" : "pending",
          attempts,
          scheduled_at: new Date(Date.now() + backoffMin * 60000).toISOString(),
          error_message: String(err.message || err).slice(0, 300),
        }),
      });
      results.failed++;
    }
  }

  return new Response(JSON.stringify({ processed: rows.length, ...results }), { status: 200 });
});
