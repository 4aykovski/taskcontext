import type { Locale } from '@/model'
import { resolveText } from '@/model'

/**
 * Имена кнопки-шеврона раскрытия описания шага (дизайн §2.4.2, §5.4) на
 * двух языках (ADR 0008): шеврон называет свой шаг, а не «описание шага»
 * вообще.
 */

/** Имя при раскрытом описании: «Скрыть описание шага «{название}»» / “Hide description of step “{title}””. */
export function hideAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Скрыть описание шага «${title}»`, en: `Hide description of step “${title}”` }, locale)
}

/** Имя при свёрнутом описании с текстом: «Показать описание шага «{название}»» / “Show description of step “{title}””. */
export function showAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Показать описание шага «${title}»`, en: `Show description of step “${title}”` }, locale)
}

/** Имя у шага без текста: «Добавить описание шага «{название}»» / “Add description of step “{title}””. */
export function addAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Добавить описание шага «${title}»`, en: `Add description of step “${title}”` }, locale)
}
