import type { Locale, Task } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { nextTick } from 'vue'
import { showToast } from '@/shared/ui/toast'
import { errorText } from './task-errors'

/**
 * Переходы статуса страницы «Задача» (дизайн §3.3): метод шлюза, тост и
 * обратный переход. Одна таблица — единственный источник имён переходов и
 * пар «переход ↔ отмена».
 */
const TRANSITIONS = {
  complete: { perform: 'completeTask', toast: 'Задача завершена', undo: 'reopen' },
  reopen: { perform: 'reopenTask', toast: 'Задача возвращена в работу', undo: 'complete' },
  archive: { perform: 'archiveTask', toast: 'Задача в архиве', undo: 'unarchive' },
  unarchive: { perform: 'unarchiveTask', toast: 'Задача возвращена из архива', undo: 'archive' },
} as const

export type TransitionKind = keyof typeof TRANSITIONS

/** События строки действий блока фокуса (дизайн §2.4.1). */
export interface TaskActionEvents {
  /** «Изменить детали»: блок превращается в форму деталей. */
  edit: []
  /** «Завершить»: активная задача становится завершённой. */
  complete: []
  /** «Вернуть в работу»: завершённая задача становится активной. */
  reopen: []
  /** «Архивировать»: задача убирается в архив из любого статуса. */
  archive: []
  /** «Разархивировать»: архивная задача возвращается в прежний статус. */
  unarchive: []
}

/** Главное действие смены статуса по статусу задачи (дизайн §2.4.1). */
export function mainTransitionEvent(status: Task['status']): 'complete' | 'reopen' | 'unarchive' {
  if (status === 'completed')
    return 'reopen'
  if (status === 'archived')
    return 'unarchive'
  return 'complete'
}

/** Состояние страницы, с которым работает поток переходов. */
export interface TaskTransitionsHost {
  /** Шлюз операций: переходы статуса уходят через него. */
  gateway: TaskGateway
  /** Язык текстов ошибок — язык Obsidian на момент открытия страницы. */
  locale: Locale
  /** Открытая задача страницы: источник id перехода по умолчанию. */
  task: () => Task | null
  /** Id задачи в адресе страницы. */
  routeId: () => string
  /** Блокировка действий страницы на время перехода (`aria-busy`). */
  busy: (busy: boolean) => void
  /** Применение вернувшегося документа открытой задаче. */
  apply: (task: Task) => void
  /** Правка деталей открыта: фокус после перехода не трогаем. */
  editing: () => boolean
  /** Фокус на главное действие смены статуса (дизайн §5). */
  focusMain: () => void
  /** Перезагрузка документа открытой задачи после неудачи. */
  reload: () => Promise<void>
}

export interface TaskTransitionsFlow {
  /**
   * Выполняет переход `kind` для задачи `id` (по умолчанию — открытой).
   * Возвращает `true`, если переход удался; повторный запуск, пока
   * предыдущий в полёте, игнорируется.
   */
  run: (kind: TransitionKind, id?: string) => Promise<boolean>
}

/**
 * Поток переходов статуса. Переход и его «Отменить» привязаны к задаче на
 * момент вызова: id захвачен в замыкании, поэтому клик по тосту после
 * ухода на другую задачу меняет задачу из тоста, а не открытую; поздний
 * ответ применяется, только пока в адресе та же задача.
 */
export function createTaskTransitions(host: TaskTransitionsHost): TaskTransitionsFlow {
  let inFlight = false

  async function run(kind: TransitionKind, id?: string): Promise<boolean> {
    const transition = TRANSITIONS[kind]
    const targetId = id ?? host.task()?.id

    if (!targetId || inFlight)
      return false

    inFlight = true
    host.busy(true)
    let succeeded = false
    try {
      const updated = await host.gateway[transition.perform](targetId)
      succeeded = true

      // Поздний ответ по задаче A не заменяет документ задачи B: документ
      // применяется, только пока в адресе та же задача.
      if (host.routeId() === targetId)
        host.apply(updated)

      // «Отменить» возвращает статус той задачи, для которой показан тост.
      showToast(transition.toast, {
        label: 'Отменить',
        action: () => void run(transition.undo, targetId),
      })
    }
    catch (cause) {
      // Неудавшийся переход (сеть, 500, 409 — статус сменился в другом
      // месте): показать ошибку; документ перезагружается, пока задача
      // ещё открыта.
      showToast(errorText(cause, 'Не удалось изменить статус', host.locale))
      if (host.routeId() === targetId)
        await host.reload()
    }
    finally {
      inFlight = false
      host.busy(false)
    }

    // Фокус на главное действие после снятия блокировки (дизайн §5):
    // заблокированная кнопка фокус не принимает.
    if (succeeded && host.routeId() === targetId && !host.editing()) {
      await nextTick()
      host.focusMain()
    }

    return succeeded
  }

  return { run }
}
