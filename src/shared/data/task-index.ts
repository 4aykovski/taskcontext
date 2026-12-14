import type { TaskStorage } from './storage'
import type { BrokenTaskItem } from './types'
import type { FileProblem, ParsedTaskFile } from '@/file'
import type { BilingualText, Task } from '@/model'
import { MARKER_KEY, MARKER_VALUE, parseTaskFile } from '@/file'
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

/** Текст проблемы «два файла с одним id» — на двух языках из модели. */
export const DUPLICATE_ID_TEXT: BilingualText = {
  ru: 'Два файла претендуют на одну задачу: id повторяется в двух файлах',
  en: 'Two files claim the same task: the id repeats across two files',
}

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

/** id записи: у чистого документа — из документа, у сломанного — прочитанный из свойств. */
function entryId(entry: Indexed): string | null {
  return entry.parsed.broken ? entry.parsed.id : entry.parsed.task.id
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
   * Поколение пути: forget помечает чтения, начатые до удаления или
   * переименования, — их результат индекс не применяет.
   */
  private generations = new Map<string, number>()

  private readonly storage: TaskStorage

  constructor(storage: TaskStorage) {
    this.storage = storage
  }

  // ——— запросы ———

  /** Чистый документ id; null — когда id не один, файл сломан или id неизвестен. */
  task(id: string): Task | null {
    const entries = this.entriesWithId(id)
    if (entries.length !== 1 || entries[0].parsed.broken) {
      return null
    }
    return entries[0].parsed.task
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
    const counts = this.idCounts()
    const tasks: Task[] = []

    for (const entry of this.byPath.values()) {
      if (!entry.parsed.broken) {
        const id = entry.parsed.task.id
        if ((counts.get(id) ?? 0) <= 1) {
          tasks.push(entry.parsed.task)
        }
      }
    }

    return tasks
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
   */
  forget(path: string): string[] {
    this.generations.set(path, (this.generations.get(path) ?? 0) + 1)
    const existing = this.byPath.get(path)
    if (existing === undefined) {
      return []
    }
    this.byPath.delete(path)
    const id = entryId(existing)
    return id === null ? [] : [id]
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

    const affected = new Set<string>()
    const before = existing === undefined ? null : entryId(existing)
    if (before !== null) {
      affected.add(before)
    }
    const after = entry === null ? null : entryId(entry)
    if (after !== null) {
      affected.add(after)
    }
    return [...affected]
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
