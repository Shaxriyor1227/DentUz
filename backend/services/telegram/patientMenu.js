const { Op } = require('sequelize');
const { Appointment, Clinic, Patient, Payment } = require('../../models');
const { withSummary } = require('../../utils/patientSummary');
const { localDate } = require('../../utils/period');
const { escapeHtml } = require('../../utils/telegram');
const {
  notifyAppointmentConfirmedByPatient,
  notifyAppointmentCancelledByPatient,
  notifyBookingRequest,
} = require('../notificationService');
const { startOf, formatDate, formatMoney } = require('./format');
const { patientMenuKeyboard, appointmentButtons, bookingButton } = require('./keyboards');

const MAX_UPCOMING = 5;
const BOOKING_TEXT_MAX = 300;
const BOOKING_LIMIT = 3;
const BOOKING_WINDOW_MS = 24 * 60 * 60 * 1000;
const LAST_PAYMENTS = 3;

/** Callback data owned by this module; everything else belongs to the sales menu. */
const CALLBACK_PATTERN = /^(apt_(ok|no|yes|back):.+|book_(start|c|x)|rem_off)(:|$)/;

const STALE_APPOINTMENT = "Bu qabul endi o'zgartirib bo'lmaydi";
const CLOSE_BUTTONS = { inline_keyboard: [] };

const clinicsOf = (patients) => [...new Map(patients.map((p) => [p.clinicId, p.clinic])).entries()]
  .map(([id, clinic]) => ({ id, name: clinic?.name || 'Klinika' }));

/**
 * Features for chats linked to patient rows (telegramChatId). One chat may be linked to several rows
 * (family members, several clinics), so every query is scoped by the chat id and handles many rows.
 */
class PatientMenu {
  constructor(bot) {
    this.bot = bot;
    // Booking requests per chat in the last 24 h. In memory on purpose: a restart only resets a spam guard.
    this.bookingLog = new Map();
    this.confirmedAppointments = new Set();
  }

  send(chatId, text, extra = {}) {
    return this.bot.api('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', ...extra });
  }

  answer(cb, text, showAlert = false) {
    if (!cb.id) return null;
    return this.bot.api('answerCallbackQuery', { callback_query_id: cb.id, ...(text && { text, show_alert: showAlert }) });
  }

  edit(cb, text, replyMarkup) {
    if (!cb.message?.message_id) return null;
    return this.bot.api('editMessageText', {
      chat_id: cb.message.chat.id,
      message_id: cb.message.message_id,
      text,
      parse_mode: 'HTML',
      reply_markup: replyMarkup,
    });
  }

  linkedPatients(chatId) {
    return Patient.findAll({
      where: { telegramChatId: String(chatId) },
      include: [{ model: Clinic, as: 'clinic', required: false, attributes: ['id', 'name', 'address', 'phone', 'workingHours'] }],
      order: [['telegramLinkedAt', 'ASC'], ['id', 'ASC']],
    });
  }

  /** Entry point for menu buttons and commands. */
  async handle(chatId, action, from = {}) {
    this.bot.userSessions.delete(chatId);
    const patients = await this.linkedPatients(chatId);
    if (!patients.length) return this.handleUnlinked(chatId, action, from);

    switch (action) {
      case 'menu': return this.showMenu(chatId, from.first_name);
      case 'appointments': return this.showAppointments(chatId, patients);
      case 'clinic': return this.showClinics(chatId, patients);
      case 'booking': return this.startBooking(chatId, patients);
      case 'payments': return this.showPayments(chatId, patients);
      case 'reminders': return this.showReminders(chatId);
      default: return this.showHelp(chatId);
    }
  }

  handleUnlinked(chatId, action, from) {
    if (action === 'menu') return this.bot.sendWelcome(chatId, from.first_name);
    if (action === 'help') return this.bot.sendFeatures(chatId);
    return this.send(chatId, "Bu bo'lim faqat klinikaga ulangan bemorlar uchun. Ulanish uchun klinikadan QR-kod yoki havola so'rang.");
  }

  showMenu(chatId, firstName) {
    const name = firstName ? `, ${escapeHtml(firstName)}` : '';
    return this.send(chatId, `🦷 <b>Assalomu alaykum${name}!</b>\n\nKerakli bo'limni pastdagi menyudan tanlang.`, { reply_markup: patientMenuKeyboard() });
  }

  showHelp(chatId) {
    return this.send(chatId,
`ℹ️ <b>DentUz bot imkoniyatlari</b>

• Qabul oldidan eslatma olasiz
• Yaqin qabullaringizni ko'rasiz, tasdiqlaysiz yoki bekor qilasiz
• Klinika manzili va telefonini topasiz
• Qabulga yozilish so'rovini yuborasiz
• Qarzdorlik va oxirgi to'lovlaringizni ko'rasiz

Eslatmalarni o'chirish uchun /stop yozing.`, { reply_markup: patientMenuKeyboard() });
  }

  // --- Appointments -------------------------------------------------------

  appointmentCard(appointment, patientName) {
    const lines = [`📅 <b>${formatDate(appointment.date)}</b>, soat <b>${escapeHtml(appointment.time)}</b>`];
    if (patientName) lines.push(`👤 ${escapeHtml(patientName)}`);
    if (appointment.clinic?.name) lines.push(`🏥 ${escapeHtml(appointment.clinic.name)}`);
    if (appointment.doctorName) lines.push(`👨‍⚕️ Shifokor: ${escapeHtml(appointment.doctorName)}`);
    if (appointment.procedure) lines.push(`🩺 Muolaja: ${escapeHtml(appointment.procedure)}`);
    return lines.join('\n');
  }

  ownAppointmentInclude(chatId) {
    return [
      { model: Patient, as: 'patient', required: true, attributes: ['id', 'name', 'phone'], where: { telegramChatId: String(chatId) } },
      { model: Clinic, as: 'clinic', required: false, attributes: ['name'] },
    ];
  }

  async showAppointments(chatId, patients) {
    const now = new Date();
    const rows = await Appointment.findAll({
      where: { status: ['pending', 'in_progress'], date: { [Op.gte]: localDate(now) } },
      include: this.ownAppointmentInclude(chatId),
      order: [['date', 'ASC'], ['time', 'ASC']],
      limit: MAX_UPCOMING * 4,
    });
    // Pending visits whose time already passed today are stale, not upcoming.
    const upcoming = rows.filter((a) => a.status === 'in_progress' || startOf(a) > now).slice(0, MAX_UPCOMING);

    if (!upcoming.length) {
      return this.send(chatId, "Yaqin kunlarda qabulingiz yo'q. Xohlasangiz, qabulga yozilish so'rovini yuborishingiz mumkin.", { reply_markup: bookingButton() });
    }

    await this.send(chatId, '📅 <b>Yaqin qabullaringiz</b>');
    for (const appointment of upcoming) {
      const card = this.appointmentCard(appointment, patients.length > 1 ? appointment.patient.name : null);
      await this.send(chatId, card, appointment.status === 'pending' ? { reply_markup: appointmentButtons(appointment.id) } : {});
    }
    return null;
  }

  /** The appointment only if it belongs to this chat, is still pending and has not started yet. */
  async loadOwnAppointment(chatId, id) {
    const appointment = await Appointment.findOne({ where: { id, status: 'pending' }, include: this.ownAppointmentInclude(chatId) });
    return appointment && startOf(appointment) > new Date() ? appointment : null;
  }

  async cardFor(chatId, appointment) {
    const several = (await Patient.count({ where: { telegramChatId: String(chatId) } })) > 1;
    return this.appointmentCard(appointment, several ? appointment.patient.name : null);
  }

  async handleAppointmentAction(cb, chatId, action, id) {
    const appointment = await this.loadOwnAppointment(chatId, id);
    if (!appointment) {
      await this.answer(cb, STALE_APPOINTMENT, true);
      return cb.message?.message_id && this.bot.api('editMessageReplyMarkup', {
        chat_id: cb.message.chat.id, message_id: cb.message.message_id, reply_markup: CLOSE_BUTTONS,
      });
    }

    const card = await this.cardFor(chatId, appointment);
    const { clinicId } = appointment;

    if (action === 'ok') {
      // Repeated presses must not flood the clinic's notifications; the set is bounded and lost on restart by design.
      if (!this.confirmedAppointments.has(appointment.id)) {
        if (this.confirmedAppointments.size >= 10000) this.confirmedAppointments.clear();
        this.confirmedAppointments.add(appointment.id);
        await notifyAppointmentConfirmedByPatient(appointment, appointment.patient, clinicId);
      }
      await this.answer(cb, 'Rahmat! Qabulingiz tasdiqlandi.');
      return this.edit(cb, `${card}\n\n✅ Tasdiqlandi`, CLOSE_BUTTONS);
    }
    if (action === 'back') {
      await this.answer(cb);
      return this.edit(cb, card, appointmentButtons(id));
    }
    if (action === 'no') {
      await this.answer(cb);
      return this.edit(cb, `${card}\n\nQabulni bekor qilmoqchimisiz?`, {
        inline_keyboard: [[
          { text: 'Ha, bekor qilish', callback_data: `apt_yes:${id}` },
          { text: "Yo'q", callback_data: `apt_back:${id}` },
        ]],
      });
    }

    // The conditional update keeps a staff change that happened in between from being overwritten.
    const [changed] = await Appointment.update({ status: 'cancelled' }, { where: { id, status: 'pending' } });
    if (!changed) return this.answer(cb, STALE_APPOINTMENT, true);
    await notifyAppointmentCancelledByPatient(appointment, appointment.patient, clinicId);
    await this.answer(cb, 'Qabul bekor qilindi.');
    return this.edit(cb, `${card}\n\n❌ Bekor qilindi`, CLOSE_BUTTONS);
  }

  // --- Clinic -------------------------------------------------------------

  async showClinics(chatId, patients) {
    const seen = new Set();
    for (const { clinic, clinicId } of patients) {
      if (!clinic || seen.has(clinicId)) continue;
      seen.add(clinicId);
      const lines = [`🏥 <b>${escapeHtml(clinic.name)}</b>`];
      if (clinic.address) lines.push(`📍 ${escapeHtml(clinic.address)}`);
      if (clinic.phone) lines.push(`📞 ${escapeHtml(clinic.phone)}`);
      if (clinic.workingHours) lines.push(`🕒 ${escapeHtml(clinic.workingHours)}`);

      const query = encodeURIComponent(`${clinic.name}, ${clinic.address}`);
      const replyMarkup = clinic.address
        ? { inline_keyboard: [[{ text: "📍 Xaritada ko'rish", url: `https://www.google.com/maps/search/?api=1&query=${query}` }]] }
        : undefined;
      await this.send(chatId, lines.join('\n'), replyMarkup && { reply_markup: replyMarkup });
    }
    return seen.size ? null : this.send(chatId, "Klinika ma'lumotlari topilmadi.");
  }

  // --- Booking request ----------------------------------------------------

  recentBookings(chatId) {
    const since = Date.now() - BOOKING_WINDOW_MS;
    const recent = (this.bookingLog.get(chatId) || []).filter((at) => at > since);
    if (recent.length) this.bookingLog.set(chatId, recent);
    else this.bookingLog.delete(chatId);
    return recent;
  }

  /** Drops expired rate-limit entries; called from the bot's periodic cleanup. */
  pruneBookingLog() {
    for (const chatId of [...this.bookingLog.keys()]) this.recentBookings(chatId);
  }

  startBooking(chatId, patients) {
    const clinics = clinicsOf(patients);
    if (clinics.length > 1) {
      return this.send(chatId, 'Qaysi klinikaga yozilmoqchisiz?', {
        reply_markup: { inline_keyboard: clinics.map((c) => [{ text: c.name, callback_data: `book_c:${c.id}` }]) },
      });
    }
    return this.askBookingText(chatId, clinics[0].id);
  }

  askBookingText(chatId, clinicId) {
    if (this.recentBookings(chatId).length >= BOOKING_LIMIT) {
      return this.send(chatId, "Bugun juda ko'p so'rov yubordingiz. Iltimos, ertaga urinib ko'ring yoki klinikaga qo'ng'iroq qiling.");
    }
    this.bot.setSession(chatId, { step: 'BOOKING_TEXT', clinicId });
    return this.send(chatId,
      `📝 <b>Qabulga yozilish</b>\n\nQaysi kun va soatda kelmoqchisiz va sizni nima bezovta qilmoqda? Bitta xabarda yozing (${BOOKING_TEXT_MAX} belgigacha).`,
      { reply_markup: { inline_keyboard: [[{ text: '❌ Bekor qilish', callback_data: 'book_x' }]] } });
  }

  async handleBookingText(chatId, text, session) {
    const message = text.trim();
    if (message.length > BOOKING_TEXT_MAX) {
      return this.send(chatId, `Xabar juda uzun (${message.length} belgi). Iltimos, ${BOOKING_TEXT_MAX} belgigacha qisqartiring.`);
    }

    const patient = await Patient.findOne({
      where: { telegramChatId: String(chatId), clinicId: session.clinicId },
      order: [['telegramLinkedAt', 'ASC'], ['id', 'ASC']],
    });
    this.bot.userSessions.delete(chatId);
    if (!patient) return this.handleUnlinked(chatId, 'booking', {});

    const recent = this.recentBookings(chatId);
    if (recent.length >= BOOKING_LIMIT) {
      return this.send(chatId, "Bugun juda ko'p so'rov yubordingiz. Iltimos, ertaga urinib ko'ring yoki klinikaga qo'ng'iroq qiling.");
    }
    this.bookingLog.set(chatId, [...recent, Date.now()]);

    await notifyBookingRequest(patient, message, session.clinicId);
    return this.send(chatId, "✅ So'rovingiz klinikaga yuborildi. Administrator siz bilan bog'lanadi.", { reply_markup: patientMenuKeyboard() });
  }

  // --- Payments -----------------------------------------------------------

  async showPayments(chatId, patients) {
    const summaries = await withSummary(patients, { billingOnly: true });
    const blocks = await Promise.all(summaries.map(async (summary, i) => {
      const payments = await Payment.findAll({
        where: { patientId: summary.id },
        order: [['transactionDate', 'DESC']],
        limit: LAST_PAYMENTS,
      });
      // Negative balance means the patient owes the clinic (see utils/patientSummary.js).
      const debt = summary.balance < 0 ? `Qarzdorlik: <b>${formatMoney(-summary.balance)}</b>` : "Qarzdorlik yo'q";
      const lines = [`👤 <b>${escapeHtml(summary.name)}</b> — ${escapeHtml(patients[i].clinic?.name || 'Klinika')}`, debt];
      if (payments.length) {
        lines.push('', "Oxirgi to'lovlar:");
        for (const p of payments) {
          lines.push(`• ${formatDate(localDate(new Date(p.transactionDate))).split(',')[0]} — ${formatMoney(p.amount)} (${escapeHtml(p.method)})`);
        }
      }
      return lines.join('\n');
    }));
    return this.send(chatId, `💳 <b>To'lovlarim</b>\n\n${blocks.join('\n\n')}`);
  }

  // --- Reminders ----------------------------------------------------------

  showReminders(chatId) {
    return this.send(chatId,
      "🔔 <b>Eslatmalar</b>\n\nHolat: <b>yoqilgan</b>. Qabulingizdan oldin (odatda bir kun oldin) shu yerda eslatma yuboramiz.",
      { reply_markup: { inline_keyboard: [[{ text: "🔕 O'chirish", callback_data: 'rem_off' }]] } });
  }

  // --- Callbacks ----------------------------------------------------------

  static owns(data) {
    return CALLBACK_PATTERN.test(data || '');
  }

  async handleCallback(cb, chatId) {
    const [action, arg] = cb.data.split(':');

    if (action.startsWith('apt_')) return this.handleAppointmentAction(cb, chatId, action.slice(4), arg);
    if (action === 'rem_off') {
      await this.answer(cb);
      return this.bot.handleStop(chatId);
    }
    if (action === 'book_x') {
      this.bot.userSessions.delete(chatId);
      await this.answer(cb);
      return this.edit(cb, 'Bekor qilindi.', CLOSE_BUTTONS);
    }

    await this.answer(cb);
    const patients = await this.linkedPatients(chatId);
    if (!patients.length) return this.handleUnlinked(chatId, 'booking', {});
    if (action === 'book_start') return this.startBooking(chatId, patients);
    // book_c: the clinic must be one this chat is linked to.
    return patients.some((p) => p.clinicId === arg) ? this.askBookingText(chatId, arg) : null;
  }
}

module.exports = PatientMenu;
