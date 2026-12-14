import type { ViewMount } from './mount'
import { afterEach, describe, expect, it } from 'bun:test'
import { defineComponent, h, inject, ref, Teleport } from 'vue'
import { shimAttribute, shimChildren, shimDetached } from './dom.test-helpers'
import { mountViewScreen } from './mount'
import { PORTAL_TARGET_KEY } from './portal'

// Подставка DOM встаёт до первого теста через preload (bunfig.toml):
// bun выполняет все тестовые файлы в одном процессе, и Vue, кем бы он
// ни был загружен первым, запечатлевает document от подставки. Подменять
// модули здесь нельзя: bun держит общий реестр на процесс, и подмена
// тостов сломала бы тесты соседних файлов.

/**
 * Регрессия порядка монтирования (решение спайка #3): хост порталов —
 * сосед корня Vue, а не его потомок. `app.mount` очищает контейнер
 * монтирования (`container.textContent = ''`), и хост, вложенный в корень
 * до монтирования, гибнет до первого Teleport — подложки, тултипы и
 * диалоги остаются без цели («Failed to locate Teleport target»).
 */

/** Экран с Teleport в портал вида — то, что делает reka-ui. */
const PortalProbe = defineComponent({
  name: 'PortalProbe',
  setup() {
    const target = inject(PORTAL_TARGET_KEY)
    // Дети массивом: содержимое портала — узлы, перенесённые из корня Vue.
    return () => h(Teleport, { to: target }, [h('p', 'содержимое портала')])
  },
})

/** Монтирует каркас в контейнер документа подставки. */
function mountProbe(): { container: HTMLElement, handle: ViewMount } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const handle = mountViewScreen(container, { screen: PortalProbe, wide: ref(false) })
  return { container, handle }
}

/** Хост порталов среди детей контейнера: узел с пометкой порталов. */
function portalHostOf(container: HTMLElement): Element | undefined {
  return shimChildren(container).find(child => shimAttribute(child, 'data-taskcontext-portals') !== null)
}

const mounted: ViewMount[] = []

afterEach(() => {
  for (const handle of mounted.splice(0))
    handle.destroy()
})

describe('монтирование вида: хост порталов и корень Vue', () => {
  it('хост порталов — сосед корня Vue и живёт, пока жив вид', () => {
    const { container, handle } = mountProbe()
    mounted.push(handle)

    const host = portalHostOf(container)

    // Хост не вымыт app.mount и остался ребёнком контейнера вида.
    expect(host).toBeDefined()

    handle.destroy()
    // Вид закрыт — хост уходит вместе с ним.
    expect(shimDetached(host!)).toBe(true)
  })

  it('селектор портала резолвится в живой узел, Teleport рисует в него', () => {
    const { container } = mountProbe()

    const host = portalHostOf(container)

    // Так хост находит reka-ui: document.querySelector по селектору.
    expect(host).toBeDefined()
    expect(document.querySelector(`#${shimAttribute(host!, 'id')}`)).toBe(host!)

    // Содержимое Teleport действительно в хосте, а не в body.
    expect(shimChildren(host!).length).toBeGreaterThan(0)
    expect(host!.textContent).toContain('содержимое портала')
  })

  it('корень Vue и хост порталов не вложены друг в друга', () => {
    const { container } = mountProbe()

    const host = portalHostOf(container)

    // Хост должен существовать, прежде разговор о том, где он живёт.
    expect(host).toBeDefined()

    const hostInsideRoot = shimChildren(container).some((child) => {
      if (child === host)
        return false
      return shimChildren(child).some(grand => shimAttribute(grand, 'data-taskcontext-portals') !== null)
    })

    expect(hostInsideRoot).toBe(false)
  })
})
