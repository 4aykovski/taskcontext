/**
 * Клавиатурные помощники формы «Новая задача» (дизайн §3.5): отправка из
 * многострочного поля — только `Ctrl/⌘+Enter`; `Esc` отменяет форму.
 */

/** Модификаторы и клавиша, достаточные помощникам; упрощает тесты. */
type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey'>

/**
 * Отправка формы из поля цели: `Ctrl/⌘+Enter`. Прочие сочетания с Ctrl/⌘
 * (копирование, вставка, отмена) — не отправка: браузерное поведение
 * сохраняется.
 */
export function isSubmitShortcut(event: KeyPress): boolean {
  return event.key === 'Enter' && (event.ctrlKey || event.metaKey)
}

/**
 * Отмена формы: `Esc`, но только пока запрос создания не выполняется —
 * иначе отмена уводит на сводку, а пришедший ответ всё равно открывает
 * страницу задачи.
 */
export function isCancelShortcut(event: Pick<KeyPress, 'key'>, busy: boolean): boolean {
  return event.key === 'Escape' && !busy
}

/**
 * Сосед по радиогруппе с roving tabindex («Тип связи», роль-направление
 * «Связей», `StatusTabs` сводки): стрелки ←/→ выбирают соседнее значение
 * по кругу, прочие клавиши — `null`, обработчик события не тратит.
 * Список значений — порядок раскладки; текущее значение берётся по
 * indexOf, значения уникальны.
 */
export function arrowNeighbour<T>(values: readonly T[], current: T, key: string): T | null {
  const delta = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0
  if (delta === 0)
    return null

  const index = values.indexOf(current)
  return values[(index + delta + values.length) % values.length] ?? null
}
