import type { GrowableTextarea } from './fit-textarea-height'
import { describe, expect, it } from 'bun:test'
import { fitTextareaHeight, growTextarea } from './fit-textarea-height'

/** Минимальная подставка поля: замер и вызовы `setCssProps` под рукой. */
function fakeTextarea(
  offsetHeight: number,
  scrollHeight: number,
): { element: GrowableTextarea, calls: Array<Record<string, string>> } {
  const calls: Array<Record<string, string>> = []
  const element: GrowableTextarea = {
    offsetHeight,
    scrollHeight,
    setCssProps(props) {
      calls.push(props)
    },
  }
  return { element, calls }
}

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

describe('growTextarea', () => {
  it('содержимое в минимум и ниже — один вызов: сброс высоты, явной не нужно', () => {
    for (const contentHeightPx of [42, 40]) {
      const { element, calls } = fakeTextarea(42, contentHeightPx)
      growTextarea(element)
      expect(calls).toEqual([{ height: '' }])
    }
  })

  it('содержимое выше минимума — сброс, затем высота содержимого', () => {
    const { element, calls } = fakeTextarea(42, 63)
    growTextarea(element)
    expect(calls).toEqual([{ height: '' }, { height: '63px' }])
  })

  it('null — поля нет, вызовов нет', () => {
    expect(() => growTextarea(null)).not.toThrow()
  })
})
