import type { BilingualText } from '@/model'

/**
 * Тексты вкладки «Связи» (ADR 0008): подписи, которые панель берёт из
 * таблицы, а не литералом в разметке. Пока — только подсказка иконной
 * кнопки «На графе» (тикет #18); остальные подписи вкладки переводит
 * половина B тикета #19 и её строки уйдут сюда же.
 */
export const TEXTS = {
  showOnGraph: { ru: 'На графе', en: 'Show on graph' },
} satisfies Record<string, BilingualText>
