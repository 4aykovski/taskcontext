import type { TaskListParams } from '@/shared/data'
import { describe, expect, it } from 'bun:test'
import { nextTick, ref, watch } from 'vue'
import { T1, T2, T3, T4 } from '@/domain/test-helpers'
import { makeSummaryGateway, taskFile } from './gateway.test-helpers'
import { useSummaryTasks } from './use-summary-tasks'

/**
 * Список сводки поверх шлюза на хранилище в памяти: каждый режим — вкладка
 * статуса × сортировка × фильтры категории и тегов («И»/«ИЛИ», сброс,
 * «Показано N из M»). Фикстура: A и B — «Работа», C и D — «Личное»; теги
 * go и ui; дедлайны только у A, B и D.
 */
async function fixtureGateway() {
  const files = {
    'Задачи/A.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00001', title: 'A', category: 'Работа', tags: 'go, ui', updated: T1, deadline: '2026-12-10' }),
    'Задачи/B.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00002', title: 'B', category: 'Работа', tags: 'ui', updated: T3, deadline: '2026-12-08' }),
    'Задачи/C.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00003', title: 'C', category: 'Личное', tags: 'go', updated: T2 }),
    'Задачи/D.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00004', title: 'D', category: 'Личное', updated: T4, deadline: '2026-12-12' }),
    'Задачи/E.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00005', title: 'E', status: 'completed', updated: T1 }),
    'Задачи/F.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00006', title: 'F', status: 'archived', updated: T1 }),
  }
  return makeSummaryGateway({ files })
}

describe('useSummaryTasks — режимы списка сводки', () => {
  it('вкладки статуса: активные, завершённые, архив — без фильтров', async () => {
    const { gateway } = await fixtureGateway()

    const tasks = useSummaryTasks({ load: params => gateway.listTasks(params) })
    await tasks.reload()
    expect(tasks.items.value.map(task => task.title)).toEqual(['D', 'B', 'C', 'A'])
    expect(tasks.counts.value).toEqual({ active: 4, completed: 1, archived: 1 })

    await tasks.reload()
    const completed = useSummaryTasks({ load: params => gateway.listTasks({ ...params, status: 'completed' }) })
    await completed.reload()
    expect(completed.items.value.map(task => task.title)).toEqual(['E'])

    const archived = useSummaryTasks({ load: params => gateway.listTasks({ ...params, status: 'archived' }) })
    await archived.reload()
    expect(archived.items.value.map(task => task.title)).toEqual(['F'])
  })

  it('сортировка по дедлайну: по возрастанию, без дедлайна в конце', async () => {
    const { gateway } = await fixtureGateway()

    const tasks = useSummaryTasks({ load: params => gateway.listTasks({ ...params, sort: 'deadline' }) })
    await tasks.reload()

    expect(tasks.items.value.map(task => task.title)).toEqual(['B', 'A', 'D', 'C'])
  })

  it('фильтр категории — точное имя («И» с тегами)', async () => {
    const { gateway } = await fixtureGateway()

    const byCategory = useSummaryTasks({ load: params => gateway.listTasks({ ...params, category: 'Работа' }) })
    await byCategory.reload()
    expect(byCategory.items.value.map(task => task.title)).toEqual(['B', 'A'])

    const andTags = useSummaryTasks({ load: params => gateway.listTasks({ ...params, category: 'Работа', tag: ['go'] }) })
    await andTags.reload()
    expect(andTags.items.value.map(task => task.title)).toEqual(['A'])
  })

  it('фильтр тегов — «ИЛИ» внутри тегов', async () => {
    const { gateway } = await fixtureGateway()

    const tasks = useSummaryTasks({ load: params => gateway.listTasks({ ...params, tag: ['go', 'ui'] }) })
    await tasks.reload()

    expect(tasks.items.value.map(task => task.title)).toEqual(['B', 'C', 'A'])
  })

  it('строка «Показано N из M»: total под фильтрами против счётчика статуса', async () => {
    const { gateway } = await fixtureGateway()

    const tasks = useSummaryTasks({ load: params => gateway.listTasks({ ...params, category: 'Работа' }) })
    await tasks.reload()

    expect(tasks.total.value).toBe(2)
    expect(tasks.counts.value?.active).toBe(4)
  })

  it('сброс фильтров: параметры без категории и тегов возвращают полный объём', async () => {
    const { gateway } = await fixtureGateway()

    const filtered = useSummaryTasks({ load: params => gateway.listTasks({ ...params, category: 'Работа', tag: ['ui'] }) })
    await filtered.reload()
    expect(filtered.total.value).toBe(2)

    const reset: TaskListParams = { status: 'active', sort: 'updated' }
    const tasks = useSummaryTasks({ load: () => gateway.listTasks(reset) })
    await tasks.reload()
    expect(tasks.total.value).toBe(4)
  })

  it('страницы собираются подряд, пока собранное не догонит total', async () => {
    // Карточка-минимум: собранные страницы проверяют по id и названию.
    const card = (id: string, title: string) => ({
      id,
      title,
      focus: '',
      category: null,
      tags: [],
      deadline: null,
      status: 'active' as const,
      created_at: '',
      updated_at: '',
      completed_at: null,
      archived_at: null,
      current_step: null,
      steps_done: 0,
      open_questions: 0,
      is_epic: false,
      relations_count: 0,
    })
    const pages = [
      { items: Array.from({ length: 50 }, (_, index) => card(`a${index}`, `З${index}`)), total: 70, counts: { active: 70, completed: 0, archived: 0 } },
      { items: Array.from({ length: 20 }, (_, index) => card(`b${index}`, `Д${index}`)), total: 70, counts: { active: 70, completed: 0, archived: 0 } },
    ]
    const requested: TaskListParams[] = []
    const tasks = useSummaryTasks({
      load: async (params) => {
        requested.push(params)
        return pages[requested.length - 1]!
      },
    })

    await tasks.reload()

    expect(requested.map(params => params.page)).toEqual([1, 2])
    expect(tasks.items.value).toHaveLength(70)
    expect(tasks.total.value).toBe(70)
    expect(requested.every(params => params.limit === 50)).toBe(true)
  })

  it('ошибка загрузки доходит до состояния, повторный запуск чистит её', async () => {
    const { gateway } = await fixtureGateway()
    let fail = true
    const tasks = useSummaryTasks({
      load: async (params) => {
        if (fail)
          throw new Error('хранилище недоступно')
        return gateway.listTasks(params)
      },
    })

    await tasks.reload()
    expect(tasks.error.value).toBeInstanceOf(Error)
    expect(tasks.pending.value).toBe(false)

    fail = false
    await tasks.reload()
    expect(tasks.error.value).toBeNull()
    expect(tasks.items.value).toHaveLength(4)
  })

  it('устаревший запуск не перебивает свежий список', async () => {
    const { gateway } = await fixtureGateway()
    const firstStarted = Promise.withResolvers<void>()
    const secondStarted = Promise.withResolvers<void>()
    let call = 0
    const tasks = useSummaryTasks({
      load: async (params) => {
        call += 1
        if (call === 1) {
          firstStarted.resolve()
          await secondStarted.promise
          return gateway.listTasks({ ...params, category: 'Работа' })
        }
        secondStarted.resolve()
        return gateway.listTasks(params)
      },
    })

    const stale = tasks.reload()
    await firstStarted.promise
    const fresh = tasks.reload()
    await fresh
    await stale

    expect(tasks.items.value.map(task => task.title)).toEqual(['D', 'B', 'C', 'A'])
    expect(tasks.total.value).toBe(4)
  })

  it('смена реактивных параметров перезапускает загрузку', async () => {
    const { gateway } = await fixtureGateway()
    const status = ref<'active' | 'completed'>('active')
    const tasks = useSummaryTasks({
      params: () => ({ status: status.value, sort: 'updated' }),
      load: params => gateway.listTasks(params),
    })

    void tasks.reload()
    await nextTick()

    status.value = 'completed'
    await nextTick()
    // Сигнал настоящий, не таймер: перезагрузка кончилась, когда загрузка
    // погасла (run-счётчик делает свежий запуск последним).
    await new Promise<void>((resolve) => {
      const stop = watch(tasks.pending, (pending) => {
        if (!pending) {
          stop()
          resolve()
        }
      })
    })

    expect(tasks.items.value.map(task => task.title)).toEqual(['E'])
  })
})
