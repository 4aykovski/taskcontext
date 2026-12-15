import { describe, expect, it } from 'bun:test'
import { isTaskId } from '@/file'
import { fixture, testId } from './test-helpers'

describe('fixture — тестовые зависимости', () => {
  it('суффикс счётчика в Crockford-base32: id проходят isTaskId на длинной серии', () => {
    const fx = fixture()
    const ids = Array.from({ length: 40 }, () => fx.deps.nextId())

    expect(ids.every(isTaskId)).toBe(true)
    expect(ids[18]).toBe(testId(18))
    expect(new Set(ids).size).toBe(ids.length)
  })
})
