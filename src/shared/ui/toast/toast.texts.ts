import type { BilingualText } from '@/model'

/**
 * Тексты тоста на двух языках (ADR 0008) — таблица в соседнем модуле без
 * Obsidian, потому что тест не импортирует SFC: единственный текст в
 * `shared/ui`.
 */
export const TEXTS = {
  /** Подпись кнопки закрытия. */
  close: { ru: 'Закрыть уведомление', en: 'Dismiss notification' },
} satisfies Record<string, BilingualText>
