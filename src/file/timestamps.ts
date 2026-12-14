/**
 * Времена файла задачи. В документе время — строка ISO 8601 UTC ровно в том
 * виде, в каком она прочитана из файла, поэтому сериализация возвращает
 * незаменённое значение тем же текстом. Пример ADR 0009 сам смешивает
 * формы: `created: 2026-12-08T10:12:00Z`, но `s:2026-12-08T10:12Z` и
 * `c:2026-12-09Z` — у времени детей бывает точность до дня. Валидны:
 * полные формы ISO 8601 UTC (с секундами и без, с долями секунды, со
 * смещением `±HH:MM`) и дата с точностью до дня — с `Z` или без.
 * Новое время, которого в файле ещё не было, плагин пишет через
 * `formatTimestamp` — ISO 8601 UTC с точностью до секунды:
 * `2026-12-14T09:41:00Z`.
 */

/** Дата с точностью до дня или полное время: `T`-часть только с зоной `Z` или `±HH:MM`. */
const TIMESTAMP_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:Z|(T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.(\d{1,9}))?)(?:Z|([+-])(\d{2}):(\d{2})))?$/

/** Календарная дата по четырём числам: день в границах месяца, как `time.Parse(time.DateOnly)` в Go. */
function isCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** Читается ли строка как время ISO 8601 UTC: компоненты в границах, без переполнений вида 2026-02-31. */
export function isValidTimestamp(value: string): boolean {
  const match = TIMESTAMP_PATTERN.exec(value)
  if (match === null)
    return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (!isCalendarDate(year, month, day))
    return false

  // Дата с точностью до дня — валидное время без часов.
  if (match[4] === undefined)
    return true

  const hour = Number(match[5])
  const minute = Number(match[6])
  const second = match[7] === undefined ? 0 : Number(match[7])
  const offsetHour = match[10] === undefined ? 0 : Number(match[10])
  const offsetMinute = match[11] === undefined ? 0 : Number(match[11])

  if (hour > 23 || minute > 59 || second > 59)
    return false
  if (offsetHour > 23 || offsetMinute > 59)
    return false
  return true
}

/** Форма нового времени плагина: ISO 8601 UTC с точностью до секунды. */
export function formatTimestamp(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}Z`
}
