import type { PluginKey } from './frontmatter'
import type { SectionName } from './parse'
import type { Task } from '@/model'
import {
  flowTags as flowTagEntries,
  MARKER_VALUE,
  parseFrontmatterKeyLine,
  parseTagsValue,
  PLUGIN_KEYS,

  quoteScalar,
  splitFrontmatter,
} from './frontmatter'
import { SECTION_NAMES } from './parse'

/**
 * Пишет документ задачи в файл (ADR 0009): переписывает только ключи
 * свойств и разделы плагина. Чужие ключи, ключи связей (ADR 0010), чужие
 * разделы, свободный текст, концы строк и формы времён сохраняются;
 * повторная запись того же документа даёт ту же строку. Разделы плагина
 * всегда идут в фиксированном порядке; чужие разделы — после них.
 */
export function serializeTaskFile(task: Task, original: string): string {
  const eol = original.includes('\r\n') ? '\r\n' : '\n'
  const lines = original.split(/\r?\n/)
  const { front, body } = splitFrontmatter(lines)
  const head = front === null
    ? templateFrontmatter(task)
    : ['---', ...rewriteFrontmatter(task, front), '---']
  const tail = rebuildBody(task, body)
  return [...head, ...tail].join(eol) + eol
}

/** Строка «ключ: значение» или «ключ:» у пустого значения. */
function keyLine(key: string, value: string): string {
  return value === '' ? `${key}:` : `${key}: ${value}`
}

/** Значение тегов из документа: потоковый список. */
function flowTags(task: Task): string {
  return flowTagEntries(task.tags)
}

/** Значение ключа плагина из документа; теги — потоковым списком. */
function pluginKeyValue(task: Task, key: PluginKey): string {
  switch (key) {
    case 'taskcontext':
      return MARKER_VALUE
    case 'id':
      return task.id
    case 'status':
      return task.status
    case 'category':
      return task.category === null ? '' : quoteScalar(task.category)
    case 'tags':
      return flowTags(task)
    case 'deadline':
      return task.deadline ?? ''
    case 'created':
      return task.created_at
    case 'updated':
      return task.updated_at
    case 'completed':
      return task.completed_at ?? ''
    case 'archived':
      return task.archived_at ?? ''
  }
}

/** Полный блок свойств для файла, которого ещё не было: все ключи в порядке ADR 0009. */
function templateFrontmatter(task: Task): string[] {
  return [
    '---',
    ...PLUGIN_KEYS.map(key => keyLine(key, pluginKeyValue(task, key))),
    '---',
  ]
}

/** Теги документа совпадают с прочитанными из файла? */
function sameTags(original: string[], tags: string[]): boolean {
  return original.length === tags.length && original.every((entry, i) => entry === tags[i])
}

/** Перезаписывает значения ключей плагина в существующих строках свойств. */
function rewriteFrontmatter(task: Task, front: string[]): string[] {
  const keyLines = new Map<string, number[]>()
  for (let i = 0; i < front.length; i++) {
    const parsed = parseFrontmatterKeyLine(front[i]!)
    if (parsed !== null) {
      const indices = keyLines.get(parsed.key) ?? []
      indices.push(i)
      keyLines.set(parsed.key, indices)
    }
  }

  // Значение tags: форма записи файла сохраняется, пока содержимое не менялось.
  const consumed = new Set<number>()
  const tagsIndex = keyLines.get('tags')?.at(-1)
  let tagsOut: string[] = []
  if (tagsIndex !== undefined) {
    const raw = parseFrontmatterKeyLine(front[tagsIndex]!)!.value
    const original = parseTagsValue(raw, front.slice(tagsIndex + 1))
    const keepForm = original !== null && sameTags(original.entries, task.tags)
    if (keepForm && original.style === 'block') {
      tagsOut = ['tags:', ...task.tags.map(entry => `  - ${quoteScalar(entry)}`)]
    }
    else if (keepForm && original.style === 'scalar') {
      tagsOut = [keyLine('tags', quoteScalar(task.tags[0] ?? ''))]
    }
    else if (keepForm && original.style === 'empty') {
      tagsOut = ['tags:']
    }
    else {
      tagsOut = [keyLine('tags', flowTags(task))]
    }
    for (let i = tagsIndex + 1; i < tagsIndex + 1 + (original?.consumedLines ?? 0); i++)
      consumed.add(i)
  }

  const out: string[] = []
  // Дописанные ключи встают перед первым ключом не плагина (чужим или связи).
  let firstForeign = -1
  for (let i = 0; i < front.length; i++) {
    if (consumed.has(i))
      continue
    const line = front[i]!
    const parsed = parseFrontmatterKeyLine(line)
    if (parsed === null) {
      out.push(line)
      continue
    }
    const { key } = parsed
    const pluginKey = key as PluginKey
    if (!(PLUGIN_KEYS as readonly string[]).includes(key)) {
      if (firstForeign === -1)
        firstForeign = out.length
      out.push(line)
      continue
    }
    // У дубликата ключа значение переписывает только последняя строка, остальные уходят.
    if (keyLines.get(pluginKey)?.at(-1) !== i)
      continue
    out.push(pluginKey === 'tags' ? tagsOut[0]! : keyLine(pluginKey, pluginKeyValue(task, pluginKey)))
    if (pluginKey === 'tags')
      out.push(...tagsOut.slice(1))
  }

  // Не существовавшие ключи с непустым значением дописываются до ключей связей.
  const appended: string[] = []
  for (const key of PLUGIN_KEYS) {
    if (keyLines.has(key))
      continue
    if (key === 'tags') {
      if (task.tags.length > 0)
        appended.push(keyLine(key, flowTags(task)))
      continue
    }
    const value = pluginKeyValue(task, key)
    if (!appendWorthy(task, key, value))
      continue
    appended.push(keyLine(key, value))
  }
  if (firstForeign === -1)
    out.push(...appended)
  else
    out.splice(firstForeign, 0, ...appended)

  return out
}

/** Пустое необязательное значение отсутствующего ключа не дописывается. */
function appendWorthy(task: Task, key: PluginKey, value: string): boolean {
  if (value === '')
    return false
  if (key === 'taskcontext' || key === 'id' || key === 'status' || key === 'created' || key === 'updated')
    return true
  if (key === 'category')
    return task.category !== null
  if (key === 'deadline')
    return task.deadline !== null
  if (key === 'completed')
    return task.completed_at !== null
  return task.archived_at !== null
}

// ——— тело ———

/** Имя заголовка `#`–`######`; null — строка не заголовок. */
function headingName(line: string): string | null {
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

/** Пустые строки в конце блока не попадают в запись: их даёт разделитель блоков. */
function withoutTrailingBlanks(lines: string[]): string[] {
  const result = [...lines]
  while (result.length > 0 && result[result.length - 1]!.trim() === '')
    result.pop()
  return result
}

/** Строка — пункт ребёнка своего раздела? Чужой пункт списка сохраняется как текст. */
function isChildLine(name: SectionName, line: string): boolean {
  switch (name) {
    case 'Steps':
    case 'Questions':
      return /^-\s+\[[x ]\]\s/i.test(line)
    case 'Notes':
      return /^-\s+/.test(line)
    case 'Plan':
      return /^\d+[.)]\s+/.test(line)
    case 'Links':
      return /^-\s+\[[^\]]*\]\(.*\)/.test(line)
    default:
      return false
  }
}

/** Чужие строки внутри раздела плагина: не дети, не продолжения, не пустые. */
function sectionStrays(name: SectionName, content: string[]): string[] {
  const strays: string[] = []
  let afterChild = false
  for (const line of content) {
    if (isChildLine(name, line)) {
      afterChild = true
      continue
    }
    if (line === '')
      continue
    if (afterChild && /^[ \t]/.test(line))
      continue
    afterChild = false
    strays.push(line)
  }
  return strays
}

/** Комментарий ребёнка: `<!-- id:… s:… c:… r:… -->`, части без значений пропадают. */
function childComment(parts: string[]): string {
  return `<!-- ${parts.filter(part => part !== '').join(' ')} -->`
}

/** Первая строка многострочного текста — на строке ребёнка. */
function firstLine(text: string): string {
  const newline = text.indexOf('\n')
  return newline === -1 ? text : text.slice(0, newline)
}

/** Продолжение многострочного текста — строки после первой. */
function restLines(text: string): string {
  const newline = text.indexOf('\n')
  return newline === -1 ? '' : text.slice(newline + 1)
}

/** Строки продолжения с отступом две создания: пустая строка остаётся пустой. */
function indented(text: string): string[] {
  if (text === '')
    return []
  return text.split('\n').map(line => (line === '' ? '' : `  ${line}`))
}

/** Строки раздела плагина из документа. */
function sectionContent(task: Task, name: SectionName): string[] {
  switch (name) {
    case 'Focus':
      return task.focus === '' ? [] : task.focus.split('\n')
    case 'Steps':
      return task.steps.flatMap(step => [
        `- [${step.done ? 'x' : ' '}] ${step.title} ${childComment([
          `id:${step.id}`,
          `s:${step.started_at}`,
          step.completed_at === null ? '' : `c:${step.completed_at}`,
        ])}`,
        ...indented(step.description),
      ])
    case 'Plan':
      return task.plan.flatMap((item, index) => [
        `${index + 1}. ${firstLine(item.text)} ${childComment([`id:${item.id}`])}`,
        ...indented(restLines(item.text)),
      ])
    case 'Notes':
      return task.notes.flatMap(note => [
        `- ${firstLine(note.text)} ${childComment([`id:${note.id}`, `c:${note.created_at}`])}`,
        ...indented(restLines(note.text)),
      ])
    case 'Links':
      return task.links.map(link =>
        `- [${link.title}](${link.url}) ${childComment([`id:${link.id}`, `c:${link.created_at}`])}`,
      )
    case 'Questions':
      return task.questions.map(question =>
        `- [${question.resolved ? 'x' : ' '}] ${question.text} ${childComment([
          `id:${question.id}`,
          `c:${question.created_at}`,
          question.resolved_at === null ? '' : `r:${question.resolved_at}`,
        ])}`,
      )
  }
}

/** Пересобирает тело: преамбула и чужие разделы дословно, разделы плагина в фиксированном порядке. */
function rebuildBody(task: Task, body: string[]): string[] {
  const out: string[] = []

  // Преамбула — строки до первого заголовка, дословно.
  let i = 0
  for (; i < body.length; i++) {
    if (headingName(body[i]!) !== null)
      break
    out.push(body[i]!)
  }

  // Содержание разделов: плагин по имени, чужие разделы — блоки дословно.
  const pluginContent = new Map<SectionName, string[]>()
  const foreignBlocks: string[][] = []
  let pluginName: SectionName | null = null
  for (; i < body.length; i++) {
    const line = body[i]!
    const name = headingName(line)
    if (name !== null) {
      pluginName = null
      if ((SECTION_NAMES as readonly string[]).includes(name)) {
        pluginName = name as SectionName
        if (!pluginContent.has(pluginName))
          pluginContent.set(pluginName, [])
      }
      else {
        foreignBlocks.push([line])
      }
      continue
    }
    if (pluginName !== null) {
      pluginContent.get(pluginName)!.push(line)
    }
    else if (foreignBlocks.length > 0) {
      foreignBlocks[foreignBlocks.length - 1]!.push(line)
    }
  }

  const pushBlock = (block: string[]): void => {
    if (out.length > 0 && out[out.length - 1] !== '')
      out.push('')
    out.push(...withoutTrailingBlanks(block))
  }

  for (const name of SECTION_NAMES) {
    const content = pluginContent.get(name) ?? []
    // В Focus весь текст — фокус документа; чужие строки там не бывают.
    const strays = name === 'Focus' ? [] : sectionStrays(name, content)
    pushBlock([`## ${name}`, '', ...sectionContent(task, name), ...strays])
  }
  for (const block of foreignBlocks)
    pushBlock(block)

  return out
}
