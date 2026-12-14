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
