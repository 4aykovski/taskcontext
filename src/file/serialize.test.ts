import type { Task } from '@/model'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'bun:test'
import { parseTagsValue } from './frontmatter'
import { parseTaskFile } from './parse'
import { serializeTaskFile } from './serialize'

/** Канонический файл — пример из ADR 0009, дословно. */
const ADR_EXAMPLE = readFileSync(new URL('./fixtures/adr-0009-example.md', import.meta.url), 'utf8')

/** Файл после правки свойств редактором Obsidian. */
const EDITOR_FILE = readFileSync(new URL('./fixtures/editor-rewritten.md', import.meta.url), 'utf8')

/** Разбирает источник, требуя чистого результата. */
function parseOk(source: string, path: string): Task {
  const result = parseTaskFile(source, path)
  expect(result.broken).toBe(false)
  if (result.broken)
    throw new Error('файл должен разбираться')
  return result.task
}

/** Меняет одну строку источника. */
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

describe('serializeTaskFile — round-trip примера ADR 0009', () => {
  const task = parseOk(ADR_EXAMPLE, 'TaskContext/Запуск интерфейса TaskContext v1.md')
  const written = serializeTaskFile(task, ADR_EXAMPLE)

  it('не меняет файл побайтово', () => {
    expect(written).toBe(ADR_EXAMPLE)
  })

  it('parse → serialize → parse даёт тот же документ', () => {
    expect(parseOk(written, 'TaskContext/Запуск интерфейса TaskContext v1.md')).toEqual(task)
  })

  it('повторная запись того же документа даёт ту же строку', () => {
    const second = serializeTaskFile(parseOk(written, 'TaskContext/Запуск интерфейса TaskContext v1.md'), written)
    expect(second).toBe(written)
  })
})

describe('serializeTaskFile — ключи связей (ADR 0010)', () => {
  /** Пример ADR 0009 с дополнительным ключом связей в блочной форме. */
  const RELATION_FILE = ADR_EXAMPLE.replace(
    'epic: ["[[Запуск интерфейса TaskContext v1|нужна общая командная строка]]"]',
    'blocked_by:\n  - "[[Миграция платёжного вебхука]]"',
  )

  it('нетронутые ключи связей сохраняются дословно, включая блочную форму', () => {
    const task = parseOk(RELATION_FILE, 'TaskContext/Задача.md')
    expect(serializeTaskFile(task, RELATION_FILE)).toBe(RELATION_FILE)
  })

  it('правка документа не переписывает ключи связей в каноническую форму', () => {
    const task = parseOk(RELATION_FILE, 'TaskContext/Задача.md')
    const written = serializeTaskFile({ ...task, focus: 'Другая цель.', updated_at: '2026-12-14T10:00:00Z' }, RELATION_FILE)

    expect(written).toContain('blocked_by:\n  - "[[Миграция платёжного вебхука]]"')
    expect(written).toContain('Другая цель.')
  })
})

describe('serializeTaskFile — файл после редактора Obsidian', () => {
  it('чужие ключи, чужой раздел, преамбула и формы времён сохраняются побайтово', () => {
    const task = parseOk(EDITOR_FILE, 'Встречи/Обсуждение формата.md')
    expect(serializeTaskFile(task, EDITOR_FILE)).toBe(EDITOR_FILE)
  })

  it('правка документа переписывает только ключи и разделы плагина', () => {
    const task = parseOk(EDITOR_FILE, 'Встречи/Обсуждение формата.md')
    const edited: Task = {
      ...task,
      status: 'completed',
      focus: 'Новая цель задачи.',
      tags: ['новый-тег'],
      completed_at: '2026-12-15T10:00:00Z',
      updated_at: '2026-12-15T10:00:00Z',
    }
    const written = serializeTaskFile(edited, EDITOR_FILE)
    const lines = written.split('\n')

    expect(lines).toContain('status: completed')
    expect(lines).toContain('created: 2026-12-08T10:12:00.500Z')
    expect(lines).toContain('updated: 2026-12-15T10:00:00Z')
    expect(lines).toContain('completed: 2026-12-15T10:00:00Z')
    expect(lines).toContain('tags: [новый-тег]')
    expect(lines).toContain('source: web')
    expect(lines).toContain('blocked_by: ["[[Другая задача]]"]')
    expect(lines).toContain('Чужой текст до разделов.')
    expect(lines).toContain('Чужой раздел со свободным текстом.')
    expect(parseOk(written, 'Встречи/Обсуждение формата.md')).toEqual({ ...edited, title: 'Обсуждение формата' })
  })

  it('блок-список тегов переписывается на потоковый при изменении содержимого', () => {
    const task = parseOk(EDITOR_FILE, 'Встречи/Обсуждение формата.md')
    const written = serializeTaskFile({ ...task, tags: ['один', 'два'] }, EDITOR_FILE)
    expect(written).toContain('tags: [один, два]')
    expect(written).not.toContain('  - встречи')
  })
})

describe('serializeTaskFile — порядок и состав', () => {
  const SHUFFLED = [
    '---',
    'taskcontext: task',
    'id: 01JHF3K5ZQ8WV0N7M2X4C9D3AA',
    'status: active',
    'created: 2026-12-01T08:00:00Z',
    'updated: 2026-12-01T08:00:00Z',
    '---',
    '',
    '## Notes',
    '',
    '- Заметка <!-- id:01JHF3K5ZQ8WV0N7M2X4C9D4AA c:2026-12-01T09:00:00Z -->',
    '',
    '## Steps',
    '',
    '- [ ] Шаг <!-- id:01JHF3K5ZQ8WV0N7M2X4C9D5AA s:2026-12-01T08:30:00Z -->',
    '',
    '## Focus',
    '',
    'Цель.',
    '',
    '## Questions',
    '',
    '- [ ] Вопрос <!-- id:01JHF3K5ZQ8WV0N7M2X4C9D6AA c:2026-12-01T10:00:00Z -->',
    '',
    '## Plan',
    '',
    '1. Пункт <!-- id:01JHF3K5ZQ8WV0N7M2X4C9D7AA -->',
    '',
    '## Links',
    '',
    '- [Пример](https://example.com) <!-- id:01JHF3K5ZQ8WV0N7M2X4C9D8AA c:2026-12-01T11:00:00Z -->',
    '',
    '## Чужой',
    '',
    'Чужой раздел.',
    '',
  ].join('\n')

  it('разделы плагина выстраиваются в фиксированном порядке, чужой раздел остаётся после них', () => {
    const written = serializeTaskFile(parseOk(SHUFFLED, 'Задача.md'), SHUFFLED)
    const positions = ['## Focus', '## Steps', '## Plan', '## Notes', '## Links', '## Questions', '## Чужой']
      .map(name => written.indexOf(name))
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(parseOk(written, 'Задача.md')).toEqual(parseOk(SHUFFLED, 'Задача.md'))
    expect(serializeTaskFile(parseOk(written, 'Задача.md'), written)).toBe(written)
  })

  it('новый файл строится из пустого оригинала: все ключи и все разделы', () => {
    const task = parseOk(EDITOR_FILE, 'Встречи/Обсуждение формата.md')
    const fresh: Task = {
      ...task,
      id: '01JHF3K5ZQ8WV0N7M2X4C9D0AA',
      title: 'Новая задача',
      focus: '',
      category: null,
      tags: [],
      deadline: null,
      status: 'active',
      created_at: '2026-12-14T10:00:00Z',
      updated_at: '2026-12-14T10:00:00Z',
      completed_at: null,
      archived_at: null,
      current_step: null,
      steps_done: 0,
      open_questions: 0,
      steps: [],
      plan: [],
      notes: [],
      links: [],
      questions: [],
    }
    const written = serializeTaskFile(fresh, '')
    const lines = written.split('\n')
    for (const key of ['taskcontext: task', `id: ${fresh.id}`, 'status: active', 'category:', 'tags: []', 'deadline:', 'created: 2026-12-14T10:00:00Z', 'updated: 2026-12-14T10:00:00Z', 'completed:', 'archived:'])
      expect(lines).toContain(key)
    for (const section of ['## Focus', '## Steps', '## Plan', '## Notes', '## Links', '## Questions'])
      expect(lines).toContain(section)
    expect(parseOk(written, 'TaskContext/Новая задача.md')).toEqual(fresh)
    expect(serializeTaskFile(parseOk(written, 'TaskContext/Новая задача.md'), written)).toBe(written)
  })

  it('дубликаты ключей плагина чистятся: значение берётся с последней строки', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      'status: active',
      'status: archived\nstatus: active',
    )
    const task = parseOk(source, 'Задача.md')
    expect(task.status).toBe('active')
    const written = serializeTaskFile(task, source)
    expect(written.split('\n').filter(line => line.startsWith('status:'))).toEqual(['status: active'])
    expect(parseOk(written, 'Задача.md')).toEqual(task)
  })

  it('не существовавшие ключи с непустым значением дописываются до чужих ключей', () => {
    let source = dropLine(EDITOR_FILE, 'deadline: 2027-01-15')
    source = dropLine(source, 'completed:')
    const task = parseOk(source, 'Встречи/Обсуждение формата.md')
    const written = serializeTaskFile({ ...task, deadline: '2027-02-01' }, source)
    const lines = written.split('\n')
    expect(lines).toContain('deadline: 2027-02-01')
    expect(lines.indexOf('deadline: 2027-02-01')).toBeLessThan(lines.indexOf('source: web'))
    expect(lines.indexOf('deadline: 2027-02-01')).toBeGreaterThan(lines.indexOf('archived:'))
  })

  it('пустое значение существующего ключа очищает строку', () => {
    const task = parseOk(EDITOR_FILE, 'Встречи/Обсуждение формата.md')
    const written = serializeTaskFile({ ...task, category: null, deadline: null }, EDITOR_FILE)
    const lines = written.split('\n')
    expect(lines).toContain('category:')
    expect(lines).toContain('deadline:')
  })
})

describe('serializeTaskFile — строки и кодировки', () => {
  it('CRLF переживает round-trip', () => {
    const crlf = ADR_EXAMPLE.split('\n').join('\r\n')
    const task = parseOk(crlf, 'TaskContext/Запуск интерфейса TaskContext v1.md')
    expect(serializeTaskFile(task, crlf)).toBe(crlf)
  })

  it('многострочные тексты, кириллица, эмодзи и ссылки переживают запись', () => {
    const task = parseOk(EDITOR_FILE, 'Встречи/Обсуждение формата.md')
    const edited: Task = {
      ...task,
      focus: 'Строка цели.\n\nВторой абзац цели — ссылка https://example.com/a?b=1 🚀.',
      steps: [
        {
          ...task.steps[0],
          title: 'Шаг с кириллицей и эмодзи 🎯',
          description: 'Описание:\n1) пункт раз,\n2) пункт два.',
        },
        {
          id: '01JHF3K5ZQ8WV0N7M2X4C9D1AA',
          task_id: task.id,
          title: 'Новый незавершённый шаг',
          description: '',
          done: false,
          started_at: '2026-12-15T09:00:00Z',
          completed_at: null,
        },
      ],
      notes: [{
        ...task.notes[0],
        text: 'Многострочная заметка:\nпервая деталь 🎯,\nвторая деталь.',
      }],
      links: [{
        id: '01JHF3K5ZQ8WV0N7M2X4C9D2AA',
        url: 'https://example.com/длинный/путь?q=1',
        title: 'Кириллическое название ссылки',
        created_at: '2026-12-15T08:00:00Z',
      }],
    }
    const written = serializeTaskFile(edited, EDITOR_FILE)
    expect(parseOk(written, 'Встречи/Обсуждение формата.md')).toEqual({
      ...edited,
      title: 'Обсуждение формата',
      // Текущий шаг вычисляется при чтении: новый незавершённый шаг последним.
      current_step: { id: '01JHF3K5ZQ8WV0N7M2X4C9D1AA', title: 'Новый незавершённый шаг' },
    })
    expect(serializeTaskFile(parseOk(written, 'Встречи/Обсуждение формата.md'), written)).toBe(written)
    expect(written).toContain('  1) пункт раз,')
    expect(written).toContain('- [Кириллическое название ссылки](https://example.com/длинный/путь?q=1) <!-- id:01JHF3K5ZQ8WV0N7M2X4C9D2AA c:2026-12-15T08:00:00Z -->')
    // Выполненный шаг остался первым, новый незавершённый шаг — последним: каноническая цепочка.
    expect(written).toContain('- [ ] Новый незавершённый шаг <!-- id:01JHF3K5ZQ8WV0N7M2X4C9D1AA s:2026-12-15T09:00:00Z -->')
  })

  it('теги одной строкой без списка читаются и пишутся той же строкой', () => {
    const source = replaceLine(EDITOR_FILE, 'tags:', 'tags: встречи')
    const task = parseOk(source, 'Встречи/Обсуждение формата.md')
    expect(task.tags).toEqual(['встречи'])
    expect(serializeTaskFile(task, source)).toBe(source)
  })

  it('фокус с ограждённым блоком переживает запись побайтово', () => {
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
    const task = parseOk(source, 'TaskContext/Запуск интерфейса TaskContext v1.md')
    expect(task.focus).toBe(focus)
    expect(serializeTaskFile(task, source)).toBe(source)
  })

  it('ограждённый блок в чужом разделе сохраняется дословно', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '## Plan',
      ['## Идеи', '', '```md', '## Focus внутри блока', '# и это не заголовок', '```', '', '## Plan'].join('\n'),
    )
    const task = parseOk(source, 'TaskContext/Запуск интерфейса TaskContext v1.md')
    const written = serializeTaskFile(task, source)
    // Чужой раздел уходит в конец, но сам блок дословно: заголовки внутри
    // блока не режут его на части и не получают пустых строк между строк.
    const lines = written.split('\n')
    const at = lines.indexOf('## Идеи')
    expect(lines.slice(at, at + 6)).toEqual(['## Идеи', '', '```md', '## Focus внутри блока', '# и это не заголовок', '```'])
    expect(parseOk(written, 'TaskContext/Запуск интерфейса TaskContext v1.md')).toEqual(task)
  })

  it('чужие строки внутри раздела плагина не теряются', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '## Plan',
      'Свободный текст внутри раздела Steps.\n\n## Plan',
    )
    const task = parseOk(source, 'Задача.md')
    const written = serializeTaskFile(task, source)
    expect(written).toContain('Свободный текст внутри раздела Steps.')
    // Текст переехал в конец раздела — повторная запись его не теряет.
    expect(serializeTaskFile(parseOk(written, 'Задача.md'), written)).toBe(written)
  })

  it('чужой заголовок внутри раздела не читается как текст раздела и не дублируется при записи', () => {
    const source = replaceLine(
      ADR_EXAMPLE,
      '## Steps',
      '### Детали\n\nПосторонний текст под чужим заголовком.\n\n## Steps',
    )
    const task = parseOk(source, 'Задача.md')
    const written = serializeTaskFile(task, source)
    // Один экземпляр постороннего текста: ровно две части при разбиении.
    expect(written.split('Посторонний текст под чужим заголовком.')).toHaveLength(2)
    expect(task.focus).not.toContain('Посторонний текст')
    expect(serializeTaskFile(parseOk(written, 'Задача.md'), written)).toBe(written)
  })
})

describe('serializeTaskFile — значения, которые голый YAML не читает строкой', () => {
  /** Значения, чья голая запись в YAML — число, булево, null или спецконструкция. */
  const SPECIAL_VALUES = ['2026', 'true', '1.5', 'null', '~', '#x', 'a: b', '[[заметка]]', '-', '0.0']

  it('категория возвращается той же строкой для каждого значения', () => {
    for (const value of SPECIAL_VALUES) {
      const task = parseOk(ADR_EXAMPLE, 'TaskContext/Запуск интерфейса TaskContext v1.md')
      const written = serializeTaskFile({ ...task, category: value }, ADR_EXAMPLE)
      expect(parseOk(written, 'TaskContext/Запуск интерфейса TaskContext v1.md').category).toBe(value)
    }
  })

  it('каждое значение тега записано в кавычках и читается той же строкой', () => {
    const task = parseOk(ADR_EXAMPLE, 'TaskContext/Запуск интерфейса TaskContext v1.md')
    const written = serializeTaskFile({ ...task, tags: SPECIAL_VALUES }, ADR_EXAMPLE)
    // Часть значений не проходит правила тега (нет буквы), поэтому проверка
    // идёт на слое формата: строка `tags:` записана и прочитана скалярами.
    const tagsLine = written.split('\n').find(line => line.startsWith('tags:'))!
    expect(tagsLine).toBe(`tags: [${SPECIAL_VALUES.map(value => `"${value}"`).join(', ')}]`)
    expect(parseTagsValue(tagsLine.slice('tags:'.length), [])?.entries).toEqual(SPECIAL_VALUES)
  })

  it('кавычки и слэши в тегах и категории читаются и пишутся той же строкой', () => {
    const category = 'Встреча "у окна" и \\ слэш'
    const tags = ['a"b', 'back\\slash']
    const task = { ...parseOk(ADR_EXAMPLE, 'TaskContext/Запуск интерфейса TaskContext v1.md'), category, tags }
    const written = serializeTaskFile(task, ADR_EXAMPLE)
    const reparsed = parseOk(written, 'TaskContext/Запуск интерфейса TaskContext v1.md')
    expect(reparsed.category).toBe(category)
    expect(reparsed.tags).toEqual(tags)
    expect(serializeTaskFile(reparsed, written)).toBe(written)
  })

  it('блок-список тегов хранит значения со спецсимволами в кавычках', () => {
    // Блок-список сохраняет форму при неизменном содержимом: запись в кавычках
    // приходит из файла и возвращается такой же.
    const source = replaceLine(EDITOR_FILE, '  - встречи', '  - "#тег"')
    const task = parseOk(source, 'Встречи/Обсуждение формата.md')
    const written = serializeTaskFile(task, source)
    expect(written).toContain('  - "#тег"')
    expect(written).toContain('  - план')
    expect(parseOk(written, 'Встречи/Обсуждение формата.md').tags).toEqual(['#тег', 'план'])
    expect(serializeTaskFile(parseOk(written, 'Встречи/Обсуждение формата.md'), written)).toBe(written)
  })
})
