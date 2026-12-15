import type { BilingualText } from '@/model'

/** Тексты строки действий блока фокуса (дизайн §2.4.1) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Кнопка правки деталей: подпись и подсказка иконной кнопки. */
  edit: { ru: 'Изменить детали', en: 'Edit details' },
  /** Кнопка архивации: подпись и подсказка иконной кнопки. */
  archive: { ru: 'Архивировать', en: 'Archive' },
  /** Главное действие активной задачи. */
  complete: { ru: 'Завершить', en: 'Complete' },
  /** Главное действие завершённой задачи. */
  reopen: { ru: 'Вернуть в работу', en: 'Reopen' },
  /** Главное действие архивной задачи. */
  unarchive: { ru: 'Разархивировать', en: 'Unarchive' },
} satisfies Record<string, BilingualText>
