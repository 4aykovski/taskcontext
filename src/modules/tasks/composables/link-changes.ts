import type { Link, Task } from '@/model'

/**
 * Чистые функции применения ответов ссылок к локальному документу задачи
 * (как `note-changes.ts`): `GET /tasks/{id}` после мутации не делается.
 * `updated_at` задачи не подменяется — время изменения придёт со следующим
 * чтением.
 */

/**
 * Применяет созданную ссылку к документу: дописывает её в конец списка —
 * ссылки хранятся в порядке добавления. Возвращает новый документ,
 * исходный не трогает.
 */
export function withCreatedLink(task: Task, link: Link): Task {
  return {
    ...task,
    links: [...task.links, link],
  }
}

/**
 * Убирает ссылку из документа по id. Возвращает новый документ, исходный
 * не трогает; отсутствующая ссылка оставляет список прежним.
 */
export function withoutLink(task: Task, linkId: string): Task {
  return {
    ...task,
    links: task.links.filter(link => link.id !== linkId),
  }
}
