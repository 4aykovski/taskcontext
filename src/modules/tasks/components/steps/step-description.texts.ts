import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'

/** Тексты описания шага (дизайн §2.4.2, тикет #26) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Приглашение у шага без текста. */
  addDescription: { ru: 'Добавить описание…', en: 'Add description…' },
  /** Плейсхолдер редактора описания. */
  editorPlaceholder: { ru: 'Что сделали, что выяснили, что мешает', en: 'What you did, what you learned, what gets in the way' },
  /** Отметка после успешного автосохранения (решения §2 п.3). */
  saved: { ru: 'Сохранено', en: 'Saved' },
} satisfies Record<string, BilingualText>

/** Имя кнопки свёрнутого предпросмотра: «Показать описание шага «{название}»» / “Show description of step “{title}””. */
export function showAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Показать описание шага «${title}»`, en: `Show description of step “${title}”` }, locale)
}

/** Имя кнопки у шага без текста: «Добавить описание шага «{название}»» / “Add description of step “{title}””. */
export function addAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Добавить описание шага «${title}»`, en: `Add description of step “${title}”` }, locale)
}

/** Имя редактора описания: «Описание шага «{название}»» / “Description of step “{title}””. */
export function editorAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Описание шага «${title}»`, en: `Description of step “${title}”` }, locale)
}
