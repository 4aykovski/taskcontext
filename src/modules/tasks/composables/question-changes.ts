import type { Question, Task } from '@/model'

/**
 * Чистые функции применения ответов вопросов к локальному документу задачи:
 * `GET /tasks/{id}` после мутации не делается. `updated_at` задачи не
 * подменяется — время изменения приходит со следующим чтением или с
 * перечитыванием после конфликта.
 */

/**
 * Применяет созданный вопрос к документу: дописывает его в конец списка —
 * документ держит порядок создания. Возвращает новый документ, исходный не
 * трогает.
 */
export function withCreatedQuestion(task: Task, question: Question): Task {
  return {
    ...task,
    questions: [...task.questions, question],
  }
}

/**
 * Применяет сохранённый вопрос к документу: запись с тем же id заменяется
 * пришедшим документом целиком — так `resolved` и `resolved_at` остаются
 * согласованными после решения и возврата. Если вопроса с таким id в
 * документе нет, применить нечего — документ возвращается как есть.
 * Возвращает новый документ, исходный не трогает.
 */
export function withQuestion(task: Task, question: Question): Task {
  const index = task.questions.findIndex(candidate => candidate.id === question.id)

  if (index === -1)
    return task

  const questions = [...task.questions]

  questions[index] = question

  return { ...task, questions }
}

/**
 * Убирает вопрос из документа по id. Возвращает новый документ, исходный не
 * трогает; отсутствующий вопрос оставляет список прежним.
 */
export function withoutQuestion(task: Task, questionId: string): Task {
  return {
    ...task,
    questions: task.questions.filter(question => question.id !== questionId),
  }
}

/** Счётчик открытых вопросов для вкладки: решённые не считаются. */
export function openQuestionCount(task: Pick<Task, 'questions'>): number {
  return task.questions.filter(question => !question.resolved).length
}
