/**
 * Доменные операции над документом задачи (ADR 0014) — чистый
 * перенос инвариантов из `KeepContext/core` `internal/model` и правил заявки
 * из `internal/service/tasks`. Каждая операция принимает документ, намерение
 * (типы заявок из `@/model`) и зависимости `DomainDeps`, возвращает новый
 * документ, не трогая вход, или бросает типизированную ошибку из `@/model`:
 * `ValidationError` с картой полей, `ConflictError` с кодом конфликта,
 * `NotFoundError` с сообщением «… не найден».
 *
 * Время (строка ISO 8601 UTC) и генератор id (ULID в верхнем регистре)
 * инжектируются — в продукте их даёт шлюз #7, в тестах фиксированные
 * значения. Поле `done` шага и `resolved` вопроса — вычисляемые флаги,
 * операции держат их в согласии с `completed_at`/`resolved_at`; вычисляемые
 * значения документа (`current_step`, `steps_done`, `open_questions`,
 * `position` пунктов плана) пересчитываются после каждой операции.
 */

export type { DomainDeps } from './deps'
export type { LinkResult } from './links'
export { createLink, deleteLink } from './links'
export type { NoteResult } from './notes'
export { createNote, deleteNote, updateNote } from './notes'
export type { PlanItemResult } from './plan'
export { createPlanItem, deletePlanItem, updatePlanItem } from './plan'
export type { QuestionResult } from './questions'
export {
  createQuestion,
  deleteQuestion,
  reopenQuestion,
  resolveQuestion,
} from './questions'
export type { RelationEdge, RelationEndpoints } from './relations'
export {
  epicWouldCycle,
  hasRelation,
  relationEndpoints,
  relationExplanation,
  relationIdOf,
} from './relations'
export {
  archiveTask,
  completeTask,
  reopenTask,
  unarchiveTask,
} from './status'
export type { AdvanceResult, StepResult } from './steps'
export {
  addFirstStep,
  advanceStep,
  undoAdvanceStep,
  updateStep,
} from './steps'
export { createTask, touchTask, updateTask } from './task'
