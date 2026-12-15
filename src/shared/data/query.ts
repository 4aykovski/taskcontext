import type { TaskFacet, TaskFacets, TaskList, TaskSort, TaskStatusCounts } from './types'
import type { Task, TaskCard, TaskStatus } from '@/model'

/**
 * Механика списков, фасетов и поиска — перенос семантики `KeepContext/core`
 * (`internal/adapter/tasks/list.go`, `facets.go`, `search.go` и правила
 * запросов `internal/service/tasks/{list,search,facets}.go`) на документы
 * из индекса шлюза. Функции чистые: документы на входе не меняются.
 */

/** Страница списка: страница, честный total отфильтрованного набора и счётчики статусов без фильтров. */
export interface ListQuery {
  status: TaskStatus
  sort: TaskSort
  page: number
  limit: number
  category?: string
  tag?: string[]
}

/** Карточка задачи для списка: все поля документа, кроме пяти дочерних списков (ADR 0014). */
export function toCard(task: Task): TaskCard {
  return {
    id: task.id,
    title: task.title,
    focus: task.focus,
    category: task.category,
    tags: task.tags,
    deadline: task.deadline,
    status: task.status,
    created_at: task.created_at,
    updated_at: task.updated_at,
    completed_at: task.completed_at,
    archived_at: task.archived_at,
    current_step: task.current_step,
    steps_done: task.steps_done,
    open_questions: task.open_questions,
    // Производные связей (ADR 0014): эпик — исходящее ребро `epic`,
    // счётчик — обе стороны. Связи достраивает индекс шлюза.
    is_epic: task.relations.some(relation => relation.type === 'epic' && relation.from_id === task.id),
    relations_count: task.relations.length,
  }
}

/** Момент времени для сортировок: файл хранит разные формы ISO 8601 UTC, сравнивать надо моментом. */
function updatedMs(value: string): number {
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? 0 : ms
}

/** Счётчики трёх статусов — объём вкладок сводки, без всяких фильтров. */
export function buildStatusCounts(tasks: Task[]): TaskStatusCounts {
  const counts: TaskStatusCounts = { active: 0, completed: 0, archived: 0 }
  for (const task of tasks) {
    counts[task.status] += 1
  }
  return counts
}

/**
 * Фильтры списка (Go: `listFilter`): статус всегда, категория — точное
 * совпадение и «И» с тегами, теги — «ИЛИ» между собой; пустая строка
 * категории и пустой список тегов означают «без фильтра».
 */
export function filterCards(cards: TaskCard[], query: Pick<ListQuery, 'status' | 'category' | 'tag'>): TaskCard[] {
  const category = query.category === undefined || query.category === '' ? null : query.category
  const tags = query.tag ?? []

  return cards.filter(card =>
    card.status === query.status
    && (category === null || card.category === category)
    && (tags.length === 0 || tags.some(tag => card.tags.includes(tag))),
  )
}

/** Порядок списка (Go: `ORDER BY …, id ASC`): устойчивый, с id последним ключом. */
export function sortCards(cards: TaskCard[], sort: TaskSort): TaskCard[] {
  const sorted = [...cards]

  if (sort === 'deadline') {
    // По возрастанию дедлайна; задачи без дедлайна — в конце (NULLS LAST).
    sorted.sort((a, b) => {
      const aDeadline = a.deadline
      const bDeadline = b.deadline
      if (aDeadline === null || bDeadline === null) {
        return aDeadline === bDeadline ? a.id.localeCompare(b.id) : aDeadline === null ? 1 : -1
      }
      return aDeadline === bDeadline ? a.id.localeCompare(b.id) : aDeadline < bDeadline ? -1 : 1
    })
    return sorted
  }

  // Свежее изменение сверху.
  sorted.sort((a, b) => {
    const delta = updatedMs(b.updated_at) - updatedMs(a.updated_at)
    return delta !== 0 ? delta : a.id.localeCompare(b.id)
  })
  return sorted
}

/** Страница из набора: страница за концом набора — пустая, с честным total рядом. */
export function pageSlice(cards: TaskCard[], page: number, limit: number): TaskCard[] {
  const start = (page - 1) * limit
  return cards.slice(start, start + limit)
}

/** Полный ответ списка (Go: `ListPage`): страница, total фильтрованного набора, счётчики без фильтров. */
export function buildListPage(tasks: Task[], query: ListQuery): TaskList {
  const counts = buildStatusCounts(tasks)
  const filtered = sortCards(filterCards(tasks.map(toCard), query), query.sort)

  return {
    items: pageSlice(filtered, query.page, query.limit),
    total: filtered.length,
    counts,
  }
}

/**
 * Фасеты (Go: `Facets`): категории без пустых и теги по алфавиту с числом
 * задач; статус сужает оба списка, null — все статусы.
 */
export function buildFacets(tasks: Task[], status: TaskStatus | null): TaskFacets {
  const inScope = status === null ? tasks : tasks.filter(task => task.status === status)

  const categories = new Map<string, number>()
  const tags = new Map<string, number>()

  for (const task of inScope) {
    if (task.category !== null) {
      categories.set(task.category, (categories.get(task.category) ?? 0) + 1)
    }
    for (const tag of task.tags) {
      tags.set(tag, (tags.get(tag) ?? 0) + 1)
    }
  }

  const byName = (a: TaskFacet, b: TaskFacet) => a.name.localeCompare(b.name)
  const facetsOf = (counts: Map<string, number>): TaskFacet[] =>
    [...counts].map(([name, count]) => ({ name, count })).sort(byName)

  return { categories: facetsOf(categories), tags: facetsOf(tags) }
}

/** Слова запроса: по пробельным символам, пустые не остаются (Go: `strings.Fields`). */
export function splitSearchWords(query: string): string[] {
  return query.split(/\s+/).filter(word => word !== '')
}

/** Строчное сворачивание регистра для сопоставления (Go: `lower()`). */
function fold(value: string): string {
  return value.toLowerCase()
}

/** Ранг слова в названии: совпадение с начала — 0, вхождение — 1, нет — 2. */
function titleRank(word: string, title: string): 0 | 1 | 2 {
  const at = title.indexOf(word)
  return at === -1 ? 2 : at === 0 ? 0 : 1
}

/**
 * Поиск (Go: `Repo.Search`): каждое слово должно войти хотя бы в одно из
 * полей — название, фокус, категория, тег, название текущего шага; заметки
 * и описания шагов не ищутся, у завершённой цепочки поля шага нет. Ранг —
 * лучший ранг слова в названии, при равенстве свежее изменение первым, id —
 * последним ключом; лимит режет выдачу. Все статусы — одно пространство.
 */
export function searchCards(tasks: Task[], words: string[], limit: number): TaskCard[] {
  const foldedWords = words.map(word => fold(word))

  const matched: Array<{ card: TaskCard, bestRank: number }> = []

  for (const task of tasks) {
    const fields = [
      task.title,
      task.focus,
      task.category ?? '',
      ...task.tags,
      task.current_step === null ? '' : task.current_step.title,
    ].map(field => fold(field))

    if (!foldedWords.every(word => fields.some(field => field.includes(word)))) {
      continue
    }

    matched.push({
      card: toCard(task),
      bestRank: Math.min(...foldedWords.map(word => titleRank(word, fold(task.title)))),
    })
  }

  matched.sort((a, b) => {
    if (a.bestRank !== b.bestRank) {
      return a.bestRank - b.bestRank
    }
    const delta = updatedMs(b.card.updated_at) - updatedMs(a.card.updated_at)
    return delta !== 0 ? delta : a.card.id.localeCompare(b.card.id)
  })

  return matched.slice(0, limit).map(entry => entry.card)
}
