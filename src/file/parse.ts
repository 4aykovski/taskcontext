import type { PluginKey } from './frontmatter'
import type { FileRelations } from './relations'
import type { FileProblemKey } from './texts'
import type { BilingualText, Task, TaskStatus } from '@/model'
import {
  categoryRule,
  deadlineRule,
  focusRule,
  linkTitleRule,
  linkURLRule,
  noteTextRule,
  planItemTextRule,
  questionTextRule,
  stepDescriptionRule,
  stepTitleRule,
  tagProblem,
  titleRule,
} from '@/model'
import {
  headingLinesOutsideFences,
  headingName,
  indexKeyLines,
  MARKER_KEY,
  MARKER_VALUE,
  parseFrontmatterKeyLine,
  parseScalarValue,
  parseTagsValue,
  PLUGIN_KEYS,
  splitFrontmatter,
} from './frontmatter'
import { readFileRelations } from './relations'
import { FILE_PROBLEM_TEXTS } from './texts'
import { isValidTimestamp } from './timestamps'

/**
 * Место структурной проблемы: ключ свойства, раздел или строка в разделе
 * (ADR 0009: у каждой проблемы в перечне есть место и текст). Номер строки —
 * с единицы, по всему файлу.
 */
export type FileProblemPlace
  = | { kind: 'key', key: string }
    | { kind: 'section', section: SectionName }
    | { kind: 'line', section: string, line: number }

/** Одна структурная проблема файла: место и двуязычный текст. */
export interface FileProblem {
  place: FileProblemPlace
  text: BilingualText
}

/** Результат чтения файла: документ задачи, разобранные ключи связей (ADR 0010) или сломанный файл с проблемами. */
export type ParsedTaskFile
  = | { broken: false, task: Task, relations: FileRelations }
    | { broken: true, title: string, id: string | null, problems: FileProblem[] }

/** ULID в верхнем регистре: 26 символов Crockford base32 без I, L, O, U. */
const TASK_ID_PATTERN = /^[0-9A-HJKMNP-TV-Z]{26}$/

/** Форма идентификатора задачи (ADR 0009: ULID в верхнем регистре). */
export function isTaskId(value: string): boolean {
  return TASK_ID_PATTERN.test(value)
}

/** Разделы тела в порядке ADR 0009; имена не зависят от языка интерфейса. */
export const SECTION_NAMES = ['Focus', 'Steps', 'Plan', 'Notes', 'Links', 'Questions'] as const

export type SectionName = (typeof SECTION_NAMES)[number]

const STATUSES: readonly TaskStatus[] = ['active', 'completed', 'archived']

/** Название задачи — имя файла по пути без расширения `.md`. */
function titleFromPath(path: string): string {
  const name = path.split('/').at(-1) ?? path
  return name.replace(/\.md$/i, '')
}

/**
 * Читает файл задачи (ADR 0009): свойства (маркер, ключи плагина, их типы),
 * разделы тела и комментарии детей (целость, уникальность id, каноническая
 * цепочка шагов). Производные величины не хранятся в файле — считаются при
 * разборе. Дубликаты id задач между файлами здесь не ловятся — их ловит
 * индекс (#7).
 */
export function parseTaskFile(source: string, path: string): ParsedTaskFile {
  const lines = source.split(/\r?\n/)
  const title = titleFromPath(path)
  const problems: FileProblem[] = []

  const add = (key: FileProblemKey, place: FileProblemPlace): void => {
    problems.push({ place, text: FILE_PROBLEM_TEXTS[key] })
  }

  const { front, body } = splitFrontmatter(lines)
  // Номера строк тела — по всему файлу: тело идёт после свойств.
  const firstLineNumber = lines.length - body.length + 1
  // Без блока свойств разбор ключей каскадом даёт маркер и обязательные ключи.
  const props = readProperties(front ?? [], add)
  // Связи читаются отдельно от ключей плагина: файл их отдаёт сырыми записями —
  // рёбра и карточки соседей строит индекс шлюза (#7), а не разбор файла.
  const relations = readFileRelations(front ?? [])
  const rawBody = readBody(body, add, firstLineNumber)
  const task = props.taskId === null ? null : assembleTask(props, rawBody, title, props.taskId)

  // Правила полей модели применяются к собранному документу (ADR 0014).
  // У сломанного файла перечень структурных проблем уже полон, а значения
  // могли не дочитаться — правила проверяются только у целого файла.
  if (task !== null && problems.length === 0)
    checkFieldRules(title, props, rawBody, (place, text) => problems.push({ place, text }))

  if (problems.length > 0 || task === null)
    return { broken: true, title, id: props.id, problems }
  return { broken: false, task, relations }
}

// ——— свойства ———

/** Значения ключей плагина; id внутри — только у чистого файла. */
interface TaskProperties {
  id: string | null
  taskId: string | null
  status: TaskStatus
  category: string | null
  tags: string[]
  deadline: string | null
  created_at: string
  updated_at: string
  completed_at: string | null
  archived_at: string | null
}

/** Читает ключи плагина в порядке ADR 0009, проверяя маркер, обязательность и типы. */
function readProperties(
  front: string[],
  add: (key: FileProblemKey, place: FileProblemPlace) => void,
): TaskProperties {
  const keyLines = indexKeyLines(front)

  const scalar = (key: PluginKey) => {
    const indices = keyLines.get(key)
    const index = indices?.at(-1)
    if (index === undefined)
      return null
    return parseScalarValue(parseFrontmatterKeyLine(front[index]!)!.value)
  }

  let id: string | null = null
  let idCandidate: string | null = null
  let status: TaskStatus = 'active'
  let category: string | null = null
  let tags: string[] = []
  let deadline: string | null = null
  let createdAt: string | null = null
  let updatedAt: string | null = null
  let completedAt: string | null = null
  let archivedAt: string | null = null

  for (const key of PLUGIN_KEYS) {
    switch (key) {
      case 'taskcontext': {
        const value = scalar(key)
        if (value === null)
          add('marker_missing', { kind: 'key', key: MARKER_KEY })
        else if (value.value !== MARKER_VALUE)
          add('marker_invalid', { kind: 'key', key: MARKER_KEY })
        break
      }
      case 'id': {
        const value = scalar(key)
        if (value === null || value.value === null || value.value === '') {
          add('key_missing', { kind: 'key', key })
          break
        }
        if (value.plainNonString) {
          add('id_invalid', { kind: 'key', key })
          break
        }
        // Сломанный файл помнит прочитанный id: по нему индекс (#7) отличает его от других.
        idCandidate = value.value
        if (!isTaskId(value.value)) {
          add('id_invalid', { kind: 'key', key })
          break
        }
        id = value.value
        break
      }
      case 'status': {
        const value = scalar(key)
        if (value === null || value.value === null || value.value === '') {
          add('key_missing', { kind: 'key', key })
          break
        }
        if (value.plainNonString || !STATUSES.includes(value.value as TaskStatus)) {
          add('status_invalid', { kind: 'key', key })
          break
        }
        status = value.value as TaskStatus
        break
      }
      case 'category': {
        const value = scalar(key)
        if (value === null || value.value === null)
          break
        if (value.plainNonString) {
          add('key_type', { kind: 'key', key })
          break
        }
        category = value.value
        break
      }
      case 'tags': {
        const index = keyLines.get(key)?.at(-1)
        if (index === undefined)
          break
        const parsed = parseTagsValue(parseFrontmatterKeyLine(front[index]!)!.value, front.slice(index + 1))
        if (parsed === null) {
          add('tags_invalid', { kind: 'key', key })
          break
        }
        tags = parsed.entries
        break
      }
      case 'deadline': {
        const value = scalar(key)
        if (value === null || value.value === null)
          break
        if (value.plainNonString || deadlineRule(value.value) !== null) {
          add('deadline_invalid', { kind: 'key', key })
          break
        }
        deadline = value.value
        break
      }
      case 'created':
      case 'updated': {
        const value = scalar(key)
        if (value === null || value.value === null || value.value === '') {
          add('key_missing', { kind: 'key', key })
          break
        }
        if (value.plainNonString || !isValidTimestamp(value.value)) {
          add('time_invalid', { kind: 'key', key })
          break
        }
        if (key === 'created')
          createdAt = value.value
        else
          updatedAt = value.value
        break
      }
      case 'completed':
      case 'archived': {
        const value = scalar(key)
        if (value === null || value.value === null)
          break
        if (value.plainNonString || !isValidTimestamp(value.value)) {
          add('time_invalid', { kind: 'key', key })
          break
        }
        if (key === 'completed')
          completedAt = value.value
        else
          archivedAt = value.value
        break
      }
    }
  }

  // Файл с нарушениями до документа не доходит; значения-заглушки не видны.
  return {
    id: idCandidate,
    taskId: id,
    status,
    category,
    tags,
    deadline,
    created_at: createdAt ?? '',
    updated_at: updatedAt ?? '',
    completed_at: completedAt,
    archived_at: archivedAt,
  }
}

// ——— тело ———

/** Строка тела с её номером в файле. */
interface ContentLine {
  text: string
  line: number
}

/** Строка ребёнка до разбора комментария: содержимое маркера и продолжения. */
interface RawItem {
  inner: string
  line: number
  cont: string[]
  /** У пункта с чекбоксом — отмечен ли он; у остальных пунктов не задан. */
  done?: boolean
}

/** Класс строки раздела: пункт списка с содержимым (у шага — чекбокс), чужой пункт списка или обычная строка. */
type LineClass = { inner: string, done?: boolean } | 'bad' | null

/** Разделы тела по порядку файла; чужие разделы не попадают. */
function readBody(
  body: string[],
  add: (key: FileProblemKey, place: FileProblemPlace) => void,
  firstLineNumber: number,
): RawTaskBody {
  const sections = new Map<SectionName, ContentLine[]>()
  let current: { name: SectionName, content: ContentLine[] } | null = null
  // Заголовок внутри ограждённого блока кода — текст: раздел он не закрывает.
  const headings = headingLinesOutsideFences(body)
  for (let i = 0; i < body.length; i++) {
    const line = body[i]!
    const name = headings.has(i) ? headingName(line) : null
    if (name !== null) {
      // Раздел закрывается любым заголовком: чужой заголовок начинает чужой
      // раздел, а не продолжает строки текущего (иначе при записи тот же
      // текст записался бы второй раз — как чужой раздел).
      if ((SECTION_NAMES as readonly string[]).includes(name)) {
        const section = name as SectionName
        if (sections.has(section))
          add('section_repeated', { kind: 'section', section })
        current = { name: section, content: [] }
        sections.set(section, current.content)
      }
      else {
        current = null
      }
      continue
    }
    current?.content.push({ text: line, line: firstLineNumber + i })
  }

  const focus = joinSectionText(sections.get('Focus') ?? [])
  const steps = readSteps(sections.get('Steps') ?? [], add)
  const plan = readPlan(sections.get('Plan') ?? [], add)
  const notes = readNotes(sections.get('Notes') ?? [], add)
  const links = readLinks(sections.get('Links') ?? [], add)
  const questions = readQuestions(sections.get('Questions') ?? [], add)

  checkChildIds([...steps, ...plan, ...notes, ...links, ...questions], add)
  checkChain(steps, add)

  return { focus, steps, plan, notes, links, questions }
}

/** Текст раздела Focus: строки без пустых по краям, внутренние пустые сохранены. */
function joinSectionText(content: ContentLine[]): string {
  const texts = content.map(line => line.text)
  while (texts.length > 0 && texts[0]!.trim() === '')
    texts.shift()
  while (texts.length > 0 && texts[texts.length - 1]!.trim() === '')
    texts.pop()
  return texts.join('\n')
}

// ——— строки детей ———

/** Незавершённые данные ребёнка: id и времена могут не читаться у сломанного файла. */
interface RawChild {
  section: SectionName
  line: number
  id: string | null
}

/** Делит содержимое строки ребёнка на текст и комментарий в конце строки. */
function splitChildLine(content: string): { body: string, comment: string | null } {
  const end = content.lastIndexOf('-->')
  if (end === -1)
    return { body: content, comment: null }
  if (content.slice(end + 3).trim() !== '')
    return { body: content, comment: null }
  const start = content.lastIndexOf('<!--', end)
  if (start === -1)
    return { body: content, comment: null }
  return { body: content.slice(0, start).trimEnd(), comment: content.slice(start + 4, end).trim() }
}

/** Пары «ключ: значение» из комментария `<!-- id:… s:… c:… r:… -->`. */
function commentTokens(comment: string): Map<string, string> {
  const tokens = new Map<string, string>()
  for (const token of comment.split(/\s+/)) {
    const match = /^([\w-]+):(.*)$/.exec(token)
    if (match !== null)
      tokens.set(match[1]!, match[2]!)
  }
  return tokens
}

/** Время из комментария: отсутствующее или пустое — null. */
function timeValue(tokens: Map<string, string>, key: string): string | null {
  const value = tokens.get(key)
  return value === undefined || value === '' ? null : value
}

/**
 * Разбирает комментарий ребёнка: целость (есть и комментарий, и id) и
 * времена — обязательные должны быть, любые прочитанные — временем UTC.
 */
function parseChildComment(
  section: SectionName,
  line: number,
  comment: string | null,
  requiredTimes: string[],
  add: (key: FileProblemKey, place: FileProblemPlace) => void,
): { tokens: Map<string, string>, id: string | null } {
  if (comment === null) {
    add('comment_missing', { kind: 'line', section, line })
    return { tokens: new Map(), id: null }
  }

  const tokens = commentTokens(comment)
  const id = tokens.get('id') ?? ''
  if (id === '') {
    add('comment_id', { kind: 'line', section, line })
    return { tokens, id: null }
  }

  for (const key of ['s', 'c', 'r']) {
    const value = tokens.get(key)
    if (value !== undefined && value !== '' && !isValidTimestamp(value))
      add('comment_time', { kind: 'line', section, line })
  }
  for (const key of requiredTimes) {
    const value = tokens.get(key)
    if (value === undefined || value === '')
      add('comment_time', { kind: 'line', section, line })
  }
  return { tokens, id }
}

/** Пункты списка и их продолжения; отдельно — чужие пункты списка без формата раздела. */
function collectItems(
  content: ContentLine[],
  classify: (text: string) => LineClass,
): { items: RawItem[], badLines: number[] } {
  const items: RawItem[] = []
  const badLines: number[] = []
  let current: RawItem | null = null
  let descriptionOpen = false

  for (const line of content) {
    const cls = classify(line.text)
    if (cls !== null && cls !== 'bad') {
      current = { inner: cls.inner, done: cls.done, line: line.line, cont: [] }
      items.push(current)
      descriptionOpen = true
      continue
    }
    if (cls === 'bad') {
      badLines.push(line.line)
    }
    // Продолжение — пустая строка и строки с отступом, пока описание открыто.
    if (current !== null && descriptionOpen && (line.text === '' || /^[ \t]/.test(line.text))) {
      current.cont.push(line.text)
      continue
    }
    descriptionOpen = false
  }
  return { items, badLines }
}

/** Текст продолжения: общий отступ срезается, пустые строки по краям не входят. */
function continuationText(cont: string[]): string {
  let start = 0
  let end = cont.length
  while (start < end && cont[start]!.trim() === '')
    start++
  while (end > start && cont[end - 1]!.trim() === '')
    end--
  const block = cont.slice(start, end)
  if (block.length === 0)
    return ''

  let indent = Number.POSITIVE_INFINITY
  for (const line of block) {
    if (line.trim() === '')
      continue
    indent = Math.min(indent, line.length - line.trimStart().length)
  }
  if (!Number.isFinite(indent))
    return ''
  return block.map(line => (line.trim() === '' ? '' : line.slice(indent))).join('\n')
}

/** Текст пункта: первая строка без комментария плюс продолжение с отступа. */
function itemText(first: string, cont: string[]): string {
  const description = continuationText(cont)
  const trimmed = first.trim()
  return description === '' ? trimmed : `${trimmed}\n${description}`
}

// ——— разделы ———

interface RawStep extends RawChild {
  title: string
  description: string
  started_at: string | null
  completed_at: string | null
  /** Отметка чекбоксом в файле, независимо от времени завершения. */
  checkbox_done: boolean
}

function readSteps(
  content: ContentLine[],
  add: (key: FileProblemKey, place: FileProblemPlace) => void,
): RawStep[] {
  const { items, badLines } = collectItems(content, (text) => {
    const match = /^- \[([x ])\] (.*)$/i.exec(text)
    if (match !== null)
      return { inner: match[2]!, done: match[1]!.toLowerCase() === 'x' }
    return /^-\s/.test(text) ? 'bad' : null
  })
  for (const line of badLines)
    add('step_line', { kind: 'line', section: 'Steps', line })

  return items.map((item) => {
    const { body, comment } = splitChildLine(item.inner)
    const { tokens, id } = parseChildComment('Steps', item.line, comment, ['s'], add)
    const completedAt = timeValue(tokens, 'c')
    // Чекбокс — та же отметка, что и время завершения, в двух формах:
    // расхождение поймано на чтении, чтобы запись его не «тихо» меняла.
    // Нечитаемое время (comment_time уже в перечне) оставляет отметку
    // неизвестной — чекбокс сверху был бы шумом в обе стороны; у нечитаемого
    // комментария времена неизвестны — достаточно его перечня проблем.
    const cValue = tokens.get('c')
    if (id !== null && (cValue === undefined || cValue === '' || isValidTimestamp(cValue)) && (item.done === true) !== (completedAt !== null))
      add('step_checkbox', { kind: 'line', section: 'Steps', line: item.line })
    return {
      section: 'Steps',
      line: item.line,
      id,
      title: body.trim(),
      description: continuationText(item.cont),
      started_at: timeValue(tokens, 's'),
      completed_at: completedAt,
      checkbox_done: item.done === true,
    }
  })
}

interface RawPlanItem extends RawChild {
  text: string
}

function readPlan(
  content: ContentLine[],
  add: (key: FileProblemKey, place: FileProblemPlace) => void,
): RawPlanItem[] {
  const { items, badLines } = collectItems(content, (text) => {
    const match = /^\d+[.)] (.*)$/.exec(text)
    if (match !== null)
      return { inner: match[1]! }
    return /^[-*+]\s/.test(text) ? 'bad' : null
  })
  for (const line of badLines)
    add('plan_line', { kind: 'line', section: 'Plan', line })

  return items.map((item) => {
    const { body, comment } = splitChildLine(item.inner)
    const { id } = parseChildComment('Plan', item.line, comment, [], add)
    return { section: 'Plan', line: item.line, id, text: itemText(body, item.cont) }
  })
}

interface RawNote extends RawChild {
  text: string
  created_at: string | null
}

function readNotes(
  content: ContentLine[],
  add: (key: FileProblemKey, place: FileProblemPlace) => void,
): RawNote[] {
  const { items, badLines } = collectItems(content, (text) => {
    const match = /^- (.*)$/.exec(text)
    if (match !== null)
      return { inner: match[1]! }
    return /^(?:\* |\+ |\d+[.)] )/.test(text) ? 'bad' : null
  })
  for (const line of badLines)
    add('note_line', { kind: 'line', section: 'Notes', line })

  return items.map((item) => {
    const { body, comment } = splitChildLine(item.inner)
    const { tokens, id } = parseChildComment('Notes', item.line, comment, ['c'], add)
    return { section: 'Notes', line: item.line, id, text: itemText(body, item.cont), created_at: timeValue(tokens, 'c') }
  })
}

interface RawLink extends RawChild {
  url: string
  title: string
  created_at: string | null
}

function readLinks(
  content: ContentLine[],
  add: (key: FileProblemKey, place: FileProblemPlace) => void,
): RawLink[] {
  const { items, badLines } = collectItems(content, (text) => {
    if (!text.startsWith('- '))
      return null
    // Комментарий в конце строки ссылку не портит: сравнение идёт до него.
    const { body } = splitChildLine(text)
    return /^- \[([^\]]*)\]\((.*)\)$/.exec(body.trimEnd()) !== null ? { inner: text } : 'bad'
  })
  for (const line of badLines)
    add('link_line', { kind: 'line', section: 'Links', line })

  return items.map((item) => {
    const { body, comment } = splitChildLine(item.inner)
    const match = /^- \[([^\]]*)\]\((.*)\)$/.exec(body.trimEnd())!
    const { tokens, id } = parseChildComment('Links', item.line, comment, ['c'], add)
    return { section: 'Links', line: item.line, id, url: match[2]!, title: match[1]!, created_at: timeValue(tokens, 'c') }
  })
}

interface RawQuestion extends RawChild {
  text: string
  created_at: string | null
  resolved_at: string | null
}

function readQuestions(
  content: ContentLine[],
  add: (key: FileProblemKey, place: FileProblemPlace) => void,
): RawQuestion[] {
  const { items, badLines } = collectItems(content, (text) => {
    const match = /^- \[([x ])\] (.*)$/i.exec(text)
    if (match !== null)
      return { inner: match[2]!, done: match[1]!.toLowerCase() === 'x' }
    return /^-\s/.test(text) ? 'bad' : null
  })
  for (const line of badLines)
    add('question_line', { kind: 'line', section: 'Questions', line })

  return items.map((item) => {
    const { body, comment } = splitChildLine(item.inner)
    const { tokens, id } = parseChildComment('Questions', item.line, comment, ['c'], add)
    const resolvedAt = timeValue(tokens, 'r')
    // У вопроса чекбокс — та же отметка, что и время решения: расхождение —
    // нарушение; нечитаемое время оставляет отметку неизвестной — чекбокс
    // сверху был бы шумом в обе стороны; у нечитаемого комментария достаточно
    // его перечня проблем.
    const rValue = tokens.get('r')
    if (id !== null && (rValue === undefined || rValue === '' || isValidTimestamp(rValue)) && (item.done === true) !== (resolvedAt !== null))
      add('question_checkbox', { kind: 'line', section: 'Questions', line: item.line })
    return {
      section: 'Questions',
      line: item.line,
      id,
      text: body.trim(),
      created_at: timeValue(tokens, 'c'),
      resolved_at: resolvedAt,
    }
  })
}

// ——— проверки и сборка ———

/** Проверка целости комментариев и id дала сломанные дети — они не попадают в проверки ниже. */
function checkChildIds(
  children: RawChild[],
  add: (key: FileProblemKey, place: FileProblemPlace) => void,
): void {
  const seen = new Set<string>()
  for (const child of [...children].sort((a, b) => a.line - b.line)) {
    if (child.id === null)
      continue
    if (seen.has(child.id)) {
      add('duplicate_child_id', { kind: 'line', section: child.section, line: child.line })
      continue
    }
    seen.add(child.id)
  }
}

/** Каноническая цепочка (ADR 0009): выполненные подряд сверху, не более одного незавершённого — последним. */
function checkChain(
  steps: RawStep[],
  add: (key: FileProblemKey, place: FileProblemPlace) => void,
): void {
  // У ребёнка с нечитаемым комментарием неизвестно время завершения —
  // вердикт цепочки был бы шумом сверху уже перечисленных нарушений. То же
  // у шага, чей чекбокс расходится со временем завершения: выполнен шаг или
  // нет, из файла не понять.
  if (steps.some(step => step.id === null || step.checkbox_done !== (step.completed_at !== null)))
    return

  let openSeen = false
  for (const [index, step] of steps.entries()) {
    const done = step.completed_at !== null
    if (!done) {
      if (index !== steps.length - 1)
        add('chain_open_not_last', { kind: 'line', section: 'Steps', line: step.line })
      openSeen = true
      continue
    }
    if (openSeen)
      add('chain_done_after_open', { kind: 'line', section: 'Steps', line: step.line })
  }
}

/** Разобранное тело до сборки документа. */
interface RawTaskBody {
  focus: string
  steps: RawStep[]
  plan: RawPlanItem[]
  notes: RawNote[]
  links: RawLink[]
  questions: RawQuestion[]
}

// ——— правила полей ———

/**
 * Правила полей модели (`@/model`) поверх прочитанного документа (ADR 0014):
 * нарушение у поля документа получает место-ключ, у ребёнка — его строку в
 * разделе. Дедлайн уже проверен при чтении ключей (`deadlineRule`) — здесь
 * он не повторяется.
 */
function checkFieldRules(
  title: string,
  props: TaskProperties,
  body: RawTaskBody,
  addRule: (place: FileProblemPlace, text: BilingualText) => void,
): void {
  const addIf = (place: FileProblemPlace, text: BilingualText | null): void => {
    if (text !== null)
      addRule(place, text)
  }

  addIf({ kind: 'key', key: 'title' }, titleRule(title))
  addIf({ kind: 'key', key: 'focus' }, focusRule(body.focus))
  if (props.category !== null)
    addIf({ kind: 'key', key: 'category' }, categoryRule(props.category))
  addIf({ kind: 'key', key: 'tags' }, tagProblem(props.tags))

  for (const step of body.steps) {
    const place: FileProblemPlace = { kind: 'line', section: 'Steps', line: step.line }
    addIf(place, stepTitleRule(step.title))
    addIf(place, stepDescriptionRule(step.description))
  }
  for (const item of body.plan)
    addIf({ kind: 'line', section: 'Plan', line: item.line }, planItemTextRule(item.text))
  for (const note of body.notes)
    addIf({ kind: 'line', section: 'Notes', line: note.line }, noteTextRule(note.text))
  for (const link of body.links) {
    const place: FileProblemPlace = { kind: 'line', section: 'Links', line: link.line }
    addIf(place, linkURLRule(link.url))
    addIf(place, linkTitleRule(link.title))
  }
  for (const question of body.questions)
    addIf({ kind: 'line', section: 'Questions', line: question.line }, questionTextRule(question.text))
}

/** Собирает документ: производные величины считаются, файл их не хранит. */
function assembleTask(props: TaskProperties, body: RawTaskBody, title: string, taskId: string): Task {
  const steps = body.steps.map(step => ({
    id: step.id!,
    task_id: taskId,
    title: step.title,
    description: step.description,
    done: step.completed_at !== null,
    started_at: step.started_at!,
    completed_at: step.completed_at,
  }))
  const last = steps.at(-1)

  return {
    id: taskId,
    title,
    focus: body.focus,
    category: props.category,
    tags: props.tags,
    deadline: props.deadline,
    status: props.status,
    created_at: props.created_at,
    updated_at: props.updated_at,
    completed_at: props.completed_at,
    archived_at: props.archived_at,
    current_step: last !== undefined && !last.done ? { id: last.id, title: last.title } : null,
    steps_done: steps.filter(step => step.done).length,
    open_questions: body.questions.filter(question => question.resolved_at === null).length,
    steps,
    // Позиция — с единицы, как в модели (@/model) и операциях домена; файл её не хранит.
    plan: body.plan.map((item, position) => ({ id: item.id!, text: item.text, position: position + 1 })),
    notes: body.notes.map(note => ({
      id: note.id!,
      text: note.text,
      created_at: note.created_at!,
      updated_at: note.created_at!,
    })),
    links: body.links.map(link => ({
      id: link.id!,
      url: link.url,
      title: link.title,
      created_at: link.created_at!,
    })),
    questions: body.questions.map(question => ({
      id: question.id!,
      text: question.text,
      created_at: question.created_at!,
      resolved: question.resolved_at !== null,
      resolved_at: question.resolved_at,
    })),
    relations: [],
  }
}
