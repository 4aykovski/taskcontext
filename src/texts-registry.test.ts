import type { BilingualText, Locale } from '@/model'
import type { PluralForms } from '@/shared/lib/dates'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'bun:test'
import { FILE_PROBLEM_TEXTS } from '@/file/texts'
import { CONFLICT_TEXTS, FIELD_RULE_TEXTS, NOT_FOUND_TEXTS } from '@/model/texts'
import { FAILED_TEXTS, MENU_TEXTS, TRANSITIONS, UNDO_TEXTS } from '@/modules/summary/composables/card-transitions'
import { TEXTS as OPEN_SUMMARY_NUMBER_TEXTS } from '@/modules/summary/composables/open-summary-number'
import { STATUS_BY_VALUE } from '@/modules/summary/statuses'
import { TEXTS as RELATION_DELETE_TEXTS } from '@/modules/tasks/composables/relation-delete'
import { TEXTS as RELATION_EXPLANATION_TEXTS } from '@/modules/tasks/composables/relation-explanation'
import { FALLBACK_TEXTS } from '@/modules/tasks/composables/relation-form'
import { DIRECTION_LABELS, MISSING_NEIGHBOUR_TEXTS, RELATION_TYPE_LABELS, ROLE_LABELS, ROLE_MARKS } from '@/modules/tasks/composables/relation-roles'
import { DONE_FORMS } from '@/modules/tasks/composables/steps-counter'
import { OPERATION_FAILED_MESSAGE } from '@/modules/tasks/composables/task-errors'
import { FAILED_TEXTS as TASK_FAILED_TEXTS, TRANSITIONS as TASK_TRANSITIONS, UNDO_TEXTS as TASK_UNDO_TEXTS } from '@/modules/tasks/composables/task-transitions'
import { TEXTS as STEP_DRAFT_TEXTS } from '@/modules/tasks/composables/use-step-draft'
import { TEXTS as TASK_PAGE_TEXTS } from '@/modules/tasks/pages/task-page.texts'
import { COMMAND_NAMES } from '@/navigation/commands.texts'
import { ENTRY_POINT_TEXTS } from '@/navigation/entry-point-texts'
import { TEXTS as SETTINGS_TEXTS } from '@/settings-tab.texts'
import { TEXTS as TOAST_TEXTS } from '@/shared/ui/toast/toast.texts'
import { TEXTS as SUMMARY_VIEW_TEXTS } from '@/views/summary-view.texts'

/**
 * Тест-обход реестров текстов (ADR 0008, ADR 0014): каждая таблица
 * двуязычная, у каждого ключа есть `ru` и `en`, обе непустые и разные —
 * случайное совпадение или недоперевод падают здесь.
 *
 * Модули текстов (`*.texts.ts` где угодно под `src/`) обход сам находит
 * по файлам и проверяет все их экспортированные таблицы: значения-объекты
 * с `ru` и `en` (в том числе
 * таблицы на один уровень вложенности, как `{ undo: …, failed: … }`);
 * вычисляемые подписи — функции с `Locale` — таблицами не считаются и
 * проверяются тестами своих поверхностей. Явный список остаётся только
 * для держателей таблиц, чьи файлы не `*.texts.ts` (`model/texts.ts`,
 * `file/texts.ts`, `statuses.ts`, `card-transitions.ts`,
 * `open-summary-number.ts`, `relation-*.ts`, `task-transitions.ts`,
 * `use-step-draft.ts`, `steps-counter.ts`, `task-errors.ts`,
 * `calendar.ts`, `dates.ts`) — и для особых форм: таблиц «язык → строки»
 * и отметок с `null`. Подписи команд (`COMMAND_NAMES`) — в `commands.texts.ts`,
 * их обход покрывает та же прогулка; сама таблица команд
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
  ['summary: переходы по номеру', OPEN_SUMMARY_NUMBER_TEXTS],
  ['summary: «Отменить» перехода', { undo: UNDO_TEXTS }],
  ['summary: запасной текст перехода', { failed: FAILED_TEXTS }],
  ['summary: меню «⋯»', MENU_TEXTS],
  ['summary: тосты переходов', Object.fromEntries(Object.entries(TRANSITIONS).map(([kind, transition]) => [kind, transition.toast]))],
  ['summary: STATUS_BY_VALUE — подписи', Object.fromEntries(Object.entries(STATUS_BY_VALUE).map(([value, status]) => [value, status.label]))],
  ['tasks: пояснение связи', RELATION_EXPLANATION_TEXTS],
  ['tasks: удаление связи', RELATION_DELETE_TEXTS],
  ['tasks: форма связи — запасные тексты', FALLBACK_TEXTS],
  ['tasks: типы связи', RELATION_TYPE_LABELS],
  ['tasks: роли в карточке связи', ROLE_LABELS],
  ['tasks: направления роли в форме', Object.fromEntries(Object.entries(DIRECTION_LABELS).flatMap(([type, sides]) => Object.entries(sides).map(([side, text]) => [`${type}.${side}`, text])))],
  ['tasks: пропавший сосед', { missing_neighbour: MISSING_NEIGHBOUR_TEXTS }],
  ['tasks: переходы статуса страницы', Object.fromEntries(Object.entries(TASK_TRANSITIONS).map(([kind, transition]) => [kind, transition.toast]))],
  ['tasks: «Отменить» перехода', { undo: TASK_UNDO_TEXTS }],
  ['tasks: запасной текст перехода', { failed: TASK_FAILED_TEXTS }],
  ['tasks: черновик завершения', STEP_DRAFT_TEXTS],
  ['tasks: запасной текст операции', { failed: OPERATION_FAILED_MESSAGE }],
  ['dates: слова-метки', { today: TODAY, tomorrow: TOMORROW, yesterday: YESTERDAY, ago: AGO }],
]

/** Таблицы «язык → список строк»: подписи календаря и меток дат. */
const LOCALIZED_STRING_TABLES: Array<[string, Record<Locale, readonly string[]>]> = [
  ['calendar: дни недели', WEEKDAYS],
  ['calendar: месяцы', CALENDAR_MONTHS],
  ['dates: месяцы', DATES_MONTHS],
]

/** Таблицы «язык → формы множественного числа». */
const PLURAL_FORM_TABLES: Array<[string, Record<Locale, PluralForms>]> = [
  ['dates: формы минуты', MINUTE_FORMS],
  ['dates: формы часа', HOUR_FORMS],
  ['dates: формы дня', DAY_FORMS],
  ['tasks: формы счётчика шагов', DONE_FORMS],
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
  it('обход находит модули *.texts.ts под src/', () => {
    expect(WALKED_MODULE_COUNT).toBeGreaterThan(30)
    expect(WALKED_TABLES.length).toBeGreaterThan(30)
  })

  it('в обходе есть таблица команд COMMAND_NAMES', () => {
    expect(WALKED_TABLES.some(([name]) => name.includes('commands.texts.ts'))).toBe(true)
  })

  for (const [name, table] of WALKED_TABLES) {
    it(`обход: ${name}`, () => {
      const keys = Object.keys(table)
      expect(keys.length, `${name}: пустая таблица`).toBeGreaterThan(0)
      for (const key of keys)
        expectBilingual(`${name}.${key}`, table[key]!)
    })
  }

  for (const [name, table] of TABLES) {
    it(name, () => {
      const keys = Object.keys(table)
      expect(keys.length, `${name}: пустая таблица`).toBeGreaterThan(0)
      for (const key of keys)
        expectBilingual(`${name}.${key}`, table[key]!)
    })
  }

  it('tasks: отметки ролей — null там, где отметки нет', () => {
    const entries = Object.entries(ROLE_MARKS)
    expect(entries.length).toBeGreaterThan(0)
    for (const [role, mark] of entries) {
      if (mark === null)
        continue
      expectBilingual(`ROLE_MARKS.${role}`, mark)
    }
  })

  it('summary: STATUS_BY_VALUE — единственные числа и мета-подписи', () => {
    for (const [value, status] of Object.entries(STATUS_BY_VALUE)) {
      expectBilingual(`statuses.${value}.single`, status.single)
      if (status.meta !== null)
        expectBilingual(`statuses.${value}.meta`, status.meta)
    }
  })

  for (const [name, table] of LOCALIZED_STRING_TABLES) {
    it(`${name} — обе локали с непустыми строками`, () => {
      const locales = Object.keys(table) as Locale[]
      expect(locales, `${name}: обе локали`).toEqual(expect.arrayContaining(['ru', 'en']))
      for (const locale of locales) {
        const labels = table[locale]!
        expect(labels.length, `${name}.${locale}: пустой список`).toBeGreaterThan(0)
        for (const label of labels)
          expect(label.trim(), `${name}.${locale}: пустая строка`).not.toBe('')
      }
    })
  }

  for (const [name, table] of PLURAL_FORM_TABLES) {
    it(`${name} — формы обеих локалей непустые`, () => {
      const locales = Object.keys(table) as Locale[]
      expect(locales, `${name}: обе локали`).toEqual(expect.arrayContaining(['ru', 'en']))
      for (const locale of locales) {
        const forms = table[locale]!
        expect(forms.one.trim(), `${name}.${locale}.one`).not.toBe('')
        expect(forms.many.trim(), `${name}.${locale}.many`).not.toBe('')
        if (forms.few !== undefined)
          expect(forms.few.trim(), `${name}.${locale}.few`).not.toBe('')
      }
    })
  }
})
