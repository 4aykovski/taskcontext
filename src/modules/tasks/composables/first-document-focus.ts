import type { ShallowRef } from 'vue'
import type { Task } from '@/model'
import { nextTick, watch } from 'vue'

/**
 * Фокус первого документа страницы задачи: обычный первый приход документа
 * ставит фокус на заголовок (§5.2), а открытие задачи после создания —
 * в строку первого шага (§2.5), и заголовок его не перебивает. Оба
 * приходится на один и тот же приход документа: вид исполняет разовый
 * запрос навигатора (`focus: 'first-step'`) в тот же момент, когда у
 * документа срабатывает watch. Порядок держит бегунок: запрос ставит его
 * синхронно, до pre-flush watch, а снимает в своём nextTick-колбэке —
 * watch видит поднятый бегунок и заголовок не трогает.
 */

/** Зависимости фокуса первого документа. */
export interface FirstDocumentFocusDeps {
  /** Документ задачи из подписки вида. */
  task: ShallowRef<Task | null>
  /** Открыта правка деталей: фокус не трогаем. */
  editing: () => boolean
  /** Фокус на заголовок — обычный первый приход документа. */
  focusTitle: () => void
  /** Фокус в строку первого шага — открытие задачи после создания. */
  focusFirstStepInput: () => void
}

/**
 * Регистрирует watch первого документа и возвращает разовый запрос фокуса
 * в строку первого шага — его страница отдаёт `setFirstStepFocusRunner`.
 * Вызывается в setup: watch снимается вместе со страницей.
 */
export function createFirstDocumentFocus(deps: FirstDocumentFocusDeps): () => void {
  // Бегунок разового запроса: поднят от вызова запроса до его
  // nextTick-колбэка — ровно окно, в которое попадает watch того же
  // прихода документа.
  let firstStepFocusPending = false

  watch(deps.task, async (updated, previous) => {
    if (updated === null || previous !== null || deps.editing() || firstStepFocusPending)
      return

    await nextTick()
    deps.focusTitle()
  })

  return () => {
    firstStepFocusPending = true
    void nextTick(() => {
      firstStepFocusPending = false
      deps.focusFirstStepInput()
    })
  }
}
