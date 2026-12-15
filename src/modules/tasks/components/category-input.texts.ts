import type { BilingualText } from '@/model'

/** Тексты поля «Категория» (дизайн §2.5) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Подпись поля. */
  label: { ru: 'Категория', en: 'Category' },
  /** Имя списка подсказок для скринридера. */
  listAria: { ru: 'Существующие категории', en: 'Existing categories' },
} satisfies Record<string, BilingualText>
