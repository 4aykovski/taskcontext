import { describe, expect, it, mock } from 'bun:test'
import { fakeTimerClock } from './clock.test-helpers'
import { createDebounce } from './debounce'

describe('createDebounce', () => {
  it('зовёт колбэк один раз после паузы без новых run', () => {
    const clock = fakeTimerClock()

    const debouncer = createDebounce(180, clock)

    const callback = mock(() => {})

    debouncer.run(callback)
    clock.advance(179)
    expect(callback).toHaveBeenCalledTimes(0)

    clock.advance(1)
    expect(callback).toHaveBeenCalledTimes(1)
  })

  it('переносит таймер на каждом новом run — вызов только по последнему', () => {
    const clock = fakeTimerClock()

    const debouncer = createDebounce(180, clock)

    const first = mock(() => {})
    const second = mock(() => {})

    debouncer.run(first)
    clock.advance(100)

    debouncer.run(second)
    clock.advance(179)
    expect(first).toHaveBeenCalledTimes(0)
    expect(second).toHaveBeenCalledTimes(0)

    clock.advance(1)
    expect(first).toHaveBeenCalledTimes(0)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('cancel снимает запланированный вызов', () => {
    const clock = fakeTimerClock()

    const debouncer = createDebounce(180, clock)

    const callback = mock(() => {})

    debouncer.run(callback)
    debouncer.cancel()
    clock.advance(1000)
    expect(callback).toHaveBeenCalledTimes(0)
  })

  it('cancel без запланированного вызова не падает', () => {
    const clock = fakeTimerClock()

    const debouncer = createDebounce(180, clock)

    expect(() => debouncer.cancel()).not.toThrow()
  })
})
