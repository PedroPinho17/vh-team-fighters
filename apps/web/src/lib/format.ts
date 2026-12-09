/**
 * Web re-export of the shared pt-PT / Europe/Lisbon formatters.
 * Prefer these over ad-hoc `toLocaleString` / `toLocaleDateString` / `toFixed`.
 */
export {
  FORMAT_LOCALE,
  FORMAT_TIME_ZONE,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatMonth,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatTime,
  formatWeekday,
  toValidDate,
  zonedDateParts,
  type FormatLocaleOptions,
} from "@vh/shared";
