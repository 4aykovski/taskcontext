import type { BilingualText } from '@/model'
import { COMMAND_NAMES } from './commands.texts'

/**
 * Подписи точек входа ADR 0011 вне таблицы команд: пункты контекстного
 * меню файла с маркером; «Как markdown» — ещё и кнопка в заголовке вида
 * задачи (`task-view.ts`). Таблица — в отдельном модуле без Obsidian: её
 * читают `main.ts`, вид задачи и тест-обход реестров текстов. Имя команды
 * для ленты — из `commands.texts.ts`, не своя строка.
 */
export const ENTRY_POINT_TEXTS = {
  /** Лента: открывает сводку подписью команды `open-summary`. */
  ribbon: COMMAND_NAMES['open-summary'],
  /** Пункт меню файла: открыть задачу с интерфейсом TaskContext. */
  openAsTask: { ru: 'Как задача', en: 'As task' },
  /** Пункт меню файла и кнопка вида: обычный текст заметки. */
  openAsMarkdown: { ru: 'Как markdown', en: 'As markdown' },
} satisfies Record<string, BilingualText>
