import type { ComputedRef, Ref } from 'vue'
import type { Locale, RelationType, Task, TaskRelationCreateRequest } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { computed, ref } from 'vue'
import { ConflictError, NotFoundError, resolveText, ValidationError } from '@/model'
import { BrokenTaskError } from '@/shared/data'

/**
 * Форма «Связать с задачей» (дизайн §2.4.3) — состояние и действия без DOM,
 * поэтому тестируются в `bun test`. Заявка `TaskRelationCreateRequest`
 * собирается из состояния; ответ об ошибке — строка для показа под формой.
 * Новый документ приходит подпиской шлюза — форму перезагружать не нужно.
 */

/** Минимальный навигатор вкладки «Связи»: переход к соседней задаче (контракт #11). */
export interface RelationNavigator {
  openTask: (id: string, options?: { leaf?: boolean }) => void
}

/** Навигатор без плагина: клики по соседям никуда не ведут, компонент монтируется. */
export const noOpNavigator: RelationNavigator = {
  openTask: () => {},
}

/** Текст ошибки связи для показа: двуязычные тексты модели, иначе запасной. */
export function relationErrorText(cause: unknown, locale: Locale = 'ru'): string {
  if (cause instanceof ValidationError) {
    const field = cause.fields.target_id ?? cause.fields.type ?? Object.values(cause.fields)[0]
    return field === undefined ? 'Проверьте форму связи' : resolveText(field, locale)
  }
  if (cause instanceof ConflictError) {
    return resolveText(cause.text, locale)
  }
  if (cause instanceof NotFoundError) {
    return cause.message
  }
  if (cause instanceof BrokenTaskError) {
    return 'Структура задачи нарушена — правьте файл как markdown'
  }
  return 'Не удалось выполнить операцию'
}

/** Состояние и действия формы связи. */
export interface RelationForm {
  /** Выбранная цель: id задачи из списка целей. */
  targetId: Ref<string>
  /** Тип связи: «Эпик», «Зависимость», «Связана с». */
  type: Ref<RelationType>
  /** Роль-направление у эпика и зависимости: источник — текущая задача. */
  currentIsSource: Ref<boolean>
  /** Идёт операция — кнопка и повторный запуск заблокированы. */
  pending: Ref<boolean>
  /** Текст ошибки под формой; null — ошибки нет. */
  error: Ref<string | null>
  /** Можно ли отправить: цель выбрана и операция не идёт. */
  canAdd: ComputedRef<boolean>
  /** Отправка: создаёт связь; true — успех, цель сброшена. */
  submit: () => Promise<boolean>
  /** Сброс к исходному состоянию формы. */
  reset: () => void
}

/** Заявка формы: тело без пустых полей — как в прежнем API. */
export function relationRequestBody(form: Pick<RelationForm, 'targetId' | 'type' | 'currentIsSource'>): TaskRelationCreateRequest {
  return {
    target_id: form.targetId.value,
    type: form.type.value,
    current_is_source: form.currentIsSource.value,
  }
}

/** Зависимости формы: документ задачи и шлюз. Язык текстов ошибок — настройка 5.2, пока русский. */
export function createRelationForm(deps: {
  task: Ref<Task>
  gateway: Pick<TaskGateway, 'createRelation'>
  locale?: Locale
}): RelationForm {
  const { task, gateway } = deps
  const locale = deps.locale ?? 'ru'

  const targetId = ref('')
  const type = ref<RelationType>('epic')
  const currentIsSource = ref(false)
  const pending = ref(false)
  const error = ref<string | null>(null)

  const canAdd = computed(() => targetId.value !== '' && !pending.value)

  async function submit(): Promise<boolean> {
    if (!canAdd.value)
      return false

    pending.value = true
    error.value = null

    try {
      await gateway.createRelation(task.value.id, relationRequestBody({ targetId, type, currentIsSource }))
      // Связь приходит подпиской шлюза — остаётся сбросить выбор цели.
      targetId.value = ''
      return true
    }
    catch (cause) {
      error.value = relationErrorText(cause, locale)
      return false
    }
    finally {
      pending.value = false
    }
  }

  function reset(): void {
    targetId.value = ''
    type.value = 'epic'
    currentIsSource.value = false
    error.value = null
  }

  return { targetId, type, currentIsSource, pending, error, canAdd, submit, reset }
}
