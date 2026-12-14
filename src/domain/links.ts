import type { DomainDeps } from './deps'
import type { Link, Task, TaskLinkCreateRequest } from '@/model'
import { NotFoundError, validateLinkCreate } from '@/model'
import { linkDomain } from '@/shared/lib/url'
import { cloneTask, withDerived } from './internal'

/**
 * Ссылки — перенос `AddLink`/`DeleteLink` из `KeepContext/core`
 * `internal/model/task_links.go` и правил заявки из
 * `internal/service/tasks/links.go`. Адрес и название хранятся
 * обрезанными; пустое название заменяется доменом адреса — hostname
 * без `www.` (правило `linkDomain` из `src/shared/lib/url`).
 */

/** Результат операции над ссылкой: новый документ и сама ссылка. */
export interface LinkResult {
  task: Task
  link: Link
}

/** Добавляет ссылку в конец списка. */
export function createLink(task: Task, input: TaskLinkCreateRequest, deps: DomainDeps): LinkResult {
  const url = input.url.trim()
  const title = (input.title ?? '').trim()

  const problem = validateLinkCreate({ url, title })
  if (problem !== null) {
    throw problem
  }

  const now = deps.now()

  const next = cloneTask(task)

  const link: Link = {
    id: deps.nextId(),
    url,
    title: title !== '' ? title : linkDomain(url),
    created_at: now,
  }

  next.links.push(link)
  next.updated_at = now

  return { task: withDerived(next), link }
}

/** Вырезает ссылку из документа и двигает updated_at задачи. */
export function deleteLink(task: Task, linkId: string, deps: DomainDeps): Task {
  const next = cloneTask(task)

  const index = next.links.findIndex(link => link.id === linkId)
  if (index === -1) {
    throw new NotFoundError('Ссылка не найдена')
  }

  next.links.splice(index, 1)
  next.updated_at = deps.now()

  return withDerived(next)
}
