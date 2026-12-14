/**
 * Часы планирования: единственная форма «время в тестах инжектируется»
 * (AGENTS.md). Приложение использует настоящие часы; тесты подменяют их
 * фейковыми из `clock.test-helpers`.
 */
export interface TimerClock {
  setTimeout: (callback: () => void, delayMs: number) => unknown
  clearTimeout: (handle: unknown) => void
}

export const realTimerClock: TimerClock = {
  setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimeout: handle => clearTimeout(handle as Parameters<typeof clearTimeout>[0]),
}
