const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const WEEKDAYS = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];

/** Appointment start as a Date in the server time zone (Asia/Tashkent). */
function startOf(appointment) {
  const [year, month, day] = String(appointment.date).split('-').map(Number);
  const [hours, minutes] = String(appointment.time).split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

/** "2026-12-23" -> "23-dekabr, seshanba". */
function formatDate(isoDate) {
  const [year, month, day] = String(isoDate).split('-').map(Number);
  const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()];
  return `${day}-${MONTHS[month - 1]}, ${weekday}`;
}

/** 1250000 -> "1 250 000 so'm". */
const formatMoney = (amount) => `${String(Math.round(Number(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;

module.exports = { startOf, formatDate, formatMoney };
