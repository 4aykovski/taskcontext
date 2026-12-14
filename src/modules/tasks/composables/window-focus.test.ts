import type { WindowFocusSource } from './window-focus'
import { describe, expect, it } from 'bun:test'
import { trackWindowFocus } from './window-focus'

/**
 * Различение «окно потеряло фокус целиком» и «клик внутри страницы»
 * (решения оркестратора §2 п.15): правило, по которому уход из пустого
 * поля черновика отменяет его только внутри страницы.
 */

/** Подставка окна: фокус и слушатели под контролем теста. */
function fakeSource(hasFocus: boolean): WindowFocusSource & { blur: () => void, focus: () => void, listeners: number } {
  const handlers = new Map<string, () => void>()

  return {
    hasFocus: () => hasFocus,
    addEventListener(type, listener) {
      handlers.set(type, listener)
    },
    removeEventListener(type) {
      handlers.delete(type)
    },
    get listeners() {
      return handlers.size
    },
    blur() {
      handlers.get('blur')?.()
    },
    focus() {
      handlers.get('focus')?.()
    },
  }
}

describe('trackWindowFocus', () => {
  it('клик по некликабельному месту страницы — не уход из окна: черновик отменяется', () => {
    // Клик по тексту, заголовку или фону карточки фокус документа
    // сохраняет, хотя relatedTarget у такого focusout — null.
    const source = fakeSource(true)

    const focus = trackWindowFocus(source)

    expect(focus.lostWindow()).toBe(false)

    focus.dispose()
  })

  it('окно теряет фокус целиком — черновик не трогается', () => {
    // Уход в другое приложение: hasFocus() ложен уже в обработчике
    // focusout поля (событие blur окна приходит позже).
    const source = fakeSource(false)

    const focus = trackWindowFocus(source)

    expect(focus.lostWindow()).toBe(true)

    focus.dispose()
  })

  it('флаг от blur окна ловит уход, когда hasFocus ещё не обновился', () => {
    const source = fakeSource(true)

    const focus = trackWindowFocus(source)

    source.blur()

    expect(focus.lostWindow()).toBe(true)

    source.focus()

    // Возврат в окно снова позволяет отмену уходом из поля.
    expect(focus.lostWindow()).toBe(false)

    focus.dispose()
  })

  it('dispose снимает слушатели окна', () => {
    const source = fakeSource(true)

    const focus = trackWindowFocus(source)

    expect(source.listeners).toBe(2)

    focus.dispose()

    expect(source.listeners).toBe(0)
  })
})
