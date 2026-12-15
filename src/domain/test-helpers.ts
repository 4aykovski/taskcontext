import type { DomainDeps } from './deps'

/**
 * Фикстуры тестов домена: часы с передвигаемой стрелкой и
 * детерминированная последовательность id. Настоящие часы и ULID-генератор
 * приходят зависимостями от шлюза (#7); тестам важна определённость
 * значений, а не форма идентификатора — поэтому суффикс здесь простой
 * счётчик, закодированный по правилам id задачи (ADR 0009): цифры
 * Crockford-base32 без I, L, O, U проходят `isTaskId`.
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
export const ID_PREFIX = '01ARZ3NDEKTSV4RRFFQ6'

/** Алфавит Crockford-base32 без I, L, O, U — как в генераторе ULID шлюза. */
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** id теста по номеру: префикс и счётчик в Crockford-base32 с ведущими нулями. */
export function testId(value: number): string {
  let suffix = ''
  let rest = value
  do {
    suffix = CROCKFORD[rest % 32]! + suffix
    rest = Math.floor(rest / 32)
  } while (rest > 0)
  return ID_PREFIX + suffix.padStart(6, '0')
}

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
      const id = testId(issued.length)
      issued.push(id)
      return id
    },
  }
  return { deps, clock, ids: () => issued }
}
