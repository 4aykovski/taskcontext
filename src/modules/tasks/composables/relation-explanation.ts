import type { Ref } from 'vue'
import type { BilingualText, Locale, Task, TaskRelation } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { ref, watch } from 'vue'
import { resolveText, ValidationError } from '@/model'
import { showToast } from '@/shared/ui/toast'
import { relationErrorText } from './relation-form'

/**
 * Правка пояснения связи на месте (4.3, дизайн §2.4.4) — состояние без DOM,
 * поэтому тестируется в `bun test`. Одна правка — одна операция
 * `updateRelation`: `Enter` и уход из поля сохраняют, `Esc` отменяет,
 * неизменившееся закрывается молча, стёртое до пустого сохраняется — связь
 * остаётся, алиас уходит. Пока запрос идёт, поле закрыто для ввода и
 * повторный запрос не уходит. Ошибка длины остаётся под полем (карта поля
 * `explanation`, язык Obsidian), прочие — тостом; пропавшая из списка
 * связь закрывает правку молча.
 */

/** Подписи пояснения связи — двуязычные, язык выбирает `resolveText` (конвенция тикета #19). */
export const TEXTS = {
  addExplanation: { ru: 'Добавить пояснение…', en: 'Add explanation…' },
  explanationField: { ru: 'Зачем эта связь', en: 'Why this relation' },
  explanationInput: { ru: 'Пояснение к связи', en: 'Relation explanation' },
} satisfies Record<string, BilingualText>

/** Состояние и действия правки пояснения. */
export interface RelationExplanationEditor {
  /** id связи в правке; null — правки нет. */
  editingId: Ref<string | null>
  /** Черновик однострочного поля. */
  draft: Ref<string>
  /** Текст ошибки длины под полем; null — ошибки нет. */
  error: Ref<string | null>
  /** Идёт операция `updateRelation` — поле закрыто для ввода. */
  pending: Ref<boolean>
  /** Открывает правку с прежним текстом. */
  start: (relation: TaskRelation) => void
  /** Сохраняет (`Enter` и уход из поля); true — правка закрыта. */
  commit: () => Promise<boolean>
  /** Отменяет правку без запроса (`Esc`). */
  cancel: () => void
}

/** Зависимости правки: документ задачи, шлюз и язык текстов (настройка 5.2, пока русский). */
export function createRelationExplanation(deps: {
  task: Ref<Task>
  gateway: Pick<TaskGateway, 'updateRelation'>
  locale?: Locale
}): RelationExplanationEditor {
  const locale = deps.locale ?? 'ru'
  const editingId = ref<string | null>(null)
  const draft = ref('')
  const error = ref<string | null>(null)
  const pending = ref(false)
  /** Пояснение на момент открытия правки — неизменившееся закрывается молча. */
  const original = ref<string | null>(null)

  function close(): void {
    editingId.value = null
    error.value = null
  }

  // Связь пропала из списка — правка закрывается молча, без запроса.
  // Синхронный flush: ленивый (pre) не видел бы промежуточного «в правке»
  // и сравнивал бы «не было» с «пропала» — одинаково false — без вызова.
  watch(
    () => deps.task.value.relations.some(relation => relation.id === editingId.value),
    (present) => {
      if (!present && editingId.value !== null)
        close()
    },
    { flush: 'sync' },
  )

  function start(relation: TaskRelation): void {
    if (pending.value)
      return

    editingId.value = relation.id
    original.value = relation.explanation
    draft.value = relation.explanation ?? ''
    error.value = null
  }

  async function commit(): Promise<boolean> {
    if (editingId.value === null || pending.value)
      return false

    const value = draft.value.trim()
    if (value === (original.value ?? '')) {
      close()
      return true
    }

    pending.value = true
    error.value = null
    try {
      await deps.gateway.updateRelation(editingId.value, { explanation: value })
      close()
      return true
    }
    catch (cause) {
      if (cause instanceof ValidationError && cause.fields.explanation !== undefined) {
        error.value = resolveText(cause.fields.explanation, locale)
      }
      else {
        showToast(relationErrorText(cause, locale))
      }
      return false
    }
    finally {
      pending.value = false
    }
  }

  function cancel(): void {
    if (pending.value)
      return
    close()
  }

  return { editingId, draft, error, pending, start, commit, cancel }
}
