import type { DomainDeps } from './deps'
import type { Step, StepAdvanceRequest, Task, TaskStepCreateRequest, TaskStepUpdateRequest } from '@/model'
import { ConflictError, NotFoundError, validateStepAdvance, validateStepCreate, validateStepUpdate } from '@/model'
import { cloneTask, withDerived } from './internal'

/**
 * Цепочка шагов — перенос `AddFirstStep`/`Advance`/`UndoAdvance`/`UpdateStep`
 * из `KeepContext/core` `internal/model/task_steps.go` и правил заявки из
 * `internal/service/tasks/steps.go`. Каноническая форма: выполненные шаги
 * идут подряд с начала, за ними не более одного незавершённого — append и
 * срезание хвоста держат её сами собой.
 *
 * Правила заявки проверяются до поиска шага и конфликтов (порядок сервиса
 * в Go): отклонённое название ничего не меняет — ни документ, ни updated_at.
 */

/** Результат операции над шагом: новый документ и сам шаг. */
export interface StepResult {
  task: Task
  step: Step
}

/** Результат завершения шага: новый документ и последняя пара канонической цепочки. */
export interface AdvanceResult {
  task: Task
  /** Шаг, завершённый этим ходом. */
  done: Step
  /** Шаг, названный этим ходом, — новый текущий. */
  next: Step
}

/** Открывает цепочку: названный шаг становится текущим. */
export function addFirstStep(task: Task, input: TaskStepCreateRequest, deps: DomainDeps): StepResult {
  const title = input.title.trim()

  const problem = validateStepCreate({ title })
  if (problem !== null) {
    throw problem
  }

  const next = cloneTask(task)

  const last = next.steps.length > 0 ? next.steps[next.steps.length - 1] : undefined
  if (last !== undefined && !last.done) {
    throw new ConflictError('open_step_exists')
  }

  const now = deps.now()

  const step: Step = {
    id: deps.nextId(),
    task_id: task.id,
    title,
    description: '',
    done: false,
    started_at: now,
    completed_at: null,
  }

  next.steps.push(step)
  next.updated_at = now

  return { task: withDerived(next), step }
}

/** Завершает названный шаг и открывает следующий одним ходом. */
export function advanceStep(task: Task, stepId: string, input: StepAdvanceRequest, deps: DomainDeps): AdvanceResult {
  const nextTitle = input.next_title.trim()

  const problem = validateStepAdvance({ next_title: nextTitle })
  if (problem !== null) {
    throw problem
  }

  const next = cloneTask(task)

  const index = next.steps.findIndex(step => step.id === stepId)
  if (index === -1) {
    throw new NotFoundError('Шаг не найден')
  }

  if (index !== next.steps.length - 1 || next.steps[index].done) {
    throw new ConflictError('step_already_completed')
  }

  const now = deps.now()

  const done = next.steps[index]
  done.completed_at = now
  done.done = true

  const created: Step = {
    id: deps.nextId(),
    task_id: task.id,
    title: nextTitle,
    description: '',
    done: false,
    started_at: now,
    completed_at: null,
  }
  next.steps.push(created)

  next.updated_at = now

  return { task: withDerived(next), done, next: created }
}

/** Отменяет один ход завершения: шаг снова незавершённый, следующий срезан. */
export function undoAdvanceStep(task: Task, stepId: string, deps: DomainDeps): StepResult {
  const next = cloneTask(task)

  const index = next.steps.findIndex(step => step.id === stepId)
  if (index === -1) {
    throw new NotFoundError('Шаг не найден')
  }

  if (!next.steps[index].done) {
    throw new ConflictError('step_not_completed')
  }

  // Отменяемый ход добавлял ровно одного незавершённого последователя;
  // завершённый последователь означает, что журнал ушёл дальше этого хода.
  const follower = next.steps[index + 1]
  if (follower !== undefined && follower.done) {
    throw new ConflictError('next_step_completed')
  }

  if (index !== next.steps.length - 2) {
    throw new ConflictError('step_not_completed')
  }

  const now = deps.now()

  const restored = next.steps[index]
  restored.completed_at = null
  restored.done = false

  next.steps.pop()
  next.updated_at = now

  return { task: withDerived(next), step: restored }
}

/** Правит шаг: название — только текущему, описание — любому. */
export function updateStep(task: Task, stepId: string, patch: TaskStepUpdateRequest, deps: DomainDeps): StepResult {
  // Название хранится обрезанным, описание — как набрано (как в сервисе Go).
  const sent = patch.title === undefined ? patch : { ...patch, title: patch.title.trim() }

  const problem = validateStepUpdate(sent)
  if (problem !== null) {
    throw problem
  }

  const next = cloneTask(task)

  const step = next.steps.find(candidate => candidate.id === stepId)
  if (step === undefined) {
    throw new NotFoundError('Шаг не найден')
  }

  let changed = false

  if (sent.title !== undefined) {
    if (step.done) {
      throw new ConflictError('step_already_completed')
    }

    if (sent.title !== step.title) {
      step.title = sent.title
      changed = true
    }
  }

  if (sent.description !== undefined && sent.description !== step.description) {
    step.description = sent.description
    changed = true
  }

  if (changed) {
    next.updated_at = deps.now()
  }

  return { task: withDerived(next), step }
}
