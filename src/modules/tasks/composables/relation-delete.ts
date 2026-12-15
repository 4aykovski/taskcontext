import type { BilingualText, Locale, Task, TaskRelation } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { ref } from 'vue'
import { resolveText } from '@/model'
import { showToast } from '@/shared/ui/toast'
import { relationErrorText } from './relation-form'

/**
 * Удаление связи вкладки «Связи» (дизайн §2.4.3): успех — тост с
 * «Отменить», отказ — тост с текстом ошибки. Отмена пересоздаёт связь
 * прежними параметрами: направление выводится из сырого `from_id`,
 * пояснение переносится как есть (4.3).
 */

/** Тексты тоста удаления — двуязычные, строку выбирает `resolveText` (ADR 0008). */
export const TEXTS = {
  removed: { ru: 'Связь удалена', en: 'Relation deleted' },
  undo: { ru: 'Отменить', en: 'Undo' },
} satisfies Record<string, BilingualText>

/** Зависимости удаления: шлюз и язык текстов — язык Obsidian (ADR 0008). */
export function createRelationRemoval(deps: {
  gateway: Pick<TaskGateway, 'createRelation' | 'deleteRelation'>
  locale: Locale
}) {
  const { gateway, locale } = deps
  const pending = ref(false)
  /** Пересоздание последней удалённой связи: завершается, когда операция дошла до конца — тестам и видам. */
  const undo = ref<Promise<void> | null>(null)

  /** Заявка на пересоздание удалённой связи; null — сосед пропал, пересоздавать нечего. */
  function undoRequest(task: Task, relation: TaskRelation): Parameters<TaskGateway['createRelation']>[1] | null {
    if (relation.other === null)
      return null
    return {
      target_id: relation.other.id,
      type: relation.type,
      current_is_source: relation.from_id === task.id,
      explanation: relation.explanation ?? undefined,
    }
  }

  /** Удаляет связь; true — связь удалена, тост отмены показан. */
  async function remove(task: Task, relation: TaskRelation): Promise<boolean> {
    if (pending.value)
      return false

    pending.value = true

    try {
      await deps.gateway.deleteRelation(relation.id)

      const request = undoRequest(task, relation)
      showToast(resolveText(TEXTS.removed, locale), request === null
        ? undefined
        : {
            label: resolveText(TEXTS.undo, locale),
            action: () => {
              undo.value = gateway.createRelation(task.id, request).then(() => {}, (cause) => {
                showToast(relationErrorText(cause, locale))
              })
            },
          })
      return true
    }
    catch (cause) {
      showToast(relationErrorText(cause, locale))
      return false
    }
    finally {
      pending.value = false
    }
  }

  return { pending, remove, undoRequest, undo }
}
