import { describe, expect, it } from 'bun:test'
import { fakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { createViewSwitchSuppression, VIEW_SWITCH_WINDOW_MS } from './use-view-switch'

/**
 * Подавление событий смены вида: клик по переключателю двигает фокус, и
 * ни уход из пустого поля, ни `commit` с текстом не должны трогать
 * черновик в этом окне (решения §2 п.15).
 */

describe('createViewSwitchSuppression', () => {
  it('до клика ничего не подавляет', () => {
    const clock = fakeTimerClock()
    const suppression = createViewSwitchSuppression(clock)

    expect(suppression.suppressed()).toBe(false)
    expect(suppression.switching.value).toBe(false)
  })

  it('клик по переключателю подавляет события до конца окна', () => {
    const clock = fakeTimerClock()
    const suppression = createViewSwitchSuppression(clock)

    suppression.mark()

    expect(suppression.suppressed()).toBe(true)

    clock.advance(VIEW_SWITCH_WINDOW_MS - 1)

    expect(suppression.suppressed()).toBe(true)

    clock.advance(1)

    expect(suppression.suppressed()).toBe(false)
  })

  it('повторный клик продлевает окно', () => {
    const clock = fakeTimerClock()
    const suppression = createViewSwitchSuppression(clock)

    suppression.mark()

    clock.advance(VIEW_SWITCH_WINDOW_MS - 1)

    suppression.mark()

    clock.advance(VIEW_SWITCH_WINDOW_MS - 1)

    expect(suppression.suppressed()).toBe(true)
  })

  it('dispose снимает подавление и таймер', () => {
    const clock = fakeTimerClock()
    const suppression = createViewSwitchSuppression(clock)

    suppression.mark()

    suppression.dispose()

    expect(suppression.suppressed()).toBe(false)

    // Отменённый таймер не «оживает» позже.
    clock.advance(VIEW_SWITCH_WINDOW_MS)

    expect(suppression.suppressed()).toBe(false)
  })
})
