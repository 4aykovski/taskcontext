import type { SummaryView } from './use-summary-view'
import type { TaskListParams } from '@/shared/data'

/**
 * Параметры запроса списка из вида сводки (§7.3): категория — точное имя,
 * теги — по «ИЛИ»; без выбора фильтров в запрос не уходят. Одна функция
 * для страницы и хоткея «задача из сводки»: порядок хоткея совпадает с
 * порядком сводки по построению.
 */
export function summaryListParams(view: SummaryView): TaskListParams {
  const { status, sort, category, tags } = view
  return {
    status,
    sort,
    category: category ?? undefined,
    tag: tags.length > 0 ? tags : undefined,
  }
}
