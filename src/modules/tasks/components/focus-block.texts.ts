import type { BilingualText } from '@/model'

/** Тексты блока фокуса в режиме чтения (дизайн §2.4.1) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Бейдж эпика в мета-строке. */
  epic: { ru: 'Эпик', en: 'Epic' },
  /** Метка просроченного дедлайна; цвет --danger сопровождает текст. */
  overdue: { ru: 'просрочено', en: 'overdue' },
} satisfies Record<string, BilingualText>
