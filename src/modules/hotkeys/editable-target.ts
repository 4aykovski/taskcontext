/**
 * Фокус в редактируемом поле: там глобальные хоткеи молчат, кроме команды
 * с `inEditable` (дизайн §3.5).
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (target === null)
    return false

  const { tagName, isContentEditable } = target as Partial<HTMLElement>

  // Вложенные в редактируемый элементы браузер сам помечает isContentEditable.
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT' || isContentEditable === true
}
