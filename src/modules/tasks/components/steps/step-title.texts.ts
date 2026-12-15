import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'

/** Тексты названия шага с правкой в тексте (дизайн §2.4.2, §3.5) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Имя поля правки для скринридера. */
  titleAria: { ru: 'Название шага', en: 'Step title' },
} satisfies Record<string, BilingualText>

/** Имя кнопки названия: «Изменить название шага: {название}» / “Edit step title: {title}”. */
export function editAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Изменить название шага: ${title}`, en: `Edit step title: ${title}` }, locale)
}
