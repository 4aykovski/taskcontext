import { describe, expect, it } from 'bun:test'
import { formatTimestamp, isValidTimestamp } from './timestamps'

describe('isValidTimestamp — формы времени в файле', () => {
  it('формы из примера ADR 0009 валидны: с секундами, без секунд и с точностью до дня', () => {
    expect(isValidTimestamp('2026-12-08T10:12:00Z')).toBe(true)
    expect(isValidTimestamp('2026-12-08T10:12Z')).toBe(true)
    expect(isValidTimestamp('2026-12-09Z')).toBe(true)
    expect(isValidTimestamp('2026-12-09')).toBe(true)
  })

  it('доли секунды и смещение +00:00 валидны — файл мог написать другой редактор', () => {
    expect(isValidTimestamp('2026-12-08T10:12:00.500Z')).toBe(true)
    expect(isValidTimestamp('2026-12-08T10:12:00.123456789Z')).toBe(true)
    expect(isValidTimestamp('2026-12-14T09:41:00+00:00')).toBe(true)
    expect(isValidTimestamp('2026-12-14T09:41:00-05:30')).toBe(true)
  })

  it('не время: без зоны, без T, текст, пустое', () => {
    expect(isValidTimestamp('2026-12-08T10:12')).toBe(false)
    expect(isValidTimestamp('2026-12-08 10:12Z')).toBe(false)
    expect(isValidTimestamp('не время')).toBe(false)
    expect(isValidTimestamp('')).toBe(false)
    expect(isValidTimestamp('2026-12-08T')).toBe(false)
  })

  it('переполненные компоненты отвергаются, а не заворачиваются', () => {
    expect(isValidTimestamp('2026-13-01T00:00Z')).toBe(false)
    expect(isValidTimestamp('2026-02-30T00:00Z')).toBe(false)
    expect(isValidTimestamp('2026-12-08T24:00Z')).toBe(false)
    expect(isValidTimestamp('2026-12-08T10:60Z')).toBe(false)
    expect(isValidTimestamp('2026-12-08T10:12:60Z')).toBe(false)
    expect(isValidTimestamp('2026-12-08T10:12+25:00')).toBe(false)
  })
})

describe('formatTimestamp — форма нового времени плагина', () => {
  it('пишет ISO 8601 UTC с точностью до секунды', () => {
    expect(formatTimestamp(new Date(Date.UTC(2026, 11, 14, 9, 41, 0)))).toBe('2026-12-14T09:41:00Z')
    expect(formatTimestamp(new Date(Date.UTC(2026, 0, 2, 3, 4, 5)))).toBe('2026-01-02T03:04:05Z')
  })

  it('доли секунды отбрасываются', () => {
    expect(formatTimestamp(new Date(Date.UTC(2026, 11, 14, 9, 41, 7, 500)))).toBe('2026-12-14T09:41:07Z')
  })
})
