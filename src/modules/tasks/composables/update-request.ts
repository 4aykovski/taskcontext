import type { Task, TaskUpdateRequest } from '@/model'
import type { TaskFormValues } from '@/modules/tasks/composables/create-request'
import { blankToNull } from '@/modules/tasks/composables/create-request'

/** Значения формы из документа задачи: null превращается в пустую строку. */
export function taskFormValues(task: Task): TaskFormValues {
  return {
    title: task.title,
    focus: task.focus,
    category: task.category ?? '',
    tags: [...task.tags],
    deadline: task.deadline ?? '',
  }
}

/**
 * Тело `PATCH /v1/tasks/{id}`: только изменившиеся поля — намерение правки,
 * а не документ (эпик №21). Очистка уходит контрактными значениями:
 * `null` у категории и дедлайна, `null`-очистка цели и пустой массив тегов.
 * Без изменений тело пустое — вызывать шлюз бессмысленно.
 */
export function buildUpdateRequest(values: TaskFormValues, task: Task): TaskUpdateRequest {
  const body: TaskUpdateRequest = {}

  if (values.title !== task.title)
    body.title = values.title

  if (values.focus !== task.focus)
    body.focus = values.focus

  const category = blankToNull(values.category)

  if (category !== (task.category ?? null))
    body.category = category

  const tagsChanged = values.tags.length !== task.tags.length
    || values.tags.some((tag, index) => tag !== task.tags[index])

  if (tagsChanged)
    body.tags = values.tags

  if (values.deadline !== (task.deadline ?? ''))
    body.deadline = values.deadline === '' ? null : values.deadline

  return body
}
