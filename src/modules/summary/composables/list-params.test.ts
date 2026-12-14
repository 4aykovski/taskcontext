import type { SummaryView } from './use-summary-view'
import { describe, expect, it } from 'bun:test'
import { summaryListParams } from './list-params'

/** Вид сводки: вкладка «Архив», сортировка «Дедлайн», категория и два тега. */
const filteredArchive: SummaryView = { status: 'archived', sort: 'deadline', category: 'Работа', tags: ['go', 'ui'] }

describe('summaryListParams — параметры запроса из вида', () => {
  it('переводит вид сводки в параметры запроса списка', () => {
    expect(summaryListParams(filteredArchive)).toEqual({ status: 'archived', sort: 'deadline', category: 'Работа', tag: ['go', 'ui'] })
  })

  it('без фильтров категория и теги в запрос не уходят', () => {
    expect(summaryListParams({ status: 'active', sort: 'updated', category: null, tags: [] })).toEqual({ status: 'active', sort: 'updated' })
  })
})
