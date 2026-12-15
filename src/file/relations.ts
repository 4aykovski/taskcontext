import type { RelationFileKey } from './frontmatter'
import {
  flowTags as flowList,
  indexKeyLines,
  parseFrontmatterKeyLine,
  parseTagsValue,
  PLUGIN_KEYS,
  RELATION_KEYS,
  splitFrontmatter,
} from './frontmatter'

/**
 * Связи в свойствах файла (ADR 0010): ключи `epic`, `blocked_by`, `related`
 * несут списки `[[wikilink]]` в кавычках, алиас после `|` — пояснение связи.
 * Чтение разбирает значения в записи (сырой текст для дословного сохранения
 * плюс ссылка для рёбер); запись переписывает канонически только тронутый
 * операцией ключ, остальные строки файла остаются как написаны.
 */

export type { RelationFileKey } from './frontmatter'

/** Ссылка записи `[[путь|алиас]]`: путь ведёт к файлу задачи, алиас — пояснение связи. */
export interface Wikilink {
  /** Путь ссылки без подзаголовка — то, что разрешает `getFirstLinkpathDest`. */
  linkpath: string
  /** Текст после `|`; null — пояснения нет. */
  alias: string | null
}

/** Разбирает запись `[[…]]`; null — запись не ссылка и ребром не становится. */
export function parseWikilink(entry: string): Wikilink | null {
  const match = /^\[\[([^[|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]$/.exec(entry.trim())
  if (match === null)
    return null
  const linkpath = match[1]!.trim()
  const alias = match[2]?.trim()
  if (linkpath === '')
    return null
  return { linkpath, alias: alias === undefined || alias === '' ? null : alias }
}

/**
 * Каноническая запись связи (ADR 0010): `[[Название]]`, с пояснением —
 * `[[Название|пояснение]]`; пустое пояснение — запись без алиаса.
 */
export function wikilinkFor(title: string, alias?: string | null): string {
  return alias ? `[[${title}|${alias}]]` : `[[${title}]]`
}

/** Одна запись ключа связи: сырой текст для дословного сохранения и ссылка, если запись — wikilink. */
export interface FileRelationEntry {
  /** Текст записи без кавычек — запись писателя и чтение совпадают по нему. */
  text: string
  /** Разобранная ссылка; null — запись не `[[wikilink]]`, ребра из неё нет, текст сохраняется. */
  link: Wikilink | null
}

/** Разобранные ключи связей файла: только записи, ключи без значений дают пустые списки. */
export type FileRelations = Record<RelationFileKey, FileRelationEntry[]>

/** Читает ключи связей из строк свойств (без ограничителей `---`): потоковая, блочная и скалярная формы — как у тегов. */
export function readFileRelations(front: string[]): FileRelations {
  const keyLines = indexKeyLines(front)
  const relations = {} as FileRelations

  for (const key of RELATION_KEYS) {
    const index = keyLines.get(key)?.at(-1)
    if (index === undefined) {
      relations[key] = []
      continue
    }
    const parsed = parseTagsValue(parseFrontmatterKeyLine(front[index]!)!.value, front.slice(index + 1))
    // Значение не список и не строка (голое число, true) — связей из него нет,
    // строки файла при этом сохраняются: ключ трогает только операция над ним.
    relations[key] = parsed === null
      ? []
      : parsed.entries.map(text => ({ text, link: parseWikilink(text) }))
  }

  return relations
}

/**
 * Переписывает один ключ связи (ADR 0010): неизменённые строки — дословно,
 * тронутый ключ — канонически потоком; опустевший список снимает строку
 * ключа, отсутствующий ключ встаёт после ключей плагина и ранее упорядоченных
 * ключей связей, но перед чужими. Файл без блока свойств не меняется —
 * ключи связей живут только в свойствах.
 */
export function writeRelationKey(source: string, key: RelationFileKey, entries: FileRelationEntry[]): string {
  const eol = source.includes('\r\n') ? '\r\n' : '\n'
  const lines = source.split(/\r?\n/)
  const { front, body } = splitFrontmatter(lines)
  if (front === null)
    return source

  const keyLines = indexKeyLines(front)
  const out = [...front]
  const last = keyLines.get(key)?.at(-1)

  if (last !== undefined) {
    // Блочные записи ключа занимают строки после строки `key:` — уходят вместе с ней.
    const parsed = parseFrontmatterKeyLine(front[last]!)!
    const consumed = parseTagsValue(parsed.value, front.slice(last + 1))?.consumedLines ?? 0
    const from = keyLines.get(key)![0]!
    const to = last + consumed
    out.splice(from, to - from + 1)
    if (entries.length === 0)
      return assemble(out, body, eol)
    // Значение при записи: потоковый список в кавычках, как в примере ADR 0010.
    out.splice(from, 0, `${key}: ${flowList(entries.map(entry => entry.text))}`)
    return assemble(out, body, eol)
  }

  if (entries.length === 0)
    return source

  out.splice(insertIndex(out, key), 0, `${key}: ${flowList(entries.map(entry => entry.text))}`)
  return assemble(out, body, eol)
}

/** Позиция нового ключа: после ключей плагина и ключей связей, идущих в порядке ADR 0010 раньше, перед первым чужим. */
function insertIndex(front: string[], key: RelationFileKey): number {
  const order = RELATION_KEYS.indexOf(key)
  let index = front.length
  for (let i = 0; i < front.length; i++) {
    const parsed = parseFrontmatterKeyLine(front[i]!)
    if (parsed === null)
      continue
    if ((PLUGIN_KEYS as readonly string[]).includes(parsed.key))
      continue
    const relationAt = (RELATION_KEYS as readonly string[]).indexOf(parsed.key)
    if (relationAt !== -1) {
      // Чужой по смыслу ключ связи? Оба ключа плагина — новый встаёт по порядку ADR 0010.
      if (relationAt < order)
        continue
      index = i
      break
    }
    index = i
    break
  }
  return index
}

function assemble(front: string[], body: string[], eol: string): string {
  return [...['---', ...front, '---'], ...body].join(eol) + eol
}
