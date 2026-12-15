import type { BilingualText } from '@/model'

/** Тексты полей форм задач (дизайн §2.4.1 и §2.5) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Подпись обязательного поля названия. */
  title: { ru: 'Название', en: 'Title' },
  /** Подпись поля цели. */
  focus: { ru: 'Фокус (цель)', en: 'Focus (goal)' },
  /** Плейсхолдер поля цели: подсказка дизайна. */
  focusPlaceholder: {
    ru: 'Чего хотите достичь и как поймёте, что готово',
    en: 'What you want to achieve and how you will know it is done',
  },
  /** Подпись поля тегов. */
  tags: { ru: 'Теги', en: 'Tags' },
} satisfies Record<string, BilingualText>
