import { describe, expect, it } from 'bun:test'
import { MAX_TAGS } from './limits'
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

  it('отбрасывает дубликат', () => {
    expect(tryAddTag(['инфра'], 'инфра')).toBeNull()
  })

  it('отбрасывает 21-й тег', () => {
    const full = Array.from({ length: MAX_TAGS }, (_, i) => `тег-${i}`)

    expect(tryAddTag(full, 'ещё-один')).toBeNull()
    expect(tryAddTag(full.slice(0, MAX_TAGS - 1), 'двадцатый')).toEqual([...full.slice(0, MAX_TAGS - 1), 'двадцатый'])
  })
})
