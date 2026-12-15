import type { CachedFrontmatter, StorageHandlers, TaskStorage } from './storage'
import { joinPath, parentPath } from './storage'

/**
 * Хранилище в памяти — дубль vault для тестов тикета #7:
 * повторяет семантику Obsidian, которую шлюз использует. Пути нормализуются
 * как `normalizePath()`; `process` — «прочитал — изменил — записал» внутри
 * одного вызова, исключение в функции записи файл не трогает; события идут
 * в порядке Obsidian: `create`, `modify`, `delete`, `rename` плюс
 * `metadataChanged` после каждой правки содержимого (в Obsidian метаданные
 * перевариваются вслед за файлом). `resolveLink` повторяет
 * `MetadataCache.getFirstLinkpathDest`, `rename` переписывает ссылки на
 * переименованный файл, как `FileManager.renameFile`.
 */
export interface MemoryStorageOptions {
  /** Начальные файлы: нормализованный путь → текст. */
  files?: Record<string, string>
  /**
   * Старт с непрогретым кэшем метаданных, как в onload живого Obsidian:
   * `cachedFrontmatter` отвечает, что кэш не готов, пока тест не вызовет
   * `fireMetadataResolved()`. По умолчанию кэш тёплый.
   */
  unresolved?: boolean
}

/** Нормализация пути — документированное поведение `normalizePath()` из obsidian.d.ts. */
function normalizePath(path: string): string {
  const normalized = path
    .normalize('NFC')
    .replace(/[\\/]+/g, '/')
    .replace(/\u00A0|\u202F/g, ' ')
    .trim()
  const trimmed = normalized.replace(/^\/+/, '').replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

/** Минимальное чтение свойств для кэша метаданных: шлюз берёт из них только маркер задачи. */
function frontmatterOf(source: string): Record<string, unknown> | null {
  const lines = source.split(/\r?\n/)
  if (lines[0] !== '---') {
    return null
  }

  const front: Record<string, unknown> = {}
  for (let i = 1; i < lines.length && lines[i] !== '---'; i++) {
    const at = lines[i]!.indexOf(':')
    if (at !== -1) {
      front[lines[i]!.slice(0, at).trim()] = lines[i]!.slice(at + 1).trim()
    }
  }
  return front
}

interface Subscription {
  handlers: StorageHandlers
}

export class MemoryTaskStorage implements TaskStorage {
  private readonly files = new Map<string, string>()
  private readonly subscriptions: Subscription[] = []
  private resolved: boolean

  constructor(options: MemoryStorageOptions = {}) {
    this.resolved = options.unresolved !== true
    for (const [path, source] of Object.entries(options.files ?? {})) {
      this.files.set(normalizePath(path), source)
    }
  }

  async read(path: string): Promise<string | null> {
    return this.files.get(normalizePath(path)) ?? null
  }

  async process(path: string, rewrite: (source: string) => string): Promise<string> {
    const key = normalizePath(path)
    const source = this.files.get(key)
    if (source === undefined) {
      throw new Error(`vault: process: файл не найден — ${key}`)
    }

    const next = rewrite(source)
    this.files.set(key, next)
    await this.emitModified(key)
    return next
  }

  async create(path: string, source: string): Promise<void> {
    const key = normalizePath(path)
    if (this.files.has(key)) {
      throw new Error(`vault: create: файл уже существует — ${key}`)
    }

    this.files.set(key, source)
    await this.emit('created', key)
    await this.emitModified(key)
  }

  async rename(path: string, newPath: string): Promise<void> {
    const key = normalizePath(path)
    const target = normalizePath(newPath)
    const source = this.files.get(key)
    if (source === undefined) {
      throw new Error(`vault: rename: файл не найден — ${key}`)
    }

    // Ссылки переписываются, пока старый путь ещё разрешается
    // (`FileManager.renameFile`); изменённые файлы догоняют событиями modify.
    const relinked = this.updateLinksTo(key, target)
    // Случай «только регистр»: ключ в памяти точен, замена его же не теряет.
    this.files.delete(key)
    this.files.set(target, source)
    await this.emitRenamed(target, key)
    for (const changed of relinked) {
      await this.emit('modified', changed)
      await this.emitModified(changed)
    }
  }

  listMarkdownFiles(): string[] {
    return [...this.files.keys()].filter(path => path.toLowerCase().endsWith('.md'))
  }

  /**
   * Разрешает linkpath в путь файла — как `getFirstLinkpathDest`:
   * относительно файла с ссылкой, затем от корня vault, затем по хвосту
   * пути; из совпадений по хвосту берётся кратчайший.
   */
  resolveLink(linkpath: string, sourcePath: string): string | null {
    const relative = normalizePath(joinPath(parentPath(sourcePath), linkpath))
    for (const candidate of [relative, normalizePath(linkpath)]) {
      const file = candidate.toLowerCase().endsWith('.md') ? candidate : `${candidate}.md`
      if (this.files.has(file)) {
        return file
      }
    }

    const wanted = normalizePath(linkpath).replace(/\.md$/i, '')
    let best: string | null = null
    for (const path of this.files.keys()) {
      if (!path.toLowerCase().endsWith('.md')) {
        continue
      }
      const stem = path.slice(0, -3)
      if ((stem === wanted || stem.endsWith(`/${wanted}`)) && (best === null || stem.length < best.length)) {
        best = path
      }
    }
    return best
  }

  /** Переписывает ссылки на переименованный файл во всех файлах vault; отвечает изменённые пути. */
  private updateLinksTo(oldPath: string, newPath: string): string[] {
    const changed: string[] = []
    for (const [path, source] of this.files) {
      const next = relinkSource(source, path, oldPath, newPath, (linkpath, from) => this.resolveLink(linkpath, from))
      if (next !== null) {
        this.files.set(path, next)
        changed.push(path)
      }
    }
    return changed
  }

  cachedFrontmatter(path: string): CachedFrontmatter {
    if (!this.resolved) {
      return { resolved: false }
    }
    const source = this.files.get(normalizePath(path))
    return { resolved: true, frontmatter: source === undefined ? null : frontmatterOf(source) }
  }

  subscribe(handlers: StorageHandlers): () => void {
    const subscription: Subscription = { handlers }
    this.subscriptions.push(subscription)
    return () => {
      const at = this.subscriptions.indexOf(subscription)
      if (at !== -1) {
        this.subscriptions.splice(at, 1)
      }
    }
  }

  // ——— крючки теста: внешние операции над vault ———

  /** Внешняя правка или создание файла (руками в режиме markdown, другой программой). */
  async put(path: string, source: string): Promise<void> {
    const key = normalizePath(path)
    const existed = this.files.has(key)
    this.files.set(key, source)
    await this.emit(existed ? 'modified' : 'created', key)
    await this.emitModified(key)
  }

  /** Внешнее удаление файла. */
  async remove(path: string): Promise<void> {
    const key = normalizePath(path)
    this.files.delete(key)
    await this.emit('deleted', key)
  }

  /** Кэш метаданных готов первый раз — как `metadataCache.on('resolved')` в живом Obsidian. */
  async fireMetadataResolved(): Promise<void> {
    this.resolved = true
    await this.emitResolved()
  }

  /** Раздаёт событие и ждёт обещаний обработчиков: операция хранилища разрешается после догрузки обработчиков. */
  private async emit(event: 'created' | 'modified' | 'deleted' | 'metadataChanged', path: string): Promise<void> {
    await Promise.all(this.subscriptions.map(({ handlers }) => handlers[event]?.(path)))
  }

  /** Правка содержимого — вслед за ней Obsidian переваривает метаданные. */
  private emitModified(path: string): Promise<void> {
    return this.emit('metadataChanged', path)
  }

  private emitRenamed(path: string, oldPath: string): Promise<void> {
    return Promise.all(this.subscriptions.map(({ handlers }) => handlers.renamed?.(path, oldPath))).then(() => {})
  }

  private emitResolved(): Promise<void> {
    return Promise.all(this.subscriptions.map(({ handlers }) => handlers.metadataResolved?.())).then(() => {})
  }
}

/** Хранилище в памяти для тестов шлюза и видов среза 3. */
export function createMemoryTaskStorage(options: MemoryStorageOptions = {}): MemoryTaskStorage {
  return new MemoryTaskStorage(options)
}

/**
 * Переписывает wikilinks, ведущие в переименованный файл (репетиция
 * `FileManager.renameFile`). Форма ссылки сохраняется: короткая запись
 * `[[Задача]]` остаётся короткой, путь — путём; подзаголовок и алиас не
 * трогаются. null — в тексте нечего переписывать.
 */
function relinkSource(
  source: string,
  sourcePath: string,
  oldPath: string,
  newPath: string,
  resolve: (linkpath: string, sourcePath: string) => string | null,
): string | null {
  let changed = false
  const next = source.replace(/\[\[([^[\]]+)\]\]/g, (whole, inner: string) => {
    const bar = inner.indexOf('|')
    const hash = inner.indexOf('#')
    const cut = bar === -1 || hash === -1 ? Math.max(bar, hash) : Math.min(bar, hash)
    const linkpath = (cut === -1 ? inner : inner.slice(0, cut)).trim()
    if (linkpath === '' || resolve(linkpath, sourcePath) !== oldPath) {
      return whole
    }
    changed = true
    const stem = newPath.replace(/\.md$/i, '')
    const written = linkpath.includes('/') ? stem : stem.split('/').at(-1)!
    return `[[${written}${cut === -1 ? '' : inner.slice(cut)}]]`
  })
  return changed ? next : null
}
