import type { Locale } from '@/model'

/**
 * Календарная арифметика поля «Дедлайн»: локальные даты без времени,
 * API-формат `YYYY-MM-DD`, неделя с понедельника. Чистые функции без DOM и
 * без Obsidian: `moment` сюда нельзя, поэтому таблицы дней недели и месяцев
 * на двух языках интерфейса живут здесь, а язык — явный параметр. Расчёт
 * сетки месяца и переходы по дням/месяцам тестируются отдельно от календаря.
 */

/** Короткие подписи дней недели в шапке календаря (понедельник первый). */
export const WEEKDAYS: Record<Locale, readonly string[]> = {
  ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
}

/** Полные названия месяцев для шапки календаря — экспортированы ради теста-обхода реестров. */
export const MONTHS: Record<Locale, readonly string[]> = {
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
}

/** Тег `Intl` для языка интерфейса: полная подпись дня собирается им. */
const INTL_TAGS: Record<Locale, string> = { ru: 'ru-RU', en: 'en-US' }

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Дата без времени в локальной зоне. */
export function localDate(year: number, month: number, day: number): Date {
  return new Date(year, month, day)
}

/** Начало дня — без времени, чтобы сравнения не ловили часы. */
export function startOfDay(date: Date): Date {
  return localDate(date.getFullYear(), date.getMonth(), date.getDate())
}

/**
 * Разбор API-даты `YYYY-MM-DD` в локальную полночь. По компонентам, потому
 * что `new Date('YYYY-MM-DD')` считал бы строку UTC и сдвигал дату на сутки
 * в восточных поясах. Невалидная строка (в том числе `2026-02-31`) — null.
 */
export function parseISODate(iso: string): Date | null {
  if (!ISO_DATE.test(iso))
    return null

  const [year, month, day] = iso.split('-').map(Number)
  const date = localDate(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day)
    return null

  return date
}

/** API-дата `YYYY-MM-DD` по локальным компонентам дня. */
export function toISODate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

/** Один и тот же день (время не учитывается). */
export function isSameDay(left: Date, right: Date): boolean {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate()
}

/** Сегодняшний день по часам пользователя. */
export function isToday(date: Date, now: Date = new Date()): boolean {
  return isSameDay(date, now)
}

/** День через `days` дней — через конструктор дат, чтобы переходы месяцев были честными. */
export function addDays(date: Date, days: number): Date {
  return localDate(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

/**
 * День через `months` месяцев: число сохраняется, но не выходит за границу
 * месяца назначения (31 января + месяц → 28/29 февраля).
 */
export function addMonths(date: Date, months: number): Date {
  const first = localDate(date.getFullYear(), date.getMonth() + months, 1)
  const lastDay = localDate(first.getFullYear(), first.getMonth() + 1, 0).getDate()

  return localDate(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), lastDay))
}

/**
 * Сетка месяца: ровно 42 дня (6 недель) от понедельника недели, где лежит
 * первое число. Дни соседних месяцев остаются в сетке — их рисуем приглушённо.
 */
export function monthGrid(year: number, month: number): Date[] {
  const first = localDate(year, month, 1)
  const mondayOffset = (first.getDay() + 6) % 7
  const start = addDays(first, -mondayOffset)

  return Array.from({ length: 42 }, (_, index) => addDays(start, index))
}

/** «Декабрь 2026» / «December 2026» для шапки календаря. */
export function monthTitle(year: number, month: number, locale: Locale): string {
  return `${MONTHS[locale][month]} ${year}`
}

/**
 * Полная подпись дня для `aria-label`: «10 декабря 2026 г.» по-русски —
 * месяц в родительном падеже, «December 10, 2026» по-английски. Склонение
 * собирает `Intl` по тегу языка: таблицы падежных форм календарю не нужны.
 */
export function fullDateLabel(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_TAGS[locale], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}
