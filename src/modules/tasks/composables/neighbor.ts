/**
 * Сосед удаляемой записи для возврата фокуса: следующая запись, иначе
 * предыдущая. `undefined` — такой записи в списке нет; после удаления
 * единственной соседа тоже нет, и вызывающий уводит фокус в поле формы.
 * Порт `core-front/src/modules/tasks/composables/neighbor.ts`.
 */
export function neighborAfterRemoval<T extends { id: string }>(
  items: readonly T[],
  id: string,
): T | undefined {
  const index = items.findIndex(item => item.id === id)

  if (index === -1)
    return undefined

  return items[index + 1] ?? items[index - 1]
}
