import type { DomainDeps } from './deps'
import type { Task, TaskCreateRequest, TaskUpdateRequest } from '@/model'
import { validateTaskCreate, validateTaskUpdate } from '@/model'
import { cloneTask, withDerived } from './internal'

/**
 * Создание и правка деталей задачи — перенос `NewTask` и `ApplyUpdate`
 * из `KeepContext/core` `internal/model/task.go`, `task_update.go` плюс
 * правила заявки из `internal/service/tasks/update.go`.
 *
 * Название хранится обрезанным по краям (решение ревью среза 2, тикет #4):
 * правило судит обрезанное значение, документ хранит его же. Остальные
 * поля едут как набраны — обрезки у них в Go не было.
 */

/** Создание задачи: id, статус и времена ставит операция, не клиент. */
export function createTask(input: TaskCreateRequest, deps: DomainDeps): Task {
  const title = input.title.trim()

  const problem = validateTaskCreate({ ...input, title })
  if (problem !== null) {
    throw problem
  }

  const now = deps.now()

  return withDerived({
    id: deps.nextId(),
    title,
    focus: input.focus ?? '',
    category: input.category ? input.category : null,
    tags: input.tags === undefined ? [] : [...input.tags],
    deadline: input.deadline ? input.deadline : null,
    status: 'active',
    created_at: now,
    updated_at: now,
    completed_at: null,
    archived_at: null,
    current_step: null,
    steps_done: 0,
    open_questions: 0,
    steps: [],
    plan: [],
    notes: [],
    links: [],
    questions: [],
    relations: [],
  })
}

/** Правка деталей: меняются только присутствующие поля; очищающие значения (`''`, `null`, `[]`) законны, пустое название — нет. */
export function updateTask(task: Task, patch: TaskUpdateRequest, deps: DomainDeps): Task {
  const sent = patch.title === undefined ? patch : { ...patch, title: patch.title.trim() }

  const problem = validateTaskUpdate(sent)
  if (problem !== null) {
    throw problem
  }

  const next = cloneTask(task)
  let changed = false

  if (sent.title !== undefined && sent.title !== next.title) {
    next.title = sent.title
    changed = true
  }

  if (sent.focus !== undefined && sent.focus !== next.focus) {
    next.focus = sent.focus
    changed = true
  }

  if (sent.category !== undefined) {
    // Пустая строка — очистка: у категории нет третьего «пустого» состояния,
    // документ хранит только значение или null (как ApplyUpdate в Go).
    const category = sent.category === '' ? null : sent.category
    if (category !== next.category) {
      next.category = category
      changed = true
    }
  }

  if (sent.tags !== undefined && !sameTags(next.tags, sent.tags)) {
    next.tags = [...sent.tags]
    changed = true
  }

  if (sent.deadline !== undefined) {
    const deadline = sent.deadline === '' ? null : sent.deadline
    if (deadline !== next.deadline) {
      next.deadline = deadline
      changed = true
    }
  }

  if (changed) {
    next.updated_at = deps.now()
  }

  return withDerived(next)
}

/** Теги сравниваются по значениям и порядку, как `equalTags` в Go. */
function sameTags(before: string[], after: string[]): boolean {
  return before.length === after.length && before.every((tag, index) => tag === after[index])
}

/**
 * Сдвигает `updated_at` задачи — вторая запись операции над связью
 * (ADR 0010: «связь сдвигает `updated` у обеих задач»). Других перемен
 * документ не несёт.
 */
export function touchTask(task: Task, deps: DomainDeps): Task {
  const next = cloneTask(task)
  next.updated_at = deps.now()
  return next
}
