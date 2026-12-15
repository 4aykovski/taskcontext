import type { SummaryViewStorage } from './use-summary-view'
import { describe, expect, it } from 'bun:test'
import { createSummaryView } from './use-summary-view'

/** Подставное хранилище на карте: тот же контракт чтения/записи, что у localStorage. */
function fakeStorage(initial: Record<string, string> = {}): SummaryViewStorage & { dump: () => Record<string, string> } {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    dump: () => Object.fromEntries(map),
  }
}

describe('createSummaryView — состояние вида сводки', () => {
  it('без хранилища выдаёт умолчания: активные, по изменениям', () => {
    const view = createSummaryView(null)

    expect(view.state.value).toEqual({ status: 'active', sort: 'updated', category: null, tags: [] })
  })

  it('восстанавливает сохранённый выбор при открытии', () => {
    const storage = fakeStorage({ 'taskcontext.summary': JSON.stringify({ status: 'archived', sort: 'deadline', category: 'Работа', tags: ['a11y'] }) })

    const view = createSummaryView(storage)

    expect(view.state.value).toEqual({ status: 'archived', sort: 'deadline', category: 'Работа', tags: ['a11y'] })
  })

  it('отбрасывает битый JSON и неизвестные значения', () => {
    const broken = fakeStorage({ 'taskcontext.summary': '{oops' })
    expect(createSummaryView(broken).state.value).toEqual({ status: 'active', sort: 'updated', category: null, tags: [] })

    const unknown = fakeStorage({ 'taskcontext.summary': JSON.stringify({ status: 'deleted', sort: 'size', category: 42, tags: 'нет' }) })
    expect(createSummaryView(unknown).state.value).toEqual({ status: 'active', sort: 'updated', category: null, tags: [] })
  })

  it('сохраняет смену статуса и сортировки в хранилище', () => {
    const storage = fakeStorage()
    const view = createSummaryView(storage)

    view.setStatus('completed')
    view.setSort('deadline')

    expect(view.state.value).toEqual({ status: 'completed', sort: 'deadline', category: null, tags: [] })
    expect(JSON.parse(storage.dump()['taskcontext.summary'] ?? '')).toEqual({ status: 'completed', sort: 'deadline', category: null, tags: [] })
  })

  it('при недоступном хранилище работает в памяти без записи', () => {
    const view = createSummaryView(null)

    view.setStatus('archived')

    expect(view.state.value.status).toBe('archived')
  })

  it('применяет категорию и теги и считает фильтры активными', () => {
    const view = createSummaryView(fakeStorage())

    view.setCategory('Работа')
    view.toggleTag('a11y')
    view.toggleTag('go')

    expect(view.state.value).toEqual({ status: 'active', sort: 'updated', category: 'Работа', tags: ['a11y', 'go'] })
    expect(view.hasFilters.value).toBe(true)
  })

  it('повторный выбор тега снимает его, повторный клик по категории сбрасывает на «Все»', () => {
    const view = createSummaryView(fakeStorage())
    view.setCategory('Работа')
    view.toggleTag('a11y')

    view.toggleTag('a11y')
    expect(view.state.value.tags).toEqual([])

    view.setCategory('Работа')
    expect(view.state.value.category).toBeNull()
    expect(view.hasFilters.value).toBe(false)
  })

  it('сброс фильтров чистит категорию и теги, не трогая статус и сортировку', () => {
    const view = createSummaryView(fakeStorage())
    view.setStatus('archived')
    view.setSort('deadline')
    view.setCategory('Работа')
    view.toggleTag('a11y')

    view.resetFilters()

    expect(view.state.value).toEqual({ status: 'archived', sort: 'deadline', category: null, tags: [] })
  })

  it('сохраняет фильтры в хранилище и восстанавливает вместе со статусом', () => {
    const saved = fakeStorage()
    const writer = createSummaryView(saved)
    writer.setStatus('completed')
    writer.setCategory('Работа')
    writer.toggleTag('a11y')
    writer.toggleTag('go')

    const reader = createSummaryView(saved)

    expect(reader.state.value).toEqual({ status: 'completed', sort: 'updated', category: 'Работа', tags: ['a11y', 'go'] })
  })

  it('позиция скролла и задача отдаются один раз и только после ухода', () => {
    const view = createSummaryView(fakeStorage())

    expect(view.takeRestore()).toBeNull()

    view.rememberLeave(1240, '01J2C3D4E5F6G7H8J9K0M1N2P3')
    expect(view.takeRestore()).toEqual({ scrollY: 1240, taskId: '01J2C3D4E5F6G7H8J9K0M1N2P3' })
    expect(view.takeRestore()).toBeNull()
  })

  it('уход на другую страницу запоминает скролл без задачи', () => {
    const view = createSummaryView(fakeStorage())

    view.rememberLeave(80, null)

    expect(view.takeRestore()).toEqual({ scrollY: 80, taskId: null })
  })

  it('forgetRestore снимает память ухода: переход извне не восстанавливает чужой скролл', () => {
    const view = createSummaryView(fakeStorage())

    view.rememberLeave(1240, null)
    view.forgetRestore()

    expect(view.takeRestore()).toBeNull()
  })
})
