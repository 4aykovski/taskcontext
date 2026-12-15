import { describe, expect, it } from 'bun:test'
import { fitTextareaHeight } from './fit-textarea-height'

describe('fitTextareaHeight', () => {
  it('содержимое выше минимума даёт явную высоту', () => {
    expect(fitTextareaHeight(42, 63)).toBe(63)
    expect(fitTextareaHeight(42, 300)).toBe(300)
  })

  it('содержимое в две строки и ниже — минимум держит rows, стиль не трогаем', () => {
    expect(fitTextareaHeight(42, 42)).toBe(null)
    expect(fitTextareaHeight(42, 40)).toBe(null)
  })
})
