import type { BilingualText } from '@/model'

/** Тексты секции шагов (дизайн §2.4.2) на двух языках (ADR 0008); плейсхолдеры пустых строк общие для обоих видов. */
export const TEXTS = {
  /** Заголовок секции. */
  heading: { ru: 'Шаги', en: 'Steps' },
  /** Плейсхолдер первого шага: активная задача без шагов. */
  firstStepPlaceholder: { ru: 'Назовите первый шаг', en: 'Name the first step' },
  /** Плейсхолдер строки следующего шага в черновике завершения. */
  nextStepPlaceholder: { ru: 'Следующий шаг…', en: 'Next step…' },
} satisfies Record<string, BilingualText>
