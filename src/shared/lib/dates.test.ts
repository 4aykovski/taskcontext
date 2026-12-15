import { describe, expect, it } from 'bun:test'
import { deadlineLabel, formatDate, formatNoteTime, formatTimestamp, isOverdue, relativeTimeLabel } from './dates'

/** Фиксированное «сегодня»: 6 декабря 2026, полдень. */
const NOW = new Date(2026, 11, 6, 12, 0, 0)

describe('formatDate', () => {
  it('форматирует дату текущего года без года', () => {
    expect(formatDate('2026-12-10', NOW)).toBe('10 дек')
  })

  it('добавляет год, если он не текущий', () => {
    expect(formatDate('2027-02-01', NOW)).toBe('1 фев 2027')
  })

  it('не сдвигает дату по часовому поясу', () => {
    // Полночь по UTC в локали восточнее UTC — ещё предыдущий день,
    // поэтому разбор идёт по компонентам, без new Date('…').
    expect(formatDate('2026-01-01', NOW)).toBe('1 янв')
  })

  it('возвращает неизвестную строку как есть', () => {
    expect(formatDate('2026-13-99', NOW)).toBe('2026-13-99')
    expect(formatDate('вчера', NOW)).toBe('вчера')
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
    expect(formatTimestamp('2026-12-10T15:04:05', NOW)).toBe('10 дек')
  })

  it('добавляет год, если он не текущий', () => {
    expect(formatTimestamp('2025-02-01T09:30:00', NOW)).toBe('1 фев 2025')
  })

  it('показывает локальный день метки со смещением и UTC', () => {
    // Ожидание считает сам Date по компонентам локали: форматирование не
    // режет строку до первых десяти символов, а переводит момент в день
    // тайм-зоны клиента.
    const iso = '2026-12-10T23:30:00Z'
    const moment = new Date(iso)
    const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
    const expected = `${moment.getDate()} ${months[moment.getMonth()]}`
    expect(formatTimestamp(iso, NOW)).toBe(expected)
  })

  it('дату без времени форматирует без сдвига пояса', () => {
    expect(formatTimestamp('2026-01-01', NOW)).toBe('1 янв')
  })

  it('возвращает неразобранную строку как есть', () => {
    expect(formatTimestamp('вчера', NOW)).toBe('вчера')
    expect(formatTimestamp('2026-99-99T99:00:00', NOW)).toBe('2026-99-99T99:00:00')
  })
})

describe('deadlineLabel', () => {
  it('сегодня и завтра — без просрочки', () => {
    expect(deadlineLabel('2026-12-06', NOW)).toEqual({ text: 'сегодня', overdue: false })
    expect(deadlineLabel('2026-12-07', NOW)).toEqual({ text: 'завтра', overdue: false })
  })

  it('обычная дата — меткой дня, год добавляется не в текущем', () => {
    expect(deadlineLabel('2026-12-10', NOW)).toEqual({ text: '10 дек', overdue: false })
    expect(deadlineLabel('2027-02-01', NOW)).toEqual({ text: '1 фев 2027', overdue: false })
  })

  it('просрочка — «просрочено на N дн.» с флагом', () => {
    expect(deadlineLabel('2026-12-03', NOW)).toEqual({ text: 'просрочено на 3 дн.', overdue: true })
    // Вчерашний дедлайн — ровно один день просрочки.
    expect(deadlineLabel('2026-12-05', NOW)).toEqual({ text: 'просрочено на 1 дн.', overdue: true })
  })

  it('считает по локальным суткам, без сдвига пояса', () => {
    // Полночь UTC в восточных поясах — ещё предыдущий день: разбор по
    // компонентам, как в formatDate.
    expect(deadlineLabel('2026-12-10', new Date(2026, 11, 9, 23, 30, 0))).toEqual({ text: 'завтра', overdue: false })
    expect(deadlineLabel('2026-12-06', new Date(2026, 11, 7, 0, 30, 0))).toEqual({ text: 'просрочено на 1 дн.', overdue: true })
  })

  it('дедлайна нет и строка не разобралась — метки нет', () => {
    expect(deadlineLabel(null, NOW)).toBeNull()
    expect(deadlineLabel(undefined, NOW)).toBeNull()
    expect(deadlineLabel('', NOW)).toBeNull()
    expect(deadlineLabel('2026-02-31', NOW)).toBeNull()
    expect(deadlineLabel('вчера', NOW)).toBeNull()
  })
})

describe('relativeTimeLabel', () => {
  it('меньше минуты — «только что»', () => {
    const label = relativeTimeLabel('2026-12-06T11:59:30', NOW)
    expect(label.short).toBe('только что')
    expect(label.full).toBe('только что')
  })

  it('минуты: компактно «25 мин», полностью «25 минут назад»', () => {
    const label = relativeTimeLabel('2026-12-06T11:35:00', NOW)
    expect(label.short).toBe('25 мин')
    expect(label.full).toBe('25 минут назад')
  })

  it('русские формы множественного числа: 1 минуту, 3 минуты, 12 минут', () => {
    expect(relativeTimeLabel('2026-12-06T11:59:00', NOW).full).toBe('1 минуту назад')
    expect(relativeTimeLabel('2026-12-06T11:57:00', NOW).full).toBe('3 минуты назад')
    expect(relativeTimeLabel('2026-12-06T11:48:00', NOW).full).toBe('12 минут назад')
  })

  it('часы того же дня: «2 ч» и «2 часа назад»', () => {
    const label = relativeTimeLabel('2026-12-06T10:00:00', NOW)
    expect(label.short).toBe('2 ч')
    expect(label.full).toBe('2 часа назад')
  })

  it('вчера — словом, не часами', () => {
    // Двадцатью часами раньше, но уже другой день: «вчера», а не «20 ч».
    const label = relativeTimeLabel('2026-12-05T16:00:00', NOW)
    expect(label.short).toBe('вчера')
    expect(label.full).toBe('вчера')
  })

  it('2–6 дней — «N дн.» и «N дня/дней назад»', () => {
    expect(relativeTimeLabel('2026-12-04T12:00:00', NOW)).toEqual({ short: '2 дн.', full: '2 дня назад' })
    expect(relativeTimeLabel('2026-11-30T12:00:00', NOW)).toEqual({ short: '6 дн.', full: '6 дней назад' })
  })

  it('старше недели — меткой дня', () => {
    expect(relativeTimeLabel('2026-11-24T12:00:00', NOW)).toEqual({ short: '24 ноя', full: '24 ноя' })
  })

  it('неразобранная строка возвращается как есть', () => {
    expect(relativeTimeLabel('когда-то', NOW)).toEqual({ short: 'когда-то', full: 'когда-то' })
  })
})

describe('formatNoteTime', () => {
  it('сегодняшнее время — «сегодня, ЧЧ:ММ»', () => {
    expect(formatNoteTime('2026-12-06T14:05:00', NOW)).toBe('сегодня, 14:05')
  })

  it('вчерашнее — «вчера, ЧЧ:ММ»', () => {
    expect(formatNoteTime('2026-12-05T18:40:00', NOW)).toBe('вчера, 18:40')
  })

  it('раньше — датой и временем, год не текущего', () => {
    expect(formatNoteTime('2026-12-01T11:02:00', NOW)).toBe('1 дек, 11:02')
    expect(formatNoteTime('2025-12-01T11:02:00', NOW)).toBe('1 дек 2025, 11:02')
  })

  it('неразобранная строка возвращается как есть', () => {
    expect(formatNoteTime('когда-то', NOW)).toBe('когда-то')
  })
})
