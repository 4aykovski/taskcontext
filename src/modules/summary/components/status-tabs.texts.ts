import type { BilingualText } from '@/model'

/** Тексты вкладок статуса сводки (§2.2 п. 2) на двух языках (ADR 0008); подписи вкладок — в `statuses.ts`. */
export const TEXTS = {
  /** Подпись группы-радиогруппы для скринридера. */
  tabsAria: { ru: 'Статус задач', en: 'Task status' },
} satisfies Record<string, BilingualText>
