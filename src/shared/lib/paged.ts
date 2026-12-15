/**
 * Сборка страниц списка: сервер отдаёт по 50 без пейджера, фронт догружает
 * страницы, пока собранное не догонит `total`. Один цикл на сводку и пикер
 * целей вкладки «Связи» — с защитой от устаревшего запуска.
 */

/** Минимальная форма страницы: элементы и честный total. */
export interface PageSlice<T> {
  items: T[]
  total: number
}

/** Что собрано: элементы подряд и total последнего ответа. */
export interface CollectedPages<T> {
  items: T[]
  total: number
}

export interface CollectPagesOptions<R> {
  /** Ответ устарел: вернуть null, не трогая состояние вызывающего. */
  isStale?: () => boolean
  /** Хук на каждую свежую страницу: счётчики сводки, например. */
  onPage?: (response: R) => void
}

/**
 * Загружает страницу 1 и затем все следующие, пока собранное не догонит
 * `total`. Пустая страница при живом `total` останавливает цикл: между
 * страницами задачи могли удалиться, и гнаться за уплывшим числом нечем.
 * `isStale` проверяется после каждой страницы — устаревший запуск
 * возвращает null, чтобы поздний ответ не перебил свежий список.
 */
export async function collectAllPages<T, R extends PageSlice<T>>(
  load: (page: number) => Promise<R>,
  options: CollectPagesOptions<R> = {},
): Promise<CollectedPages<T> | null> {
  const { isStale, onPage } = options

  const items: T[] = []

  let page = 1
  let total = 0

  while (page === 1 || items.length < total) {
    const response = await load(page)

    if (isStale?.())
      return null

    onPage?.(response)

    items.push(...response.items)
    total = response.total

    if (response.items.length === 0)
      break

    page += 1
  }

  return { items, total }
}
