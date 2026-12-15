import type { Locale } from '@/model'
import { resolveText } from '@/model'

/**
 * Имя кнопки-шеврона при раскрытом описании шага (дизайн §2.4.2, §5.4) на
 * двух языках (ADR 0008). Имена «Показать/Добавить описание шага» у шеврона
 * те же, что у свёрнутого предпросмотра описания, — живут в одном месте,
 * `step-description.texts.ts`.
 */

/** Имя при раскрытом описании: «Скрыть описание шага «{название}»» / “Hide description of step “{title}””. */
export function hideAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Скрыть описание шага «${title}»`, en: `Hide description of step “${title}”` }, locale)
}
