import { describe, expect, it } from 'bun:test'
import { deadlineLabel, formatDate, formatNoteTime, formatTimestamp, isOverdue, plural, relativeTimeLabel } from './dates'

/** Фиксированное «сегодня»: 6 декабря 2026, полдень. */
const NOW = new Date(2026, 11, 6, 12, 0, 0)

describe('formatDate', () => {
  it('по-русски форматирует дату текущего года без года', () => {
    expect(formatDate('2026-12-10', 'ru', NOW)).toBe('10 дек')
  })

  it('по-английски месяц идёт перед днём: «Dec 10»', () => {
    expect(formatDate('2026-12-10', 'en', NOW)).toBe('Dec 10')
  })

  it('добавляет год, если он не текущий: «1 фев 2027» и «Feb 1, 2027»', () => {
    expect(formatDate('2027-02-01', 'ru', NOW)).toBe('1 фев 2027')
    expect(formatDate('2027-02-01', 'en', NOW)).toBe('Feb 1, 2027')
  })

  it('не сдвигает дату по часовому поясу', () => {
    // Полночь по UTC в локали восточнее UTC — ещё предыдущий день,
    // поэтому разбор идёт по компонентам, без new Date('…').
    expect(formatDate('2026-01-01', 'ru', NOW)).toBe('1 янв')
    expect(formatDate('2026-01-01', 'en', NOW)).toBe('Jan 1')
  })

  it('перебирает все 12 месяцев в обеих локалях', () => {
    const ru = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
    const en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    for (const month of ru.keys()) {
      const iso = `2026-${String(month + 1).padStart(2, '0')}-15`
      expect(formatDate(iso, 'ru', NOW)).toBe(`15 ${ru[month]}`)
      expect(formatDate(iso, 'en', NOW)).toBe(`${en[month]} 15`)
    }
  })

  it('возвращает неизвестную строку как есть', () => {
    expect(formatDate('2026-13-99', 'ru', NOW)).toBe('2026-13-99')
    expect(formatDate('вчера', 'ru', NOW)).toBe('вчера')
    expect(formatDate('вчера', 'en', NOW)).toBe('вчера')
  })
})

describe('isOverdue', () => {
  it('вчерашний дедлайн просрочен, завтрашний и дальней — нет', () => {
    expect(isOverdue('2026-12-05', NOW)).toBe(true)
    expect(isOverdue('2026-12-07', NOW)).toBe(false)
    expect(isOverdue('2027-02-01', NOW)).toBe(false)
  })

  it('дедлайн сегодня — ещё не просрочен: день целиком в запасе', () => {
    expect(isOverdue('2026-12-06', NOW)).toBe(false)
  })

  it('дедлайна нет — просрочки нет', () => {
    expect(isOverdue(null, NOW)).toBe(false)
    expect(isOverdue(undefined, NOW)).toBe(false)
    expect(isOverdue('', NOW)).toBe(false)
  })

  it('несуществующая и неразобранная дата не считаются просроченными', () => {
    // Отсечь переполнение вида 2026-02-31 → 3 марта: такой даты не было.
    expect(isOverdue('2026-02-31', NOW)).toBe(false)
    expect(isOverdue('вчера', NOW)).toBe(false)
  })

  it('сравнение идёт в локальном времени, без сдвига пояса', () => {
    // Разбор по компонентам, как в formatDate: полночь UTC в восточных
    // поясах — ещё предыдущий день, и «завтра» не должно стать просроченным.
    expect(isOverdue('2026-12-06', new Date(2026, 11, 7, 0, 30, 0))).toBe(true)
    expect(isOverdue('2026-12-07', new Date(2026, 11, 6, 23, 30, 0))).toBe(false)
  })
})

describe('formatTimestamp', () => {
  it('форматирует метку времени текущего года без года', () => {
    // Момент без смещения разбирается в локальном времени: день не зависит
    // от часового пояса машины.
    expect(formatTimestamp('2026-12-10T15:04:05', 'ru', NOW)).toBe('10 дек')
    expect(formatTimestamp('2026-12-10T15:04:05', 'en', NOW)).toBe('Dec 10')
  })

  it('добавляет год, если он не текущий', () => {
    expect(formatTimestamp('2025-02-01T09:30:00', 'ru', NOW)).toBe('1 фев 2025')
    expect(formatTimestamp('2025-02-01T09:30:00', 'en', NOW)).toBe('Feb 1, 2025')
  })

  it('показывает локальный день метки со смещением и UTC', () => {
    // Ожидание считает сам Date по компонентам локали: форматирование не
    // режет строку до первых десяти символов, а переводит момент в день
    // тайм-зоны клиента.
    const iso = '2026-12-10T23:30:00Z'
    const moment = new Date(iso)
    expect(formatTimestamp(iso, 'ru', NOW)).toBe(`${moment.getDate()} дек`)
    expect(formatTimestamp(iso, 'en', NOW)).toBe(`Dec ${moment.getDate()}`)
  })

  it('дату без времени форматирует без сдвига пояса', () => {
    expect(formatTimestamp('2026-01-01', 'ru', NOW)).toBe('1 янв')
    expect(formatTimestamp('2026-01-01', 'en', NOW)).toBe('Jan 1')
  })

  it('возвращает неразобранную строку как есть', () => {
    expect(formatTimestamp('вчера', 'ru', NOW)).toBe('вчера')
    expect(formatTimestamp('2026-99-99T99:00:00', 'ru', NOW)).toBe('2026-99-99T99:00:00')
  })
})

describe('plural', () => {
  it('по-русски три формы: 1 минута, 3 минуты, 5 минут', () => {
    const forms = { one: 'минута', few: 'минуты', many: 'минут' }
    expect(plural(1, 'ru', forms)).toBe('минута')
    expect(plural(2, 'ru', forms)).toBe('минуты')
    expect(plural(5, 'ru', forms)).toBe('минут')
    expect(plural(11, 'ru', forms)).toBe('минут')
    expect(plural(21, 'ru', forms)).toBe('минута')
    expect(plural(22, 'ru', forms)).toBe('минуты')
  })

  it('по-английски две формы: 1 task, 2 tasks', () => {
    const forms = { one: 'task', many: 'tasks' }
    expect(plural(1, 'en', forms)).toBe('task')
    expect(plural(2, 'en', forms)).toBe('tasks')
    expect(plural(0, 'en', forms)).toBe('tasks')
    expect(plural(21, 'en', forms)).toBe('tasks')
  })
})

describe('deadlineLabel', () => {
  it('по-русски: сегодня, завтра, дата, просрочено', () => {
    expect(deadlineLabel('2026-12-06', 'ru', NOW)).toEqual({ text: 'сегодня', overdue: false })
    expect(deadlineLabel('2026-12-07', 'ru', NOW)).toEqual({ text: 'завтра', overdue: false })
    expect(deadlineLabel('2026-12-10', 'ru', NOW)).toEqual({ text: '10 дек', overdue: false })
    expect(deadlineLabel('2027-02-01', 'ru', NOW)).toEqual({ text: '1 фев 2027', overdue: false })
    expect(deadlineLabel('2026-12-03', 'ru', NOW)).toEqual({ text: 'просрочено на 3 дн.', overdue: true })
    expect(deadlineLabel('2026-12-05', 'ru', NOW)).toEqual({ text: 'просрочено на 1 дн.', overdue: true })
  })

  it('по-английски: today, tomorrow, дата, overdue by', () => {
    expect(deadlineLabel('2026-12-06', 'en', NOW)).toEqual({ text: 'today', overdue: false })
    expect(deadlineLabel('2026-12-07', 'en', NOW)).toEqual({ text: 'tomorrow', overdue: false })
    expect(deadlineLabel('2026-12-10', 'en', NOW)).toEqual({ text: 'Dec 10', overdue: false })
    expect(deadlineLabel('2027-02-01', 'en', NOW)).toEqual({ text: 'Feb 1, 2027', overdue: false })
    expect(deadlineLabel('2026-12-03', 'en', NOW)).toEqual({ text: 'overdue by 3 days', overdue: true })
    expect(deadlineLabel('2026-12-05', 'en', NOW)).toEqual({ text: 'overdue by 1 day', overdue: true })
  })

  it('границы суток меряются началом дня, не временем', () => {
    // компонентам, как в formatDate.
    expect(deadlineLabel('2026-12-10', 'ru', new Date(2026, 11, 9, 23, 30, 0))).toEqual({ text: 'завтра', overdue: false })
    expect(deadlineLabel('2026-12-06', 'ru', new Date(2026, 11, 7, 0, 30, 0))).toEqual({ text: 'просрочено на 1 дн.', overdue: true })
  })

  it('дедлайна нет или строка не разобралась — метки нет', () => {
    expect(deadlineLabel(null, 'ru', NOW)).toBeNull()
    expect(deadlineLabel(undefined, 'ru', NOW)).toBeNull()
    expect(deadlineLabel('', 'ru', NOW)).toBeNull()
    expect(deadlineLabel('2026-02-31', 'ru', NOW)).toBeNull()
    expect(deadlineLabel('вчера', 'ru', NOW)).toBeNull()
  })
})

describe('relativeTimeLabel', () => {
  it('по-русски: только что, минуты, часы, вчера, дни, дата', () => {
    expect(relativeTimeLabel('2026-12-06T11:59:30', 'ru', NOW).full).toBe('только что')

    const minutes = relativeTimeLabel('2026-12-06T11:35:00', 'ru', NOW)
    expect(minutes).toEqual({ short: '25 мин', full: '25 минут назад' })
    expect(relativeTimeLabel('2026-12-06T11:59:00', 'ru', NOW).full).toBe('1 минуту назад')
    expect(relativeTimeLabel('2026-12-06T11:57:00', 'ru', NOW).full).toBe('3 минуты назад')

    const hours = relativeTimeLabel('2026-12-06T10:00:00', 'ru', NOW)
    expect(hours).toEqual({ short: '2 ч', full: '2 часа назад' })

    expect(relativeTimeLabel('2026-12-05T16:00:00', 'ru', NOW)).toEqual({ short: 'вчера', full: 'вчера' })
    expect(relativeTimeLabel('2026-12-04T12:00:00', 'ru', NOW)).toEqual({ short: '2 дн.', full: '2 дня назад' })
    expect(relativeTimeLabel('2026-11-30T12:00:00', 'ru', NOW)).toEqual({ short: '6 дн.', full: '6 дней назад' })
    expect(relativeTimeLabel('2026-11-24T12:00:00', 'ru', NOW)).toEqual({ short: '24 ноя', full: '24 ноя' })
  })

  it('по-английски: just now, minutes, hours, yesterday, days, дата', () => {
    expect(relativeTimeLabel('2026-12-06T11:59:30', 'en', NOW).full).toBe('just now')

    expect(relativeTimeLabel('2026-12-06T11:35:00', 'en', NOW)).toEqual({ short: '25 min', full: '25 minutes ago' })
    expect(relativeTimeLabel('2026-12-06T11:59:00', 'en', NOW).full).toBe('1 minute ago')
    expect(relativeTimeLabel('2026-12-06T11:57:00', 'en', NOW).full).toBe('3 minutes ago')

    expect(relativeTimeLabel('2026-12-06T10:00:00', 'en', NOW)).toEqual({ short: '2 h', full: '2 hours ago' })

    expect(relativeTimeLabel('2026-12-05T16:00:00', 'en', NOW)).toEqual({ short: 'yesterday', full: 'yesterday' })
    expect(relativeTimeLabel('2026-12-04T12:00:00', 'en', NOW)).toEqual({ short: '2d', full: '2 days ago' })
    expect(relativeTimeLabel('2026-11-24T12:00:00', 'en', NOW)).toEqual({ short: 'Nov 24', full: 'Nov 24' })
  })

  it('неразобранная строка возвращается как есть в обеих формах', () => {
    expect(relativeTimeLabel('когда-то', 'ru', NOW)).toEqual({ short: 'когда-то', full: 'когда-то' })
  })
})

describe('formatNoteTime', () => {
  it('по-русски: сегодня, вчера, дата с временем', () => {
    expect(formatNoteTime('2026-12-06T14:05:00', 'ru', NOW)).toBe('сегодня, 14:05')
    expect(formatNoteTime('2026-12-05T18:40:00', 'ru', NOW)).toBe('вчера, 18:40')
    expect(formatNoteTime('2026-12-01T11:02:00', 'ru', NOW)).toBe('1 дек, 11:02')
    expect(formatNoteTime('2025-12-01T11:02:00', 'ru', NOW)).toBe('1 дек 2025, 11:02')
  })

  it('по-английски: today, yesterday, дата перед временем', () => {
    expect(formatNoteTime('2026-12-06T14:05:00', 'en', NOW)).toBe('today, 14:05')
    expect(formatNoteTime('2026-12-05T18:40:00', 'en', NOW)).toBe('yesterday, 18:40')
    expect(formatNoteTime('2026-12-01T11:02:00', 'en', NOW)).toBe('Dec 1, 11:02')
    expect(formatNoteTime('2025-12-01T11:02:00', 'en', NOW)).toBe('Dec 1, 2025, 11:02')
  })

  it('неразобранная строка возвращается как есть', () => {
    expect(formatNoteTime('когда-то', 'ru', NOW)).toBe('когда-то')
  })
})
