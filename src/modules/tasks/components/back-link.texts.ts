import type { BilingualText } from '@/model'

/** Тексты ссылки «← К сводке» (дизайн §2.1) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Подпись ссылки: слот по умолчанию. */
  label: { ru: 'К сводке', en: 'Back to summary' },
} satisfies Record<string, BilingualText>
