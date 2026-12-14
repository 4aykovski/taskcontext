import type { FakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { fakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { hideToast, setToastClock, showToast, useToast } from './use-toast'

// Время инжектируется фейковыми часами (AGENTS.md): таймер тоста
// записывается и прокручивается вручную, глобальных подмен времени нет.
let clock: FakeTimerClock

beforeEach(() => {
  hideToast()
  clock = fakeTimerClock()
  setToastClock(clock)
})

afterEach(() => {
  setToastClock()
})

describe('use-toast', () => {
  it('показывает тост с сообщением', () => {
    const { toast } = useToast()

    showToast('Задача завершена')

    expect(toast.value?.message).toBe('Задача завершена')
    expect(toast.value?.actionLabel).toBeNull()
  })

  it('новый тост заменяет прежний — на экране один', () => {
    const { toast } = useToast()

    showToast('Задача завершена', { label: 'Отменить', action: () => {} })
    showToast('Задача возвращена в работу')

    expect(toast.value?.message).toBe('Задача возвращена в работу')
    expect(toast.value?.actionLabel).toBeNull()
  })

  it('скрывается сам через 5 секунд', () => {
    const { toast } = useToast()

    showToast('Задача завершена')
    expect(clock.timers[0]?.delayMs).toBe(5000)

    clock.advance(4999)
    expect(toast.value?.message).toBe('Задача завершена')

    clock.advance(1)
    expect(toast.value).toBeNull()
  })

  it('таймер прежнего тоста не скрывает новый', () => {
    const { toast } = useToast()

    showToast('Раз')
    clock.advance(3000)
    showToast('Два')
    // Прежний таймер снят при замене: к его сроку новый ещё на экране.
    expect(clock.timers[0]?.cancelled).toBe(true)
    clock.advance(2000)
    expect(toast.value?.message).toBe('Два')

    clock.advance(3000)
    expect(toast.value).toBeNull()
  })

  it('длительность инжектируется вместо стандартных 5 секунд', () => {
    const { toast } = useToast()

    showToast('Раз', undefined, 1500)
    expect(clock.timers[0]?.delayMs).toBe(1500)

    clock.advance(1499)
    expect(toast.value?.message).toBe('Раз')

    clock.advance(1)
    expect(toast.value).toBeNull()
  })

  it('замена тоста перезапускает таймер с новой длительностью', () => {
    const { toast } = useToast()

    showToast('Раз', undefined, 1500)
    clock.advance(1000)
    showToast('Два', undefined, 2500)
    // К сроку первого тоста второй ещё висит, его таймер идёт дальше.
    clock.advance(1500)
    expect(toast.value?.message).toBe('Два')

    clock.advance(1000)
    expect(toast.value).toBeNull()
  })

  it('действие исполняет колбэк и убирает тост', () => {
    const { toast, runAction } = useToast()
    let undone = false
    const undo = () => {
      undone = true
    }

    showToast('Задача завершена', { label: 'Отменить', action: undo })
    runAction()

    expect(undone).toBe(true)
    expect(toast.value).toBeNull()
  })

  it('закрытие убирает тост без исполнения действия', () => {
    const { toast, hide } = useToast()
    let undone = false
    const undo = () => {
      undone = true
    }

    showToast('Задача завершена', { label: 'Отменить', action: undo })
    hide()

    expect(undone).toBe(false)
    expect(toast.value).toBeNull()
    // Таймер скрытого тоста снят — тост не «возрождается».
    expect(clock.timers[0]?.cancelled).toBe(true)
  })

  it('действие без колбэка не падает', () => {
    const { runAction } = useToast()

    showToast('Задача в архиве')
    runAction()
  })
})
