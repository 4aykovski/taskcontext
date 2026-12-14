import type { PlanItem } from '@/model'
import type { TimerClock } from '@/shared/lib/clock'
import type { Debouncer } from '@/shared/lib/debounce'
import { realTimerClock } from '@/shared/lib/clock'
import { createDebounce } from '@/shared/lib/debounce'

/**
 * Отложенная отправка пунктов плана: правка переписывает колонку плана
 * целиком, поэтому запрос уходит через 800 мс после последнего нажатия в
 * конкретном пункте, а не на каждое. У каждого пункта своя очередь и свой
 * таймер: правка одного не сдвигает отправку другого. Один запрос на пункт
 * в полёте — свежий текст уходит следом, а поздний ответ старой правки не
 * затирает набранный новее. Сетевую неудачу объясняет вызывающий через
 * `onError`, текст остаётся ждать следующего flush. Часы инжектируются
 * (AGENTS.md): приложение использует настоящие, тесты — фейковые.
 */

/** Пауза после последнего нажатия в пункте, через которую уходит сохранение. */
export const PLAN_SAVE_DELAY_MS = 800

export interface PlanAutosaveOptions {
  /** Сохранение текста пункта: шлюз `updatePlanItem`. */
  save: (itemId: string, text: string) => Promise<PlanItem>

  /** Успешная отправка: наверх уходит сохранённый пункт. */
  onSaved?: (item: PlanItem) => void

  /** Неудача отправки: вызывающий объясняет сеть; текст остаётся ждать flush. */
  onError?: (itemId: string, cause: unknown) => void

  /** Часы планирования; по умолчанию настоящие. */
  clock?: TimerClock
}

export interface PlanAutosave {
  /** Запоминает текст пункта и переносит отправку на 800 мс вперёд. */
  schedule: (itemId: string, text: string) => void

  /** Отправляет несохранённый текст одного пункта сразу. */
  flushItem: (itemId: string) => Promise<void>

  /**
   * Забывает запланированный текст пункта: прежний текст после возврата к
   * сохранённому не отправляется, пустой — не уходит на сервер.
   */
  discard: (itemId: string) => void

  /** Отправляет все несохранённые тексты сразу. */
  flush: () => Promise<void>

  /** Снимает таймеры; запрос в полёте доезжает сам. */
  dispose: () => void
}

interface ItemState {
  /** Несохранённый текст: null — всё отправлено. */
  pending: string | null

  /** Запрос в полёте: следующий уходит только после его ответа. */
  inFlight: Promise<void> | null

  /**
   * Поколение правок пункта: discard двигает его, и поздний ответ запроса
   * прошлого поколения уже не применяется к документу.
   */
  generation: number
}

export function createPlanAutosave(options: PlanAutosaveOptions): PlanAutosave {
  const clock = options.clock ?? realTimerClock

  const states = new Map<string, ItemState>()

  const debouncers = new Map<string, Debouncer>()

  let disposed = false

  function stateFor(itemId: string): ItemState {
    const existing = states.get(itemId)

    if (existing)
      return existing

    const state: ItemState = { pending: null, inFlight: null, generation: 0 }

    states.set(itemId, state)

    return state
  }

  function debouncerFor(itemId: string): Debouncer {
    const existing = debouncers.get(itemId)

    if (existing)
      return existing

    const debouncer = createDebounce(PLAN_SAVE_DELAY_MS, clock)

    debouncers.set(itemId, debouncer)

    return debouncer
  }

  /**
   * Отправляет несохранённый текст пункта. Пока запрос в полёте, дубликат
   * не уходит: свежий текст отправится после ответа. Ответ применяется,
   * только если новее набранного нет — поздний ответ старой правки не
   * затирает новые нажатия. Неудача возвращает текст в очередь: следующий
   * flush попробует снова.
   */
  function send(itemId: string): Promise<void> {
    const state = stateFor(itemId)

    if (state.inFlight !== null)
      return state.inFlight.then(() => send(itemId))

    if (state.pending === null)
      return Promise.resolve()

    const text = state.pending

    state.pending = null

    const generation = state.generation

    const settled = (async () => {
      try {
        const item = await options.save(itemId, text)

        // discard во время запроса снимает правку: ответ прошлого
        // поколения уже не возвращает откатанный текст.
        if (state.pending === null && state.generation === generation && !disposed)
          options.onSaved?.(item)
      }
      catch (cause) {
        // Откатанная правка не воскресает и не жалуется на сеть: ошибку
        // покажет только актуальное поколение.
        if (state.generation !== generation)
          return

        if (state.pending === null)
          state.pending = text

        options.onError?.(itemId, cause)
      }
    })()

    const flight = settled.then(() => {
      state.inFlight = null
    })

    state.inFlight = flight

    // Набранный во время запроса текст уходит следом; тот же текст после
    // неудачи сам не повторяется — ждёт следующего flush.
    return flight.then(() => {
      if (state.pending !== null && state.pending !== text)
        return send(itemId)

      return Promise.resolve()
    })
  }

  return {
    schedule(itemId: string, text: string): void {
      const state = stateFor(itemId)

      state.pending = text

      debouncerFor(itemId).run(() => void send(itemId))
    },

    async flushItem(itemId: string): Promise<void> {
      debouncers.get(itemId)?.cancel()

      await send(itemId)
    },

    discard(itemId: string): void {
      debouncerFor(itemId).cancel()

      const state = stateFor(itemId)

      state.pending = null
      state.generation++
    },

    async flush(): Promise<void> {
      for (const debouncer of debouncers.values())
        debouncer.cancel()

      await Promise.all([...states.keys()].map(itemId => send(itemId)))
    },

    dispose(): void {
      for (const debouncer of debouncers.values())
        debouncer.cancel()

      disposed = true
    },
  }
}
