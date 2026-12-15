/**
 * Скан свойств файла задачи (ADR 0009). YAML-зависимости нет: ключи плагина
 * разбираются построчно, ровно в тех формах, которые пишут плагин и
 * редактор свойств Obsidian, — скаляры (в кавычках и без) и списки тегов
 * потоком или блоком. Чужие ключи и ключи связей (ADR 0010) построчного
 * скана не касаются: их строки сохраняются дословно.
 */

/** Ключ-маркер задачи. */
export const MARKER_KEY = 'taskcontext'

/** Значение маркера задачи. */
export const MARKER_VALUE = 'task'

/** Ключи свойств плагина в порядке ADR 0009 (ключи связей — отдельно). */
export const PLUGIN_KEYS = ['taskcontext', 'id', 'status', 'category', 'tags', 'deadline', 'created', 'updated', 'completed', 'archived'] as const

export type PluginKey = (typeof PLUGIN_KEYS)[number]

/** Ключи связей (ADR 0010): значения разбирает `src/file/relations.ts`. */
export const RELATION_KEYS = ['epic', 'blocked_by', 'related'] as const

/** Ключ связи в свойствах файла. */
export type RelationFileKey = (typeof RELATION_KEYS)[number]

/** Разобранная строка «ключ: значение» на нулевом отступе. */
export interface FrontmatterKeyLine {
  key: string
  /** Всё после двоеточия, как в строке. */
  value: string
}

/** Разбирает строку свойств; null — не ключ на нулевом отступе. */
export function parseFrontmatterKeyLine(line: string): FrontmatterKeyLine | null {
  const match = /^([\w-]+):(.*)$/.exec(line)
  return match === null ? null : { key: match[1]!, value: match[2]! }
}

/** Индекс строк свойств по ключу: ключ → номера строк в порядке файла. */
export function indexKeyLines(front: string[]): Map<string, number[]> {
  const keyLines = new Map<string, number[]>()
  for (let i = 0; i < front.length; i++) {
    const parsed = parseFrontmatterKeyLine(front[i]!)
    if (parsed !== null) {
      const indices = keyLines.get(parsed.key) ?? []
      indices.push(i)
      keyLines.set(parsed.key, indices)
    }
  }
  return keyLines
}

/** Имя заголовка `#`–`######`; null — строка не заголовок. */
export function headingName(line: string): string | null {
  let hashes = 0
  while (hashes < 6 && line[hashes] === '#')
    hashes++
  if (hashes === 0 || (line[hashes] !== ' ' && line[hashes] !== '\t'))
    return null
  let start = hashes + 1
  while (line[start] === ' ' || line[start] === '\t')
    start++
  const name = line.slice(start).trimEnd()
  return name === '' ? null : name
}

/** Открывшее ограждение блока кода: символ и длина ограждения. */
export interface FenceOpener {
  char: '`' | '~'
  length: number
}

/**
 * Открывает ли строка ограждённый блок кода (CommonMark): отступ до трёх
 * пробелов, дальше три и более одинаковых символа. У блока обратными
 * кавычками информационная строка не содержит обратных кавычек, у тильд —
 * какой угодно.
 */
export function fenceOpener(line: string): FenceOpener | null {
  let i = 0
  while (i < 3 && line[i] === ' ')
    i++
  const char = line[i]
  if (char !== '`' && char !== '~')
    return null
  let length = 0
  while (line[i + length] === char)
    length++
  if (length < 3)
    return null
  const info = line.slice(i + length)
  if (char === '`' && info.includes('`'))
    return null
  return { char, length }
}

/** Закрывает ли строка ограждение: тот же символ не короче открывшего, после — только пробелы. */
function isFenceCloser(line: string, fence: FenceOpener): boolean {
  let i = 0
  while (i < 3 && line[i] === ' ')
    i++
  let run = 0
  while (line[i] === fence.char) {
    run++
    i++
  }
  if (run < fence.length)
    return false
  while (i < line.length && line[i]!.trim() === '')
    i++
  return i === line.length
}

/**
 * Номера строк тела (с нуля), которые — настоящие заголовки: строки внутри
 * ограждённых блоков кода заголовками не считаются, раздел они не закрывают
 * (ADR 0009). Ограждение открывается тремя и более обратными кавычками или
 * тильдами с отступом до трёх пробелов и закрывается строкой тем же
 * символом не короче открывшей; незакрытый блок длится до конца тела.
 */
export function headingLinesOutsideFences(body: string[]): Set<number> {
  const headings = new Set<number>()
  let fence: FenceOpener | null = null
  for (let i = 0; i < body.length; i++) {
    const line = body[i]!
    if (fence !== null) {
      if (isFenceCloser(line, fence))
        fence = null
      continue
    }
    const opened = fenceOpener(line)
    if (opened !== null) {
      fence = opened
      continue
    }
    if (headingName(line) !== null)
      headings.add(i)
  }
  return headings
}

/** Значение скаляра в свойстве. */
export interface ScalarValue {
  /** null — пустое значение или голые `null`/`~`; иначе текст без кавычек. */
  value: string | null
  /** Значение было в кавычках — строка независимо от содержимого. */
  quoted: boolean
  /** Голый скаляр не-строки (число, true, false) — для проверки типов. */
  plainNonString: boolean
}

/** Разбирает голое значение после двоеточия: кавычки снимаются, в двойных — escapes раскрываются. */
export function parseScalarValue(raw: string): ScalarValue {
  const text = raw.trim()
  if (text === '' || text === 'null' || text === '~')
    return { value: null, quoted: false, plainNonString: false }

  const first = text[0]
  const last = text[text.length - 1]
  if (text.length >= 2 && (first === '"' || first === '\'') && first === last)
    return { value: unquoteScalar(text), quoted: true, plainNonString: false }

  if (/^(?:true|false|-?\d+(?:\.\d+)?)$/.test(text))
    return { value: text, quoted: false, plainNonString: true }

  return { value: text, quoted: false, plainNonString: false }
}

/** Список тегов в свойстве `tags`. */
export interface TagsValue {
  entries: string[]
  /** Форма, в которой значение записано в файл. */
  style: 'flow' | 'block' | 'scalar' | 'empty'
  /** Сколько строк после строки `tags:` занял блочный список. */
  consumedLines: number
}

/**
 * Разбирает значение `tags`: потоковый список `[a, b]`, блочный список на
 * следующих строках, одиночный скаляр или пусто. null — значение не список
 * и не строка (голое число, `true`).
 */
export function parseTagsValue(raw: string, following: string[]): TagsValue | null {
  const text = raw.trim()
  if (text === '' || text === 'null' || text === '~') {
    const block = blockEntries(following)
    return {
      entries: block.entries,
      style: block.entries.length > 0 ? 'block' : 'empty',
      consumedLines: block.consumedLines,
    }
  }

  if (text.startsWith('[')) {
    if (!text.endsWith(']'))
      return null
    const inner = text.slice(1, -1).trim()
    return { entries: inner === '' ? [] : splitFlowEntries(inner), style: 'flow', consumedLines: 0 }
  }

  const scalar = parseScalarValue(text)
  if (scalar.value === null || scalar.plainNonString)
    return null
  return { entries: [scalar.value], style: 'scalar', consumedLines: 0 }
}

/** Записи блочного списка `- запись` и сколько строк они заняли. */
function blockEntries(following: string[]): { entries: string[], consumedLines: number } {
  const entries: string[] = []
  let lastEntry = -1
  let i = 0
  while (i < following.length) {
    const line = following[i]!
    const match = /^\s+-\s?(.*)$/.exec(line)
    if (match !== null) {
      entries.push(unquoteScalar(match[1]!.trim()))
      lastEntry = i
      i++
      continue
    }
    if (line.trim() === '') {
      i++
      continue
    }
    break
  }
  return { entries, consumedLines: lastEntry + 1 }
}

/**
 * Записи потокового списка: запятые вне кавычек; в двойных кавычках экранированный
 * символ кавычку не закрывает — так переживают запись значения со слэшами и кавычками.
 */
function splitFlowEntries(inner: string): string[] {
  const entries: string[] = []
  let current = ''
  let quote: string | null = null
  let escaped = false
  for (const char of inner) {
    if (quote !== null) {
      if (escaped) {
        current += char
        escaped = false
        continue
      }
      if (quote === '"' && char === '\\') {
        current += char
        escaped = true
        continue
      }
      current += char
      if (char === quote)
        quote = null
      continue
    }
    if (char === '"' || char === '\'') {
      quote = char
      current += char
      continue
    }
    if (char === ',') {
      entries.push(current)
      current = ''
      continue
    }
    current += char
  }
  entries.push(current)
  return entries.map(entry => unquoteScalar(entry.trim()))
}

/** Снимает парные кавычки со скаляра или записи списка: в двойных раскрывает escapes. */
function unquoteScalar(entry: string): string {
  const first = entry[0]
  if (entry.length < 2 || (first !== '"' && first !== '\'') || first !== entry[entry.length - 1])
    return entry
  return first === '"' ? unescapeDoubleQuoted(entry.slice(1, -1)) : entry.slice(1, -1)
}

/**
 * Раскрывает escapes двойных кавычек, которые пишет `quoteScalar`: `\\` и
 * `\"`. Остальные сочетания `\x` остаются как написаны — запись знает только
 * два своих экранирования, и чтение — их точная обратная операция.
 */
function unescapeDoubleQuoted(value: string): string {
  let out = ''
  for (let i = 0; i < value.length; i++) {
    const char = value[i]!
    if (char === '\\' && (value[i + 1] === '\\' || value[i + 1] === '"')) {
      out += value[i + 1]!
      i++
      continue
    }
    out += char
  }
  return out
}

/**
 * Голая запись строки в YAML не даст строку: пустая, число, булево, null-форма
 * (`null`, `~`) или календарная дата — у другого редактора свойство станет не
 * строкой, а спецсимвол в начале, `: ` внутри и кавычки ломают запись.
 */
export function needsQuotes(value: string): boolean {
  return value === ''
    || value !== value.trim()
    || /^(?:[-+]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[-+]?\d+)?|true|false|yes|no|on|off|null|~)$/i.test(value)
    || /^\d{4}-\d{2}-\d{2}(?:T|\s|$)/i.test(value)
    || /^[-?:,[\]{}#&*!|>'"%@`\t]/.test(value)
    || value.includes(': ')
    || value.includes(' #')
    || value.endsWith(':')
    || value.includes('"')
    || value.includes('\'')
    || /[\n\r\t]/.test(value)
}

/** Значение скаляра при записи: в двойных кавычках, если голая запись небезопасна. */
export function quoteScalar(value: string): string {
  return needsQuotes(value) ? `"${escapeDoubleQuoted(value)}"` : value
}

/** Запись потокового списка тегов: `'[ui, a11y]'` / `'[]'`. */
export function flowTags(entries: string[]): string {
  return `[${entries.map(entry => (needsQuotes(entry) || /[,[\]]/.test(entry) ? `"${escapeDoubleQuoted(entry)}"` : entry)).join(', ')}]`
}

function escapeDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

/**
 * Делит файл на свойства и тело: `front` — строки между `---` и `---`
 * (без самих ограничителей), `body` — строки после. null — блока свойств
 * нет: ни открывающего `---`, ни закрывающего.
 */
export function splitFrontmatter(lines: string[]): { front: string[] | null, body: string[] } {
  if (lines[0]?.trim() !== '---')
    return { front: null, body: lines }

  for (let i = 1; i < lines.length; i++) {
    if (lines[i]!.trim() === '---')
      return { front: lines.slice(1, i), body: lines.slice(i + 1) }
  }
  return { front: null, body: lines }
}
