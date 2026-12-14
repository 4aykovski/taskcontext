import type { InjectionKey, Ref } from 'vue'
import { readonly, ref } from 'vue'

/**
 * Широкая раскладка вида (дизайн §2.4): от 1024px — два столбца, ниже —
 * один. Порог считается по ширине вида, не окна (решение спайка #3): вид
 * может занимать часть рабочей области, и панель контекста должна
 * появляться, когда помещается сам вид.
 */

/** Порог широкой раскладки страницы задачи (дизайн §2.4). */
export const WIDE_LAYOUT_MIN_WIDTH = 1024

/** Широкая ли раскладка при такой ширине контейнера. */
export function isWideWidth(width: number): boolean {
  return width >= WIDE_LAYOUT_MIN_WIDTH
}

/** Минимальная форма наблюдателя ширины, достаточная подписке (подставка в тестах). */
export interface WidthObserverLike {
  observe: (target: HTMLElement) => void
  disconnect: () => void
}

export type WidthObserverCtor = new (callback: (entries: Array<{ contentRect: { width: number } }>) => void) => WidthObserverLike

export interface WideLayoutHandle {
  /** Идёт ли сейчас широкая раскладка. */
  wide: Readonly<Ref<boolean>>
  /** Снимает подписку на смену ширины. */
  dispose: () => void
}

/**
 * Реактивная ширина по измерениям контейнера вида: стартовое значение —
 * текущая ширина, дальше — каждое событие наблюдателя. Наблюдатель
 * инжектится (в bun DOM нет); без него раскладка статична по текущей
 * ширине.
 */
export function createContainerWideLayout(
  container: HTMLElement,
  Observer?: WidthObserverCtor,
): WideLayoutHandle {
  const wide = ref(isWideWidth(container.clientWidth))

  if (Observer === undefined)
    return { wide: readonly(wide) as Readonly<Ref<boolean>>, dispose: () => {} }

  let observer: WidthObserverLike | null = null

  try {
    observer = new Observer((entries) => {
      const width = entries.at(-1)?.contentRect.width
      if (width !== undefined)
        wide.value = isWideWidth(width)
    })
    observer.observe(container)
  }
  catch {
    // Наблюдатель не завёлся: раскладка остаётся по стартовой ширине.
    observer = null
  }

  return {
    wide: readonly(wide) as Readonly<Ref<boolean>>,
    dispose: () => observer?.disconnect(),
  }
}

/** Ключ широкой раскладки: его provides монтирование вида. */
export const WIDE_LAYOUT_KEY: InjectionKey<Readonly<Ref<boolean>>> = Symbol('taskcontext-wide-layout')
