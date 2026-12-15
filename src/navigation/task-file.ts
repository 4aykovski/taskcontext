import type { App, CachedMetadata } from 'obsidian'
import { TFile } from 'obsidian'
import { MARKER_KEY, MARKER_VALUE } from '@/file'

/**
 * Помощники вокруг файла задачи: факт «это задача» берётся из свойства
 * `taskcontext: task` в кэше метаданных (ADR 0009). Содержимое файла
 * отсюда не читается — для него есть шлюз `src/shared/data`.
 */

/** Файл по пути: null для папок и несуществующих путей. */
export function fileAtPath(app: App, path: string | null | undefined): TFile | null {
  if (!path)
    return null

  const file = app.vault.getAbstractFileByPath(path)
  return file instanceof TFile ? file : null
}

/**
 * Файл задачи: путь ведёт в .md и метаданные несут маркер. Кэш метаданных
 * готов не сразу после правки — свежесозданный файл один раз открывается
 * как обычная заметка (оговорка ADR 0011), повторное открытие — видом.
 */
export function isTaskPath(app: App, path: string | null | undefined): boolean {
  const file = fileAtPath(app, path)
  if (file === null || file.extension !== 'md')
    return false

  const cache: CachedMetadata | null = app.metadataCache.getFileCache(file)
  return cache?.frontmatter?.[MARKER_KEY] === MARKER_VALUE
}
