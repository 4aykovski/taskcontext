import type { ComputedRef, Ref } from 'vue'
import type { BilingualText, Locale, RelationType, Task, TaskRelationCreateRequest } from '@/model'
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

/**
 * Минимальный навигатор вкладки «Связи»: переход к соседней задаче
 * (тикет #11). Один интерфейс с `TaskNavigator.openTask` без опций —
 * вкладка связей лист не выбирает, переходы ведёт навигатор плагина.
 */
export interface RelationNavigator {
  openTask: (id: string) => void
  /** Локальный граф с центром на задаче (ADR 0013): «На графе» и переход к эпику. */
  openLocalGraph: (id: string) => void
}

/** Запасные тексты формы: причина не объясняется типом ошибки — показывает запасной. */
const FALLBACK_TEXTS: Record<'fields' | 'broken' | 'failed', BilingualText> = {
  fields: { ru: 'Проверьте форму связи', en: 'Check the relation form' },
  broken: { ru: 'Структура задачи нарушена — правьте файл как markdown', en: 'The task structure is broken — fix the file as markdown' },
  failed: { ru: 'Не удалось выполнить операцию', en: 'The operation failed' },
}

/**
 * Нарушенное правило пояснения из ошибки: текст поля `explanation`, иначе
 * null. Форма создания показывает его под полем, правка на месте — под
 * своим (общая ветка ошибок карты полей).
 */
export function explanationProblem(cause: unknown): BilingualText | null {
  return cause instanceof ValidationError && cause.fields.explanation !== undefined
    ? cause.fields.explanation
    : null
}

/** Текст ошибки связи для показа: двуязычные тексты модели, иначе запасной. */
export function relationErrorText(cause: unknown, locale: Locale = 'ru'): string {
  if (cause instanceof ValidationError) {
    const field = cause.fields.target_id ?? cause.fields.type ?? Object.values(cause.fields)[0]
    return field === undefined ? resolveText(FALLBACK_TEXTS.fields, locale) : resolveText(field, locale)
  }
  if (cause instanceof ConflictError) {
    return resolveText(cause.text, locale)
  }
  if (cause instanceof NotFoundError) {
    return cause.text === undefined ? cause.message : resolveText(cause.text, locale)
  }
  if (cause instanceof BrokenTaskError) {
    return resolveText(FALLBACK_TEXTS.broken, locale)
  }
  return resolveText(FALLBACK_TEXTS.failed, locale)
}

/** Состояние и действия формы связи. */
export interface RelationForm {
  /** Выбранная цель: id задачи из списка целей. */
  targetId: Ref<string>
  /** Тип связи: «Эпик», «Зависимость», «Связана с». */
  type: Ref<RelationType>
  /** Роль-направление у эпика и зависимости: источник — текущая задача. */
  currentIsSource: Ref<boolean>
  /** Пояснение связи «Зачем эта связь» — необязательное, лимит держит домен. */
  explanation: Ref<string>
  /** Текст ошибки пояснения под его полем; null — ошибки нет. */
  explanationError: Ref<string | null>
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
export function relationRequestBody(form: Pick<RelationForm, 'targetId' | 'type' | 'currentIsSource' | 'explanation'>): TaskRelationCreateRequest {
  const body: TaskRelationCreateRequest = {
    target_id: form.targetId.value,
    type: form.type.value,
    current_is_source: form.currentIsSource.value,
  }
  if (form.explanation.value !== '')
    body.explanation = form.explanation.value

  return body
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
  const explanation = ref('')
  const explanationError = ref<string | null>(null)
  const pending = ref(false)
  const error = ref<string | null>(null)

  const canAdd = computed(() => targetId.value !== '' && !pending.value)

  async function submit(): Promise<boolean> {
    if (!canAdd.value)
      return false

    pending.value = true
    error.value = null
    explanationError.value = null

    try {
      await gateway.createRelation(task.value.id, relationRequestBody({ targetId, type, currentIsSource, explanation }))
      // Связь приходит подпиской шлюза — остаётся сбросить выбор цели.
      targetId.value = ''
      explanation.value = ''
      return true
    }
    catch (cause) {
      // Правило пояснения держит домен: его текст — под полем, отдельно от ошибки формы.
      const problem = explanationProblem(cause)
      if (problem !== null) {
        explanationError.value = resolveText(problem, locale)
        return false
      }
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
    explanation.value = ''
    explanationError.value = null
    error.value = null
  }

  return { targetId, type, currentIsSource, explanation, explanationError, pending, error, canAdd, submit, reset }
}
