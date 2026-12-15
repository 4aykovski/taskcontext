import { describe, expect, it } from 'bun:test'
import { doneHeading } from './journal-view.texts'

describe('doneHeading — заголовок лога выполненных', () => {
  it('по-русски слово впереди: «Выполнено 3»', () => {
    expect(doneHeading(3, 'ru')).toBe('Выполнено 3')
    expect(doneHeading(1, 'ru')).toBe('Выполнено 1')
  })

  it('по-английски число впереди: “3 done”', () => {
    expect(doneHeading(3, 'en')).toBe('3 done')
    expect(doneHeading(1, 'en')).toBe('1 done')
  })
})
