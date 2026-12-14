import type { FileProblem } from '@/file'
import type { Relation, Step, TaskCard, TaskStatus } from '@/model'

/**
 * Конверты прежнего API (ADR 0014), у которых не нашлось дома в `@/model`:
 * модель хранит документ и заявки, шлюз — ответы списков, поиска, фасетов
 * и шагов. Имена полей — как в бывшем API, snake_case.
 */

/** Порядок элементов списка: `updated` — свежее сверху; `deadline` — по возрастанию дедлайна, без дедлайна в конце. */
export type TaskSort = 'updated' | 'deadline'

/** Параметры списка: фильтры статуса, категории и тегов, порядок и страница. */
export interface TaskListParams {
  status?: TaskStatus
  sort?: TaskSort
  /** Точное имя категории; без параметра и в пустой строке фильтра нет. */
  category?: string
  /** Повторяющийся фильтр тегов: «ИЛИ» между собой, с категорией — «И». */
  tag?: string[]
  page?: number
  limit?: number
}

/** Числа задач в каждом статусе без учёта фильтров — объём вкладок сводки. */
export interface TaskStatusCounts {
  active: number
  completed: number
  archived: number
}

/** Страница списка: карточки страницы, total отфильтрованного набора и счётчики статусов без фильтров. */
export interface TaskList {
  items: TaskCard[]
  total: number
  counts: TaskStatusCounts
}

/** Параметры поиска: запрос и необязательный размер выдачи (умолчание — 8). */
export interface TaskSearchParams {
  q: string
  limit?: number
}

/** Ответ поиска: карточки всех статусов в ранжированном порядке. */
export interface SearchResult {
  items: TaskCard[]
}

/** Один фасет: значение (категория или тег) и сколько задач его несёт. */
export interface TaskFacet {
  name: string
  count: number
}

/** Пара списков подсказок фильтров и форм: категории и теги по алфавиту. */
export interface TaskFacets {
  categories: TaskFacet[]
  tags: TaskFacet[]
}

/** Результат завершения шага: завершённый шаг и новый текущий — последняя пара цепочки. */
export interface StepAdvanceResult {
  done: Step
  next: Step
}

/** Результат отмены завершения: шаг, возвращённый в незавершённые; следующий шаг срезан. */
export interface StepUndoAdvanceResult {
  /** Шаг, чьё завершение отменено: он снова незавершённый (`done: false`), время завершения снято. */
  done: Step
}

/** Все связи задач владельца — рёбра будущего графа (4.2), как `GET /relations` прежнего API. */
export interface Relations {
  items: Relation[]
}

/** Нарушенная задача в индексе: файл, который не читается по правилам формата. */
export interface BrokenTaskItem {
  /** Путь файла в vault. */
  path: string
  /** Название — имя файла; документ не читается, но имя у файла есть. */
  title: string
  /** id из свойств; null, когда id не читается. */
  id: string | null
  /** Перечень проблем: структурные из файла плюс нарушение «два файла с одним id». */
  problems: FileProblem[]
}
