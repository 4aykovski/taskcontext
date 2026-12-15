/**
 * Автоподбор высоты редактора описания (дизайн §1.6: высота следует за
 * текстом). Измерение идёт при снятой явной высоте, поэтому минимум из
 * `rows="2"` действует всегда: пока содержимое помещается в него, явная
 * высота не нужна (`null` — стиль не трогаем); выше минимума высота
 * равна содержимому, и редактор растёт и сжимается без внутренней
 * прокрутки.
 */
export function fitTextareaHeight(minHeightPx: number, contentHeightPx: number): number | null {
  return contentHeightPx > minHeightPx ? contentHeightPx : null
}

/**
 * Минимальные возможности поля, которых хватает `growTextarea`;
 * `HTMLTextAreaElement` удовлетворяет им — метод `setCssProps` полю
 * добавляет Obsidian.
 */
export interface GrowableTextarea {
  offsetHeight: number
  scrollHeight: number
  setCssProps: (props: Record<string, string>) => void
}

/**
 * Подгоняет высоту поля под содержимое: явная высота снимается методом
 * Obsidian `setCssProps` перед измерением, поэтому минимум из `rows`
 * действует всегда, а выше него поле следует за текстом без внутренней
 * прокрутки. `null` — поля нет (разметка ещё не отрисована).
 */
export function growTextarea(element: GrowableTextarea | null): void {
  if (!element)
    return

  element.setCssProps({ height: '' })

  const next = fitTextareaHeight(element.offsetHeight, element.scrollHeight)

  if (next !== null)
    element.setCssProps({ height: `${next}px` })
}
