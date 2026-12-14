import type { CachedFrontmatter, StorageHandlers, TaskStorage } from './storage'

/**
 * Хранилище в памяти — дубль vault для тестов тикета #7:
 * повторяет семантику Obsidian, которую шлюз использует. Пути нормализуются
 * как `normalizePath()`; `process` — «прочитал — изменил — записал» внутри
 * одного вызова, исключение в функции записи файл не трогает; события идут
 * в порядке Obsidian: `create`, `modify`, `delete`, `rename` плюс
 * `metadataChanged` после каждой правки содержимого (в Obsidian метаданные
 * перевариваются вслед за файлом).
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

    // Случай «только регистр»: ключ в памяти точен, замена его же не теряет.
    this.files.delete(key)
    this.files.set(target, source)
    await this.emitRenamed(target, key)
    await this.emitModified(target)
  }

  listMarkdownFiles(): string[] {
    return [...this.files.keys()].filter(path => path.toLowerCase().endsWith('.md'))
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
