/**
 * Web formatting helpers.
 * Prefer `getFormat(lang)` (server) or `useFormat()` (client) over bare helpers + locale strings.
 * Time zone is always Europe/Lisbon; currency always EUR; locale follows the active language.
 */
export {
  APP_LANGS,
  FORMAT_BCP47,
  FORMAT_CURRENCY,
  FORMAT_LOCALE,
  FORMAT_TIME_ZONE,
  formatCentsInput,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatList,
  formatMonth,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatTime,
  formatWeekday,
  getFormat,
  resolveAppLang,
  toValidDate,
  zonedDateParts,
  type AppLang,
  type FormatLocaleOptions,
  type Formatters,
} from "@vh/shared";
