import type { TooltipHold } from './use-tooltip-hold'
import type { FakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { describe, expect, it } from 'bun:test'
import { fakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { useTooltipHold } from './use-tooltip-hold'

/** Нажатие на триггер: подсказке важен только тип указателя. */
function pressOf(pointerType: string): { pointerType: string } {
  return { pointerType }
}

describe('use-tooltip-hold (подсказка удержанием на тач)', () => {
  it('удержание касания показывает подсказку через порог', () => {
    const clock = fakeTimerClock()
    const hint = useTooltipHold({ clock, holdMs: 500 })

    hint.press(pressOf('touch'))
    clock.advance(499)
    expect(hint.open.value).toBe(false)

    clock.advance(1)
    expect(hint.open.value).toBe(true)
  })

  it('короткое касание подсказку не показывает и действие не подавляет', () => {
    const clock = fakeTimerClock()
    const hint = useTooltipHold({ clock, holdMs: 500 })

    hint.press(pressOf('touch'))
    hint.release()
    clock.advance(1000)

    expect(hint.open.value).toBe(false)
    expect(hint.consumeClick()).toBe(false)
  })

  it('нажатие мышью подсказку не открывает', () => {
    const clock = fakeTimerClock()
    const hint = useTooltipHold({ clock, holdMs: 500 })

    hint.press(pressOf('mouse'))
    clock.advance(1000)

    expect(hint.open.value).toBe(false)
    expect(hint.consumeClick()).toBe(false)
  })

  it('клик, завершивший удержание, подавляется один раз', () => {
    const clock = fakeTimerClock()
    const hint = useTooltipHold({ clock, holdMs: 500 })

    hint.press(pressOf('touch'))
    clock.advance(500)

    expect(hint.open.value).toBe(true)
    expect(hint.consumeClick()).toBe(true)
    // Действие выполняется только по обычному клику: метка одноразовая.
    expect(hint.consumeClick()).toBe(false)
  })

  it('повторные касания после подсказки снова выполняют действие', () => {
    const clock = fakeTimerClock()
    const hint = useTooltipHold({ clock, holdMs: 500 })

    hint.press(pressOf('touch'))
    clock.advance(500)
    hint.consumeClick()

    // Второе касание — короткое: подсказка не мешает нажатию.
    hint.press(pressOf('touch'))
    hint.release()

    expect(hint.consumeClick()).toBe(false)
  })

  it('закрытие снимает подсказку и запланированное удержание', () => {
    const clock = fakeTimerClock()
    const hint = useTooltipHold({ clock, holdMs: 500 })

    hint.press(pressOf('touch'))
    clock.advance(500)
    hint.close()
    expect(hint.open.value).toBe(false)

    // Запланированное удержание тоже снято: таймер не откроет подсказку.
    hint.press(pressOf('touch'))
    hint.close()
    clock.advance(1000)
    expect(hint.open.value).toBe(false)
    expect(hint.consumeClick()).toBe(false)
  })

  it('повторное нажатие до порога снимает прежний таймер', () => {
    const clock: FakeTimerClock = fakeTimerClock()
    const hint: TooltipHold = useTooltipHold({ clock, holdMs: 500 })

    hint.press(pressOf('touch'))
    hint.press(pressOf('touch'))
    hint.release()
    clock.advance(1000)

    expect(clock.timers[0]?.cancelled).toBe(true)
    expect(hint.open.value).toBe(false)
  })

  it('порог по умолчанию — 500 мс', () => {
    const clock = fakeTimerClock()
    const hint = useTooltipHold({ clock })

    hint.press(pressOf('touch'))

    expect(clock.timers[0]?.delayMs).toBe(500)
  })
})
