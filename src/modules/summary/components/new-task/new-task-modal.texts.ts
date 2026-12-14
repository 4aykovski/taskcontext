import type { BilingualText } from '@/model'

/** Тексты окна «Новая задача» (§2.5, тикет #14) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Заголовок окна. */
  title: { ru: 'Новая задача', en: 'New task' },
  /** Пояснение окна для скринридера. */
  description: {
    ru: 'Создайте задачу: название, фокус, категория, дедлайн и теги',
    en: 'Create a task: title, focus, category, deadline and tags',
  },
  /** Закрыть окно без создания. */
  cancel: { ru: 'Отмена', en: 'Cancel' },
  /** Кнопка создания. */
  create: { ru: 'Создать', en: 'Create' },
  /** Кнопка создания во время запроса. */
  creating: { ru: 'Создание…', en: 'Creating…' },
  /** Запасной текст ошибки, которую шлюз не объяснил сам. */
  failed: { ru: 'Не удалось создать задачу', en: 'Failed to create the task' },
} satisfies Record<string, BilingualText>
