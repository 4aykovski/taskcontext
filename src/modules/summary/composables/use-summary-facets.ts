import type { Ref } from 'vue'
import type { TaskStatus } from '@/model'
import type { TaskFacets } from '@/shared/data'
import { shallowRef, watch } from 'vue'

/** Загружает фасеты по статусу; подставная функция в тестах. */
export type FacetsLoader = (params: { status?: TaskStatus }) => Promise<TaskFacets>

/** Что читает страница сводки: фасеты текущего статуса и перезагрузка. */
export interface SummaryFacets {
  /** Фасеты статуса: категории и теги по алфавиту с числом задач; null — нет фасетов. */
  facets: Readonly<Ref<TaskFacets | null>>
  /** Перезагружает фасеты текущего статуса: «Повторить» после ошибки. */
  reload: () => Promise<void>
}

interface UseSummaryFacetsOptions {
  /** Вкладка статуса сводки: фасеты следят за ней и перезагружаются при смене (#22). */
  status: Ref<TaskStatus>
  /** Загрузчик фасетов — шлюз вида; подставка в тестах. */
  load: FacetsLoader
}

/**
 * Фасеты фильтров (§2.2 п. 4): считаются по задачам текущего статуса и
 * следят за ним сторожем — перезагружаются при каждой смене вкладки, кем
 * бы она ни была сделана (вкладки сводки, быстрые иконки и счётчики
 * палитры #22). Ошибка загрузки обнуляет фасеты — панель фильтров просто
 * не показывается, список работает без фильтров; устаревший ответ
 * прежнего статуса отбрасывается счётчиком выпусков и фасеты не подменяет.
 */
export function useSummaryFacets(options: UseSummaryFacetsOptions): SummaryFacets {
  const { load, status } = options

  const facets = shallowRef<TaskFacets | null>(null)

  // Гонка смен вкладок: применяется только ответ самого свежего выпуска.
  let issued = 0

  async function reload(): Promise<void> {
    const seq = ++issued
    const forStatus = status.value

    try {
      const result = await load({ status: forStatus })
      if (seq !== issued)
        return

      facets.value = result
    }
    catch {
      if (seq !== issued)
        return

      // Без фасетов фильтры скрыты — это не ошибка страницы.
      facets.value = null
    }
  }

  watch(status, () => void reload(), { immediate: true })

  return {
    facets,
    reload,
  }
}
