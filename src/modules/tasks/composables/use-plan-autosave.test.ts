import type { PlanItem } from '@/model'
import type { FakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { fakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { flushMicrotasks } from '@/shared/lib/microtasks.test-helpers'
import { createPlanAutosave, PLAN_SAVE_DELAY_MS } from './use-plan-autosave'

/**
 * Автосохранение плана без DOM: отложенная отправка, flush, очередь на
 * каждый пункт, пропуск прежнего текста и сетевая неудача — на фейковых
 * часах (AGENTS.md: время в тестах инжектируется).
 */

function itemFixture(id: string, text: string): PlanItem {
  return { id, text, position: 1 }
}

describe('createPlanAutosave', () => {
  let clock: FakeTimerClock

  let calls: Array<[string, string]>

  let saved: PlanItem[]

  let failures: number

  const live: Array<ReturnType<typeof createPlanAutosave>> = []

  beforeEach(() => {
    clock = fakeTimerClock()

    calls = []

    saved = []

    failures = 0
  })

  function buildAutosave(fail?: (text: string) => unknown) {
    const autosave = createPlanAutosave({
      save: async (itemId, text) => {
        calls.push([itemId, text])

        if (fail)
          await Promise.reject(fail(text))

        const item = itemFixture(itemId, text)

        saved.push(item)

        return item
      },
      onSaved: () => {},
      onError: () => {
        failures++
      },
      clock,
    })

    live.push(autosave)

    return autosave
  }

  afterEach(() => {
    while (live.length > 0)
      live.pop()?.dispose()
  })

  it('отправляет правку через 800 мс после последнего нажатия', async () => {
    const autosave = buildAutosave()

    autosave.schedule('item-1', 'Черновик')

    clock.advance(PLAN_SAVE_DELAY_MS - 1)

    await flushMicrotasks()

    expect(calls).toEqual([])

    clock.advance(1)

    await flushMicrotasks()

    expect(calls).toEqual([['item-1', 'Черновик']])
  })

  it('переносит отправку на последнее нажатие и шлёт один запрос', async () => {
    const autosave = buildAutosave()

    autosave.schedule('item-1', 'Чер')
    clock.advance(400)
    autosave.schedule('item-1', 'Черновик')
    clock.advance(400)

    await flushMicrotasks()

    expect(calls).toEqual([])

    clock.advance(400)

    await flushMicrotasks()

    expect(calls).toEqual([['item-1', 'Черновик']])
  })

  it('flush отправляет сразу и снимает запланированный таймер', async () => {
    const autosave = buildAutosave()

    autosave.schedule('item-1', 'Черновик')

    await autosave.flush()

    expect(calls).toEqual([['item-1', 'Черновик']])

    clock.advance(PLAN_SAVE_DELAY_MS)

    await flushMicrotasks()

    expect(calls).toHaveLength(1)
  })

  it('flushItem отправляет только названный пункт, остальные ждут', async () => {
    const autosave = buildAutosave()

    autosave.schedule('item-1', 'Первый')
    autosave.schedule('item-2', 'Второй')

    await autosave.flushItem('item-1')

    expect(calls).toEqual([['item-1', 'Первый']])

    clock.advance(PLAN_SAVE_DELAY_MS)

    await flushMicrotasks()

    expect(calls).toEqual([['item-1', 'Первый'], ['item-2', 'Второй']])
  })

  it('называет сохранённый пункт через onSaved', async () => {
    const autosave = createPlanAutosave({
      save: async (itemId, text) => itemFixture(itemId, text),
      onSaved: (item) => {
        saved.push(item)
      },
      onError: () => {},
      clock,
    })

    live.push(autosave)

    autosave.schedule('item-1', 'Черновик')

    await autosave.flush()

    expect(saved).toEqual([itemFixture('item-1', 'Черновик')])
  })

  it('сетевую неудачу объясняет и оставляет текст для следующего flush', async () => {
    const fail = () => new Error('Сеть недоступна')

    const autosave = buildAutosave(fail)

    autosave.schedule('item-1', 'Черновик')

    await autosave.flush()

    expect(failures).toBe(1)
    expect(saved).toEqual([])

    await autosave.flush()

    expect(failures).toBe(2)
    expect(calls).toEqual([['item-1', 'Черновик'], ['item-1', 'Черновик']])
  })

  it('поздний ответ старой правки не затирает набранный новее текст', async () => {
    let resolveFirst: (() => void) | undefined

    const first = new Promise<void>((resolve) => {
      resolveFirst = resolve
    })

    let call = 0

    const delivered: PlanItem[] = []

    const autosave = createPlanAutosave({
      save: async (itemId, text) => {
        calls.push([itemId, text])

        call++

        if (call === 1)
          await first

        return itemFixture(itemId, text)
      },
      onSaved: (item) => {
        delivered.push(item)
      },
      onError: () => {},
      clock,
    })

    live.push(autosave)

    autosave.schedule('item-1', 'Старый')

    const pending = autosave.flush()

    await flushMicrotasks()

    autosave.schedule('item-1', 'Новый')

    resolveFirst?.()

    await pending

    await flushMicrotasks()

    expect(calls).toEqual([['item-1', 'Старый'], ['item-1', 'Новый']])
    expect(delivered.map(item => item.text)).toEqual(['Новый'])
  })

  it('discard во время запроса отбрасывает поздний ответ', async () => {
    let resolveFirst: (() => void) | undefined

    const first = new Promise<void>((resolve) => {
      resolveFirst = resolve
    })

    const delivered: PlanItem[] = []

    const autosave = createPlanAutosave({
      save: async (itemId, text) => {
        calls.push([itemId, text])

        await first

        return itemFixture(itemId, text)
      },
      onSaved: (item) => {
        delivered.push(item)
      },
      onError: () => {},
      clock,
    })

    live.push(autosave)

    autosave.schedule('item-1', 'Черновик')

    const pending = autosave.flush()

    await flushMicrotasks()

    // Пользователь очистил/откатил пункт, пока запрос в полёте: поздний
    // ответ уже не должен возвращать старый текст в документ.
    autosave.discard('item-1')

    resolveFirst?.()

    await pending

    await flushMicrotasks()

    expect(calls).toEqual([['item-1', 'Черновик']])
    expect(delivered).toEqual([])
  })

  it('dispose снимает запланированную отправку', async () => {
    const autosave = buildAutosave()

    autosave.schedule('item-1', 'Черновик')

    autosave.dispose()

    clock.advance(PLAN_SAVE_DELAY_MS)

    await flushMicrotasks()

    expect(calls).toEqual([])
  })

  it('discard забывает запланированный текст', async () => {
    const autosave = buildAutosave()

    autosave.schedule('item-1', 'Черновик')

    autosave.discard('item-1')

    clock.advance(PLAN_SAVE_DELAY_MS)

    await flushMicrotasks()

    expect(calls).toEqual([])
  })
})
