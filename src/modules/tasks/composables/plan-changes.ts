import type { PlanItem, Task } from '@/model'

/**
 * Чистые функции применения ответов плана к локальному документу задачи:
 * `GET /tasks/{id}` после мутации не делается. `position` — производная от
 * порядка массива, поэтому после каждой операции она пересчитывается без
 * пропусков. `updated_at` задачи не подменяется — время изменения приходит
 * со следующим чтением.
 */

/**
 * Применяет созданный пункт к документу: дописывает его в конец списка —
 * порядок пунктов совпадает с порядком добавления. Возвращает новый
 * документ, исходный не трогает.
 */
export function withCreatedPlanItem(task: Task, item: PlanItem): Task {
  const plan = [...task.plan, { ...item, position: task.plan.length + 1 }]

  return { ...task, plan }
}

/**
 * Применяет сохранённый пункт к документу: на пункт с тем же id копируется
 * текст, позиция остаётся порядком массива. Если пункта с таким id в
 * документе нет, применить нечего — документ возвращается как есть.
 * Возвращает новый документ, исходный не трогает.
 */
export function withUpdatedPlanItem(task: Task, item: PlanItem): Task {
  const index = task.plan.findIndex(candidate => candidate.id === item.id)

  if (index === -1)
    return task

  const plan = [...task.plan]

  plan[index] = { ...plan[index], text: item.text, position: index + 1 }

  return { ...task, plan }
}

/**
 * Убирает пункт из документа по id и перенумеровывает оставшиеся, чтобы
 * `position` шла без пропусков. Возвращает новый документ, исходный не
 * трогает; отсутствующий пункт оставляет список прежним.
 */
export function withoutPlanItem(task: Task, itemId: string): Task {
  const plan = task.plan
    .filter(item => item.id !== itemId)
    .map((item, index) => ({ ...item, position: index + 1 }))

  return { ...task, plan }
}
