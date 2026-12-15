/**
 * Даты форматирует клиент в локали пользователя (дизайн §7.3): сейчас —
 * русская. Формат метки даты — как в прототипе: «10 дек», год добавляется,
 * только если он не текущий.
 */
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']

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

/** Метка дня «10 дек» («1 фев 2027», если год не текущий). */
function dayLabel(date: Date, now: Date): string {
  const label = `${date.getDate()} ${MONTHS[date.getMonth()]}`
  return date.getFullYear() === now.getFullYear() ? label : `${label} ${date.getFullYear()}`
}

/**
 * Форматирует дату API (`YYYY-MM-DD`) меткой «10 дек» («1 фев 2027», если
 * год не текущий). Разбор — по компонентам в локальном времени: `new
 * Date('YYYY-MM-DD')` считал бы строку UTC и сдвинул дату на сутки в
 * восточных поясах. Неразобранная строка возвращается как есть.
 */
export function formatDate(iso: string, now: Date = new Date()): string {
  const date = parseLocalDate(iso)
  return date ? dayLabel(date, now) : iso
}

/**
 * Метка дня из метки времени API (RFC3339: `completed_at`, `archived_at`):
 * «10 дек» (+ год не текущий). Момент переводится в тайм-зону клиента —
 * «Завершена 10 дек» означает день по часам пользователя. Дата без
 * времени делегируется `formatDate` (разбор без сдвига пояса),
 * неразобранная строка возвращается как есть.
 */
export function formatTimestamp(iso: string, now: Date = new Date()): string {
  if (DATE_PATTERN.test(iso))
    return formatDate(iso, now)

  const date = new Date(iso)
  if (Number.isNaN(date.getTime()))
    return iso

  return dayLabel(date, now)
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

/**
 * Русские формы множественного числа: 1 минуту, 3 минуты, 5 минут.
 * Правило стандартное — 11–14 всегда «многих». Общая для приложения: кроме
 * меток времени её зовёт тост числа задач сводки.
 */
export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11)
    return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14))
    return few
  return many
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
 * Дедлайн словами пользователя (дизайн §4): «сегодня», «завтра», «12 дек»
 * («1 фев 2027», если год не текущий) или «просрочено на N дн.» — дата
 * просроченного дедлайна остаётся на странице задачи, чтобы строка карточки
 * не переносилась. Границы суток — локальные: клиент считает просроченность
 * по своей тайм-зоне (§7.3), «сегодня» ещё не просрочено. Дедлайна нет или
 * строка не разобралась — метки нет.
 */
export function deadlineLabel(deadline: string | null | undefined, now: Date = new Date()): DeadlineLabel | null {
  const date = deadline ? parseLocalDate(deadline) : null
  if (!date)
    return null

  // Начала суток обеих дат — локальные полуночи, округление гасит сдвиг
  // перехода на зимнее время (сутки 23 или 25 часов).
  const days = Math.round((date.getTime() - startOfDay(now)) / DAY_MS)

  if (days < 0)
    return { text: `просрочено на ${-days} дн.`, overdue: true }

  if (days === 0)
    return { text: 'сегодня', overdue: false }

  if (days === 1)
    return { text: 'завтра', overdue: false }

  return { text: dayLabel(date, now), overdue: false }
}

/** Метка времени изменения на карточке: компактная и полная формы. */
export interface RelativeTimeLabel {
  /** Для карточки: «25 мин», «2 ч», «вчера», «12 дек». */
  short: string
  /** Для `title` и `aria-label`: «25 минут назад». */
  full: string
}

/**
 * Время изменения словами пользователя (дизайн §4): компактная форма для
 * карточки («25 мин», «2 ч», «вчера», «N дн.», «12 дек») и полная
 * («25 минут назад») — для подсказки и `aria-label`. Граница «вчера» — по
 * началам суток локали, часы считаются только в пределах текущего дня.
 * Неразобранная строка возвращается как есть в обеих формах.
 */
export function relativeTimeLabel(iso: string, now: Date = new Date()): RelativeTimeLabel {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime()))
    return { short: iso, full: iso }

  const diff = Math.max(0, now.getTime() - date.getTime())
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS)

  if (diff < MINUTE_MS)
    return { short: 'только что', full: 'только что' }

  if (diff < HOUR_MS) {
    const minutes = Math.round(diff / MINUTE_MS)
    return {
      short: `${minutes} мин`,
      full: `${minutes} ${plural(minutes, 'минуту', 'минуты', 'минут')} назад`,
    }
  }

  if (diff < DAY_MS && dayDiff === 0) {
    const hours = Math.round(diff / HOUR_MS)
    return {
      short: `${hours} ч`,
      full: `${hours} ${plural(hours, 'час', 'часа', 'часов')} назад`,
    }
  }

  if (dayDiff === 1)
    return { short: 'вчера', full: 'вчера' }

  if (dayDiff > 1 && dayDiff < 7) {
    return {
      short: `${dayDiff} дн.`,
      full: `${dayDiff} ${plural(dayDiff, 'день', 'дня', 'дней')} назад`,
    }
  }

  return { short: dayLabel(date, now), full: dayLabel(date, now) }
}

/** Две цифры: часы и минуты заметки всегда двузначные. */
function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/**
 * Время записи заметки (дизайн §2.4.3): «сегодня, 14:05», «вчера, 18:40»
 * или «10 дек, 11:02»; год добавляется, если он не текущий. Момент
 * переводится в тайм-зону клиента, границы «сегодня»/«вчера» — локальные
 * начала суток. Неразобранная строка возвращается как есть.
 */
export function formatNoteTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime()))
    return iso

  const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS)

  if (dayDiff === 0)
    return `сегодня, ${time}`

  if (dayDiff === 1)
    return `вчера, ${time}`

  return `${dayLabel(date, now)}, ${time}`
}
