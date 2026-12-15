import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'bun:test'
import * as ts from 'typescript'

/**
 * Guard-тест конвенции «Тексты интерфейса» (ADR 0008, тикет 5.2) по двум
 * осям. В `<template>` компонентов не бывает кириллицы; в `<script>` тех же
 * компонентов и в `.ts` под `src/modules` и `src/views` кириллицы нет в
 * строковых литералах — тексты двуязычные, из таблиц `TEXTS`. Комментарии
 * (HTML и JS) остаются по-русски: это внутренние документы репозитория.
 * `src/shared/ui` не обходится: там генератор shadcn-vue и единственный
 * текст — aria `Toast.vue`, его таблица — соседний `toast.texts.ts`.
 *
 * Проверку литералов делает парсер TypeScript: тесты и fixture-данные
 * (`*.test.ts`) не обходятся, аргументы `console.*` и сообщения `Error` —
 * dev-сообщения, интерфейсу не видны.
 */

/** Страница задачи: пустой список держит тест на устаревшие допущения. */
const PENDING_TASK_PAGE: string[] = []

const CYRILLIC = /[\u0400-\u04FF]/

/** Корень теста — `src/`: обход идёт от него, пути в списках — без префикса. */
const SRC_ROOT = import.meta.dir

/** Все `.vue` вне `src/shared/ui`, пути относительно `src/`. */
function vueFiles(): string[] {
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

/** Все `.ts` под `src/modules` и `src/views` без тестов, пути относительно `src/`. */
function tsModuleFiles(): string[] {
  const roots = [join(SRC_ROOT, 'modules'), join(SRC_ROOT, 'views')]
  const files: string[] = []

  function walk(dir: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory())
        walk(path)
      else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') && !entry.name.endsWith('.d.ts'))
        files.push(path.slice(SRC_ROOT.length + 1))
    }
  }

  for (const root of roots)
    walk(root)

  return files.sort()
}

/**
 * Таблицы текстов вне `*.texts.ts`: поверхности без Obsidian держат таблицу
 * в своём файле (конвенция «Тексты интерфейса»); каждая — в тесте-обходе
 * `texts-registry.test.ts`. Список растёт вместе с `TABLES` там же.
 */
const TEXT_TABLE_FILES = [
  'file/texts.ts',
  'model/texts.ts',
  'modules/summary/statuses.ts',
  'modules/summary/composables/card-transitions.ts',
  'modules/summary/composables/open-summary-number.ts',
  'modules/tasks/composables/relation-delete.ts',
  'modules/tasks/composables/relation-explanation.ts',
  'modules/tasks/composables/relation-form.ts',
  'modules/tasks/composables/relation-roles.ts',
  'modules/tasks/composables/steps-counter.ts',
  'modules/tasks/composables/task-transitions.ts',
  'modules/tasks/composables/use-step-draft.ts',
] as const

/** Данные задач в тестах — не интерфейс: названия и шаги правит пользователь. */
const FIXTURE_FILES = [
  'modules/summary/composables/gateway.test-helpers.ts',
  'modules/tasks/composables/task-fixture.ts',
] as const

/** Файл, чья кириллица в литералах — сами двуязычные тексты или данные тестов. */
function isTextTableFile(relative: string): boolean {
  return relative.endsWith('.texts.ts')
    || relative.endsWith('errors.ts')
    || (TEXT_TABLE_FILES as readonly string[]).includes(relative)
    || (FIXTURE_FILES as readonly string[]).includes(relative)
}

/** Содержимое `<script>`-блоков SFC: разметку проверяет вторая половина теста. */
function scriptBlocks(relative: string): string {
  const source = readFileSync(join(SRC_ROOT, relative), 'utf8')
  return [...source.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(match => match[1]!).join('\n')
}

/** Виды литералов, из которых читается пользователь: строки и части шаблонов. */
const LITERAL_KINDS = new Set([
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
])

/** Аргументы `console.*` — dev-сообщения (AGENTS.md: консоль проверяет человек). */
function isConsoleCall(node: ts.Node): boolean {
  if (!ts.isCallExpression(node) && !ts.isNewExpression(node))
    return false

  const expression = node.expression
  return ts.isPropertyAccessExpression(expression)
    && ts.isIdentifier(expression.expression)
    && expression.expression.text === 'console'
}

/** Аргументы `Error` и его наследников — dev-инварианты, интерфейс их не показывает. */
function isErrorCall(node: ts.Node): boolean {
  if (!ts.isCallExpression(node) && !ts.isNewExpression(node))
    return false

  const expression = node.expression
  return ts.isIdentifier(expression) && expression.text.endsWith('Error')
}

/** Кириллические литералы с номерами строк: dev-сообщения вычитаются. */
function cyrillicLiterals(relative: string, code: string): string[] {
  const source = ts.createSourceFile(relative, code, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS)
  const found: string[] = []

  function visit(node: ts.Node, dev: boolean): void {
    const inDevMessage = dev || isConsoleCall(node) || isErrorCall(node)

    if (LITERAL_KINDS.has(node.kind)) {
      const text = (node as ts.StringLiteral).text
      if (!inDevMessage && CYRILLIC.test(text)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart())
        found.push(`${relative}:${line + 1}: ${JSON.stringify(text)}`)
      }
    }

    ts.forEachChild(node, child => visit(child, inDevMessage))
  }

  visit(source, false)
  return found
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
    const offenders = vueFiles()
      .filter(relative => !(PENDING_TASK_PAGE as readonly string[]).includes(relative))
      .filter(relative => templateCyrillic(relative) !== null)

    expect(offenders).toEqual([])
  })
})

describe('guard — в литералах `<script>` и `.ts` нет кириллицы (тексты двуязычные, ADR 0008)', () => {
  it('в `<script>` компонентов и модулях `src/modules`/`src/views` литералы двуязычные', () => {
    const offenders: string[] = []

    for (const relative of vueFiles()) {
      offenders.push(...cyrillicLiterals(relative, scriptBlocks(relative)))
    }

    for (const relative of tsModuleFiles()) {
      if (!isTextTableFile(relative))
        offenders.push(...cyrillicLiterals(relative, readFileSync(join(SRC_ROOT, relative), 'utf8')))
    }

    expect(offenders).toEqual([])
  })
})
