/**
 * Standalone Intl formatters for non-React contexts or utilities (UZ / EN only).
 */

export function formatUZS(amount, includeSuffix = true, lang = 'uz') {
  if (amount === undefined || amount === null || isNaN(Number(amount))) {
    return includeSuffix ? (lang === 'en' ? 'UZS 0' : "0 so'm") : '0';
  }
  const locale = lang === 'en' ? 'en-US' : 'uz-UZ';
  const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(Number(amount)));
  if (!includeSuffix) return formatted;
  return lang === 'en' ? `UZS ${formatted}` : `${formatted} so'm`;
}

const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

/** "20-dekabr, 2026" or "Dec 20, 2026". Browsers print Uzbek months as "M12", so they are named here. */
export function formatDate(value, lang = 'uz', { time = false, year = true } = {}) {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return String(value);
  const clock = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = lang?.startsWith('en')
    ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year && { year: 'numeric' }) })
    : `${d.getDate()}-${UZ_MONTHS[d.getMonth()]}${year ? `, ${d.getFullYear()}` : ''}`;
  return time ? `${day} ${clock}` : day;
}

export function formatUzbekDate(dateVal, lang = 'uz') {
  return dateVal ? formatDate(dateVal, lang) : '';
}

export function getInitials(name) {
  if (!name) return 'DU';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function formatFinanceDate(val, lang = 'uz') {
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
