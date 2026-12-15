import type { InjectionKey } from 'vue'
import { inject } from 'vue'
import { ROOT_CLASS } from '@/root'

/**
 * Порталы reka-ui (подложки и содержимое тултипов, диалогов) монтируются
 * в отдельный контейнер вида, а не в document.body: весь CSS плагина
 * живёт в `@scope (.taskcontext)` (src/styles.css), и перенесённое
 * в body теряет стили. Контейнер сам несёт ROOT_CLASS, поэтому стили
 * области действуют. Решение спайка #3, проверенное в Obsidian 1.15.1.
 *
 * Хост порталов обязан быть соседом корня Vue, а не его потомком:
 * `app.mount` очищает контейнер монтирования (`container.textContent
 * = ''`), и вложенный до монтирования хост гибнет до первого Teleport.
 * Живёт ровно столько, сколько жив вид: создаётся в `mountViewScreen`,
 * снимается в его `destroy` (`src/views/mount.test.ts` — регрессия).
 */
export const PORTAL_TARGET_KEY: InjectionKey<string> = Symbol('taskcontext-portal-target')

/** Счётчик контейнеров портала: у каждого вида свой узел и свой селектор. */
let portalHostCounter = 0

/**
 * Создаёт контейнер порталов рядом с будущим корнем вида и возвращает
 * селектор для provide: reka-ui ищет узел через `document.querySelector`.
 */
export function createPortalHost(root: HTMLElement): { element: HTMLElement, selector: string } {
  portalHostCounter += 1
  const element = document.createElement('div')
  element.classList.add(ROOT_CLASS)
  element.setAttribute('data-taskcontext-portals', '')
  element.id = `taskcontext-portals-${portalHostCounter}`
  root.appendChild(element)
  return { element, selector: `#${element.id}` }
}

/**
 * Селектор портала вида для общих компонентов (тултипы, диалоги
 * `src/shared/ui`): вне вида — body, иначе перенесённое не нарисуется
 * вовсе. Видам достаточно provide из `mountViewScreen`.
 */
export function usePortalTarget(): string {
  return inject(PORTAL_TARGET_KEY, 'body')
}
