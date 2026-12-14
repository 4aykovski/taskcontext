import { describe, expect, it } from 'bun:test'
import { stepsDoneLabel } from './steps-counter'

describe('stepsDoneLabel', () => {
  it('один выполненный шаг — «1 выполнен»', () => {
    expect(stepsDoneLabel(1)).toBe('1 выполнен')
  })

  it('остальные числа — «выполнено»', () => {
    expect(stepsDoneLabel(2)).toBe('2 выполнено')
    expect(stepsDoneLabel(5)).toBe('5 выполнено')
    expect(stepsDoneLabel(11)).toBe('11 выполнено')
    expect(stepsDoneLabel(12)).toBe('12 выполнено')
  })

  it('границы разрядов: 21 выполнен, 101 выполнен, 111 выполнено', () => {
    expect(stepsDoneLabel(21)).toBe('21 выполнен')
    expect(stepsDoneLabel(101)).toBe('101 выполнен')
    expect(stepsDoneLabel(111)).toBe('111 выполнено')
  })
})
