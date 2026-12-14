import type { DomainDeps } from './deps'
import type { Question, Task, TaskQuestionCreateRequest } from '@/model'
import { NotFoundError, validateQuestionCreate } from '@/model'
import { cloneTask, withDerived } from './internal'

/**
 * Вопросы — перенос `AddQuestion`/`ResolveQuestion`/`ReopenQuestion`/
 * `DeleteQuestion` из `KeepContext/core` `internal/model/task_questions.go`
 * и правил заявки из `internal/service/tasks/questions.go`. Решение и возврат
 * идемпотентны: повторный ход ничего не двигает — ни resolved_at, ни
 * updated_at задачи.
 */

/** Результат операции над вопросом: новый документ и сам вопрос. */
export interface QuestionResult {
  task: Task
  question: Question
}

/** Добавляет открытый вопрос в конец списка. */
export function createQuestion(task: Task, input: TaskQuestionCreateRequest, deps: DomainDeps): QuestionResult {
  const text = input.text.trim()

  const problem = validateQuestionCreate({ text })
  if (problem !== null) {
    throw problem
  }

  const now = deps.now()

  const next = cloneTask(task)

  const question: Question = {
    id: deps.nextId(),
    text,
    created_at: now,
    resolved: false,
    resolved_at: null,
  }

  next.questions.push(question)
  next.updated_at = now

  return { task: withDerived(next), question }
}

/** Отмечает вопрос решённым; уже решённый остаётся как был. */
export function resolveQuestion(task: Task, questionId: string, deps: DomainDeps): QuestionResult {
  const next = cloneTask(task)

  const question = next.questions.find(candidate => candidate.id === questionId)
  if (question === undefined) {
    throw new NotFoundError('Вопрос не найден')
  }

  if (!question.resolved) {
    const now = deps.now()

    question.resolved_at = now
    question.resolved = true
    next.updated_at = now
  }

  return { task: withDerived(next), question }
}

/** Возвращает решённый вопрос в открытые; открытый остаётся как был. */
export function reopenQuestion(task: Task, questionId: string, deps: DomainDeps): QuestionResult {
  const next = cloneTask(task)

  const question = next.questions.find(candidate => candidate.id === questionId)
  if (question === undefined) {
    throw new NotFoundError('Вопрос не найден')
  }

  if (question.resolved) {
    const now = deps.now()

    question.resolved_at = null
    question.resolved = false
    next.updated_at = now
  }

  return { task: withDerived(next), question }
}

/** Вырезает вопрос из документа и двигает updated_at задачи. */
export function deleteQuestion(task: Task, questionId: string, deps: DomainDeps): Task {
  const next = cloneTask(task)

  const index = next.questions.findIndex(question => question.id === questionId)
  if (index === -1) {
    throw new NotFoundError('Вопрос не найден')
  }

  next.questions.splice(index, 1)
  next.updated_at = deps.now()

  return withDerived(next)
}
