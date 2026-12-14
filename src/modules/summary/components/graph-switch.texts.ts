import type { BilingualText } from '@/model'

/** Тексты переключателя «Сводка | Граф» (§2.2 п. 1, ADR 0013) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Подпись группы для скринридера. */
  switchAria: { ru: 'Сводка или граф', en: 'Summary or graph' },
  /** Текущий экран: сводка. */
  summary: { ru: 'Сводка', en: 'Summary' },
  /** Глобальный граф Obsidian. */
  graph: { ru: 'Граф', en: 'Graph' },
} satisfies Record<string, BilingualText>
