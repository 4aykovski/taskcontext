import { describe, expect, it } from 'bun:test'
import { stepsDoneLabel } from './steps-counter'

describe('stepsDoneLabel', () => {
  it('один выполненный шаг — «1 выполнен»', () => {
    expect(stepsDoneLabel(1, 'ru')).toBe('1 выполнен')
  })

  it('остальные числа — «выполнено»', () => {
    expect(stepsDoneLabel(2, 'ru')).toBe('2 выполнено')
    expect(stepsDoneLabel(5, 'ru')).toBe('5 выполнено')
    expect(stepsDoneLabel(11, 'ru')).toBe('11 выполнено')
    expect(stepsDoneLabel(12, 'ru')).toBe('12 выполнено')
  })

  it('границы разрядов: 21 выполнен, 101 выполнен, 111 выполнено', () => {
    expect(stepsDoneLabel(21, 'ru')).toBe('21 выполнен')
    expect(stepsDoneLabel(101, 'ru')).toBe('101 выполнен')
    expect(stepsDoneLabel(111, 'ru')).toBe('111 выполнено')
  })

  it('английская локаль: одна форма для всех чисел', () => {
    expect(stepsDoneLabel(1, 'en')).toBe('1 done')
    expect(stepsDoneLabel(5, 'en')).toBe('5 done')
    expect(stepsDoneLabel(111, 'en')).toBe('111 done')
  })
})
