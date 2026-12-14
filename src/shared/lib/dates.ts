import type { Locale } from '@/model'

/**
 * Даты форматирует клиент в языке интерфейса (ADR 0008): русский — для
 * русской оболочки Obsidian, остальным — английский. Формат метки даты —
 * как в прототипе: «10 дек» / «Dec 10», год добавляется, только если он
 * не текущий («1 фев 2027» / «Feb 1, 2027» — английский порядок). Язык —
 * явный параметр без умолчания: библиотека без Obsidian, `moment` и
 * глобального языка у неё нет.
 */
const MONTHS: Record<Locale, readonly string[]> = {
  ru: ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}

/** Дата API — `YYYY-MM-DD` без времени. */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/**
 * Разбирает дату API (`YYYY-MM-DD`) в локальную полночь. По компонентам,
 * потому что `new Date('YYYY-MM-DD')` считал бы строку UTC и сдвинул дату
 * на сутки в восточных поясах. Строка не по шаблону или с переполнением
 * вида 2026-02-31 — `null`: такой даты не было.
 */
function parseLocalDate(iso: string): Date | null {
  if (!DATE_PATTERN.test(iso))
    return null

  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day)
    return null

  return date
}

/** Метка дня: «10 дек» и «1 фев 2027» по-русски, «Dec 10» и «Feb 1, 2027» по-английски. */
function dayLabel(date: Date, now: Date, locale: Locale): string {
  const month = MONTHS[locale][date.getMonth()]
  const label = locale === 'en' ? `${month} ${date.getDate()}` : `${date.getDate()} ${month}`
  if (date.getFullYear() === now.getFullYear())
    return label
  return locale === 'en' ? `${label}, ${date.getFullYear()}` : `${label} ${date.getFullYear()}`
}

/**
 * Форматирует дату API (`YYYY-MM-DD`) меткой дня на языке интерфейса.
 * Разбор — по компонентам в локальном времени: `new Date('YYYY-MM-DD')`
 * считал бы строку UTC и сдвинул дату на сутки в восточных поясах.
 * Неразобранная строка возвращается как есть.
 */
export function formatDate(iso: string, locale: Locale, now: Date = new Date()): string {
  const date = parseLocalDate(iso)
  return date ? dayLabel(date, now, locale) : iso
}

/**
 * Метка дня из метки времени API (RFC3339: `completed_at`, `archived_at`):
 * «10 дек» / «Dec 10» (+ год не текущий). Момент переводится в тайм-зону
 * клиента — «Завершена 10 дек» означает день по часам пользователя. Дата
 * без времени делегируется `formatDate` (разбор без сдвига пояса),
 * неразобранная строка возвращается как есть.
 */
export function formatTimestamp(iso: string, locale: Locale, now: Date = new Date()): string {
  if (DATE_PATTERN.test(iso))
    return formatDate(iso, locale, now)

  const date = new Date(iso)
  if (Number.isNaN(date.getTime()))
    return iso

  return dayLabel(date, now, locale)
}

/**
 * Просрочен ли дедлайн. Клиент считает по своей тайм-зоне (дизайн §7.3),
 * сервер отдаёт только дату. Разбор — по компонентам в локальном времени,
 * как в `formatDate`; дедлайн «сегодня» ещё не просрочен — день целиком
 * в запасе. Неразобранная дата просроченной не считается.
 */
export function isOverdue(deadline: string | null | undefined, now: Date = new Date()): boolean {
  const date = deadline ? parseLocalDate(deadline) : null
  if (!date)
    return false

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return date.getTime() < today.getTime()
}

/** Сутки в миллисекундах: границы «вчера», «дн. назад» и просрочки. */
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
const MINUTE_MS = 60_000

/** Формы множественного числа: одна, немного (только у русского), много. */
export interface PluralForms {
  one: string
  /** Средняя форма русского «2–4 минуты»; у английского двух форм её нет. */
  few?: string
  many: string
}

/**
 * Множественное число на языке интерфейса. Русское правило стандартное:
 * 1 минута, 2–4 минуты, 5 минут, где 11–14 всегда «многих». Английскому
 * хватает двух форм: 1 task, 2 tasks. Вызов кормит формы из своей таблицы
 * текстов той же поверхности.
 */
export function plural(count: number, locale: Locale, forms: PluralForms): string {
  if (locale === 'en')
    return count === 1 ? forms.one : forms.many

  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11)
    return forms.one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14))
    return forms.few ?? forms.many
  return forms.many
}

/** Начало суток локального дня: все границы «сегодня»/«вчера» меряются им. */
function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** Метка дедлайна на карточке: текст и признак просрочки для цвета ошибки. */
export interface DeadlineLabel {
  text: string
  overdue: boolean
}

/**
 * Дедлайн словами пользователя (дизайн §4) на языке интерфейса: «сегодня» /
 * «today», «завтра» / «tomorrow», «12 дек» / «Dec 12» (+ год не текущий)
 * или «просрочено на N дн.» / «overdue by N day(s)» — дата просроченного
 * дедлайна остаётся на странице задачи, чтобы строка карточки не
 * переносилась. Границы суток — локальные: клиент считает просроченность
 * по своей тайм-зоне (§7.3), «сегодня» ещё не просрочено. Дедлайна нет или
 * строка не разобралась — метки нет.
 */
export function deadlineLabel(deadline: string | null | undefined, locale: Locale, now: Date = new Date()): DeadlineLabel | null {
  const date = deadline ? parseLocalDate(deadline) : null
  if (!date)
    return null

  // Начала суток обеих дат — локальные полуночи, округление гасит сдвиг
  // перехода на зимнее время (сутки 23 или 25 часов).
  const days = Math.round((date.getTime() - startOfDay(now)) / DAY_MS)

  if (days < 0) {
    const count = -days
    const text = locale === 'en'
      ? `overdue by ${count} ${plural(count, locale, { one: 'day', many: 'days' })}`
      : `просрочено на ${count} дн.`
    return { text, overdue: true }
  }

  if (days === 0)
    return { text: locale === 'en' ? 'today' : 'сегодня', overdue: false }

  if (days === 1)
    return { text: locale === 'en' ? 'tomorrow' : 'завтра', overdue: false }

  return { text: dayLabel(date, now, locale), overdue: false }
}

/** Метка времени изменения на карточке: компактная и полная формы. */
export interface RelativeTimeLabel {
  /** Для карточки: «25 мин», «2 ч», «вчера», «12 дек» / «25 min», «2 h», «yesterday», «Dec 12». */
  short: string
  /** Для `title` и `aria-label`: «25 минут назад» / «25 minutes ago». */
  full: string
}

/**
 * Время изменения словами пользователя (дизайн §4) на языке интерфейса:
 * компактная форма для карточки («25 мин», «2 ч», «вчера», «N дн.», «12 дек»
 * / «25 min», «2 h», «yesterday», «N d.», «Dec 12») и полная («25 минут
 * назад» / «25 minutes ago») — для подсказки и `aria-label`. Граница
 * «вчера» — по началам суток локали, часы считаются только в пределах
 * текущего дня. Неразобранная строка возвращается как есть в обеих формах.
 */
export function relativeTimeLabel(iso: string, locale: Locale, now: Date = new Date()): RelativeTimeLabel {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime()))
    return { short: iso, full: iso }

  const diff = Math.max(0, now.getTime() - date.getTime())
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS)
  const en = locale === 'en'

  if (diff < MINUTE_MS) {
    const label = en ? 'just now' : 'только что'
    return { short: label, full: label }
  }

  if (diff < HOUR_MS) {
    const minutes = Math.round(diff / MINUTE_MS)
    return {
      short: en ? `${minutes} min` : `${minutes} мин`,
      full: `${minutes} ${plural(minutes, locale, en ? { one: 'minute', many: 'minutes' } : { one: 'минуту', few: 'минуты', many: 'минут' })} ${en ? 'ago' : 'назад'}`,
    }
  }

  if (diff < DAY_MS && dayDiff === 0) {
    const hours = Math.round(diff / HOUR_MS)
    return {
      short: en ? `${hours} h` : `${hours} ч`,
      full: `${hours} ${plural(hours, locale, en ? { one: 'hour', many: 'hours' } : { one: 'час', few: 'часа', many: 'часов' })} ${en ? 'ago' : 'назад'}`,
    }
  }

  if (dayDiff === 1) {
    const label = en ? 'yesterday' : 'вчера'
    return { short: label, full: label }
  }

  if (dayDiff > 1 && dayDiff < 7) {
    return {
      short: en ? `${dayDiff} d.` : `${dayDiff} дн.`,
      full: `${dayDiff} ${plural(dayDiff, locale, en ? { one: 'day', many: 'days' } : { one: 'день', few: 'дня', many: 'дней' })} ${en ? 'ago' : 'назад'}`,
    }
  }

  return { short: dayLabel(date, now, locale), full: dayLabel(date, now, locale) }
}

/** Две цифры: часы и минуты заметки всегда двузначные. */
function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/**
 * Время записи заметки (дизайн §2.4.3): «сегодня, 14:05» / «today, 14:05»,
 * «вчера, 18:40» / «yesterday, 18:40» или «10 дек, 11:02» / «Dec 10, 11:02»;
 * год добавляется, если он не текущий. Момент переводится в тайм-зону
 * клиента, границы «сегодня»/«вчера» — локальные начала суток.
 * Неразобранная строка возвращается как есть.
 */
export function formatNoteTime(iso: string, locale: Locale, now: Date = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime()))
    return iso

  const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS)

  if (dayDiff === 0)
    return `${locale === 'en' ? 'today' : 'сегодня'}, ${time}`

  if (dayDiff === 1)
    return `${locale === 'en' ? 'yesterday' : 'вчера'}, ${time}`

  return `${dayLabel(date, now, locale)}, ${time}`
}
