import type { Ref } from 'vue'
import type { TaskFacets } from '@/shared/data'
import { describe, expect, it } from 'bun:test'
import { computed, nextTick, ref, watch } from 'vue'
import { T1 } from '@/domain/test-helpers'
import { makeSummaryGateway, taskFile } from './gateway.test-helpers'
import { useSummaryFacets } from './use-summary-facets'

/** Ждёт, когда фасеты станут определёнными — сигнал настоящей смены, не таймер. */
function waitForFacets(facets: Ref<TaskFacets | null>): Promise<TaskFacets> {
  return new Promise((resolve) => {
    const stop = watch(facets, (value) => {
      if (value !== null) {
        stop()
        resolve(value)
      }
    })
  })
}

describe('useSummaryFacets — фасеты фильтров по статусу', () => {
  it('загружает фасеты вкладки статуса и перезагружает при её смене', async () => {
    const { gateway } = await makeSummaryGateway({
      files: {
        'Задачи/A.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00001', title: 'A', category: 'Работа', tags: 'go', updated: T1 }),
        'Задачи/B.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00002', title: 'B', category: 'Работа', tags: 'ui', updated: T1 }),
        'Задачи/C.md': taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00003', title: 'C', status: 'archived', category: 'Архивная', updated: T1 }),
      },
    })

    const requested: Array<{ status?: string } | undefined> = []
    const first = Promise.withResolvers<void>()
    const second = Promise.withResolvers<void>()
    const status = ref<'active' | 'archived'>('active')
    const facets = useSummaryFacets({
      status: computed(() => status.value),
      load: async (params) => {
        requested.push(params)
        const result = await gateway.getTaskFacets(params)
        if (requested.length === 1)
          first.resolve()
        else
          second.resolve()
        return result
      },
    })

    // Первый вызов — immediate watcher при создании.
    const applied = waitForFacets(facets.facets)
    await first.promise
    expect(await applied).toEqual({ categories: [{ name: 'Работа', count: 2 }], tags: [{ name: 'go', count: 1 }, { name: 'ui', count: 1 }] })
    expect(requested[0]).toEqual({ status: 'active' })

    // Сторож регистрируется до смены вкладки: ответ «Архивная» заменит
    // «Работа», и watcher увидит перемену.
    const reloaded = waitForFacets(facets.facets)
    status.value = 'archived'
    await nextTick()
    await second.promise

    expect((await reloaded).categories.map(category => category.name)).toEqual(['Архивная'])
    expect(requested[1]).toEqual({ status: 'archived' })
  })

  it('падение загрузки обнуляет фасеты — фильтры просто скрыты, «Повторить» чинит', async () => {
    const { gateway } = await makeSummaryGateway()
    let fail = true
    const attempted = Promise.withResolvers<void>()
    const facets = useSummaryFacets({
      status: computed(() => 'active'),
      load: async (params) => {
        attempted.resolve()
        if (fail)
          throw new Error('фасеты недоступны')
        return gateway.getTaskFacets(params)
      },
    })

    await attempted.promise
    expect(facets.facets.value).toBeNull()

    fail = false
    await facets.reload()
    expect(facets.facets.value?.categories).toEqual([])
    expect(facets.facets.value?.tags).toEqual([])
  })

  it('устаревший ответ прежнего статуса фасеты не подменяет', async () => {
    const { gateway } = await makeSummaryGateway()
    const hold = Promise.withResolvers<void>()
    const settled = Promise.withResolvers<void>()
    let call = 0
    const status = ref<'active' | 'archived'>('active')
    const facets = useSummaryFacets({
      status: computed(() => status.value),
      load: async (params) => {
        call += 1
        if (call === 1) {
          await hold.promise
          return gateway.getTaskFacets({ status: 'active' })
        }
        const result = await gateway.getTaskFacets(params)
        settled.resolve()
        return result
      },
    })

    // Сторож до развязки: единственное применение фасетов — свежий ответ
    // «Архив»; устаревший ответ «Работа» состояние не подменяет.
    const stale = waitForFacets(facets.facets)

    // Ответ активной вкладки ещё в полёте, вкладка уже другая.
    status.value = 'archived'
    await nextTick()
    hold.resolve()
    await settled.promise

    expect((await stale).categories).toEqual([])
  })
})
