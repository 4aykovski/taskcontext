import type { Ref } from 'vue'
import type { TaskStatusCounts } from '@/shared/data'
import { readonly, shallowRef } from 'vue'

/**
 * Счётчики профиля (§2.3, тикет #14): три числа из `getTaskCounts` — объём
 * вкладок сводки без фильтров. Загружаются при открытии поповера и
 * перезагружаются по подписке на перестроение индекса; падение оставляет
 * прежние числа (или нули до первого ответа) и не блокирует профиль.
 */
export interface ProfileCounts {
  counts: Readonly<Ref<TaskStatusCounts | null>>
  reload: () => Promise<void>
}

/** Что читает профиль сводки: шлюз вида; подставка в тестах. */
export type CountsLoader = () => Promise<TaskStatusCounts>

export function useProfileCounts(load: CountsLoader): ProfileCounts {
  const counts = shallowRef<TaskStatusCounts | null>(null)

  async function reload(): Promise<void> {
    try {
      counts.value = await load()
    }
    catch {
      // Без счётчиков профиль показывает нули — это не ошибка страницы.
    }
  }

  return {
    counts: readonly(counts),
    reload,
  }
}
