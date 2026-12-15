import { describe, expect, it } from 'bun:test'
import { LIMITS, relationExplanationRule } from '@/model/rules'
import { FIELD_RULE_TEXTS } from '@/model/texts'
import { parseTaskFile } from './parse'
import { parseWikilink, readFileRelations, wikilinkFor, writeRelationKey } from './relations'

/** Файл с тремя ключами связей в разных формах и чужим ключом. */
const FILE_WITH_RELATIONS = [
  '---',
  'taskcontext: task',
  'id: 01ARZ3NDEKTSV4RRFFQ6G00001',
  'status: active',
  'created: 2026-12-08T10:12:00Z',
  'updated: 2026-12-08T10:12:00Z',
  'epic: ["[[Запуск интерфейса|нужна общая командная строка]]", "[[Второй эпик]]"]',
  'blocked_by:',
  '  - "[[Миграция платёжного вебхука]]"',
  'related: "[[Командная строка]]"',
  'foreign-key: value',
  '---',
  '',
  '## Focus',
  '',
].join('\n')

describe('parseWikilink', () => {
  it('читает ссылку без алиаса', () => {
    expect(parseWikilink('[[Задача]]')).toEqual({ linkpath: 'Задача', alias: null })
  })

  it('читает алиас после `|` — пояснение связи', () => {
    expect(parseWikilink('[[Запуск интерфейса TaskContext v1|нужна общая командная строка]]')).toEqual({
      linkpath: 'Запуск интерфейса TaskContext v1',
      alias: 'нужна общая командная строка',
    })
  })

  it('срезает подзаголовок — ребро ведёт к файлу задачи', () => {
    expect(parseWikilink('[[Задача#Раздел|пояснение]]')).toEqual({ linkpath: 'Задача', alias: 'пояснение' })
  })

  it('не ссылка — null: не ребро, текст сохраняется дословно', () => {
    expect(parseWikilink('hello')).toBeNull()
    expect(parseWikilink('[[|пояснение]]')).toBeNull()
    expect(parseWikilink('[[Задача]] лишнее')).toBeNull()
    expect(parseWikilink('[[Задача')).toBeNull()
  })
})

describe('wikilinkFor', () => {
  it('каноническая запись новой связи — без алиаса', () => {
    expect(wikilinkFor('Запуск интерфейса TaskContext v1')).toBe('[[Запуск интерфейса TaskContext v1]]')
  })

  it('с пояснением пишет алиас после `|` (ADR 0010)', () => {
    expect(wikilinkFor('Запуск интерфейса TaskContext v1', 'нужна общая командная строка'))
      .toBe('[[Запуск интерфейса TaskContext v1|нужна общая командная строка]]')
  })

  it('пояснения нет (null) — запись без алиаса', () => {
    expect(wikilinkFor('Задача', null)).toBe('[[Задача]]')
  })
})

/**
 * Круг записи (ADR 0010): пояснение живёт алиасом ссылки, поэтому всё,
 * что пропускает правило поля, обязано пройти `wikilinkFor` →
 * `parseWikilink` без потерь — иначе связь создаётся «успешно», а из
 * файла не читается. Обратная сторона круга — правило отвергает то, чего
 * запись не удержит: скобки рвут разбор `[[…]]`, переводы строк —
 * потоковый список YAML.
 */
describe('круг пояснения: правило → запись → разбор', () => {
  it('всё, что принимает правило, разбирается обратно с тем же алиасом', () => {
    const explanations = [
      'нужна общая командная строка',
      'см. тикет 12',
      'кавычки "внутри" и апостроф',
      'решётка # и вертикальная | черта',
      '… многоточие, тире — и эмодзи 🎉',
      'a'.repeat(LIMITS.relationExplanation),
    ]

    for (const explanation of explanations) {
      expect(relationExplanationRule(explanation)).toBeNull()
      expect(parseWikilink(wikilinkFor('Задача', explanation))).toEqual({ linkpath: 'Задача', alias: explanation })
    }
  })

  it('скобки и переводы строк правило отвергает до записи', () => {
    const explanations = [
      ']',
      '[',
      'см. [1]',
      '[[внутри]]',
      'строка\nвторая',
      'возврат\rкаретки',
      'конец\r\nстроки',
    ]

    for (const explanation of explanations) {
      expect(relationExplanationRule(explanation)).toEqual(FIELD_RULE_TEXTS.relation_explanation_characters)
    }
  })
})

describe('readFileRelations', () => {
  it('читает потоковую, блочную и скалярную формы, алиас сохраняется', () => {
    const relations = readFileRelations(FILE_WITH_RELATIONS.split('\n').slice(1, -1))

    expect(relations.epic).toEqual([
      { text: '[[Запуск интерфейса|нужна общая командная строка]]', link: { linkpath: 'Запуск интерфейса', alias: 'нужна общая командная строка' } },
      { text: '[[Второй эпик]]', link: { linkpath: 'Второй эпик', alias: null } },
    ])
    expect(relations.blocked_by).toEqual([
      { text: '[[Миграция платёжного вебхука]]', link: { linkpath: 'Миграция платёжного вебхука', alias: null } },
    ])
    expect(relations.related).toEqual([
      { text: '[[Командная строка]]', link: { linkpath: 'Командная строка', alias: null } },
    ])
  })

  it('запись, не являющаяся ссылкой, сохраняется текстом без ребра', () => {
    const relations = readFileRelations(['epic: ["[[Эпик]]", hello]'])
    expect(relations.epic).toEqual([
      { text: '[[Эпик]]', link: { linkpath: 'Эпик', alias: null } },
      { text: 'hello', link: null },
    ])
  })

  it('ключей нет — пустые списки', () => {
    expect(readFileRelations(['taskcontext: task'])).toEqual({ epic: [], blocked_by: [], related: [] })
  })
})

describe('parseTaskFile: ключи связей', () => {
  it('чистый файл несёт разобранные ключи связей, документ пока без связей', () => {
    const parsed = parseTaskFile(FILE_WITH_RELATIONS, 'Задача.md')
    expect(parsed.broken).toBe(false)
    if (parsed.broken)
      return
    expect(parsed.relations.epic).toHaveLength(2)
    expect(parsed.relations.blocked_by).toHaveLength(1)
    expect(parsed.relations.related).toHaveLength(1)
    expect(parsed.task.relations).toEqual([])
  })

  it('нечитаемое значение ключа связи не ломает файл — строки сохраняются', () => {
    const parsed = parseTaskFile(
      [
        '---',
        'taskcontext: task',
        'id: 01ARZ3NDEKTSV4RRFFQ6G00001',
        'status: active',
        'created: 2026-12-08T10:12:00Z',
        'updated: 2026-12-08T10:12:00Z',
        'epic: 42',
        '---',
        '',
      ].join('\n'),
      'Задача.md',
    )
    expect(parsed.broken).toBe(false)
    if (parsed.broken)
      return
    expect(parsed.relations.epic).toEqual([])
  })
})

describe('writeRelationKey', () => {
/** Файл без ключа `blocked_by` — для проверки вставки нового ключа. */
  const FILE_WITHOUT_BLOCKED_BY = [
    '---',
    'taskcontext: task',
    'id: 01ARZ3NDEKTSV4RRFFQ6G00001',
    'status: active',
    'created: 2026-12-08T10:12:00Z',
    'updated: 2026-12-08T10:12:00Z',
    'epic: ["[[Запуск интерфейса]]"]',
    'related: "[[Командная строка]]"',
    'foreign-key: value',
    '---',
    '',
  ].join('\n')
  it('дописывает ребро в существующий ключ, остальной файл не тронут', () => {
    const written = writeRelationKey(FILE_WITH_RELATIONS, 'epic', [
      { text: '[[Запуск интерфейса|нужна общая командная строка]]', link: { linkpath: 'Запуск интерфейса', alias: 'нужна общая командная строка' } },
      { text: '[[Второй эпик]]', link: { linkpath: 'Второй эпик', alias: null } },
      { text: '[[Новый эпик]]', link: { linkpath: 'Новый эпик', alias: null } },
    ])

    expect(written).toContain('epic: ["[[Запуск интерфейса|нужна общая командная строка]]", "[[Второй эпик]]", "[[Новый эпик]]"]')
    // Остальные строки — дословно, включая блочную форму и чужой ключ.
    expect(written).toContain('blocked_by:\n  - "[[Миграция платёжного вебхука]]"')
    expect(written).toContain('foreign-key: value')
    expect(written).toContain('## Focus')
  })

  it('отсутствующий ключ встаёт в порядке ключей связей и перед чужими', () => {
    const written = writeRelationKey(FILE_WITHOUT_BLOCKED_BY, 'blocked_by', [
      { text: '[[Блокер]]', link: { linkpath: 'Блокер', alias: null } },
    ])

    const lines = written.split('\n')
    const relatedAt = lines.indexOf('related: "[[Командная строка]]"')
    const blockedAt = lines.indexOf('blocked_by: ["[[Блокер]]"]')
    const foreignAt = lines.indexOf('foreign-key: value')
    // Порядок ключей связей ADR 0010: epic, blocked_by, related.
    expect(blockedAt).toBeLessThan(relatedAt)
    expect(foreignAt).toBeGreaterThan(blockedAt)
  })

  it('удаляет ребро, сохраняя остальные записи с алиасами дословно', () => {
    const written = writeRelationKey(FILE_WITH_RELATIONS, 'epic', [
      { text: '[[Второй эпик]]', link: { linkpath: 'Второй эпик', alias: null } },
    ])

    expect(written).toContain('epic: ["[[Второй эпик]]"]')
    expect(written).not.toContain('нужна общая командная строка')
    expect(written).toContain('related: "[[Командная строка]]"')
  })

  it('последняя запись ключа удаляется вместе со строкой', () => {
    const written = writeRelationKey(FILE_WITH_RELATIONS, 'related', [])

    expect(written).not.toContain('related:')
    expect(written).toContain('epic: ["[[Запуск интерфейса|нужна общая командная строка]]", "[[Второй эпик]]"]')
    expect(written).toContain('blocked_by:')
  })

  it('тронутый блочный ключ переписывается канонически — потоком', () => {
    const written = writeRelationKey(FILE_WITH_RELATIONS, 'blocked_by', [
      { text: '[[Миграция платёжного вебхука]]', link: { linkpath: 'Миграция платёжного вебхука', alias: null } },
      { text: '[[Второй блокер]]', link: { linkpath: 'Второй блокер', alias: null } },
    ])

    expect(written).toContain('blocked_by: ["[[Миграция платёжного вебхука]]", "[[Второй блокер]]"]')
    expect(written).not.toContain('  - "[[Миграция платёжного вебхука]]"')
    // Нетронутые ключи связей остаются как записаны.
    expect(written).toContain('epic: ["[[Запуск интерфейса|нужна общая командная строка]]", "[[Второй эпик]]"]')
    expect(written).toContain('related: "[[Командная строка]]"')
  })

  it('пустой список у отсутствующего ключа — файл без перемен', () => {
    const source = FILE_WITHOUT_BLOCKED_BY
    expect(writeRelationKey(source, 'blocked_by', [])).toBe(source)
  })

  it('дубликат ключа: каноническая запись одна, остальные строки уходят', () => {
    const source = [
      '---',
      'taskcontext: task',
      'id: 01ARZ3NDEKTSV4RRFFQ6G00001',
      'status: active',
      'created: 2026-12-08T10:12:00Z',
      'updated: 2026-12-08T10:12:00Z',
      'epic: ["[[Первый]]"]',
      'epic: ["[[Второй]]"]',
      '---',
      '',
    ].join('\n')
    const written = writeRelationKey(source, 'epic', [
      { text: '[[Первый]]', link: { linkpath: 'Первый', alias: null } },
      { text: '[[Второй]]', link: { linkpath: 'Второй', alias: null } },
    ])

    expect(written.match(/epic:/g)).toHaveLength(1)
    expect(written).toContain('epic: ["[[Первый]]", "[[Второй]]"]')
  })

  it('концы строк CRLF сохраняются', () => {
    const source = [
      '---',
      'taskcontext: task',
      'id: 01ARZ3NDEKTSV4RRFFQ6G00001',
      'status: active',
      'created: 2026-12-08T10:12:00Z',
      'updated: 2026-12-08T10:12:00Z',
      '---',
      '',
    ].join('\r\n')
    const written = writeRelationKey(source, 'related', [
      { text: '[[Сосед]]', link: { linkpath: 'Сосед', alias: null } },
    ])

    expect(written).toContain('\r\n')
    expect(written).toContain('related: ["[[Сосед]]"]')
  })
})
