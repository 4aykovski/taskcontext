import { describe, expect, it } from 'bun:test'
import {
  addMonths,
  fullDateLabel,
  isSameDay,
  monthGrid,
  monthTitle,
  parseISODate,
  toISODate,
  WEEKDAYS,
} from './calendar'

describe('calendar', () => {
  it('разбирает API-дату в локальную полночь и отвергает несуществующие дни', () => {
    expect(parseISODate('2026-12-10')).toEqual(new Date(2026, 11, 10))
    expect(parseISODate('2026-02-31')).toBeNull()
    expect(parseISODate('10.12.2026')).toBeNull()
  })

  it('сериализует день обратно в API-формат', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(toISODate(new Date(2026, 11, 31))).toBe('2026-12-31')
  })

  it('строит сетку с понедельника: 42 дня и первое число внутри', () => {
    const grid = monthGrid(2026, 11)

    expect(grid).toHaveLength(42)
    expect(toISODate(grid[0]!)).toBe('2026-11-30')
    expect(toISODate(grid[6]!)).toBe('2026-12-06')
    expect(grid.some(day => isSameDay(day, new Date(2026, 11, 1)))).toBe(true)
  })

  it('строит сетку февраля високосного года', () => {
    const grid = monthGrid(2028, 1)

    expect(grid.some(day => isSameDay(day, new Date(2028, 1, 29)))).toBe(true)
    expect(grid).toHaveLength(42)
  })

  it('сдвигает месяц, не выходя за границу месяца назначения', () => {
    expect(toISODate(addMonths(new Date(2026, 0, 31), 1))).toBe('2026-02-28')
    expect(toISODate(addMonths(new Date(2028, 0, 31), 1))).toBe('2028-02-29')
  })

  it('подписывает шапку, неделю и полную дату по-русски', () => {
    expect(monthTitle(2026, 11, 'ru')).toBe('Декабрь 2026')
    expect(WEEKDAYS.ru).toEqual(['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'])
    expect(fullDateLabel(new Date(2026, 11, 10), 'ru')).toBe('10 декабря 2026 г.')
  })

  it('подписывает шапку, неделю и полную дату по-английски', () => {
    expect(monthTitle(2026, 11, 'en')).toBe('December 2026')
    expect(WEEKDAYS.en).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(fullDateLabel(new Date(2026, 11, 10), 'en')).toBe('December 10, 2026')
  })
})
