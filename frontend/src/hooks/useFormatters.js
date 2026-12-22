import { useTranslation } from 'react-i18next';
import { useCallback } from 'react';
import { formatDate as formatDateText, formatUZS } from '../utils/formatters';

/**
 * Custom hook providing Intl-based formatting according to the active language (uz-UZ or en-US).
 * Completely eliminates hardcoded 'ru-RU' or custom manual date/currency parsers.
 */
export function useFormatters() {
  const { i18n } = useTranslation();
  const lang = i18n.language?.startsWith('en') ? 'en' : 'uz';
  const locale = lang === 'en' ? 'en-US' : 'uz-UZ';

  /** Money in the app-wide format (see formatUZS). */
  const formatCurrency = useCallback((amount, includeUnit = true) => formatUZS(amount, includeUnit, lang), [lang]);

  /**
   * Generic number formatting (e.g. 1 000 in UZ, 1,000 in EN)
   */
  const formatNumber = useCallback((num, options = {}) => {
    if (num === undefined || num === null || isNaN(Number(num))) return '0';
    return new Intl.NumberFormat(locale, options).format(Number(num));
  }, [locale]);

  /**
   * Clinical standard date formatting (e.g. 24-may, 2024 / May 24, 2024)
   */
  const formatDate = useCallback((dateVal) => formatDateText(dateVal, i18n.language), [i18n.language]);

  /**
   * Date and Time formatting
   */
  const formatDateTime = useCallback((dateVal) => formatDateText(dateVal, i18n.language, { time: true }), [i18n.language]);

  /**
   * Phone number formatting (+998 90 123 45 67)
   */
  const formatPhone = useCallback((phoneStr) => {
    if (!phoneStr) return '—';
    const clean = phoneStr.replace(/\D/g, '');
    if (clean.length === 12 && clean.startsWith('998')) {
      return `+998 ${clean.slice(3, 5)} ${clean.slice(5, 8)} ${clean.slice(8, 10)} ${clean.slice(10, 12)}`;
    }
    if (clean.length === 9) {
      return `+998 ${clean.slice(0, 2)} ${clean.slice(2, 5)} ${clean.slice(5, 7)} ${clean.slice(7, 9)}`;
    }
    return phoneStr;
  }, []);

  return {
    lang,
    locale,
    formatCurrency,
    formatNumber,
    formatDate,
    formatDateTime,
    formatPhone,
  };
}

export default useFormatters;
