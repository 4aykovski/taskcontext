import { describe, expect, it } from 'bun:test'
import { filterSuggestions } from './suggestion-filter'

describe('filterSuggestions', () => {
  it('пустой ввод показывает все уникальные значения без повторов', () => {
    expect(filterSuggestions('', ['Работа', 'Личное', 'Работа', '  '])).toEqual(['Работа', 'Личное'])
  })

  it('фильтрует по подстроке без учёта регистра и краевых пробелов', () => {
    expect(filterSuggestions('  раб ', ['Работа', 'Личное', 'Проработка'])).toEqual(['Работа', 'Проработка'])
  })

  it('не находит ничего, если подходящих значений нет', () => {
    expect(filterSuggestions('дом', ['Работа', 'Личное'])).toEqual([])
  })
})
