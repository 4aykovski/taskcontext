import { describe, expect, it } from 'bun:test'
import { isEditableTarget } from './editable-target'

/** Объект-элемент: настоящего DOM в тестах нет. */
function el(tagName: string, extra: object = {}): EventTarget {
  return { tagName, ...extra } as unknown as EventTarget
}

describe('isEditableTarget', () => {
  it('input любого типа — редактируемое поле, прочий элемент — нет', () => {
    expect(isEditableTarget(el('INPUT', { type: 'text' }))).toBe(true)
    expect(isEditableTarget(el('INPUT', { type: 'checkbox' }))).toBe(true)
    expect(isEditableTarget(el('DIV'))).toBe(false)
  })

  it('textarea и select — редактируемые поля', () => {
    expect(isEditableTarget(el('TEXTAREA'))).toBe(true)
    expect(isEditableTarget(el('SELECT'))).toBe(true)
  })

  it('элемент с contenteditable — поле, в том числе вложенный в редактируемый', () => {
    expect(isEditableTarget(el('DIV', { isContentEditable: true }))).toBe(true)

    const host = el('DIV', { isContentEditable: true })
    expect(isEditableTarget(el('B', { isContentEditable: true, parentElement: host }))).toBe(true)
  })

  it('null и цель-неэлемент (документ) — не поле', () => {
    expect(isEditableTarget(null)).toBe(false)
    expect(isEditableTarget({} as unknown as EventTarget)).toBe(false)
  })
})
