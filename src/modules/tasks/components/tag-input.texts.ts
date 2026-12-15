import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'

/** Тексты чип-инпута тегов (дизайн §2.5) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Плейсхолдер поля нового тега. */
  placeholder: { ru: 'добавить тег', en: 'add tag' },
  /** Имя поля ввода для скринридера. */
  newTagAria: { ru: 'Новый тег', en: 'New tag' },
  /** Имя группы чипов-подсказок для скринридера. */
  suggestionsAria: { ru: 'Существующие теги', en: 'Existing tags' },
} satisfies Record<string, BilingualText>

/** Подпись кнопки удаления чипа: «Удалить тег {тег}» / “Delete tag {tag}”. */
export function removeTagAria(tag: string, locale: Locale): string {
  return resolveText({ ru: `Удалить тег ${tag}`, en: `Delete tag ${tag}` }, locale)
}
