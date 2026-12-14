import type { DomainDeps } from './deps'
import type { Task } from '@/model'
import { ConflictError } from '@/model'
import { cloneTask, withDerived } from './internal'

/**
 * Переходы статуса — перенос `Complete`/`Reopen`/`Archive`/`Unarchive`
 * из `KeepContext/core` `internal/model/task_status.go` и таблицы кодов
 * из `internal/service/tasks/status.go`. Архив не завершает задачу:
 * момент завершения хранится как был, и разархивирование возвращает
 * прежний статус по нему.
 */

/** Завершает активную задачу: закрепляет момент завершения. */
export function completeTask(task: Task, deps: DomainDeps): Task {
  if (task.status !== 'active') {
    throw new ConflictError('task_not_active')
  }

  const now = deps.now()

  return withDerived({
    ...cloneTask(task),
    status: 'completed',
    completed_at: now,
    updated_at: now,
  })
}

/** Возвращает завершённую задачу в работу: момент завершения снимается. */
export function reopenTask(task: Task, deps: DomainDeps): Task {
  if (task.status !== 'completed') {
    throw new ConflictError('task_not_completed')
  }

  const now = deps.now()

  return withDerived({
    ...cloneTask(task),
    status: 'active',
    completed_at: null,
    updated_at: now,
  })
}

/** Прячет активную или завершённую задачу в архив: завершение не трогает. */
export function archiveTask(task: Task, deps: DomainDeps): Task {
  if (task.status === 'archived') {
    throw new ConflictError('task_already_archived')
  }

  const now = deps.now()

  return withDerived({
    ...cloneTask(task),
    status: 'archived',
    archived_at: now,
    updated_at: now,
  })
}

/** Возвращает архивную задачу в прежний статус: завершённую, если момент завершения при ней, иначе активную. */
export function unarchiveTask(task: Task, deps: DomainDeps): Task {
  if (task.status !== 'archived') {
    throw new ConflictError('task_not_archived')
  }

  const now = deps.now()

  return withDerived({
    ...cloneTask(task),
    status: task.completed_at !== null ? 'completed' : 'active',
    archived_at: null,
    updated_at: now,
  })
}
