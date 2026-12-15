/**
 * Отличает потерю фокуса окном целиком от клика внутри страницы (решения
 * оркестратора §2 п.15): `relatedTarget` для этого не годится — браузер
 * даёт `null` и после клика по некликабельному месту (текст, заголовок,
 * фон карточки), и при уходе в другое приложение. Окно теряет фокус —
 * это флаг от `blur` окна и `document.hasFocus()`, ложный сразу после
 * `focusout` поля; клик по странице фокус документа сохраняет.
 */

/** Источник правды о фокусе окна: окно или подставка в тестах. */
export interface WindowFocusSource {
  /** Есть ли у документа фокус прямо сейчас. */
  hasFocus: () => boolean

  addEventListener: (type: 'blur' | 'focus', listener: () => void) => void

  removeEventListener: (type: 'blur' | 'focus', listener: () => void) => void
}

/** Решение об уходе фокуса: черновик его не трогает, клик — отменяет. */
export interface WindowFocus {
  /** True — окно потеряло фокус целиком: уход не отмена черновика. */
  lostWindow: () => boolean

  /** Снимает слушатели окна (размонтирование компонента). */
  dispose: () => void
}

/**
 * Слушает `blur`/`focus` документа и на каждый `focusout` поля отвечает,
 * ушёл ли фокус из окна целиком. Флаг от `blur` — на случай, когда окно
 * уже без фокуса к моменту события; `document.hasFocus()` — на случай,
 * когда событие `blur` окна ещё не дошло (оно приходит после `focusout`
 * поля).
 */
export function trackWindowFocus(source: WindowFocusSource = document): WindowFocus {
  let blurred = false

  const markBlur = () => {
    blurred = true
  }

  const markFocus = () => {
    blurred = false
  }

  source.addEventListener('blur', markBlur)

  source.addEventListener('focus', markFocus)

  return {
    lostWindow() {
      return blurred || !source.hasFocus()
    },

    dispose() {
      source.removeEventListener('blur', markBlur)

      source.removeEventListener('focus', markFocus)
    },
  }
}
