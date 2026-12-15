import type { Task } from '@/model'

/**
 * Служебные операции каталога: копия документа и пересчёт вычисляемых
 * значений. Доменная операция копирует вход, меняет копию и пересчитывает
 * производные — входной документ остаётся нетронутым.
 */

/** Копия документа со всеми дочерними списками: списки и дети — новые объекты. */
export function cloneTask(task: Task): Task {
  return {
    ...task,
    tags: [...task.tags],
    steps: task.steps.map(step => ({ ...step })),
    plan: task.plan.map(item => ({ ...item })),
    notes: task.notes.map(note => ({ ...note })),
    links: task.links.map(link => ({ ...link })),
    questions: task.questions.map(question => ({ ...question })),
    relations: task.relations.map(relation => ({ ...relation, other: relation.other === null ? null : { ...relation.other } })),
  }
}

/** Пересчёт вычисляемых значений документа: текущий шаг, счётчики, позиции плана. */
export function withDerived(task: Task): Task {
  const last = task.steps.length > 0 ? task.steps[task.steps.length - 1] : undefined
  return {
    ...task,
    current_step: last && !last.done ? { id: last.id, title: last.title } : null,
    steps_done: task.steps.filter(step => step.done).length,
    open_questions: task.questions.filter(question => !question.resolved).length,
    plan: task.plan.map((item, index) => item.position === index + 1 ? item : { ...item, position: index + 1 }),
  }
}
