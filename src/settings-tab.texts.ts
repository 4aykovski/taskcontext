import type { BilingualText } from '@/model'

/**
 * Тексты вкладки настроек — на двух языках (ADR 0008) рядом со вкладкой;
 * строку для показа `display()` выбирает по языку Obsidian. Таблица — в
 * отдельном модуле без Obsidian: её читают вкладка и тест-обход реестров.
 */
export const TEXTS = {
  /** Название поля. */
  name: { ru: 'Папка для новых задач', en: 'Folder for new tasks' },
  /** Пояснение поля. */
  description: {
    ru: 'Заметки новых задач создаются в этой папке vault.',
    en: 'Notes for new tasks are created in this vault folder.',
  },
} satisfies Record<string, BilingualText>
