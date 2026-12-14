import type { BilingualText } from '@/model'

/**
 * Подписи точек входа ADR 0011 вне таблицы команд: лента и пункты
 * контекстного меню файла с маркером. «Как markdown» — ещё и кнопка в
 * заголовке вида задачи (`task-view.ts`). Таблица — в отдельном модуле без
 * Obsidian: её читают `main.ts`, вид задачи и тест-обход реестров текстов.
 */
export const ENTRY_POINT_TEXTS = {
  /** Лента: открывает сводку, как команда `open-summary`. */
  ribbon: { ru: 'Открыть сводку', en: 'Open summary' },
  /** Пункт меню файла: открыть задачу с интерфейсом TaskContext. */
  openAsTask: { ru: 'Как задача', en: 'As task' },
  /** Пункт меню файла и кнопка вида: обычный текст заметки. */
  openAsMarkdown: { ru: 'Как markdown', en: 'As markdown' },
} satisfies Record<string, BilingualText>
