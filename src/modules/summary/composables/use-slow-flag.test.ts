import type { TimerClock } from '@/shared/lib/clock'
import { describe, expect, it } from 'bun:test'
import { ref } from 'vue'
import { useSlowFlag } from './use-slow-flag'

/**
 * Фейковые часы: не тикают сами — тест решает, наступил ли порог, вызывая
 * сохранённый колбэк, и видит, взведён ли таймер.
 */
function fakeClock(): TimerClock & { fire: () => void, scheduled: boolean } {
  let callback: (() => void) | null = null

  return {
    setTimeout: (fire) => {
      callback = fire
      return Symbol('timer')
    },
    clearTimeout: () => {
      callback = null
    },
    get scheduled() {
      return callback !== null
    },
    fire: () => {
      callback?.()
    },
  }
}

describe('useSlowFlag — скелет после 300 мс', () => {
  it('не взводится сразу, только после порога', () => {
    const clock = fakeClock()
    const pending = ref(true)
    const visible = useSlowFlag(pending, 300, clock)

    expect(visible.value).toBe(false)
    expect(clock.scheduled).toBe(true)

    clock.fire()

    expect(visible.value).toBe(true)
  })

  it('снимается сразу, когда источник погас до порога', () => {
    const clock = fakeClock()
    const pending = ref(true)
    const visible = useSlowFlag(pending, 300, clock)

    pending.value = false

    expect(visible.value).toBe(false)
    expect(clock.scheduled).toBe(false)

    // Запоздавший таймер уже снят: «медленного» состояния не будет.
    clock.fire()

    expect(visible.value).toBe(false)
  })

  it('после показа скрывает состояние, как только загрузка кончилась', () => {
    const clock = fakeClock()
    const pending = ref(true)
    const visible = useSlowFlag(pending, 300, clock)

    clock.fire()

    expect(visible.value).toBe(true)

    pending.value = false

    expect(visible.value).toBe(false)
  })

  it('взводится заново при повторной загрузке', () => {
    const clock = fakeClock()
    const pending = ref(false)
    const visible = useSlowFlag(pending, 300, clock)

    pending.value = true
    clock.fire()

    expect(visible.value).toBe(true)

    pending.value = false
    pending.value = true

    expect(visible.value).toBe(false)
    expect(clock.scheduled).toBe(true)
  })
})
