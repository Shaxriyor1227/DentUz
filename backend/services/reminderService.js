const { Op } = require('sequelize');
const { Appointment, Patient, Clinic } = require('../models');
const bot = require('./telegramBot');
const logger = require('../utils/logger');
const { escapeHtml } = require('../utils/telegram');
const { localDate } = require('../utils/period');

const TICK_MS = 10 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const REMINDER_WINDOW_MS = 24 * HOUR_MS;

let timer = null;

const sendViaBot = (chatId, text) => bot.api('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML' });

/** Appointment start as a Date in the server time zone (Asia/Tashkent). */
function startOf(appointment) {
  const [year, month, day] = String(appointment.date).split('-').map(Number);
  const [hours, minutes] = String(appointment.time).split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

function buildMessage(appointment, now) {
  const { clinic } = appointment;
  const day = appointment.date === localDate(now) ? 'bugun' : 'ertaga';
  const lines = [
    '🦷 <b>Eslatma</b>',
    '',
    `Qabulingiz <b>${day}</b>, soat <b>${escapeHtml(appointment.time)}</b> da${clinic ? ` — <b>${escapeHtml(clinic.name)}</b>` : ''}.`,
  ];
  if (appointment.doctorName) lines.push(`👨‍⚕️ Shifokor: ${escapeHtml(appointment.doctorName)}`);
  if (appointment.procedure) lines.push(`🩺 Muolaja: ${escapeHtml(appointment.procedure)}`);
  if (clinic?.address) lines.push(`📍 Manzil: ${escapeHtml(clinic.address)}`);
  if (clinic?.phone) lines.push(`📞 Telefon: ${escapeHtml(clinic.phone)}`);
  lines.push('', "Eslatmalarni o'chirish uchun /stop yozing.");
  return lines.join('\n');
}

const setReminderSentAt = (id, value, where = {}) =>
  Appointment.update({ reminderSentAt: value }, { where: { id, ...where }, silent: true });

/**
 * Sends every reminder that is due at `now` and returns how many went out.
 * `send(chatId, text)` resolves to the Telegram API response, or null on network failure.
 */
async function runOnce(now = new Date(), send = sendViaBot) {
  const dayAfterTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
  const candidates = await Appointment.findAll({
    where: {
      status: 'pending',
      reminderSentAt: null,
      date: { [Op.between]: [localDate(now), localDate(dayAfterTomorrow)] },
    },
    include: [
      { model: Patient, as: 'patient', required: true, attributes: ['telegramChatId'], where: { telegramChatId: { [Op.ne]: null } } },
      { model: Clinic, as: 'clinic', required: false, attributes: ['name', 'address', 'phone'] },
    ],
  });

  let sent = 0;
  for (const appointment of candidates) {
    const untilStart = startOf(appointment) - now;
    if (!(untilStart > HOUR_MS && untilStart <= REMINDER_WINDOW_MS)) continue;

    // The conditional update is the lock: only one instance wins the claim.
    const [claimed] = await setReminderSentAt(appointment.id, now, { reminderSentAt: null, status: 'pending' });
    if (!claimed) continue;

    const chatId = appointment.patient.telegramChatId;
    const response = await send(chatId, buildMessage(appointment, now));

    if (response?.ok) {
      sent += 1;
    } else if (response?.error_code === 403 || /chat not found/i.test(response?.description || '')) {
      await Patient.update({ telegramChatId: null, telegramLinkedAt: null }, { where: { telegramChatId: chatId } });
    } else if (!response || response.error_code === 429) {
      await setReminderSentAt(appointment.id, null);
    }
  }
  return sent;
}

function startReminders() {
  if (timer) return;
  const tick = () => runOnce().catch((err) => logger.warn('Reminder tick failed', { message: err.message }));
  tick();
  timer = setInterval(tick, TICK_MS);
  timer.unref();
}

function stopReminders() {
  clearInterval(timer);
  timer = null;
}

module.exports = { runOnce, startReminders, stopReminders };
