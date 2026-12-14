import type { WidthObserverCtor } from './wide-layout'
import { describe, expect, it } from 'bun:test'
import { ref } from 'vue'
import { isWideWidth, observeWideLayout, WIDE_LAYOUT_MIN_WIDTH } from './wide-layout'

/** Подставка ResizeObserver: событие тест вызывает руками. */
class FakeResizeObserver {
  static last: FakeResizeObserver | null = null

  private readonly callback: (entries: Array<{ contentRect: { width: number } }>) => void

  private target: HTMLElement | null = null

  disconnected = false

  constructor(callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
    this.callback = callback
    FakeResizeObserver.last = this
  }

  observe(target: HTMLElement): void {
    this.target = target
  }

  disconnect(): void {
    this.disconnected = true
  }

  /** Граница изменила ширину: наблюдатель доставляет измерение, отключённый — молчит. */
  resize(width: number): void {
    if (!this.disconnected)
      this.callback([{ contentRect: { width } }])
  }

  observedTarget(): HTMLElement | null {
    return this.target
  }
}

/** Элемент с шириной: наблюдателю достаточно clientWidth. */
function element(width: number): HTMLElement {
  return { clientWidth: width } as HTMLElement
}

describe('порог широкой раскладки по ширине границы контейнерных запросов', () => {
  it('1024px и шире — широкая, ниже — узкая', () => {
    expect(isWideWidth(WIDE_LAYOUT_MIN_WIDTH)).toBe(true)
    expect(isWideWidth(WIDE_LAYOUT_MIN_WIDTH - 1)).toBe(false)
    expect(isWideWidth(800)).toBe(false)
  })

  it('стартовое значение — текущая ширина границы', () => {
    const wide = ref(false)
    observeWideLayout(element(1280), wide, FakeResizeObserver as unknown as WidthObserverCtor)
    expect(wide.value).toBe(true)

    const narrow = ref(true)
    observeWideLayout(element(900), narrow, FakeResizeObserver as unknown as WidthObserverCtor)
    expect(narrow.value).toBe(false)
  })

  it('измерение приходит событием наблюдателя, наблюдается сама граница', () => {
    const target = element(900)
    const wide = ref(false)
    observeWideLayout(target, wide, FakeResizeObserver as unknown as WidthObserverCtor)

    expect(wide.value).toBe(false)
    expect(FakeResizeObserver.last?.observedTarget()).toBe(target)

    FakeResizeObserver.last?.resize(1024)
    expect(wide.value).toBe(true)

    FakeResizeObserver.last?.resize(640)
    expect(wide.value).toBe(false)
  })

  it('снятие подписки отключает наблюдатель: ширина больше не меняет раскладку', () => {
    const wide = ref(false)
    const dispose = observeWideLayout(element(900), wide, FakeResizeObserver as unknown as WidthObserverCtor)

    dispose()
    expect(FakeResizeObserver.last?.disconnected).toBe(true)

    FakeResizeObserver.last?.resize(1440)
    expect(wide.value).toBe(false)
  })

  it('без наблюдателя раскладка статична по стартовой ширине', () => {
    const wide = ref(false)
    const dispose = observeWideLayout(element(1400), wide)

    expect(wide.value).toBe(true)
    expect(() => dispose()).not.toThrow()
  })
})
