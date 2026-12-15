import type { App, EventRef, TAbstractFile, TFile } from 'obsidian'
import type { CachedFrontmatter, StorageHandlers, TaskStorage } from './storage'
import { TFile as TFileClass } from 'obsidian'

/**
 * Хранилище шлюза поверх живого Obsidian — тонкая проводка: чтение и
 * атомарный process — `Vault`, свойства — кэш метаданных, переименование —
 * `FileManager.renameFile` (ссылки Obsidian обновляет сам), события —
 * `vault.on` и `metadataCache.on`. Своя логика одна: `ensureFolder`
 * перед созданием файла заводит недостающие папки. Регистрация событий
 * идёт через `registerEvent` плагина: Obsidian снимает их сам при
 * выгрузке.
 */
export function createObsidianTaskStorage(app: App, registerEvent: (ref: EventRef) => void): TaskStorage {
  /** TFile по пути или null: папки и отсутствующие пути — не файлы. */
  const fileAt = (path: string): TFile | null => {
    const found: TAbstractFile | null = app.vault.getAbstractFileByPath(path)
    return found instanceof TFileClass ? found : null
  }

  /** Событие vault только о файлах: папки обработчикам шлюза не приходят. */
  const fileOf = (file: TAbstractFile, deliver: (path: string) => void): void => {
    if (file instanceof TFileClass) {
      deliver(file.path)
    }
  }

  return {
    async read(path) {
      const file = fileAt(path)
      return file === null ? null : app.vault.read(file)
    },

    async process(path, rewrite) {
      const file = fileAt(path)
      if (file === null) {
        throw new Error(`vault: process: файл не найден — ${path}`)
      }
      return app.vault.process(file, rewrite)
    },

    async create(path, source) {
      // Папка настроек может ещё не существовать — создаём недостающие ярусы.
      const at = path.lastIndexOf('/')
      if (at > 0) {
        await ensureFolder(app, path.slice(0, at))
      }
      await app.vault.create(path, source)
    },

    async rename(path, newPath) {
      const file = fileAt(path)
      if (file === null) {
        throw new Error(`vault: rename: файл не найден — ${path}`)
      }
      const at = newPath.lastIndexOf('/')
      if (at > 0) {
        await ensureFolder(app, newPath.slice(0, at))
      }
      await app.fileManager.renameFile(file, newPath)
    },

    listMarkdownFiles() {
      return app.vault.getMarkdownFiles().map(file => file.path)
    },

    cachedFrontmatter(path): CachedFrontmatter {
      const file = fileAt(path)
      if (file === null) {
        return { resolved: true, frontmatter: null }
      }
      const cache = app.metadataCache.getFileCache(file)
      // Записи кэша нет — файл ещё не разобран; записи нет, а свойств в ней
      // нет — свойств у файла нет: кэш сам различает оба случая.
      if (cache === null) {
        return { resolved: false }
      }
      return { resolved: true, frontmatter: cache.frontmatter ?? null }
    },

    resolveLink(linkpath, sourcePath) {
      return app.metadataCache.getFirstLinkpathDest(linkpath, sourcePath)?.path ?? null
    },

    subscribe(handlers: StorageHandlers): () => void {
      registerEvent(app.vault.on('create', file => fileOf(file, path => handlers.created?.(path))))
      registerEvent(app.vault.on('modify', file => fileOf(file, path => handlers.modified?.(path))))
      registerEvent(app.vault.on('delete', file => fileOf(file, path => handlers.deleted?.(path))))
      registerEvent(app.vault.on('rename', (file, oldPath) => fileOf(file, path => handlers.renamed?.(path, oldPath))))
      registerEvent(app.metadataCache.on('changed', file => handlers.metadataChanged?.(file.path)))
      registerEvent(app.metadataCache.on('resolved', () => handlers.metadataResolved?.()))

      // В живом Obsidian подписки снимает плагин через registerEvent; для
      // симметрии с интерфейсом отписка — пустая операция.
      return () => {}
    },
  }
}

/** Создаёт папку с недостающими родителями; существующая остаётся как была. */
async function ensureFolder(app: App, folder: string): Promise<void> {
  const parts = folder.split('/').filter(part => part !== '')
  let current = ''

  for (const part of parts) {
    current = current === '' ? part : `${current}/${part}`
    const found = app.vault.getAbstractFileByPath(current)
    if (found === null) {
      await app.vault.createFolder(current)
    }
  }
}
