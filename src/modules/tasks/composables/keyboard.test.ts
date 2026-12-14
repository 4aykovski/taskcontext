import { describe, expect, it } from 'bun:test'
import { arrowNeighbour, isCancelShortcut, isSubmitShortcut } from './keyboard'

/** Минимальный «нажатый ключ»: только то, что читают помощники. */
function pressed(
  key: string,
  mods: { ctrl?: boolean, meta?: boolean } = {},
): { key: string, ctrlKey: boolean, metaKey: boolean } {
  return { key, ctrlKey: mods.ctrl ?? false, metaKey: mods.meta ?? false }
}

describe('isSubmitShortcut', () => {
  it('Ctrl+Enter и ⌘+Enter отправляют форму', () => {
    expect(isSubmitShortcut(pressed('Enter', { ctrl: true }))).toBe(true)
    expect(isSubmitShortcut(pressed('Enter', { meta: true }))).toBe(true)
  })

  it('прочие сочетания с Ctrl/⌘ — не отправка: браузеру (⌘C, ⌘V, ⌘Z, Ctrl+A)', () => {
    expect(isSubmitShortcut(pressed('c', { meta: true }))).toBe(false)
    expect(isSubmitShortcut(pressed('v', { meta: true }))).toBe(false)
    expect(isSubmitShortcut(pressed('z', { meta: true }))).toBe(false)
    expect(isSubmitShortcut(pressed('a', { ctrl: true }))).toBe(false)
  })

  it('Enter без Ctrl/⌘ — не отправка (перевод строки)', () => {
    expect(isSubmitShortcut(pressed('Enter'))).toBe(false)
  })
})

describe('arrowNeighbour: радиогруппа с roving tabindex', () => {
  it('стрелка вправо выбирает соседа, на последнем — по кругу', () => {
    expect(arrowNeighbour(['epic', 'blocks', 'relates'], 'epic', 'ArrowRight')).toBe('blocks')
    expect(arrowNeighbour(['epic', 'blocks', 'relates'], 'relates', 'ArrowRight')).toBe('epic')
  })

  it('стрелка влево — в обратную сторону, тоже по кругу', () => {
    expect(arrowNeighbour(['epic', 'blocks', 'relates'], 'blocks', 'ArrowLeft')).toBe('epic')
    expect(arrowNeighbour(['epic', 'blocks', 'relates'], 'epic', 'ArrowLeft')).toBe('relates')
  })

  it('прочие клавиши соседа не выбирают', () => {
    expect(arrowNeighbour(['epic', 'blocks'], 'epic', 'Enter')).toBeNull()
    expect(arrowNeighbour(['epic', 'blocks'], 'epic', 'ArrowDown')).toBeNull()
  })

  it('работает на паре ролей-булевых', () => {
    expect(arrowNeighbour([false, true], false, 'ArrowRight')).toBe(true)
    expect(arrowNeighbour([false, true], false, 'ArrowLeft')).toBe(true)
    expect(arrowNeighbour([false, true], true, 'ArrowLeft')).toBe(false)
  })
})

describe('isCancelShortcut', () => {
  it('Esc отменяет, пока запрос не выполняется', () => {
    expect(isCancelShortcut(pressed('Escape'), false)).toBe(true)
  })

  it('Esc во время запроса игнорируется', () => {
    expect(isCancelShortcut(pressed('Escape'), true)).toBe(false)
  })

  it('прочие клавиши не отменяют', () => {
    expect(isCancelShortcut(pressed('Enter'), false)).toBe(false)
    expect(isCancelShortcut(pressed('Enter'), true)).toBe(false)
  })
})
