import type { BilingualText } from '@/model'

/** Тексты панели контекста страницы задачи (дизайн §2.4.3) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Имя панели и строки вкладок для скринридера. */
  aria: { ru: 'Контекст задачи', en: 'Task context' },
} satisfies Record<string, BilingualText>
