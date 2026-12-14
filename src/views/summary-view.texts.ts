import type { BilingualText } from '@/model'

/**
 * Заголовок вкладки сводки на двух языках (ADR 0008) — таблица в соседнем
 * модуле без Obsidian: вид сам импортирует Obsidian, и тест его не
 * импортирует. Префикс бренда «TaskContext: » не переводится.
 */
export const TEXTS = {
  /** Слово после префикса бренда. */
  title: { ru: 'сводка', en: 'Summary' },
} satisfies Record<string, BilingualText>
