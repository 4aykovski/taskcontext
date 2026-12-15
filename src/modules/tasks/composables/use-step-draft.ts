import type { Ref } from 'vue'
import type { BilingualText, Locale, Task } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { nextTick, readonly, ref, shallowRef } from 'vue'
import { resolveText } from '@/model'
import { withAdvancedSteps, withUndoAdvance } from '@/modules/tasks/composables/step-changes'
import { flushTaskSaves } from '@/modules/tasks/composables/use-description-autosave'
import { hideToast, showToast } from '@/shared/ui/toast'
import { errorText, hasConflictCode, OPERATION_FAILED_MESSAGE } from './task-errors'

/**
 * Машина черновика завершения шага (тикет #24). Клик по кружку текущего
 * шага переводит вид в «шаг показан выполненным + пустая строка с
 * кареткой», но документ ничего не меняет: шаг завершается, только когда
 * назван следующий. Черновик привязан к `taskId` и `stepId` на момент
 * клика — они захвачены замыканием, поэтому поздний ответ и отмена правят
 * ту задачу, для которой черновик начат, а не открытую (образец —
 * `task-transitions.ts`).
 */

/** Цель черновика: задача и шаг, застывшие на момент клика по кружку. */
export interface StepDraftTarget {
  taskId: string
  stepId: string
}

/** Состояние черновика своей страницы: снимки для хоткея и строки ввода. */
export interface StepDraftState {
  /** Цель черновика или null — черновика нет. */
  readonly pending: Readonly<Ref<StepDraftTarget | null>>
  /** Завершение отправляется. */
  readonly committing: Readonly<Ref<boolean>>
}

/** Состояние страницы, с которым работает поток черновика. */
export interface StepDraftHost {
  /** Шлюз операций: завершение шага и его отмена уходят через него. */
  gateway: TaskGateway
  /** Язык текстов ошибок — язык Obsidian на момент открытия страницы. */
  locale: Locale
  /** Открытая задача страницы: документ для применения ответа. */
  task: () => Task | null
  /** Id задачи в адресе страницы. */
  routeId: () => string
  /** Применение обновлённого документа открытой задаче. */
  apply: (task: Task) => void
  /** Перечитать документ задачи: конфликт — документ меняли в другом месте. */
  reload: () => Promise<void>
  /** Фокус в поле пустой строки черновика (после клика по кружку). */
  focusDraftInput: () => void
  /** Фокус на названии текущего шага (после `advance`, `Esc` и «Отменить»). */
  focusCurrentTitle: () => void
  /** Мигание подсказки (`Enter` в пустом поле). */
  alertHint: () => void
}

export interface StepDraftFlow {
  /** Состояние своей страницы: у экземпляра — две вкладки не мешают друг другу. */
  readonly state: StepDraftState
  /** Клик по кружку текущего шага: черновик без запроса, фокус в поле. */
  start: (stepId: string) => Promise<void>
  /**
   * `Enter` или уход из поля с текстом: `advance`. Пустое название —
   * ничего: вызов с пустым текстом игнорируется.
   */
  commit: (title: string) => Promise<void>
  /** Уход из пустого поля кликом или `Tab`: отмена с тостом-объяснением. */
  discard: () => void
  /** `Esc`: отмена без тоста, фокус на названии возвращённого шага. */
  escape: () => void
  /** `Enter` в пустом поле: подсказка мигает, ничего не отправляется. */
  alertHint: () => void
  /** Уход с маршрута: отмена без тоста. */
  reset: () => void
  /**
   * Документ обновился не из машины (правка руками, операция другой
   * вкладки): шаг черновика больше не текущий — черновик снимается молча,
   * иначе остаётся. Тикет #13: внешняя правка при открытом черновике.
   */
  dropIfNotCurrent: (task: Task | null) => void
}

/** Тексты тостов черновика — двуязычные, строку выбирает `resolveText` (ADR 0008). */
export const TEXTS = {
  /** Тост-объяснение отмены без названия (дизайн §3.3, тикет #24). */
  unnamed: { ru: 'Шаг не завершён — следующий шаг не назван', en: 'Step not completed — the next step is not named' },
  /** Тост успеха (действие «Отменить» в нём — тикет #25). */
  committed: { ru: 'Шаг завершён', en: 'Step completed' },
  /** Подпись действия тоста успеха (тикет #25). */
  undo: { ru: 'Отменить', en: 'Undo' },
} satisfies Record<string, BilingualText>

/**
 * Исполняет «Отменить» из тоста успеха: смывает правки описания задачи,
 * отправляет undo-advance с захваченными на момент черновика taskId и
 * stepId и применяет ответ, только пока открытая страница показывает ту же
 * задачу — фокус на названии возвращённого шага. Кружок и название
 * принимают текущий вид сразу: черновика и отметки «сейчас» в документе
 * уже нет. Конфликт перечитывает документ молча — undo возможен только у
 * той задачи, чей ход ещё последний; сеть — тост
 * с причиной. После тоста пути назад с экрана нет: единственная точка
 * отмены — действие тоста, и тост исполняет его один раз.
 */
async function undoAdvance(host: StepDraftHost, taskId: string, stepId: string): Promise<void> {
  try {
    // Правка описания той же задачи уходит прежде отката хода (решения
    // §2 п.3).
    await flushTaskSaves(taskId)

    const result = await host.gateway.undoAdvanceStep(taskId, stepId)

    if (host.routeId() !== taskId)
      return

    const task = host.task()

    if (task)
      host.apply(withUndoAdvance(task, result.done))

    // Фокус на названии возвращённого шага (решения §2 п.18): карточка
    // должна успеть вернуться на экран.
    await nextTick()
    host.focusCurrentTitle()
  }
  catch (cause) {
    if (hasConflictCode(cause, 'next_step_completed') || hasConflictCode(cause, 'step_not_completed')) {
      // Ход уже не последний (другая вкладка продвинулась дальше): тоста
      // нет, документ перечитывается молча.
      if (host.routeId() === taskId)
        await host.reload()

      return
    }

    showToast(errorText(cause, OPERATION_FAILED_MESSAGE, host.locale))
  }
}

/**
 * Поток черновика завершения. `taskId` и `stepId` захвачены на момент
 * события, поэтому поздний ответ применяется, только пока в адресе та же
 * задача, а отмена и `Esc` работают с шагом из черновика.
 */
export function createStepDraft(host: StepDraftHost): StepDraftFlow {
  // Состояние у экземпляра страницы: черновик одной вкладки не занимает
  // машину другой, а `reset` и `dropIfNotCurrent` правят только свой
  // черновик (уход со страницы снимает его явным `reset`).
  const pending = shallowRef<StepDraftTarget | null>(null)

  const committing = ref(false)

  async function start(stepId: string): Promise<void> {
    const task = host.task()

    if (!task || pending.value || committing.value)
      return

    // Завершённая и архивная задача шагов не завершает (решения §2 п.1):
    // кружок не кнопка, и прямой вызов машина тоже отклоняет.
    if (task.status !== 'active')
      return

    // Кружок завершает только текущий шаг: он единственный открытый.
    if (task.current_step?.id !== stepId)
      return

    // Предыдущий тост гаснет: объяснение прошлой отмены не должно
    // переживать начало нового черновика (дизайн §2.4.2).
    hideToast()

    pending.value = { taskId: task.id, stepId }

    // Карточка пустой строки рисуется после смены состояния — ждём кадр.
    await nextTick()
    host.focusDraftInput()
  }

  async function commit(title: string): Promise<void> {
    const target = pending.value

    if (!target || committing.value)
      return

    const named = title.trim()

    if (named === '')
      return

    committing.value = true

    try {
      // Правка описания этой задачи уходит прежде завершения шага
      // (решения оркестратора §2 п.3): ход не должен разминуться с ещё не
      // отправленным PATCH того же документа.
      await flushTaskSaves(target.taskId)

      const result = await host.gateway.advanceStep(target.taskId, target.stepId, named)

      // Поздний ответ по задаче A не заменяет документ открытой задачи B.
      if (host.routeId() === target.taskId) {
        const task = host.task()

        if (task)
          host.apply(withAdvancedSteps(task, result.done, result.next))
      }

      pending.value = null

      // «Отменить» живёт 5 секунд (длительность тоста по умолчанию) и зовёт
      // undo с захваченными taskId/stepId — даже с другой страницы (тикет
      // #25, решения §2 п.16). Тост исполняет действие один раз.
      showToast(resolveText(TEXTS.committed, host.locale), {
        label: resolveText(TEXTS.undo, host.locale),
        action: () => void undoAdvance(host, target.taskId, target.stepId),
      })

      // Фокус на названии нового текущего шага (дизайн §2.4.2): карточка
      // должна успеть отрисоваться.
      if (host.routeId() === target.taskId) {
        await nextTick()
        host.focusCurrentTitle()
      }
    }
    catch (cause) {
      if (hasConflictCode(cause, 'step_already_completed')) {
        // Шаг завершён в другом месте (другая вкладка): черновик
        // сбрасывается, документ задачи перечитывается, причина — текстом
        // тостом без действия (решения оркестратора §2 п.7).
        pending.value = null

        showToast(errorText(cause, OPERATION_FAILED_MESSAGE, host.locale))

        if (host.routeId() === target.taskId)
          await host.reload()
      }
      else {
        // Сеть недоступна: введённый текст не теряется, черновик остаётся
        // на экране (решения оркестратора §2 п.8).
        showToast(errorText(cause, OPERATION_FAILED_MESSAGE, host.locale))
      }
    }
    finally {
      committing.value = false
    }
  }

  function discard(): void {
    if (!pending.value || committing.value)
      return

    pending.value = null

    showToast(resolveText(TEXTS.unnamed, host.locale))
  }

  function escape(): void {
    const target = pending.value

    if (!target || committing.value)
      return

    pending.value = null

    // Без тоста (дизайн §3.5): шаг снова текущий, фокус на его названии,
    // как только карточка вернётся на экран.
    void nextTick().then(() => host.focusCurrentTitle())
  }

  function alertHint(): void {
    host.alertHint()
  }

  function reset(): void {
    pending.value = null
  }

  function dropIfNotCurrent(task: Task | null): void {
    const target = pending.value

    if (target === null || committing.value)
      return

    // Черновик живёт, только пока его шаг — текущий открытый шаг задачи,
    // которую он начал завершать; иначе снимается молча, без тоста.
    const stillCurrent = task !== null
      && task.id === target.taskId
      && task.status === 'active'
      && task.current_step?.id === target.stepId

    if (!stillCurrent)
      pending.value = null
  }

  return {
    state: { pending: readonly(pending), committing: readonly(committing) },
    start,
    commit,
    discard,
    escape,
    alertHint,
    reset,
    dropIfNotCurrent,
  }
}
