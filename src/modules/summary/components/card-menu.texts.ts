import type { BilingualText } from '@/model'

/** Тексты меню «⋯» карточки сводки (тикет #14) на двух языках (ADR 0008); подписи переходов — в `card-transitions.ts`. */
export const TEXTS = {
  /** Подпись кнопки меню для скринридера. */
  menuAria: { ru: 'Действия задачи', en: 'Task actions' },
} satisfies Record<string, BilingualText>
