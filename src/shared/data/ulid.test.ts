import { describe, expect, it } from 'bun:test'
import { isTaskId } from '@/file'
import { createUlidGenerator, decodeUlidTime } from './ulid'

describe('Генератор ULID', () => {
  it('id — 26 символов Crockford base32 в верхнем регистре, как требует isTaskId', () => {
    const nextId = createUlidGenerator()

    for (let i = 0; i < 50; i++) {
      const id = nextId()
      expect(id).toHaveLength(26)
      expect(isTaskId(id)).toBe(true)
    }
  })

  it('время из первых десяти символов совпадает с часами генератора', () => {
    const moment = 1_766_000_000_000
    const nextId = createUlidGenerator({ now: () => moment })

    expect(decodeUlidTime(nextId())).toBe(moment)
  })

  it('в пределах одной миллисекунды id не повторяются — монотонный счётчик', () => {
    const nextId = createUlidGenerator({ now: () => 1_766_000_000_000 })

    const seen = new Set<string>()
    for (let i = 0; i < 5000; i++) {
      seen.add(nextId())
    }

    expect(seen.size).toBe(5000)
  })

  it('каждый следующий id не меньше предыдущего — порядок сортировки держится', () => {
    const nextId = createUlidGenerator()

    let previous = nextId()
    for (let i = 0; i < 200; i++) {
      const id = nextId()
      expect(id >= previous).toBe(true)
      previous = id
    }
  })

  it('после скачка часов новые id идут с новым временем', () => {
    let moment = 1_766_000_000_000
    const nextId = createUlidGenerator({ now: () => moment })

    const first = nextId()
    moment += 5
    const second = nextId()

    expect(decodeUlidTime(first)).toBe(1_766_000_000_000)
    expect(decodeUlidTime(second)).toBe(1_766_000_000_005)
  })
})
