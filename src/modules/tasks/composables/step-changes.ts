import type { Step, Task } from '@/model'

/**
 * Чистые функции применения ответов шагов к локальному документу задачи
 * (решения оркестратора §2 п.14): `steps`, `current_step` и `steps_done`
 * пересчитываются здесь же — `GET /tasks/{id}` после мутации не делается.
 */

/**
 * Применяет созданный первый шаг к документу: шаг дописывается в конец
 * цепочки (каноническая форма — открытый шаг всегда последний), текущим
 * становится он. Возвращает новый документ, исходный не трогает;
 * `updated_at` не двигает — время изменения задачи придёт со следующим
 * чтением или с перечитыванием после конфликта.
 */
export function withCreatedStep(task: Task, step: Step): Task {
  const steps = [...task.steps, step]

  return {
    ...task,
    steps,
    current_step: { id: step.id, title: step.title },
    steps_done: steps.filter(candidate => candidate.done).length,
  }
}

/**
 * Применяет завершение шага к документу: завершённый шаг обновляет свой
 * вариант в цепочке (с временем завершения из ответа шлюза), следующий
 * дописывается в конец — каноническая форма держится дописыванием,
 * текущим становится он, `steps_done` пересчитывается. Возвращает новый
 * документ, исходный не трогает; `updated_at` не двигает — время
 * изменения задачи в ответе advance не приходит, оно видно при следующем
 * чтении документа.
 */
export function withAdvancedSteps(task: Task, done: Step, next: Step): Task {
  const steps = [...task.steps]

  const index = steps.findIndex(candidate => candidate.id === done.id)

  if (index === -1) {
    // Ответ с шагом, которого в локальной цепочке нет, применить нечем:
    // документ оставляем как есть — перечитать его должен не эта функция.
    return task
  }

  steps[index] = done

  steps.push(next)

  return {
    ...task,
    steps,
    current_step: { id: next.id, title: next.title },
    steps_done: steps.filter(candidate => candidate.done).length,
  }
}

/**
 * Применяет отмену завершения к документу: возвращённый шаг замещает свой
 * вариант в цепочке (ответ шлюза без `completed_at` — время снова null),
 * следующий за ним шаг — тот, что создал advance, — убирается из цепочки,
 * текущим снова становится возвращённый шаг, `steps_done` пересчитывается.
 * Возвращает новый документ, исходный не трогает; `updated_at` не двигает —
 * время изменения задачи в ответе undo-advance не приходит, оно видно при
 * следующем чтении документа.
 */
export function withUndoAdvance(task: Task, restored: Step): Task {
  const index = task.steps.findIndex(candidate => candidate.id === restored.id)

  if (index === -1) {
    // Ответ с шагом, которого в локальной цепочке нет, применить нечем:
    // документ оставляем как есть — перечитать его должен не эта функция.
    return task
  }

  // Каноническая форма: за возвращённым шагом стоит отрезаемый следующий
  // (открытый последний) — в новой цепочке он не выживает.
  const steps = [...task.steps.slice(0, index), restored, ...task.steps.slice(index + 2)]

  return {
    ...task,
    steps,
    current_step: { id: restored.id, title: restored.title },
    steps_done: steps.filter(candidate => candidate.done).length,
  }
}

/**
 * Применяет сохранённый шаг к документу: на шаг с тем же id копируются
 * только `title` и `description` — `done` и `completed_at` журнал получает
 * от `advance` и `undo-advance`, не от правки. Если шаг был текущим,
 * `current_step.title` следует за названием. Возвращает новый документ,
 * исходный не трогает.
 */
export function withUpdatedStep(task: Task, step: Step): Task {
  const steps = task.steps.map((candidate) => {
    if (candidate.id !== step.id)
      return candidate

    return { ...candidate, title: step.title, description: step.description }
  })

  const last = steps.at(-1)

  const currentStep = last && !last.done
    ? { id: last.id, title: last.title }
    : task.current_step

  return {
    ...task,
    steps,
    current_step: currentStep,
    steps_done: steps.filter(candidate => candidate.done).length,
  }
}
