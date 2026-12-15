import type { TimerClock } from './clock'
import { realTimerClock } from './clock'

/** Отложенный вызов: планирует, переносит и снимает колбэк. */
export interface Debouncer {
  /**
   * Планирует колбэк: каждый `run` переносит таймер, поэтому вызов
   * состоится только после паузы без новых `run`.
   */
  run: (callback: () => void) => void

  /** Снимает запланированный вызов; незапланированный — ничего не делает. */
  cancel: () => void
}

/**
 * Дебаунс на инжектируемых часах (AGENTS.md: время в тестах инжектируется):
 * часы подставляются при создании, приложение использует настоящие.
 */
export function createDebounce(delayMs: number, clock: TimerClock = realTimerClock): Debouncer {
  let handle: unknown = null

  function cancel(): void {
    if (handle !== null) {
      clock.clearTimeout(handle)

      handle = null
    }
  }

  return {
    run(callback: () => void): void {
      cancel()

      handle = clock.setTimeout(() => {
        handle = null

        callback()
      }, delayMs)
    },
    cancel,
  }
}
