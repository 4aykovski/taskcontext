import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'bun:test'

/**
 * Guard-тест конвенции «Тексты интерфейса» (ADR 0008, тикет 5.2): в
 * `<template>` компонентов не бывает кириллицы — тексты двуязычные, из
 * таблиц `TEXTS`. HTML-комментарии `<!-- -->` вырезаются: пояснения разметки
 * остаются по-русски. `src/shared/ui` не обходится: там генератор shadcn-vue
 * и единственный текст — aria `Toast.vue`, его таблица — соседний
 * `toast.texts.ts`.
 *
 * Список допущений — страницы задачи, которых ещё не коснулась половина B
 * тикета 5.2; после её перевода список пустеет: тест требует, чтобы каждое
 * допущение держало кириллицу, устаревшая строка списка падает сама.
 */

/** Задача-страница: файлы с русскими литералами в разметке до половины B. */
const PENDING_TASK_PAGE = [
  'modules/tasks/components/BackLink.vue',
  'modules/tasks/components/CategoryInput.vue',
  'modules/tasks/components/DateInput.vue',
  'modules/tasks/components/FocusBlock.vue',
  'modules/tasks/components/TagInput.vue',
  'modules/tasks/components/TaskActions.vue',
  'modules/tasks/components/TaskDetailsForm.vue',
  'modules/tasks/components/TaskFormFields.vue',
  'modules/tasks/components/context/LinksPanel.vue',
  'modules/tasks/components/context/NotesPanel.vue',
  'modules/tasks/components/context/PlanPanel.vue',
  'modules/tasks/components/context/QuestionsPanel.vue',
  'modules/tasks/components/context/RelationsPanel.vue',
  'modules/tasks/components/context/TaskContextPanel.vue',
  'modules/tasks/components/steps/ChainView.vue',
  'modules/tasks/components/steps/JournalView.vue',
  'modules/tasks/components/steps/NextStepInput.vue',
  'modules/tasks/components/steps/StepDescription.vue',
  'modules/tasks/components/steps/StepTitle.vue',
  'modules/tasks/components/steps/StepsSection.vue',
  'modules/tasks/components/steps/StepsViewSwitch.vue',
  'modules/tasks/pages/TaskPage.vue',
] as const

const CYRILLIC = /[\u0400-\u04FF]/

/** Корень теста — `src/`: обход идёт от него, пути в допущениях — без префикса. */
const SRC_ROOT = import.meta.dir

/** Все `.vue` вне `src/shared/ui`, пути относительно `src/`. */
function vueTemplates(): string[] {
  const files: string[] = []

  function walk(dir: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (path !== join(SRC_ROOT, 'shared/ui'))
          walk(path)
      }
      else if (entry.name.endsWith('.vue')) {
        files.push(path.slice(SRC_ROOT.length + 1))
      }
    }
  }

  walk(SRC_ROOT)
  return files.sort()
}

/** Кириллица в `<template>` после вырезания HTML-комментариев; null — блока нет. */
function templateCyrillic(relative: string): string | null {
  const source = readFileSync(join(SRC_ROOT, relative), 'utf8')
  const block = source.match(/<template>([\s\S]*)<\/template>/)
  if (block === null)
    return null

  const template = block[1]!.replace(/<!--[\s\S]*?-->/g, '')
  return CYRILLIC.test(template) ? template : null
}

describe('guard — в шаблонах компонентов нет кириллицы (тексты двуязычные, ADR 0008)', () => {
  it('все допущения ещё держат кириллицу: устаревшая строка списка падает сама', () => {
    for (const relative of PENDING_TASK_PAGE) {
      expect(templateCyrillic(relative), `допущение устарело, файл переведён: ${relative}`).not.toBeNull()
    }
  })

  it('вне допущений кириллицы в `<template>` нет', () => {
    const offenders = vueTemplates()
      .filter(relative => !(PENDING_TASK_PAGE as readonly string[]).includes(relative))
      .filter(relative => templateCyrillic(relative) !== null)

    expect(offenders).toEqual([])
  })
})
