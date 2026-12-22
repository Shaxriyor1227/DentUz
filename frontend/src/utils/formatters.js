import i18n from '../i18n';

const NBSP = '\u00A0';
const MINUS = '\u2212';

/** Active UI language as 'uz' or 'en' unless the caller names one. */
function resolveLang(lang) {
  return (lang || i18n.language || 'uz').startsWith('en') ? 'en' : 'uz';
}

/**
 * The one money format of the app: "14 850 000 so'm" (uz) / "UZS 14,850,000" (en).
 * Groups are separated by a no-break space so a sum never wraps; negatives use a real minus sign.
 */
export function formatUZS(amount, includeSuffix = true, lang) {
  const language = resolveLang(lang);
  const value = Number(amount);
  const rounded = amount === undefined || amount === null || isNaN(value) ? 0 : Math.round(value);
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, language === 'en' ? ',' : NBSP);
  const formatted = `${rounded < 0 ? MINUS : ''}${digits}`;
  if (!includeSuffix) return formatted;
  return language === 'en' ? `UZS${NBSP}${formatted}` : `${formatted}${NBSP}so'm`;
}

const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

/** "20-dekabr, 2026" or "Dec 20, 2026". Browsers print Uzbek months as "M12", so they are named here. */
export function formatDate(value, lang, { time = false, year = true } = {}) {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return String(value);
  lang = resolveLang(lang);
  // Date-only values reach the browser as UTC midnight; printing their clock would invent a 05:00.
  const hasClock = d.getUTCHours() + d.getUTCMinutes() + d.getUTCSeconds() > 0;
  const clock = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = lang === 'en'
    ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year && { year: 'numeric' }) })
    : `${d.getDate()}-${UZ_MONTHS[d.getMonth()]}${year ? `, ${d.getFullYear()}` : ''}`;
  return time && hasClock ? `${day} ${clock}` : day;
}

/** Formats a plain "YYYY-MM-DD" value; any other text (a label, "—") is returned as it came. */
export function formatIsoDay(value, lang) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return value;
  // Build a local date: new Date('YYYY-MM-DD') is UTC midnight and shows the previous day west of UTC.
  const [y, m, d] = value.split('-').map(Number);
  return formatDate(new Date(y, m - 1, d), lang);
}

export function formatUzbekDate(dateVal, lang) {
  return dateVal ? formatDate(dateVal, lang) : '';
}

export function getInitials(name) {
  if (!name) return 'DU';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function formatFinanceDate(val, lang) {
  return formatDate(val, lang, { time: true });
}

export function formatPhone(phoneStr) {
  if (!phoneStr) return '—';
  const clean = phoneStr.replace(/\D/g, '');
  if (clean.length === 12 && clean.startsWith('998')) {
    return `+998 ${clean.slice(3, 5)} ${clean.slice(5, 8)} ${clean.slice(8, 10)} ${clean.slice(10, 12)}`;
  }
  if (clean.length === 9) {
    return `+998 ${clean.slice(0, 2)} ${clean.slice(2, 5)} ${clean.slice(5, 7)} ${clean.slice(7, 9)}`;
  }
  return phoneStr;
}

/**
 * Live typing mask for Uzbekistan phone inputs: +998 XX XXX XX XX
 */
export function formatPhoneInput(value) {
  if (!value) return '';
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('998')) {
    digits = digits.slice(3);
  }
  digits = digits.slice(0, 9); // Max 9 digits

  let formatted = '+998';
  if (digits.length > 0) {
    formatted += ' ' + digits.slice(0, 2);
  }
  if (digits.length > 2) {
    formatted += ' ' + digits.slice(2, 5);
  }
  if (digits.length > 5) {
    formatted += ' ' + digits.slice(5, 7);
  }
  if (digits.length > 7) {
    formatted += ' ' + digits.slice(7, 9);
  }
  return formatted;
}

/**
 * Normalizes phone number before submitting to backend API: +998XXXXXXXXX (no spaces)
 */
export function normalizePhone(phoneStr) {
  if (!phoneStr) return '';
  const digits = String(phoneStr).replace(/\D/g, '');
  if (digits.startsWith('998') && digits.length === 12) {
    return '+' + digits;
  }
  if (digits.length === 9) {
    return '+998' + digits;
  }
  return '+' + digits;
}

/** Age today from the birthdate; the stored age is only used when no birthdate is known. */
export function patientAge(patient) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(patient?.birthdate || '');
  if (!match) return patient?.age ?? null;
  const [y, m, d] = match.slice(1).map(Number);
  const now = new Date();
  const beforeBirthday = now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d);
  return Math.max(0, now.getFullYear() - y - (beforeBirthday ? 1 : 0));
}

/** False for an empty field and for answers that mean "none". */
export function hasAllergies(patient) {
  const text = (patient?.allergies || '').trim();
  return Boolean(text) && !/^(yo['‘’ʻ`]?q|none|no|-|—)\.?$/i.test(text);
}
