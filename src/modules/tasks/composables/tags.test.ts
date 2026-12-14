import { describe, expect, it } from 'bun:test'
import { LIMITS } from '@/model'
import { tryAddTag } from './tags'

describe('tryAddTag', () => {
  it('добавляет тег новым массивом, не меняя исходный', () => {
    const tags = ['стенд']

    const next = tryAddTag(tags, 'инфра')

    expect(next).toEqual(['стенд', 'инфра'])
    expect(tags).toEqual(['стенд'])
  })

  it('обрезает пробелы по краям', () => {
    expect(tryAddTag([], '  инфра  ')).toEqual(['инфра'])
  })

  it('отбрасывает пустой ввод и ввод из одних пробелов', () => {
    expect(tryAddTag([], '')).toBeNull()
    expect(tryAddTag([], '   ')).toBeNull()
  })

  it('отбрасывает дубликат без учёта регистра: правило модели одно (ADR 0009)', () => {
    expect(tryAddTag(['инфра'], 'инфра')).toBeNull()
    expect(tryAddTag(['Инфра'], 'ИНФРА')).toBeNull()
  })

  it('отбрасывает тег с пробелом: теги — по правилам тега Obsidian (ADR 0009)', () => {
    expect(tryAddTag([], 'рабочий вопрос')).toBeNull()
  })

  it('отбрасывает тег без букв', () => {
    expect(tryAddTag([], '2026')).toBeNull()
  })

  it('отбрасывает лишний тег сверх лимита модели', () => {
    const full = Array.from({ length: LIMITS.tags }, (_, i) => `тег-${i}`)

    expect(tryAddTag(full, 'ещё-один')).toBeNull()
    expect(tryAddTag(full.slice(0, LIMITS.tags - 1), 'двадцатый')).toEqual([...full.slice(0, LIMITS.tags - 1), 'двадцатый'])
  })
})
