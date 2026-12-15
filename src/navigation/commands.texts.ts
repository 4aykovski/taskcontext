import type { BilingualText } from '@/model'

/**
 * Имена команд TaskContext (ADR 0008, §3.5) — таблица без Obsidian: её
 * читают таблица команд (`commands.ts`), лента и подсказка сводки, а
 * тест-обход реестров текстов не тянет Obsidian. Ключ — id команды без
 * префикса плагина.
 */
export const COMMAND_NAMES = {
  'open-summary': { ru: 'Открыть сводку', en: 'Open summary' },
  'open-graph': { ru: 'Открыть граф связей', en: 'Open relations graph' },
  'open-task': { ru: 'Открыть как задачу', en: 'Open as task' },
  'new-task': { ru: 'Создать задачу', en: 'New task' },
  'show-on-graph': { ru: 'Показать на графе', en: 'Show on graph' },
} satisfies Record<string, BilingualText>
