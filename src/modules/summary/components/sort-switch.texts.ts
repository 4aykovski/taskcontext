import type { BilingualText } from '@/model'

/** Тексты переключателя сортировки сводки (§2.2 п. 3) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Подпись группы для скринридера. */
  sortAria: { ru: 'Сортировка задач', en: 'Task sorting' },
  /** Порядок по времени изменения — умолчание. */
  updated: { ru: 'Изменённые', en: 'Updated' },
  /** Порядок по дедлайну, по возрастанию. */
  deadline: { ru: 'Дедлайн', en: 'Deadline' },
} satisfies Record<string, BilingualText>
