import type { Ref } from 'vue'
import type { TaskCard, TaskStatus } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { readonly, ref } from 'vue'

/**
 * Цели формы «Связать с задачей» вкладки «Связи» (#12): карточки всех
 * статусов. Форма нужна, только когда открыта вкладка «Связи», поэтому
 * список перечитывается на её открытие — подсказки не отстают от
 * операций над соседями. Неудача перечитывания оставляет пустой список:
 * форма связи — не блокер, панель показывает группы без целей.
 */

/** Статусы групп целей — те же, что вкладки сводки (§2.2). */
const TARGET_STATUSES: readonly TaskStatus[] = ['active', 'completed', 'archived']

/** Верхняя граница страницы шлюза: самый большой vault сверх неё не попадает в подсказки формы. */
const TARGETS_LIMIT = 50

/** Карточки всех статусов одним списком: по запросу на статус. */
export async function loadRelationTargets(gateway: TaskGateway): Promise<TaskCard[]> {
  const pages = await Promise.all(
    TARGET_STATUSES.map(status => gateway.listTasks({ status, sort: 'updated', limit: TARGETS_LIMIT })),
  )
  return pages.flatMap(page => page.items)
}

/** Состояние целей: перечитывает панель при открытии вкладки «Связи». */
export function useRelationTargets(gateway: TaskGateway): { targets: Ref<readonly TaskCard[]>, reload: () => Promise<void> } {
  const targets = ref<TaskCard[]>([])

  async function reload(): Promise<void> {
    try {
      targets.value = await loadRelationTargets(gateway)
    }
    catch {
      targets.value = []
    }
  }

  void reload()

  return { targets: readonly(targets) as Ref<readonly TaskCard[]>, reload }
}
