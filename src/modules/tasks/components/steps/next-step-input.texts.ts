import type { BilingualText } from '@/model'

/** Тексты пустой строки шага (дизайн §2.4.2) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Подсказка черновика под полем: `aria-describedby` и видимый текст. */
  hint: { ru: 'Ждёт названия следующего шага', en: 'Waiting for the next step name' },
} satisfies Record<string, BilingualText>
