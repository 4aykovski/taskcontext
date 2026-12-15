import type { Fixture } from './test-helpers'
import { describe, expect, it } from 'bun:test'
import { ConflictError } from '@/model'
import { archiveTask, completeTask, reopenTask, unarchiveTask } from './status'
import { createTask } from './task'
import { fixture, T0, T1, T2, T3 } from './test-helpers'

/** Свежая задача фикстуры — в работе. */
function activeTask(): { task: ReturnType<typeof createTask>, fx: Fixture } {
  const fx = fixture()
  return { task: createTask({ title: 'Разобрать входящие' }, fx.deps), fx }
}

/** Завершённая задача фикстуры: завершена в T1. */
function completedTask(): { task: ReturnType<typeof createTask>, fx: Fixture } {
  const fx = fixture()
  const task = createTask({ title: 'Уже сделана' }, fx.deps)
  fx.clock.set(T1)
  return { task: completeTask(task, fx.deps), fx }
}

/** Архивная задача фикстуры: архивирована в T1. */
function archivedTask(): { task: ReturnType<typeof createTask>, fx: Fixture } {
  const fx = fixture()
  const task = createTask({ title: 'В архиве' }, fx.deps)
  fx.clock.set(T1)
  return { task: archiveTask(task, fx.deps), fx }
}

describe('completeTask — завершение', () => {
  it('переводит задачу в работе в завершённые: закрепляет момент завершения и двигает updated_at', () => {
    const { task, fx } = activeTask()
    fx.clock.set(T1)

    const done = completeTask(task, fx.deps)

    expect(done.status).toBe('completed')
    expect(done.completed_at).toBe(T1)
    expect(done.updated_at).toBe(T1)
    expect(done.created_at).toBe(T0)
    expect(done.title).toBe('Разобрать входящие')
    expect(done.archived_at).toBeNull()
  })

  it('завершённую задачу завершить нельзя — task_not_active, документ не тронут', () => {
    const { task, fx } = completedTask()

    try {
      completeTask(task, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect(error).toBeInstanceOf(ConflictError)
      expect((error as ConflictError).code).toBe('task_not_active')
    }
    expect(task.status).toBe('completed')
    expect(task.completed_at).toBe(T1)
    expect(task.updated_at).toBe(T1)
  })

  it('архивную задачу завершить нельзя — task_not_active, документ не тронут', () => {
    const { task, fx } = archivedTask()

    try {
      completeTask(task, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ConflictError).code).toBe('task_not_active')
    }
    expect(task.status).toBe('archived')
    expect(task.completed_at).toBeNull()
    expect(task.updated_at).toBe(T1)
  })
})

describe('reopenTask — возврат в работу', () => {
  it('возвращает завершённую задачу: статус — в работе, момент завершения снят, updated_at двигается', () => {
    const { task, fx } = completedTask()
    fx.clock.set(T2)

    const reopened = reopenTask(task, fx.deps)

    expect(reopened.status).toBe('active')
    expect(reopened.completed_at).toBeNull()
    expect(reopened.updated_at).toBe(T2)
    expect(reopened.created_at).toBe(T0)
  })

  it('задачу в работе вернуть в работу нельзя — task_not_completed', () => {
    const { task, fx } = activeTask()

    try {
      reopenTask(task, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ConflictError).code).toBe('task_not_completed')
    }
    expect(task.status).toBe('active')
    expect(task.completed_at).toBeNull()
  })

  it('архивную задачу вернуть в работу нельзя — task_not_completed', () => {
    const { task, fx } = archivedTask()

    try {
      reopenTask(task, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ConflictError).code).toBe('task_not_completed')
    }
    expect(task.status).toBe('archived')
    expect(task.archived_at).toBe(T1)
  })
})

describe('archiveTask — архивирование', () => {
  it('задачу в работе прячет в архив: закрепляет момент архива, завершение не трогает', () => {
    const { task, fx } = activeTask()
    fx.clock.set(T1)

    const archived = archiveTask(task, fx.deps)

    expect(archived.status).toBe('archived')
    expect(archived.archived_at).toBe(T1)
    expect(archived.completed_at).toBeNull()
    expect(archived.updated_at).toBe(T1)
    expect(archived.created_at).toBe(T0)
  })

  it('завершённую задачу архивирует с сохранением завершения', () => {
    const { task, fx } = completedTask()
    fx.clock.set(T2)

    const archived = archiveTask(task, fx.deps)

    expect(archived.status).toBe('archived')
    expect(archived.archived_at).toBe(T2)
    expect(archived.completed_at).toBe(T1)
    expect(archived.updated_at).toBe(T2)
  })

  it('уже архивную архивировать нельзя — task_already_archived, updated_at на месте', () => {
    const { task, fx } = archivedTask()

    try {
      archiveTask(task, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ConflictError).code).toBe('task_already_archived')
    }
    expect(task.status).toBe('archived')
    expect(task.archived_at).toBe(T1)
    expect(task.updated_at).toBe(T1)
  })
})

describe('unarchiveTask — разархивирование', () => {
  it('архивную завершённую возвращает в завершённые: момент завершения и архив снят', () => {
    const { task, fx } = completedTask()
    fx.clock.set(T2)
    const archived = archiveTask(task, fx.deps)
    fx.clock.set(T3)

    const restored = unarchiveTask(archived, fx.deps)

    expect(restored.status).toBe('completed')
    expect(restored.completed_at).toBe(T1)
    expect(restored.archived_at).toBeNull()
    expect(restored.updated_at).toBe(T3)
  })

  it('архивную задачу в работе возвращает в работу: завершения по-прежнему нет', () => {
    const { task, fx } = activeTask()
    fx.clock.set(T1)
    const archived = archiveTask(task, fx.deps)
    fx.clock.set(T2)

    const restored = unarchiveTask(archived, fx.deps)

    expect(restored.status).toBe('active')
    expect(restored.completed_at).toBeNull()
    expect(restored.archived_at).toBeNull()
    expect(restored.updated_at).toBe(T2)
  })

  it('не архивную разархивировать нельзя — task_not_archived, документ не тронут', () => {
    const fx = fixture()
    const active = createTask({ title: 'Ещё в работе' }, fx.deps)
    const completed = completedTask().task

    try {
      unarchiveTask(completed, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ConflictError).code).toBe('task_not_archived')
    }

    try {
      unarchiveTask(active, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ConflictError).code).toBe('task_not_archived')
    }
    expect(completed.status).toBe('completed')
    expect(completed.archived_at).toBeNull()
    expect(active.archived_at).toBeNull()
    expect(active.updated_at).toBe(T0)
  })

  it('входной документ не мутируется', () => {
    const { task, fx } = activeTask()
    const before = structuredClone(task)
    fx.clock.set(T1)

    const archived = archiveTask(task, fx.deps)

    expect(task).toEqual(before)
    expect(archived.status).toBe('archived')
  })
})
