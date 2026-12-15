import type { Locale } from '@/model'
import { resolveText } from '@/model'

/** Имя кнопки кружка завершения шага (дизайн §5.4) на двух языках (ADR 0008). */

/** «Завершить шаг «{название}»» / “Complete step “{title}””. */
export function completeAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Завершить шаг «${title}»`, en: `Complete step “${title}”` }, locale)
}
