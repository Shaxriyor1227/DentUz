/**
 * Half-open [start, end) range of a report period. 'custom' means the last 30 days.
 */
function getPeriodRange(period, now = new Date()) {
  const month = (shift) => new Date(now.getFullYear(), now.getMonth() + shift, 1);
  if (period === 'this_month') return [month(0), month(1)];
  if (period === 'last_month') return [month(-1), month(0)];
  return [new Date(now - 30 * 24 * 60 * 60 * 1000), new Date(now.getTime() + 1)];
}

function getDayRange(now = new Date()) {
  const day = (shift) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + shift);
  return [day(0), day(1)];
}

/** YYYY-MM-DD in the server time zone (Asia/Tashkent by default). */
function localDate(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** Monday to Sunday of the current week. */
function getWeekDays(now = new Date()) {
  const mondayShift = -((now.getDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + mondayShift + i));
}

module.exports = { getPeriodRange, getDayRange, getWeekDays, localDate };
