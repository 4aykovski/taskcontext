import type { FileProblemPlace, ParsedTaskFile } from './parse'
import type { Task } from '@/model'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'bun:test'
import { FIELD_RULE_TEXTS } from '@/model'
import { parseTaskFile } from './parse'
import { FILE_PROBLEM_TEXTS } from './texts'

/** Канонический файл — пример из ADR 0009, дословно. */
const ADR_EXAMPLE = readFileSync(new URL('./fixtures/adr-0009-example.md', import.meta.url), 'utf8')

/** Файл после правки свойств редактором Obsidian: блок-список тегов, другие формы времён, чужие ключ и раздел. */
const EDITOR_FILE = readFileSync(new URL('./fixtures/editor-rewritten.md', import.meta.url), 'utf8')

/** Меняет одну строку источника: ищет подстроку и заменяет строку целиком. */
function replaceLine(source: string, needle: string, replacement: string): string {
  const lines = source.split('\n')
  const index = lines.findIndex(line => line.includes(needle))
  if (index === -1)
    throw new Error(`строка не найдена: ${needle}`)
  lines[index] = replacement
  return lines.join('\n')
}

/** Убирает строку с подстрокой. */
function dropLine(source: string, needle: string): string {
  const lines = source.split('\n')
  const index = lines.findIndex(line => line.includes(needle))
  if (index === -1)
    throw new Error(`строка не найдена: ${needle}`)
  lines.splice(index, 1)
  return lines.join('\n')
}

/** Номер строки (с единицы) с подстрокой — ожидаемое место нарушений в строке. */
function lineOf(source: string, needle: string): number {
  const index = source.split('\n').findIndex(line => line.includes(needle))
  if (index === -1)
    throw new Error(`строка не найдена: ${needle}`)
  return index + 1
}

/** Сверяет результат разбора с документом без дочерних списков. */
function expectTaskHead(result: ParsedTaskFile, head: Partial<Task>): void {
  expect(result.broken).toBe(false)
  if (result.broken)
    return
  expect(result.task).toMatchObject(head)
}

/** Сверяет перечень проблем сломанного файла: место и двуязычный текст каждой. */
function expectProblems(result: ParsedTaskFile, expected: Array<{ place: FileProblemPlace, key: keyof typeof FILE_PROBLEM_TEXTS }>): void {
  expect(result.broken).toBe(true)
  if (!result.broken)
    return
  expect(result.problems).toEqual(
    expected.map(item => ({ place: item.place, text: FILE_PROBLEM_TEXTS[item.key] })),
  )
}

/** Сверяет перечень проблем, где тексты — нарушенные правила полей модели (ADR 0014). */
function expectRuleProblems(result: ParsedTaskFile, expected: Array<{ place: FileProblemPlace, rule: keyof typeof FIELD_RULE_TEXTS }>): void {
  expect(result.broken).toBe(true)
  if (!result.broken)
    return
  expect(result.problems).toEqual(
    expected.map(item => ({ place: item.place, text: FIELD_RULE_TEXTS[item.rule] })),
  )
}

describe('parseTaskFile — пример ADR 0009', () => {
  const result = parseTaskFile(ADR_EXAMPLE, 'TaskContext/Запуск интерфейса TaskContext v1.md')

  it('разбирается без нарушений', () => {
    expect(result.broken).toBe(false)
  })

  it('название — имя файла без .md', () => {
    expectTaskHead(result, { title: 'Запуск интерфейса TaskContext v1' })
  })

  it('свойства переносятся в поля документа с именами бывшего API', () => {
    expectTaskHead(result, {
      id: '01JHF3K5ZQ8WV0N7M2X4C9B6RD',
      status: 'active',
      category: 'TaskContext',
      tags: ['ui', 'a11y'],
      deadline: '2026-12-12',
      created_at: '2026-12-08T10:12:00Z',
      updated_at: '2026-12-14T09:41:00Z',
      completed_at: null,
      archived_at: null,
      relations: [],
    })
  })

  it('времена хранятся дословно, как прочитаны: s без секунд, c с секундами', () => {
    expect(result.broken).toBe(false)
    if (result.broken)
      return
    expect(result.task.steps[0]).toMatchObject({
      id: '01JHF3K5ZQ8WV0N7M2X4C9BR00',
      task_id: '01JHF3K5ZQ8WV0N7M2X4C9B6RD',
      title: 'Собрал референсы палетр',
      description: '',
      done: true,
      started_at: '2026-12-08T10:12Z',
      completed_at: '2026-12-10T18:40Z',
    })
    expect(result.task.steps[1]).toMatchObject({
      id: '01JHF3K5ZQ8WV0N7M2X4C9BS00',
      done: false,
      started_at: '2026-12-11T09:00Z',
      completed_at: null,
    })
  })

  it('описание шага — продолжение под строкой шага', () => {
    expect(result.broken).toBe(false)
    if (result.broken)
      return
    expect(result.task.steps[1].description).toBe('Сравнили линейную навигацию с палитрой команд.')
  })

  it('производные величины считаются, а не читаются из файла', () => {
    expectTaskHead(result, {
      current_step: { id: '01JHF3K5ZQ8WV0N7M2X4C9BS00', title: 'Описать поведение ↑↓ между группами' },
      steps_done: 1,
      open_questions: 1,
    })
    expect(result.broken).toBe(false)
    if (result.broken)
      return
    expect(result.task.steps.every(step => step.task_id === result.task.id)).toBe(true)
    expect(result.task.plan).toEqual([
      { id: '01JHF3K5ZQ8WV0N7M2X4C9BT00', text: 'Проверить с экранным диктором', position: 1 },
    ])
    expect(result.task.notes).toEqual([
      {
        id: '01JHF3K5ZQ8WV0N7M2X4C9BU00',
        text: 'Клавиатура на iOS не даёт фокус сразу в поле.',
        created_at: '2026-12-10T14:02Z',
        updated_at: '2026-12-10T14:02Z',
      },
    ])
    expect(result.task.links).toEqual([
      {
        id: '01JHF3K5ZQ8WV0N7M2X4C9BV00',
        url: 'https://www.shadcn-vue.com/',
        title: 'Command — shadcn-vue',
        created_at: '2026-12-09Z',
      },
    ])
    expect(result.task.questions).toEqual([
      {
        id: '01JHF3K5ZQ8WV0N7M2X4C9BW00',
        text: 'Что показывать при пустом вводе?',
        created_at: '2026-12-10Z',
        resolved: false,
        resolved_at: null,
      },
      {
        id: '01JHF3K5ZQ8WV0N7M2X4C9BX00',
        text: 'Нужен ли поиск по тексту заметок?',
        created_at: '2026-12-10Z',
        resolved: true,
        resolved_at: '2026-12-12Z',
      },
    ])
  })

  it('фокус — текст раздела Focus', () => {
    expectTaskHead(result, {
      focus: 'Пользователь открывает строку по Ctrl+K и находит задачу или команду.',
    })
  })
})

describe('parseTaskFile — название из пути', () => {
  it('берётся из последнего сегмента пути', () => {
    const result = parseTaskFile(ADR_EXAMPLE, 'Заметки/Проекты/Моя задача.md')
    expect(result.broken).toBe(false)
    if (!result.broken)
      expect(result.task.title).toBe('Моя задача')
  })

  it('имя без .md не теряет хвост', () => {
    const result = parseTaskFile(ADR_EXAMPLE, 'версия 1.2')
    expect(result.broken).toBe(false)
    if (!result.broken)
      expect(result.task.title).toBe('версия 1.2')
  })
})

describe('parseTaskFile — нарушения структуры', () => {
  it('нет свойств вовсе: маркер и обязательные ключи', () => {
    const result = parseTaskFile('# Просто заметка\n\nТекст.', 'Заметка.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'taskcontext' }, key: 'marker_missing' },
      { place: { kind: 'key', key: 'id' }, key: 'key_missing' },
      { place: { kind: 'key', key: 'status' }, key: 'key_missing' },
      { place: { kind: 'key', key: 'created' }, key: 'key_missing' },
      { place: { kind: 'key', key: 'updated' }, key: 'key_missing' },
    ])
    expect(result.broken).toBe(true)
    if (result.broken) {
      expect(result.id).toBeNull()
      expect(result.title).toBe('Заметка')
    }
  })

  it('маркер отсутствует', () => {
    const result = parseTaskFile(dropLine(ADR_EXAMPLE, 'taskcontext: task'), 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'taskcontext' }, key: 'marker_missing' },
    ])
  })

  it('маркер не task', () => {
    const result = parseTaskFile(replaceLine(ADR_EXAMPLE, 'taskcontext: task', 'taskcontext: note'), 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'taskcontext' }, key: 'marker_invalid' },
    ])
  })

  it('нет id: нарушение и сломанный результат без id', () => {
    const result = parseTaskFile(dropLine(ADR_EXAMPLE, 'id: 01JHF3K5ZQ8WV0N7M2X4C9B6RD'), 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'id' }, key: 'key_missing' },
    ])
    expect(result.broken).toBe(true)
    if (result.broken)
      expect(result.id).toBeNull()
  })

  it('id не ULID: нарушение, но сломанный результат помнит прочитанный id', () => {
    const result = parseTaskFile(replaceLine(ADR_EXAMPLE, 'id: 01JHF3K5ZQ8WV0N7M2X4C9B6RD', 'id: task-123'), 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'id' }, key: 'id_invalid' },
    ])
    expect(result.broken).toBe(true)
    if (result.broken)
      expect(result.id).toBe('task-123')
  })

  it('статус не из трёх значений', () => {
    const result = parseTaskFile(replaceLine(ADR_EXAMPLE, 'status: active', 'status: open'), 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'status' }, key: 'status_invalid' },
    ])
  })

  it('created не время', () => {
    const result = parseTaskFile(replaceLine(ADR_EXAMPLE, 'created: 2026-12-08T10:12:00Z', 'created: вчера'), 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'created' }, key: 'time_invalid' },
    ])
  })

  it('дедлайн не календарная дата', () => {
    const result = parseTaskFile(replaceLine(ADR_EXAMPLE, 'deadline: 2026-12-12', 'deadline: 2026-13-40'), 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'deadline' }, key: 'deadline_invalid' },
    ])
  })

  it('теги — не список', () => {
    const result = parseTaskFile(replaceLine(ADR_EXAMPLE, 'tags: [ui, a11y]', 'tags: 5'), 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'tags' }, key: 'tags_invalid' },
    ])
  })

  it('категория — не строка', () => {
    const result = parseTaskFile(replaceLine(ADR_EXAMPLE, 'category: TaskContext', 'category: 5'), 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'category' }, key: 'key_type' },
    ])
  })

  it('у строки шага нет комментария', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [x] Собрал референсы палетр <!--',
      '- [x] Собрал референсы палетр',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, '- [x] Собрал референсы палетр') }, key: 'comment_missing' },
    ])
  })

  it('в комментарии шага нет id', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [x] Собрал референсы палетр <!--',
      '- [x] Собрал референсы палетр <!-- s:2026-12-08T10:12Z c:2026-12-10T18:40Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, '- [x] Собрал референсы палетр') }, key: 'comment_id' },
    ])
  })

  it('в комментарии шага нет времени начала', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [x] Собрал референсы палетр <!--',
      '- [x] Собрал референсы палетр <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BR00 c:2026-12-10T18:40Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, '- [x] Собрал референсы палетр') }, key: 'comment_time' },
    ])
  })

  it('время в комментарии не читается', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [x] Собрал референсы палетр <!--',
      '- [x] Собрал референсы палетр <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BR00 s:когда-то c:2026-12-10T18:40Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, '- [x] Собрал референсы палетр') }, key: 'comment_time' },
    ])
  })

  it('строка шага без чекбокса', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [x] Собрал референсы палетр <!--',
      '- Собрал референсы палетр <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BR00 s:2026-12-08T10:12Z c:2026-12-10T18:40Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, '- Собрал референсы палетр') }, key: 'step_line' },
    ])
  })

  it('пункт плана — не нумерованная строка', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '1. Проверить с экранным диктором <!--',
      '- Проверить с экранным диктором <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BT00 -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Plan', line: lineOf(source, '- Проверить с экранным диктором') }, key: 'plan_line' },
    ])
  })

  it('заметка — не пункт списка', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- Клавиатура на iOS не даёт фокус сразу в поле. <!--',
      '1. Клавиатура на iOS не даёт фокус сразу в поле. <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BU00 c:2026-12-10T14:02Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Notes', line: lineOf(source, '1. Клавиатура на iOS не даёт фокус сразу в поле.') }, key: 'note_line' },
    ])
  })

  it('строка ссылки — не markdown-ссылка', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [Command — shadcn-vue](https://www.shadcn-vue.com/) <!--',
      '- shadcn-vue <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BV00 c:2026-12-09Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Links', line: lineOf(source, '- shadcn-vue') }, key: 'link_line' },
    ])
  })

  it('строка вопроса без чекбокса', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [ ] Что показывать при пустом вводе? <!--',
      '- Что показывать при пустом вводе? <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BW00 c:2026-12-10Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Questions', line: lineOf(source, '- Что показывать при пустом вводе?') }, key: 'question_line' },
    ])
  })

  it('выполненный шаг стоит после незавершённого: оба места в перечне', () => {
    const lines = ADR_EXAMPLE.split('\n')
    const done = lines.find(l => l.includes('Собрал референсы палетр'))
    const open = lines.find(l => l.includes('Описать поведение'))
    const source = lines.map(l => (l === done ? open! : l === open ? done! : l)).join('\n')
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, 'Описать поведение') }, key: 'chain_open_not_last' },
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, 'Собрал референсы палетр') }, key: 'chain_done_after_open' },
    ])
  })

  it('два незавершённых шага: нарушение у первого из них', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      'Сравнили линейную навигацию с палитрой команд.',
      '  Сравнили линейную навигацию с палитрой команд.\n- [ ] Третий шаг цепочки <!-- id:01JHF3K5ZQ8WV0N7M2X4C9C8AA s:2026-12-12T09:00Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, 'Описать поведение') }, key: 'chain_open_not_last' },
    ])
  })

  it('id ребёнка повторяется: нарушение у второй строки, даже в другом разделе', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '1. Проверить с экранным диктором <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BT00 -->',
      '1. Проверить с экранным диктором <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BR00 -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Plan', line: lineOf(source, 'Проверить с экранным диктором') }, key: 'duplicate_child_id' },
    ])
  })

  it('несколько нарушений собираются вместе', () => {
    const source = dropLine(ADR_EXAMPLE, 'status: active')
    const broken = replaceLine(source, 'deadline: 2026-12-12', 'deadline: скоро')
    const result = parseTaskFile(broken, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'key', key: 'status' }, key: 'key_missing' },
      { place: { kind: 'key', key: 'deadline' }, key: 'deadline_invalid' },
    ])
  })

  it('раздел плагина повторяется: нарушение с местом-разделом', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '## Plan',
      '## Steps\n\n- [ ] Ещё шаг <!-- id:01JHF3K5ZQ8WV0N7M2X4C9D9AA s:2026-12-12T09:00Z -->\n\n## Plan',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'section', section: 'Steps' }, key: 'section_repeated' },
    ])
  })

  it('чекбокс [x] у шага без времени завершения: нарушение', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [x] Собрал референсы палетр <!--',
      '- [x] Собрал референсы палетр <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BR00 s:2026-12-08T10:12Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, '- [x] Собрал референсы палетр') }, key: 'step_checkbox' },
    ])
  })

  it('чекбокс [ ] у шага со временем завершения: нарушение', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [ ] Описать поведение ↑↓ между группами <!--',
      '- [ ] Описать поведение ↑↓ между группами <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BS00 s:2026-12-11T09:00Z c:2026-12-12T10:00Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, '- [ ] Описать поведение') }, key: 'step_checkbox' },
    ])
  })

  it('чекбокс [x] у вопроса без времени решения: нарушение', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [x] Нужен ли поиск по тексту заметок? <!--',
      '- [x] Нужен ли поиск по тексту заметок? <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BX00 c:2026-12-10Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Questions', line: lineOf(source, '- [x] Нужен ли поиск') }, key: 'question_checkbox' },
    ])
  })

  it('чекбокс [ ] у вопроса со временем решения: нарушение', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [ ] Что показывать при пустом вводе? <!--',
      '- [ ] Что показывать при пустом вводе? <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BW00 c:2026-12-10Z r:2026-12-12Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectProblems(result, [
      { place: { kind: 'line', section: 'Questions', line: lineOf(source, '- [ ] Что показывать') }, key: 'question_checkbox' },
    ])
  })

  it('нечитаемое время завершения не добавляет чекбокс ни при [ ], ни при [x]', () => {
    const open = replaceLine(
      ADR_EXAMPLE,
      '- [ ] Описать поведение ↑↓ между группами <!--',
      '- [ ] Описать поведение ↑↓ между группами <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BS00 s:2026-12-11T09:00Z c:когда-то -->',
    )
    const openResult = parseTaskFile(open, 'Задача.md')
    expectProblems(openResult, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(open, 'Описать поведение') }, key: 'comment_time' },
    ])

    const done = replaceLine(
      ADR_EXAMPLE,
      '- [x] Собрал референсы палетр <!--',
      '- [x] Собрал референсы палетр <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BR00 s:2026-12-08T10:12Z c:когда-то -->',
    )
    const doneResult = parseTaskFile(done, 'Задача.md')
    expectProblems(doneResult, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(done, 'Собрал референсы палетр') }, key: 'comment_time' },
    ])
  })

  it('нечитаемое время решения не добавляет чекбокс ни при [ ], ни при [x]', () => {
    const open = replaceLine(
      ADR_EXAMPLE,
      '- [ ] Что показывать при пустом вводе? <!--',
      '- [ ] Что показывать при пустом вводе? <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BW00 c:2026-12-10Z r:когда-то -->',
    )
    const openResult = parseTaskFile(open, 'Задача.md')
    expectProblems(openResult, [
      { place: { kind: 'line', section: 'Questions', line: lineOf(open, 'Что показывать') }, key: 'comment_time' },
    ])

    const resolved = replaceLine(
      ADR_EXAMPLE,
      '- [x] Нужен ли поиск по тексту заметок? <!--',
      '- [x] Нужен ли поиск по тексту заметок? <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BX00 c:2026-12-10Z r:когда-то -->',
    )
    const resolvedResult = parseTaskFile(resolved, 'Задача.md')
    expectProblems(resolvedResult, [
      { place: { kind: 'line', section: 'Questions', line: lineOf(resolved, 'Нужен ли поиск') }, key: 'comment_time' },
    ])
  })
})

describe('parseTaskFile — устойчивость к чужому', () => {
  it('чужой текст внутри раздела Steps игнорируется без нарушений', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '## Plan',
      'Заметка на полях о шагах.\n\n## Plan',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expect(result.broken).toBe(false)
  })

  it('заголовки внутри ограждённого блока — текст фокуса, раздел не режется', () => {
    const focus = [
      'Текст перед блоком.',
      '',
      '```sh',
      '# установить зависимости',
      '## и подзаголовок тоже текст',
      'bun install',
      '```',
      '',
      'Текст после блока.',
    ].join('\n')
    const source = replaceLine(ADR_EXAMPLE, 'Пользователь открывает строку по Ctrl+K', focus)
    const result = parseTaskFile(source, 'Задача.md')
    expect(result.broken).toBe(false)
    if (!result.broken)
      expect(result.task.focus).toBe(focus)
  })

  it('незакрытый блок держит остаток раздела текстом', () => {
    const focus = [
      'Текст до блока.',
      '',
      '```sh',
      '# внутри блока',
      '## тоже текст',
      'Без закрытия до конца файла.',
    ].join('\n')
    const source = [
      '---',
      'taskcontext: task',
      'id: 01JHF3K5ZQ8WV0N7M2X4C9C8AB',
      'status: active',
      'created: 2026-12-08T10:12:00Z',
      'updated: 2026-12-08T10:12:00Z',
      '---',
      '',
      '## Focus',
      '',
      focus,
    ].join('\n')
    const result = parseTaskFile(source, 'Задача.md')
    expect(result.broken).toBe(false)
    if (!result.broken)
      expect(result.task.focus).toBe(focus)
  })

  it('чужой заголовок закрывает раздел: его строки не читаются как фокус', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '## Steps',
      '### Детали\n\nПосторонний текст под чужим заголовком.\n\n## Steps',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expect(result.broken).toBe(false)
    if (!result.broken) {
      expect(result.task.focus).toBe('Пользователь открывает строку по Ctrl+K и находит задачу или команду.')
    }
  })

  it('файл после редактора Obsidian: блок-список тегов и другие формы времён читаются', () => {
    const result = parseTaskFile(EDITOR_FILE, 'Встречи/Обсуждение формата.md')
    expect(result.broken).toBe(false)
    if (result.broken)
      return
    expect(result.task.title).toBe('Обсуждение формата')
    expect(result.task.tags).toEqual(['встречи', 'план'])
    expect(result.task.created_at).toBe('2026-12-08T10:12:00.500Z')
    expect(result.task.updated_at).toBe('2026-12-14T09:41:00+00:00')
    expect(result.task.steps[0].started_at).toBe('2026-12-11T09:00Z')
    expect(result.task.steps[0].completed_at).toBe('2026-12-11T10:00:00.250Z')
    expect(result.task.notes[0].created_at).toBe('2026-12-10T14:02:00.123Z')
    expect(result.task.steps[0].description).toBe('Первая строка описания.\nВторая строка с эмодзи 🎯.')
    expect(result.task.notes[0].text).toBe('Заметка на двух строках\nвторая строка заметки — кириллица и эмодзи ✅.')
  })

  it('ключи в кавычках читаются', () => {
    const source = replaceLine(ADR_EXAMPLE, 'category: TaskContext', `category: "Моя: категория"`)
    const result = parseTaskFile(source, 'Задача.md')
    expect(result.broken).toBe(false)
    if (!result.broken)
      expect(result.task.category).toBe('Моя: категория')
  })

  it('время в кавычках читается и хранится без кавычек', () => {
    const source = replaceLine(ADR_EXAMPLE, 'created: 2026-12-08T10:12:00Z', `created: '2026-12-08T10:12Z'`)
    const result = parseTaskFile(source, 'Задача.md')
    expect(result.broken).toBe(false)
    if (!result.broken)
      expect(result.task.created_at).toBe('2026-12-08T10:12Z')
  })
  it('кавычки и обратные слэши в кавычках раскрываются при чтении', () => {
    let source = replaceLine(ADR_EXAMPLE, 'category: TaskContext', 'category: "Встреча \\"у окна\\" и \\\\ слэш"')
    source = replaceLine(source, 'tags: [ui, a11y]', 'tags: ["a\\"b", back\\slash]')
    const result = parseTaskFile(source, 'Задача.md')
    expect(result.broken).toBe(false)
    if (!result.broken) {
      expect(result.task.category).toBe('Встреча "у окна" и \\ слэш')
      expect(result.task.tags).toEqual(['a"b', 'back\\slash'])
    }
  })

  it('необязательные ключи могут отсутствовать: документ получает null и пустые списки', () => {
    let source = dropLine(ADR_EXAMPLE, 'deadline: 2026-12-12')
    source = dropLine(source, 'category: TaskContext')
    source = dropLine(source, 'archived:')
    const result = parseTaskFile(source, 'Задача.md')
    expect(result.broken).toBe(false)
    expectTaskHead(result, { deadline: null, category: null, archived_at: null })
  })

  it('раздел может отсутствовать: списки пустые', () => {
    const source = dropLine(dropLine(ADR_EXAMPLE, '## Plan'), '1. Проверить с экранным диктором')
    const result = parseTaskFile(source, 'Задача.md')
    expect(result.broken).toBe(false)
    if (!result.broken)
      expect(result.task.plan).toEqual([])
  })
})
describe('parseTaskFile — правила полей модели при чтении (ADR 0014)', () => {
  it('название пусто: нарушение обязательности названия с местом-ключом', () => {
    const result = parseTaskFile(ADR_EXAMPLE, '.md')
    expectRuleProblems(result, [
      { place: { kind: 'key', key: 'title' }, rule: 'title_required' },
    ])
  })

  it('название длиннее 200: нарушение лимита названия', () => {
    const result = parseTaskFile(ADR_EXAMPLE, `${'К'.repeat(201)}.md`)
    expectRuleProblems(result, [
      { place: { kind: 'key', key: 'title' }, rule: 'title_max' },
    ])
  })

  it('фокус длиннее 2000: нарушение лимита фокуса', () => {
    const source = replaceLine(ADR_EXAMPLE, 'Пользователь открывает строку', 'Ф'.repeat(2001))
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'key', key: 'focus' }, rule: 'focus_max' },
    ])
  })

  it('категория длиннее 60: нарушение лимита категории', () => {
    const source = replaceLine(ADR_EXAMPLE, 'category: TaskContext', `category: ${'К'.repeat(61)}`)
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'key', key: 'category' }, rule: 'category_max' },
    ])
  })

  it('тег без буквы: нарушение правила тега', () => {
    const source = replaceLine(ADR_EXAMPLE, 'tags: [ui, a11y]', 'tags: [1984]')
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'key', key: 'tags' }, rule: 'tag_letter' },
    ])
  })

  it('название шага длиннее 300: нарушение лимита с местом-строкой шага', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [ ] Описать поведение ↑↓ между группами <!--',
      `- [ ] ${'Ш'.repeat(301)} <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BS00 s:2026-12-11T09:00Z -->`,
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, '01JHF3K5ZQ8WV0N7M2X4C9BS00') }, rule: 'step_title_max' },
    ])
  })

  it('название шага пусто: нарушение обязательности названия шага', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [ ] Описать поведение ↑↓ между группами <!--',
      '- [ ]   <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BS00 s:2026-12-11T09:00Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, '01JHF3K5ZQ8WV0N7M2X4C9BS00') }, rule: 'step_title_required' },
    ])
  })

  it('описание шага длиннее 10000: нарушение лимита описания', () => {
    const source = replaceLine(ADR_EXAMPLE, 'Сравнили линейную навигацию с палитрой команд.', `  ${'О'.repeat(10001)}`)
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Steps', line: lineOf(source, '- [ ] Описать поведение') }, rule: 'step_description_max' },
    ])
  })

  it('текст пункта плана пуст: нарушение обязательности', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '1. Проверить с экранным диктором <!--',
      '1.  <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BT00 -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Plan', line: lineOf(source, '01JHF3K5ZQ8WV0N7M2X4C9BT00') }, rule: 'plan_item_text_required' },
    ])
  })

  it('текст пункта плана длиннее 500: нарушение лимита', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '1. Проверить с экранным диктором <!--',
      `1. ${'П'.repeat(501)} <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BT00 -->`,
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Plan', line: lineOf(source, '01JHF3K5ZQ8WV0N7M2X4C9BT00') }, rule: 'plan_item_text_max' },
    ])
  })

  it('текст заметки пуст: нарушение обязательности', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- Клавиатура на iOS не даёт фокус сразу в поле. <!--',
      '-   <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BU00 c:2026-12-10T14:02Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Notes', line: lineOf(source, '01JHF3K5ZQ8WV0N7M2X4C9BU00') }, rule: 'note_text_required' },
    ])
  })

  it('текст заметки длиннее 5000: нарушение лимита', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- Клавиатура на iOS не даёт фокус сразу в поле. <!--',
      `- ${'Н'.repeat(5001)} <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BU00 c:2026-12-10T14:02Z -->`,
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Notes', line: lineOf(source, '01JHF3K5ZQ8WV0N7M2X4C9BU00') }, rule: 'note_text_max' },
    ])
  })

  it('адрес ссылки не http/https: нарушение правила адреса', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [Command — shadcn-vue](https://www.shadcn-vue.com/) <!--',
      '- [Command — shadcn-vue](ftp://www.shadcn-vue.com/) <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BV00 c:2026-12-09Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Links', line: lineOf(source, '01JHF3K5ZQ8WV0N7M2X4C9BV00') }, rule: 'link_url' },
    ])
  })

  it('название ссылки длиннее 200: нарушение лимита названия ссылки', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [Command — shadcn-vue](https://www.shadcn-vue.com/) <!--',
      `- [${'С'.repeat(201)}](https://www.shadcn-vue.com/) <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BV00 c:2026-12-09Z -->`,
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Links', line: lineOf(source, '01JHF3K5ZQ8WV0N7M2X4C9BV00') }, rule: 'link_title_max' },
    ])
  })

  it('текст вопроса пуст: нарушение обязательности', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [ ] Что показывать при пустом вводе? <!--',
      '- [ ]   <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BW00 c:2026-12-10Z -->',
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Questions', line: lineOf(source, '01JHF3K5ZQ8WV0N7M2X4C9BW00') }, rule: 'question_text_required' },
    ])
  })

  it('текст вопроса длиннее 500: нарушение лимита', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '- [ ] Что показывать при пустом вводе? <!--',
      `- [ ] ${'В'.repeat(501)} <!-- id:01JHF3K5ZQ8WV0N7M2X4C9BW00 c:2026-12-10Z -->`,
    )
    const result = parseTaskFile(source, 'Задача.md')
    expectRuleProblems(result, [
      { place: { kind: 'line', section: 'Questions', line: lineOf(source, '01JHF3K5ZQ8WV0N7M2X4C9BW00') }, rule: 'question_text_max' },
    ])
  })
})
