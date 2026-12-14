import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'

/** Тексты фильтров сводки (§2.2 п. 4) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Подпись секции для скринридера. */
  filtersAria: { ru: 'Фильтры задач', en: 'Task filters' },
  /** Подпись группы категорий. */
  category: { ru: 'Категория', en: 'Category' },
  /** Сброс категории: без фильтра. */
  all: { ru: 'Все', en: 'All' },
  /** Подпись группы тегов. */
  tags: { ru: 'Теги', en: 'Tags' },
  /** Раскрытая лента тегов сворачивается обратно. */
  collapse: { ru: 'Свернуть', en: 'Collapse' },
} satisfies Record<string, BilingualText>

/** Кнопка спрятанных тегов: «+ ещё N» / «+ N more». */
export function moreTags(hidden: number, locale: Locale): string {
  return resolveText({ ru: `+ ещё ${hidden}`, en: `+ ${hidden} more` }, locale)
}
