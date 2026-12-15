import type { DomainDeps } from './deps'
import type { PlanItem, Task, TaskPlanItemCreateRequest, TaskPlanItemUpdateRequest } from '@/model'
import { NotFoundError, validatePlanItemCreate, validatePlanItemUpdate } from '@/model'
import { cloneTask, withDerived } from './internal'

/**
 * План — перенос `AddPlanItem`/`UpdatePlanItem`/`DeletePlanItem` из
 * `KeepContext/core` `internal/model/task_plan.go` и правил заявки из
 * `internal/service/tasks/plan.go`. Текст хранится обрезанным; позиция
 * считается от порядка списка и не хранится — после удаления позиции
 * пересчитываются и остаются сплошными.
 */

/** Результат операции над пунктом плана: новый документ, пункт и его позиция. */
export interface PlanItemResult {
  task: Task
  item: PlanItem
  /** Позиция пункта в плане, с единицы — вычисляется из порядка списка. */
  position: number
}

/** Добавляет пункт плана в конец списка. */
export function createPlanItem(task: Task, input: TaskPlanItemCreateRequest, deps: DomainDeps): PlanItemResult {
  const text = input.text.trim()

  const problem = validatePlanItemCreate({ text })
  if (problem !== null) {
    throw problem
  }

  const next = cloneTask(task)

  const item: PlanItem = {
    id: deps.nextId(),
    text,
    position: next.plan.length + 1,
  }

  next.plan.push(item)
  next.updated_at = deps.now()

  return { task: withDerived(next), item, position: item.position }
}

/** Меняет текст пункта: позиция — порядок списка и не меняется. */
export function updatePlanItem(task: Task, itemId: string, input: TaskPlanItemUpdateRequest, deps: DomainDeps): PlanItemResult {
  const text = input.text.trim()

  const problem = validatePlanItemUpdate({ text })
  if (problem !== null) {
    throw problem
  }

  const next = cloneTask(task)

  const item = next.plan.find(candidate => candidate.id === itemId)
  if (item === undefined) {
    throw new NotFoundError('Пункт плана не найден')
  }

  if (text !== item.text) {
    item.text = text
    next.updated_at = deps.now()
  }

  return { task: withDerived(next), item, position: item.position }
}

/** Вырезает пункт из плана: позиции остальных пересчитываются по порядку списка. */
export function deletePlanItem(task: Task, itemId: string, deps: DomainDeps): Task {
  const next = cloneTask(task)

  const index = next.plan.findIndex(item => item.id === itemId)
  if (index === -1) {
    throw new NotFoundError('Пункт плана не найден')
  }

  next.plan.splice(index, 1)
  next.updated_at = deps.now()

  return withDerived(next)
}
