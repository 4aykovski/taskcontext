import type { DomainDeps } from './deps'

/**
 * Фикстуры тестов домена: часы с передвигаемой стрелкой и
 * детерминированная последовательность id. Настоящие часы и ULID-генератор
 * инжектирует #7 (контракт C5); тестам важна определённость значений,
 * а не форма идентификатора — поэтому суффикс здесь простой счётчик
 * в Crockford-base32.
 */

/** Начальный момент тестов и сдвиги от него на час — читаемые литералы. */
export const T0 = '2026-12-06T10:00:00.000Z'
export const T1 = '2026-12-06T11:00:00.000Z'
export const T2 = '2026-12-06T12:00:00.000Z'
export const T3 = '2026-12-06T13:00:00.000Z'
export const T4 = '2026-12-06T14:00:00.000Z'

/** Часы с передвигаемой стрелкой: операция читает `now`, тест двигает `set`. */
export interface TestClock {
  now: () => string
  set: (moment: string) => void
}

export function testClock(start: string): TestClock {
  let current = start
  return {
    now: () => current,
    set: (moment) => {
      current = moment
    },
  }
}

/** Префикс тестовых id: 20 символов Crockford-base32, как у ULID. */
const ID_PREFIX = '01ARZ3NDEKTSV4RRFFQ6'

/** Зависимости теста: часы со стрелкой и детерминированная последовательность id. */
export interface Fixture {
  deps: DomainDeps
  clock: TestClock
  /** Выданные к этому моменту id по порядку — для точных проверок. */
  ids: () => string[]
}

export function fixture(clockStart = T0): Fixture {
  const clock = testClock(clockStart)
  const issued: string[] = []
  const deps: DomainDeps = {
    now: () => clock.now(),
    nextId: () => {
      const id = `${ID_PREFIX}${issued.length.toString(32).toUpperCase().padStart(6, '0')}`
      issued.push(id)
      return id
    },
  }
  return { deps, clock, ids: () => issued }
}
