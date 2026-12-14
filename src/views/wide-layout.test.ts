import type { WidthObserverCtor } from './wide-layout'
import { describe, expect, it } from 'bun:test'
import { createContainerWideLayout, isWideWidth, WIDE_LAYOUT_MIN_WIDTH } from './wide-layout'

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

  /** Контейнер изменил ширину: наблюдатель доставляет измерение, отключённый — молчит. */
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

describe('порог широкой раскладки по ширине вида', () => {
  it('1024px и шире — широкая, ниже — узкая', () => {
    expect(isWideWidth(WIDE_LAYOUT_MIN_WIDTH)).toBe(true)
    expect(isWideWidth(WIDE_LAYOUT_MIN_WIDTH - 1)).toBe(false)
    expect(isWideWidth(800)).toBe(false)
  })

  it('стартовое значение — текущая ширина контейнера', () => {
    const wide = createContainerWideLayout(element(1280), FakeResizeObserver as unknown as WidthObserverCtor)
    expect(wide.wide.value).toBe(true)

    const narrow = createContainerWideLayout(element(900), FakeResizeObserver as unknown as WidthObserverCtor)
    expect(narrow.wide.value).toBe(false)
  })

  it('измерение приходит событием наблюдателя, наблюдается сам контейнер', () => {
    const container = element(900)
    const handle = createContainerWideLayout(container, FakeResizeObserver as unknown as WidthObserverCtor)

    expect(handle.wide.value).toBe(false)
    expect(FakeResizeObserver.last?.observedTarget()).toBe(container)

    FakeResizeObserver.last?.resize(1024)
    expect(handle.wide.value).toBe(true)

    FakeResizeObserver.last?.resize(640)
    expect(handle.wide.value).toBe(false)
  })

  it('dispose отключает наблюдатель: ширина больше не меняет раскладку', () => {
    const handle = createContainerWideLayout(element(900), FakeResizeObserver as unknown as WidthObserverCtor)

    handle.dispose()
    expect(FakeResizeObserver.last?.disconnected).toBe(true)

    FakeResizeObserver.last?.resize(1440)
    expect(handle.wide.value).toBe(false)
  })

  it('без наблюдателя раскладка статична по стартовой ширине', () => {
    const handle = createContainerWideLayout(element(1400))

    expect(handle.wide.value).toBe(true)
    expect(() => handle.dispose()).not.toThrow()
  })
})
