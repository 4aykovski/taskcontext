import type { Component, Ref, App as VueApp } from 'vue'
import { createApp, defineComponent, h, provide } from 'vue'
import { ROOT_CLASS } from '@/root'
import { Toast } from '@/shared/ui/toast'
import { createPortalHost, PORTAL_TARGET_KEY } from './portal'
import { WIDE_LAYOUT_KEY } from './wide-layout'

/**
 * Монтирование Vue в вид: корневой компонент без роутера — раскладка
 * контента без верхней панели «Поиск и команды» (в Obsidian её заменяют
 * команды и перехват открытия, ADR 0011), регион тостов приложения.
 * Экран вида — страница задачи (#13) или сводка (#14). Порталы reka-ui
 * уходят в контейнер вида (`./portal`), порог широкой раскладки приходит
 * снаружи — его меряет вид по корню страницы (`./wide-layout`).
 */

/** Опции монтирования: экран вида и реактивная ширина раскладки. */
export interface ViewScreenOptions {
  /** Экран вида: компонент страницы. */
  screen: Component
  /** Широкая раскладка: вид меряет свой контейнер и передаёт сюда. */
  wide: Readonly<Ref<boolean>>
  /** Дополнительный контекст вида (например, страница задачи — свой host). */
  extend?: (app: VueApp) => void
}

/** Смонтированный каркас вида: приложение и снятие. */
export interface ViewMount {
  app: VueApp
  /**
   * Корень страницы: граница контейнерных запросов (§2.4) — собственный
   * элемент внутри main, без его полей. Контейнерные запросы экрана
   * меряют его ширину, и по ней же вид ведёт широкую раскладку
   * (`./wide-layout`), чтобы вкладки и сетка переключались вместе.
   */
  pageRoot: HTMLElement
  destroy: () => void
}

/**
 * Монтирует каркас вида в контейнер. Контейнеру достаётся ROOT_CLASS (ADR
 * 0012: на нём токены темы и граница области стилей); фон вида — фон
 * Obsidian, каркас описывает только раскладку контента: max-width 1200px,
 * поля 24px (дизайн §2.1).
 */
export function mountViewScreen(container: HTMLElement, options: ViewScreenOptions): ViewMount {
  container.classList.add(ROOT_CLASS)

  // Порядок обязателен (решение спайка #3, регрессия — mount.test.ts):
  // хост порталов — сосед корня Vue. `app.mount` очищает контейнер
  // монтирования, поэтому хост внутри корня не пережил бы монтирование,
  // а Teleport остался бы без цели.
  const portal = createPortalHost(container)
  const vueRoot = document.createElement('div')
  container.appendChild(vueRoot)

  let pageRoot: HTMLElement | null = null

  const RootView = defineComponent({
    name: 'TaskContextViewRoot',
    setup() {
      provide(PORTAL_TARGET_KEY, portal.selector)
      provide(WIDE_LAYOUT_KEY, options.wide)

      return () => [
        h(
          'main',
          { class: 'mx-auto w-full max-w-[1200px] px-4 pt-4 pb-4 md:px-6 md:pt-6 md:pb-6' },
          // Граница контейнерных запросов (§2.4): «страница» без полей
          // main. По ней же вид меряет широкую раскладку — вкладки и
          // сетка переключаются по одной ширине.
          h('div', {
            class: '@container',
            ref: (el) => { pageRoot = el as HTMLElement },
          }, h(options.screen)),
        ),
        // Тосты — уровень приложения (дизайн §3.3): регион один на вид.
        h(Toast),
      ]
    },
  })

  const app = createApp(RootView)
  options.extend?.(app)
  app.mount(vueRoot)

  if (pageRoot === null)
    throw new Error('taskcontext: корень страницы не смонтировался')

  return {
    app,
    pageRoot,
    destroy: () => {
      app.unmount()
      portal.element.remove()
    },
  }
}
