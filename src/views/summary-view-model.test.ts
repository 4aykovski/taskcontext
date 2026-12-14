import type { WorkspaceLeaf } from 'obsidian'
import type { TaskNavigator } from '@/navigation/navigator'
import type { TaskGateway } from '@/shared/data'
import { describe, expect, it } from 'bun:test'
import { registeredHotkeyCommands } from '@/modules/hotkeys/registry'
import { makeSummaryGateway, taskFile } from '@/modules/summary/composables/gateway.test-helpers'
import { VIEW_TYPE_SUMMARY } from '@/views/view-types'
import { SummaryViewModel } from './summary-view-model'

/** Лист-подставка: вид сводки без Obsidian. */
const FAKE_LEAF = { view: { getViewType: () => VIEW_TYPE_SUMMARY } } as unknown as WorkspaceLeaf

/** Навигатор-запись: «Как markdown» открывается в новой вкладке. */
function makeNavigator() {
  const markdown: Array<{ leaf: WorkspaceLeaf, path: string }> = []
  const navigator = {
    openMarkdown: (leaf: WorkspaceLeaf, path: string) => void markdown.push({ leaf, path }),
  } as unknown as TaskNavigator
  return { navigator, markdown }
}

/** Шлюз-подставка: подписка на перестроение и пустой список нарушенных. */
function stubGateway() {
  const subscribers = new Set<() => void>()
  const gateway = {
    subscribeAll: (callback: () => void) => {
      subscribers.add(callback)
      return () => subscribers.delete(callback)
    },
    listBrokenTasks: () => [],
    listTasks: async () => ({ items: [], total: 0, counts: { active: 0, completed: 0, archived: 0 } }),
  } as unknown as TaskGateway
  return {
    gateway,
    emit: () => {
      for (const callback of [...subscribers])
        callback()
    },
  }
}

/** Микрозадачи: подписка шлюза доходит асинхронно. */
const settled = () => new Promise<void>(resolve => setImmediate(resolve))

describe('SummaryViewModel — состояние вида сводки', () => {
  it('start подписывается на перестроение индекса: перезагрузка и нарушенные файлы', async () => {
    const brokenText = taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00009', title: 'Сломан' }).replace('status: active\n', '')
    const { storage, gateway } = await makeSummaryGateway({ files: { 'Задачи/Сломан.md': brokenText } })
    const { navigator } = makeNavigator()
    let reloads = 0
    const model = new SummaryViewModel({
      gateway,
      navigator,
      newTabLeaf: () => FAKE_LEAF,
      viewport: () => null,
      app: {} as never,
      locale: () => 'ru',
    })
    model.host().setReloader(() => {
      reloads += 1
    })
    expect(model.broken.value).toEqual([])

    model.start()

    await storage.put('Задачи/Новая.md', taskFile({ id: '01ARZ3NDEKTSV4RRFFQ6G00001', title: 'Новая' }))
    await settled()

    expect(reloads).toBeGreaterThan(0)
    expect(model.broken.value).toHaveLength(1)

    model.dispose()
  })

  it('dispose снимает подписку и хоткей цифр', async () => {
    const { gateway } = await makeSummaryGateway()
    const { navigator } = makeNavigator()
    let reloads = 0
    const model = new SummaryViewModel({
      gateway,
      navigator,
      newTabLeaf: () => FAKE_LEAF,
      viewport: () => null,
      app: {} as never,
      locale: () => 'ru',
    })
    model.host().setReloader(() => {
      reloads += 1
    })

    model.start()
    expect(registeredHotkeyCommands().some(command => command.id === 'open-summary-task')).toBe(true)

    model.dispose()
    expect(registeredHotkeyCommands().some(command => command.id === 'open-summary-task')).toBe(false)

    await gateway.createTask({ title: 'После закрытия' })
    await settled()
    expect(reloads).toBe(0)
  })

  it('openBrokenFile зовёт navigator.openMarkdown с листом новой вкладки', () => {
    const { gateway } = stubGateway()
    const { navigator, markdown } = makeNavigator()
    const otherLeaf = { view: { getViewType: () => 'markdown' } } as unknown as WorkspaceLeaf
    const model = new SummaryViewModel({
      gateway,
      navigator,
      newTabLeaf: () => otherLeaf,
      viewport: () => null,
      app: {} as never,
      locale: () => 'ru',
    })

    model.host().openBrokenFile('Задачи/Сломан.md')

    expect(markdown).toEqual([{ leaf: otherLeaf, path: 'Задачи/Сломан.md' }])
    model.dispose()
  })

  it('restoreReturn зовёт действие возврата, зарегистрированное страницей', () => {
    const { gateway } = stubGateway()
    const { navigator } = makeNavigator()
    let restorations = 0
    const model = new SummaryViewModel({
      gateway,
      navigator,
      newTabLeaf: () => FAKE_LEAF,
      viewport: () => null,
      app: {} as never,
      locale: () => 'ru',
    })
    model.host().setReturnRestorer(() => {
      restorations += 1
    })

    // Вкладка снова активна: страница перезагружает список и возвращает
    // скролл и фокус ухода (§2.1).
    model.restoreReturn()
    expect(restorations).toBe(1)

    // Страница размонтирована: действие снято, возврат ничего не делает.
    model.host().setReturnRestorer(null)
    model.restoreReturn()
    expect(restorations).toBe(1)

    model.dispose()
  })

  it('вкладка статуса от навигатора живёт в контексте страницы', () => {
    const { gateway } = stubGateway()
    const { navigator } = makeNavigator()
    const model = new SummaryViewModel({
      gateway,
      navigator,
      newTabLeaf: () => FAKE_LEAF,
      viewport: () => null,
      app: {} as never,
      locale: () => 'ru',
      initialStatus: 'archived',
    })

    expect(model.initialStatus.value).toBe('archived')
    model.dispose()
  })
})

describe('SummaryViewModel — активация листа', () => {
  /** Модель с подставками и счётчиком реставраций возврата. */
  function makeModel() {
    const { gateway } = stubGateway()
    const { navigator } = makeNavigator()
    const model = new SummaryViewModel({
      gateway,
      navigator,
      newTabLeaf: () => FAKE_LEAF,
      viewport: () => null,
      app: {} as never,
      locale: () => 'ru',
    })
    let restorations = 0
    model.host().setReturnRestorer(() => {
      restorations += 1
    })
    return { model, restorations: () => restorations }
  }

  it('первая активация — само открытие вкладки: реставрация молчит', () => {
    const { model, restorations } = makeModel()

    model.onActivated()
    expect(restorations()).toBe(0)

    model.dispose()
  })

  it('дальнейшие активации — возвраты: реставрация работает', () => {
    const { model, restorations } = makeModel()

    model.onActivated()
    model.onActivated()
    model.onActivated()
    expect(restorations()).toBe(2)

    model.dispose()
  })

  it('dispose сбрасывает память активации: лист, открытый снова, начинает с первого раза', () => {
    const { model } = makeModel()
    model.onActivated()
    model.dispose()

    // Страница смонтировалась заново — у неё своё действие возврата.
    let freshRestorations = 0
    model.host().setReturnRestorer(() => {
      freshRestorations += 1
    })

    model.onActivated()
    expect(freshRestorations).toBe(0)

    model.onActivated()
    expect(freshRestorations).toBe(1)

    model.dispose()
  })
})
