import type { TaskStorage } from './storage'
import type { BrokenTaskItem } from './types'
import type { RelationEndpoints } from '@/domain'
import type { FileProblem, FileRelationEntry, ParsedTaskFile, RelationFileKey } from '@/file'
import type { Relation, Task, TaskRelation } from '@/model'
import { relationIdOf } from '@/domain'
import { DUPLICATE_ID_TEXT, MARKER_KEY, MARKER_VALUE, parseTaskFile, RELATION_KEYS } from '@/file'
import { parseFrontmatterKeyLine, parseScalarValue, splitFrontmatter } from '@/file/frontmatter'

/**
 * Индекс задач: файлы с маркером (`taskcontext: task`), найденные через
 * кэш метаданных, с разобранными документами. Индекс перестраивается по
 * событиям файлов и метаданных; методы `sync`/`forget`/`rebuildAll`
 * отвечают списком затронутых id — по ним шлюз будит подписчиков.
 *
 * Нарушенные файлы живут в индексе под своим id (когда он читается) с
 * перечнем проблем и никогда не отдаются как документ. Два файла с одним
 * id — нарушение для обоих: оба помечаются проблемой повтора и оба
 * закрываются для записи, пока дубль не исчезнет.
 */

const DUPLICATE_ID_PROBLEM: FileProblem = { place: { kind: 'key', key: 'id' }, text: DUPLICATE_ID_TEXT }

/** Есть ли маркер задачи во frontmatter текста: заметки без маркера дальше не читаются. */
function hasMarkerInText(source: string): boolean {
  const { front } = splitFrontmatter(source.split(/\r?\n/))
  if (front === null) {
    return false
  }
  return front.some((line) => {
    const parsed = parseFrontmatterKeyLine(line)
    return parsed !== null && parsed.key === MARKER_KEY && parseScalarValue(parsed.value).value === MARKER_VALUE
  })
}

/** Запись индекса по одному пути: документ или сломанный разбор. */
interface Indexed {
  path: string
  parsed: ParsedTaskFile
}

/** Файл-держатель ребра: задача, чьё свойство несёт ключ связи (ADR 0010). */
export interface IndexedRelationHolder {
  /** id задачи-держателя. */
  id: string
  /** Путь файла держателя. */
  path: string
  /** Ключ связи, которым записано ребро. */
  key: RelationFileKey
  /** Сырая запись в файле держателя — по ней писатель вычищает строку. */
  entry: string
}

/**
 * Ребро индекса: тройка «тип, откуда, куда» плюс держатели ключа. Ребро,
 * записанное руками в оба файла, склеивается в одно — держателей два.
 */
export interface IndexedRelation {
  /** id из тройки; для `relates` пара упорядочена — обратная запись даёт тот же id. */
  id: string
  type: Relation['type']
  from_id: string
  to_id: string
  /** Пояснение связи — алиас первой держащей записи (ADR 0010, 4.3); null — пояснения нет. */
  explanation: string | null
  holders: IndexedRelationHolder[]
}

/** id записи: у чистого документа — из документа, у сломанного — прочитанный из свойств. */
function entryId(entry: Indexed): string | null {
  return entry.parsed.broken ? entry.parsed.id : entry.parsed.task.id
}

/**
 * Ребро записи на конце ссылки: тройка «тип, откуда, куда» по ключу
 * держателя и соседу записи (ADR 0010). Ключ держит хранящую сторону:
 * `epic` и `blocked_by` — цель, `related` — создателя.
 */
export function relationEdgeOf(
  holderId: string,
  otherId: string,
  key: RelationFileKey,
): RelationEndpoints {
  return key === 'related'
    ? { from_id: holderId, to_id: otherId, type: 'relates' }
    : { from_id: otherId, to_id: holderId, type: key === 'epic' ? 'epic' : 'blocks' }
}
/** Порядок рёбер и связей: устойчивый — тип, источник, цель. */
function compareRelations(a: Pick<IndexedRelation, 'type' | 'from_id' | 'to_id'>, b: Pick<IndexedRelation, 'type' | 'from_id' | 'to_id'>): number {
  return a.type.localeCompare(b.type) || a.from_id.localeCompare(b.from_id) || a.to_id.localeCompare(b.to_id)
}

/** Заголовок записи: у сломанного файла — имя файла, у чистого — название из пути. */
function entryTitle(entry: Indexed): string {
  return entry.parsed.broken ? entry.parsed.title : entry.parsed.task.title
}

/** Разборы совпадают по содержимому: литералы парсера дают устойчивый порядок ключей. */
function sameParsed(a: ParsedTaskFile, b: ParsedTaskFile): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Нарушенная запись из разбора: проблемы разбора плюс проблема повтора, когда id не один. */
function brokenEntryItem(entry: Indexed, duplicated: boolean): BrokenTaskItem {
  const problems = entry.parsed.broken ? [...entry.parsed.problems] : []
  if (duplicated) {
    problems.push(DUPLICATE_ID_PROBLEM)
  }
  return {
    path: entry.path,
    title: entryTitle(entry),
    id: entryId(entry),
    problems,
  }
}

export class TaskIndex {
  private byPath = new Map<string, Indexed>()

  /** Очереди перестроения по путям: чтения одного пути не переезжают друг друга. */
  private queues = new Map<string, Promise<unknown>>()

  /**
   * Документы с достроенными связями (`Task.relations` — обе стороны с
   * карточками соседей, ADR 0010). Объект держится, пока документ не
   * поменялся: неизменённая задача отдаётся тем же объектом, и подписчики
   * шлюза не будятся зря. Нарушенные, продублированные и неизвестные id
   * документов здесь не имеют.
   */
  private docsById = new Map<string, Task>()

  /** Связи каждого чистого документа — обе стороны, для сравнения при перестроении. */
  private relationsById = new Map<string, TaskRelation[]>()

  /** Все рёбра индекса — заготовка графа (4.2) и материал правил шлюза. */
  private edges: IndexedRelation[] = []

  /**
   * Поколение пути: forget помечает чтения, начатые до удаления или
   * переименования, — их результат индекс не применяет.
   */
  private generations = new Map<string, number>()

  private readonly storage: TaskStorage

  constructor(storage: TaskStorage) {
    this.storage = storage
  }

  // ——— запросы ———

  /** Чистый документ id с достроенными связями; null — когда id не один, файл сломан или id неизвестен. */
  task(id: string): Task | null {
    return this.docsById.get(id) ?? null
  }

  /** Путь чистого документа id; null — записываться некуда. */
  pathOf(id: string): string | null {
    const entries = this.entriesWithId(id)
    return entries.length === 1 && !entries[0].parsed.broken ? entries[0].path : null
  }

  /** id записи по пути: из документа или из свойств сломанного файла; null — путь не в индексе. */
  idAt(path: string): string | null {
    const entry = this.byPath.get(path)
    return entry === undefined ? null : entryId(entry)
  }

  /** Нарушенная запись id: сломанный файл или повтор id; null — задача чистая или неизвестна. */
  brokenItem(id: string): BrokenTaskItem | null {
    const entries = this.entriesWithId(id)
    if (entries.length === 0 || (entries.length === 1 && !entries[0].parsed.broken)) {
      return null
    }
    return brokenEntryItem(entries.find(entry => entry.parsed.broken) ?? entries[0], entries.length > 1)
  }

  /** Все нарушенные записи: сломанные файлы и повторы id, по названию и пути. */
  brokenItems(): BrokenTaskItem[] {
    const counts = this.idCounts()
    const items: Array<{ item: BrokenTaskItem, title: string, path: string }> = []

    for (const entry of this.byPath.values()) {
      const id = entryId(entry)
      const duplicated = id !== null && (counts.get(id) ?? 0) > 1
      if (entry.parsed.broken || duplicated) {
        const item = brokenEntryItem(entry, duplicated)
        items.push({ item, title: item.title, path: entry.path })
      }
    }

    return items
      .sort((a, b) => a.title.localeCompare(b.title) || a.path.localeCompare(b.path))
      .map(entry => entry.item)
  }

  /** Чистые недублированные документы — материал списков, поиска и счётчиков. */
  allTasks(): Task[] {
    return [...this.docsById.values()]
  }

  /** Все рёбра индекса: тройки с держателями ключей — правила шлюза и `listRelations`. */
  relations(): IndexedRelation[] {
    return this.edges
  }

  /** id чистой недублированной задачи по пути файла; null — путь не у чистой задачи. */
  cleanIdAt(path: string): string | null {
    const parsed = this.byPath.get(path)?.parsed
    if (parsed === undefined || parsed.broken) {
      return null
    }
    const id = parsed.task.id
    return (this.idCounts().get(id) ?? 0) === 1 ? id : null
  }

  // ——— перестроение ———

  /**
   * Перечитывает один путь: маркер через кэш метаданных или текст,
   * документ — через `parseTaskFile`. Чтения одного пути выстраиваются
   * в очередь — отставшее чтение не перезаписывает индекс более старым
   * разбором. Отвечает id, чьи записи изменились, — их получают
   * подписчики; перемен без перемен в тексте ответ пуст.
   */
  sync(path: string): Promise<string[]> {
    return this.enqueue(path, () => this.syncNow(path))
  }

  /** Нарушенная запись по пути: сломанный разбор или повтор id; null — путь чист или неизвестен. */
  brokenAt(path: string): BrokenTaskItem | null {
    const entry = this.byPath.get(path)
    if (entry === undefined) {
      return null
    }
    const id = entryId(entry)
    const duplicated = id !== null && (this.idCounts().get(id) ?? 0) > 1
    if (!entry.parsed.broken && !duplicated) {
      return null
    }
    return brokenEntryItem(entry, duplicated)
  }

  /**
   * Убирает путь из индекса и отвечает id, который этим путём был
   * представлен. forget идёт мимо очереди пути, поэтому чтение могло
   * остаться в полёте со снимком файла, которого больше нет: поколение
   * помечает такое чтение устаревшим, и syncNow путь не воскрешает.
   * Связи перестраиваются целиком: держатели рёбер, названных убранным
   * файлом, теряют ребро и будятся вместе с самой задачей.
   */
  forget(path: string): string[] {
    this.generations.set(path, (this.generations.get(path) ?? 0) + 1)
    const existing = this.byPath.get(path)
    if (existing === undefined) {
      return []
    }
    this.byPath.delete(path)
    const id = entryId(existing)
    const affected = new Set(this.applyRelations())
    if (id !== null) {
      affected.add(id)
    }
    this.redecorate(affected)
    return [...affected]
  }

  /** Полное перестроение по списку файлов хранилища: затронуты все известные id. */
  async rebuildAll(): Promise<string[]> {
    const before = new Set(this.knownIds())

    const entries = new Map<string, Indexed>()
    for (const path of this.storage.listMarkdownFiles()) {
      const entry = await this.parseEntry(path)
      if (entry !== null) {
        entries.set(path, entry)
      }
    }
    this.byPath = entries

    this.docsById.clear()
    this.applyRelations()
    this.redecorate(this.knownIds())

    return [...new Set([...before, ...this.knownIds()])]
  }

  // ——— внутреннее ———

  /**
   * Разбирает путь в запись. Разобранные свойства судят маркером без чтения
   * файла: свойств нет или маркера в них нет — файл не читается вовсе, так
   * заметки без свойств не перечитываются на каждой перестройке. Кэш ещё не
   * разобрал файл — маркер решается в самом тексте: так файл, созданный
   * секунду назад, виден без ожидания событий метаданных, а файл с
   * непрочитанными свойствами не выпадает из индекса молча.
   */
  private async parseEntry(path: string): Promise<Indexed | null> {
    const cached = this.storage.cachedFrontmatter(path)
    if (cached.resolved && (cached.frontmatter === null || cached.frontmatter[MARKER_KEY] !== MARKER_VALUE)) {
      return null
    }

    const source = await this.storage.read(path)
    if (source === null) {
      return null
    }
    if (!cached.resolved && !hasMarkerInText(source)) {
      return null
    }

    return { path, parsed: parseTaskFile(source, path) }
  }

  /**
   * Операции одного пути — в очередь: более поздняя начинается только после
   * предыдущей, что бы ни ответило отставшее чтение.
   */
  private enqueue<T>(path: string, run: () => Promise<T>): Promise<T> {
    const tail = (this.queues.get(path) ?? Promise.resolve()).then(run, run)
    this.queues.set(path, tail.catch(() => {}))
    return tail
  }

  private async syncNow(path: string): Promise<string[]> {
    const generation = this.generations.get(path) ?? 0
    const entry = await this.parseEntry(path)
    if ((this.generations.get(path) ?? 0) !== generation) {
      // Пока путь читался, его забыли: снимок устарел, путь не воскресает.
      this.byPath.delete(path)
      return []
    }
    // Предыдущее состояние читается после разбора — по факту на момент
    // записи: параллельная перестройка того же пути уже могла успеть.
    const existing = this.byPath.get(path)
    if (entry !== null) {
      this.byPath.set(path, entry)
    }
    else {
      this.byPath.delete(path)
    }

    const unchanged = existing !== undefined && entry !== null && sameParsed(existing.parsed, entry.parsed)
    if (unchanged) {
      return []
    }

    // Связи пересчитываются целиком: правка одного файла меняет рёбра его
    // задачи и всех задач, названных в её старых и новых ключах; держатели,
    // чьи связи не сдвинулись, остаются с прежним объектом документа.
    const affected = new Set(this.applyRelations())
    const before = existing === undefined ? null : entryId(existing)
    if (before !== null) {
      affected.add(before)
    }
    const after = entry === null ? null : entryId(entry)
    if (after !== null) {
      affected.add(after)
    }
    this.redecorate(affected)
    return [...affected]
  }

  // ——— связи (ADR 0010) ———

  /**
   * Пересчитывает рёбра и связи всех чистых задач по текущему разбору.
   * Рёбра склеиваются по тройке «тип, откуда, куда»: ребро, записанное
   * руками в оба файла, читается как одно с двумя держателями. Отвечает id,
   * чьи связи поменялись (по содержанию) против прежних.
   */
  private applyRelations(): string[] {
    const previous = this.relationsById
    const scanned = this.scanRelations()

    this.relationsById = scanned.relations
    this.edges = scanned.edges

    const affected = new Set<string>()
    for (const [id, relations] of scanned.relations) {
      if (JSON.stringify(previous.get(id)) !== JSON.stringify(relations)) {
        affected.add(id)
      }
    }
    for (const id of previous.keys()) {
      if (!scanned.relations.has(id)) {
        affected.add(id)
      }
    }
    return [...affected]
  }

  /**
   * Достраивает документы затронутых id: разбор последнего текста плюс
   * связи. Объект пересоздаётся только у затронутых — неизменённые задачи
   * отдают в подписки тот же объект, как и раньше.
   */
  private redecorate(ids: Iterable<string>): void {
    const counts = this.idCounts()
    for (const id of ids) {
      const parsed = this.entriesWithId(id)[0]?.parsed
      const ok = parsed !== undefined && !parsed.broken && (counts.get(id) ?? 0) === 1
      if (!ok || parsed.broken) {
        this.docsById.delete(id)
        continue
      }
      this.docsById.set(id, { ...parsed.task, relations: this.relationsById.get(id) ?? [] })
    }
  }

  /** Обходит чистые недублированные файлы: тройки рёбер и связи каждой задачи — обе стороны с карточками соседей. */
  private scanRelations(): { edges: IndexedRelation[], relations: Map<string, TaskRelation[]> } {
    const counts = this.idCounts()
    const cleanIds = new Map<string, string>() // путь → id чистой задачи
    const cleanDocs = new Map<string, { path: string, doc: Task, relations: Record<RelationFileKey, FileRelationEntry[]> }>() // id → путь, документ и записи ключей связей
    for (const [path, entry] of this.byPath) {
      const parsed = entry.parsed
      if (parsed.broken) {
        continue
      }
      const id = parsed.task.id
      // Дубль id нарушает оба файла (объявление индекса): ни ключей, ни
      // рёбер от них — сосед по ссылке видит «задача удалена», а не карточку
      // первого из двух файлов.
      if ((counts.get(id) ?? 0) > 1 || cleanDocs.has(id)) {
        continue
      }
      cleanIds.set(path, id)
      cleanDocs.set(id, { path, doc: parsed.task, relations: parsed.relations })
    }

    /** id задачи на конце ссылки; не разрешается в чистый документ — сырой linkpath записи. */
    const otherOf = (entry: FileRelationEntry, holderPath: string): string => {
      if (entry.link === null) {
        return entry.text
      }
      const resolved = this.storage.resolveLink(entry.link.linkpath, holderPath)
      const id = resolved === null ? null : cleanIds.get(resolved) ?? null
      return id ?? entry.link.linkpath
    }

    const edges = new Map<string, IndexedRelation>()
    for (const [holderId, holder] of cleanDocs) {
      for (const key of RELATION_KEYS) {
        for (const item of holder.relations[key]) {
          if (item.link === null) {
            continue
          }
          const other = otherOf(item, holder.path)
          const edge = relationEdgeOf(holderId, other, key)
          const id = relationIdOf(edge.type, edge.from_id, edge.to_id)
          const record: IndexedRelationHolder = { id: holderId, path: holder.path, key, entry: item.text }
          const existing = edges.get(id)
          if (existing === undefined) {
            // Ребро, записанное руками в оба файла, склеивается в одно:
            // пояснение берётся у первой держащей записи.
            edges.set(id, { id, type: edge.type, from_id: edge.from_id, to_id: edge.to_id, explanation: item.link.alias, holders: [record] })
          }
          else {
            existing.holders.push(record)
          }
        }
      }
    }

    const sorted = [...edges.values()].sort(compareRelations)

    const relations = new Map<string, TaskRelation[]>()
    for (const id of cleanDocs.keys()) {
      relations.set(id, [])
    }
    for (const edge of sorted) {
      for (const own of [edge.from_id, edge.to_id]) {
        const doc = cleanDocs.get(own)
        if (doc === undefined) {
          continue
        }
        const neighbour = own === edge.from_id ? edge.to_id : edge.from_id
        const other = cleanDocs.get(neighbour)
        relations.get(own)!.push({
          id: edge.id,
          from_id: edge.from_id,
          to_id: edge.to_id,
          type: edge.type,
          explanation: edge.explanation,
          created_at: null,
          other: other === undefined
            ? null
            : {
                id: neighbour,
                title: other.doc.title,
                status: other.doc.status,
                category: other.doc.category,
              },
        })
      }
    }
    for (const list of relations.values()) {
      list.sort(compareRelations)
    }

    return { edges: sorted, relations }
  }

  private entriesWithId(id: string): Indexed[] {
    const entries: Indexed[] = []
    for (const entry of this.byPath.values()) {
      if (entryId(entry) === id) {
        entries.push(entry)
      }
    }
    return entries
  }

  private idCounts(): Map<string, number> {
    const counts = new Map<string, number>()
    for (const id of this.knownIds()) {
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    return counts
  }

  private knownIds(): string[] {
    const ids: string[] = []
    for (const entry of this.byPath.values()) {
      const id = entryId(entry)
      if (id !== null) {
        ids.push(id)
      }
    }
    return ids
  }
}
