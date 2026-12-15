import type { InjectionKey, Ref } from 'vue'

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

/**
 * Следит за шириной границы контейнерных запросов и пишет раскладку в
 * переданный ref. Граница — корень страницы из `mount.ts` (элемент с
 * `@container` внутри main без его полей): контейнерные запросы сетки
 * меряют ровно его, и вкладки переключаются по одной ширине с сеткой —
 * мерять `contentEl` нельзя, он шире на поля main и в 1024–1071px
 * раскладки расходились. Стартовое значение — текущая ширина границы,
 * дальше — каждое событие наблюдателя. Наблюдатель инжектится (в bun DOM
 * нет); без него раскладка статична по стартовой ширине. Возвращает
 * снятие подписки — вид зовёт его в `onClose`.
 */
export function observeWideLayout(
  target: HTMLElement,
  wide: Ref<boolean>,
  Observer?: WidthObserverCtor,
): () => void {
  // Стартовое значение — текущая ширина границы: раскладка верна сразу
  // после монтирования, до первого события наблюдателя.
  wide.value = isWideWidth(target.clientWidth)

  if (Observer === undefined)
    return () => {}

  let observer: WidthObserverLike | null = null

  try {
    observer = new Observer((entries) => {
      const width = entries.at(-1)?.contentRect.width
      if (width !== undefined)
        wide.value = isWideWidth(width)
    })
    observer.observe(target)
  }
  catch {
    // Наблюдатель не завёлся: раскладка остаётся по стартовой ширине.
    observer = null
  }

  return () => observer?.disconnect()
}

/** Ключ широкой раскладки: его provides монтирование вида. */
export const WIDE_LAYOUT_KEY: InjectionKey<Readonly<Ref<boolean>>> = Symbol('taskcontext-wide-layout')
