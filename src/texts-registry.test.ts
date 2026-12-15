import type { BilingualText } from '@/model'
import { describe, expect, it } from 'bun:test'
import { FILE_PROBLEM_TEXTS } from '@/file/texts'
import { CONFLICT_TEXTS, FIELD_RULE_TEXTS, NOT_FOUND_TEXTS } from '@/model/texts'
import { TEXTS as BROKEN_TASKS_TEXTS } from '@/modules/summary/components/broken-tasks.texts'
import { TEXTS as CARD_MENU_TEXTS } from '@/modules/summary/components/card-menu.texts'
import { TEXTS as GRAPH_SWITCH_TEXTS } from '@/modules/summary/components/graph-switch.texts'
import { TEXTS as NEW_TASK_MODAL_TEXTS } from '@/modules/summary/components/new-task/new-task-modal.texts'
import { TEXTS as PROFILE_POPOVER_TEXTS } from '@/modules/summary/components/profile-popover.texts'
import { TEXTS as SORT_SWITCH_TEXTS } from '@/modules/summary/components/sort-switch.texts'
import { TEXTS as STATUS_TABS_TEXTS } from '@/modules/summary/components/status-tabs.texts'
import { TEXTS as SUMMARY_FILTERS_TEXTS } from '@/modules/summary/components/summary-filters.texts'
import { TEXTS as TASK_CARD_TEXTS } from '@/modules/summary/components/task-card.texts'
import { FAILED_TEXTS, MENU_TEXTS, TRANSITIONS, UNDO_TEXTS } from '@/modules/summary/composables/card-transitions'
import { TEXTS as OPEN_SUMMARY_NUMBER_TEXTS } from '@/modules/summary/composables/open-summary-number'
import { TEXTS as SUMMARY_PAGE_TEXTS } from '@/modules/summary/pages/summary-page.texts'
import { STATUS_BY_VALUE } from '@/modules/summary/statuses'
import { TEXTS as RELATIONS_PANEL_TEXTS } from '@/modules/tasks/components/context/RelationsPanel.texts'
import { TEXTS as RELATION_EXPLANATION_TEXTS } from '@/modules/tasks/composables/relation-explanation'
import { COMMAND_NAMES } from '@/navigation/commands.texts'
import { ENTRY_POINT_TEXTS } from '@/navigation/entry-point-texts'
import { TEXTS as SETTINGS_TEXTS } from '@/settings-tab.texts'
import { TEXTS as TOAST_TEXTS } from '@/shared/ui/toast/toast.texts'
import { TEXTS as SUMMARY_VIEW_TEXTS } from '@/views/summary-view.texts'

/**
 * Тест-обход реестров текстов (ADR 0008, ADR 0014): каждая таблица
 * двуязычная, у каждого ключа есть `ru` и `en`, обе непустые и разные —
 * случайное совпадение или недоперевод падают здесь. Новая таблица
 * попадает в список импортов и в один из списков ниже; вычисляемые
 * подписи — функции с `Locale` — таблицами не считаются и проверяются
 * тестами своих поверхностей. Подписи команд (`COMMAND_NAMES`,
 * `navigation/commands.texts.ts`) обходятся здесь; сама таблица команд
 * (`TASK_CONTEXT_COMMANDS` в `commands.ts`) — подписи вместе с правилами
 * «когда молчать», её модуль тянет Obsidian, и её обход остаётся в
 * `commands.test.ts`, где `obsidian` и так подменяется.
 */

/** Таблицы «ключ → текст на двух языках». */
const TABLES: Array<[string, Record<string, BilingualText>]> = [
  ['model: FIELD_RULE_TEXTS', FIELD_RULE_TEXTS],
  ['model: CONFLICT_TEXTS', CONFLICT_TEXTS],
  ['model: NOT_FOUND_TEXTS', NOT_FOUND_TEXTS],
  ['file: FILE_PROBLEM_TEXTS', FILE_PROBLEM_TEXTS],
  ['shell: ENTRY_POINT_TEXTS', ENTRY_POINT_TEXTS],
  ['shell: вид сводки', SUMMARY_VIEW_TEXTS],
  ['shell: настройки', SETTINGS_TEXTS],
  ['navigation: имена команд', COMMAND_NAMES],
  ['shared/ui: тост', TOAST_TEXTS],
  ['summary: SortSwitch', SORT_SWITCH_TEXTS],
  ['summary: GraphSwitch', GRAPH_SWITCH_TEXTS],
  ['summary: StatusTabs', STATUS_TABS_TEXTS],
  ['summary: CardMenu', CARD_MENU_TEXTS],
  ['summary: SummaryFilters', SUMMARY_FILTERS_TEXTS],
  ['summary: TaskCard', TASK_CARD_TEXTS],
  ['summary: ProfilePopover', PROFILE_POPOVER_TEXTS],
  ['summary: BrokenTasks', BROKEN_TASKS_TEXTS],
  ['summary: NewTaskModal', NEW_TASK_MODAL_TEXTS],
  ['summary: SummaryPage', SUMMARY_PAGE_TEXTS],
  ['summary: переходы по номеру', OPEN_SUMMARY_NUMBER_TEXTS],
  ['tasks: пояснение связи', RELATION_EXPLANATION_TEXTS],
  ['tasks: вкладка «Связи»', RELATIONS_PANEL_TEXTS],
  ['summary: «Отменить» перехода', { undo: UNDO_TEXTS }],
  ['summary: запасной текст перехода', { failed: FAILED_TEXTS }],
  ['summary: меню «⋯»', MENU_TEXTS],
  ['summary: тосты переходов', Object.fromEntries(Object.entries(TRANSITIONS).map(([kind, transition]) => [kind, transition.toast]))],
]

/** Одна запись таблицы: оба языка есть, непустые и разные. */
function expectBilingual(name: string, text: BilingualText): void {
  expect(text, `${name}: ключ без текста`).toBeDefined()
  expect(text.ru, `${name}: пустой ru`).not.toBe('')
  expect(text.en, `${name}: пустой en`).not.toBe('')
  expect(text.ru.trim(), `${name}: пустой ru`).not.toBe('')
  expect(text.en.trim(), `${name}: пустой en`).not.toBe('')
  expect(text.ru, `${name}: ru совпал с en`).not.toBe(text.en)
}

describe('реестры текстов — каждая таблица двуязычная', () => {
  for (const [name, table] of TABLES) {
    it(name, () => {
      const keys = Object.keys(table)
      expect(keys.length, `${name}: пустая таблица`).toBeGreaterThan(0)
      for (const key of keys)
        expectBilingual(`${name}.${key}`, table[key]!)
    })
  }

  it('summary: STATUS_BY_VALUE — подписи, единственные числа и мета-подписи', () => {
    for (const [value, status] of Object.entries(STATUS_BY_VALUE)) {
      expectBilingual(`statuses.${value}.label`, status.label)
      expectBilingual(`statuses.${value}.single`, status.single)
      if (status.meta !== null)
        expectBilingual(`statuses.${value}.meta`, status.meta)
    }
  })
})
