import type { InjectionKey } from 'vue'

/**
 * Порталы reka-ui (подложки и содержимое тултипов, диалогов) монтируются
 * в отдельный контейнер внутри вида, а не в document.body: весь CSS
 * плагина живёт в `@scope (.taskcontext)` (src/styles.css), и перенесённое
 * в body теряет стили. Контейнер сам несёт ROOT_CLASS, поэтому стили
 * области действуют. Решение спайка #3, проверенное в Obsidian 1.15.1.
 */
export const PORTAL_TARGET_KEY: InjectionKey<string> = Symbol('taskcontext-portal-target')

/** Счётчик контейнеров портала: у каждого вида свой узел и свой селектор. */
let portalHostCounter = 0

/**
 * Создаёт контейнер порталов внутри корня вида и возвращает селектор для
 * provide: reka-ui ищет узел через `document.querySelector`.
 */
export function createPortalHost(root: HTMLElement): { element: HTMLElement, selector: string } {
  portalHostCounter += 1
  const element = document.createElement('div')
  element.classList.add('taskcontext')
  element.setAttribute('data-taskcontext-portals', '')
  element.id = `taskcontext-portals-${portalHostCounter}`
  root.appendChild(element)
  return { element, selector: `#${element.id}` }
}
