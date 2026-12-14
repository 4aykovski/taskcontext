import type { TimerClock } from './clock'

/** Записанный таймер фейковых часов. */
export interface FakeTimer {
  delayMs: number
  at: number
  cancelled: boolean
  run: boolean
  callback: () => void
}

export interface FakeTimerClock extends TimerClock {
  timers: FakeTimer[]
  /** Продвигает время и запускает созревшие неотмененные таймеры. */
  advance: (ms: number) => void
}

/** Фейковые часы для тестов: время движется только вручную. */
export function fakeTimerClock(): FakeTimerClock {
  const timers: FakeTimer[] = []
  let now = 0

  return {
    timers,
    setTimeout(callback, delayMs) {
      const timer: FakeTimer = { delayMs, at: now + delayMs, cancelled: false, run: false, callback }
      timers.push(timer)
      return timer
    },
    clearTimeout(handle) {
      ;(handle as FakeTimer).cancelled = true
    },
    advance(ms) {
      now += ms
      for (const timer of [...timers]) {
        if (!timer.cancelled && !timer.run && timer.at <= now) {
          timer.run = true
          timer.callback()
        }
      }
    },
  }
}
