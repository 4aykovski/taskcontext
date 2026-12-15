import type { Locale, TaskStatus } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { resolveText } from '@/model'
import { errorText } from '@/modules/tasks/composables/task-errors'
import { BrokenTaskError } from '@/shared/data'
import { showToast } from '@/shared/ui/toast'

/**
 * Переходы статуса карточки сводки (меню «⋯», дизайн §3.3): метод шлюза,
 * тост с «Отменить». Одна таблица — единственный источник имён переходов и
 * пар «переход ↔ отмена»; меню карточки строит пункты по статусу из неё же.
 */
const TRANSITIONS = {
  complete: { perform: 'completeTask', toast: 'Задача завершена', undo: 'reopen' },
  reopen: { perform: 'reopenTask', toast: 'Задача возвращена в работу', undo: 'complete' },
  archive: { perform: 'archiveTask', toast: 'Задача в архиве', undo: 'unarchive' },
  unarchive: { perform: 'unarchiveTask', toast: 'Задача возвращена из архива', undo: 'archive' },
} as const

export type TransitionKind = keyof typeof TRANSITIONS

/** Пункты меню «⋯» по статусу карточки (тикет #14): подписи и виды переходов. */
export function cardMenuItems(status: TaskStatus): Array<{ kind: TransitionKind, label: string }> {
  if (status === 'active') {
    return [
      { kind: 'complete', label: 'Завершить' },
      { kind: 'archive', label: 'Архивировать' },
    ]
  }

  if (status === 'completed') {
    return [
      { kind: 'reopen', label: 'Вернуть в работу' },
      { kind: 'archive', label: 'Архивировать' },
    ]
  }

  return [{ kind: 'unarchive', label: 'Разархивировать' }]
}

/** Что меню карточки зовёт: шлюз, язык текстов ошибок и блокировка карточки. */
export interface CardTransitionsHost {
  gateway: Pick<TaskGateway, 'completeTask' | 'reopenTask' | 'archiveTask' | 'unarchiveTask'>
  /** Язык текстов ошибок — язык Obsidian на момент показа сводки. */
  locale: () => Locale
  /** Карточка в полёте перехода: `aria-busy` по id на время вызова. */
  busy: (id: string, busy: boolean) => void
}

export interface CardTransitionsFlow {
  /** Выполняет переход `kind` для задачи `id`; `false` — переход не удался. */
  run: (kind: TransitionKind, id: string) => Promise<boolean>
}

/**
 * Поток переходов статуса карточки сводки. «Отменить» в тосте выполняет
 * обратный переход той же задачи; на время вызова карточка `aria-busy`,
 * повторный запуск игнорируется. Ошибки типизированы и показываются
 * тостом: конфликт («статус уже сменился»), нарушенный файл, не найдена.
 */
export function createCardTransitions(host: CardTransitionsHost): CardTransitionsFlow {
  let inFlight = false

  async function run(kind: TransitionKind, id: string): Promise<boolean> {
    const transition = TRANSITIONS[kind]

    if (inFlight)
      return false

    inFlight = true
    host.busy(id, true)
    try {
      await host.gateway[transition.perform](id)
      showToast(transition.toast, {
        label: 'Отменить',
        action: () => void run(transition.undo, id),
      })
      return true
    }
    catch (cause) {
      // Неудавшийся переход: чужая или несуществующая задача, нарушенный
      // файл (перечень проблем — первой строкой), конфликт (статус сменился
      // в другом месте).
      showToast(cause instanceof BrokenTaskError && cause.problems.length > 0
        ? resolveText(cause.problems[0]!.text, host.locale())
        : errorText(cause, 'Не удалось изменить статус', host.locale()))
      return false
    }
    finally {
      inFlight = false
      host.busy(id, false)
    }
  }

  return { run }
}
