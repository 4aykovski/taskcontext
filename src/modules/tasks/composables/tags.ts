import { MAX_TAGS } from './limits'

/**
 * Правила тегов (дизайн §7.1): до `MAX_TAGS` уникальных, каждый до
 * `TAG_MAX_LENGTH` символов, свободный текст. Лимит длины набираемого
 * держит `maxlength` поля, лимит количества и уникальность — `tryAddTag`.
 */

/**
 * Добавляет тег к списку и возвращает НОВЫЙ массив либо `null`, когда
 * добавлять нечего: пустой ввод (и из одних пробелов), дубликат, теги
 * заполнили лимит. Исходный массив не меняется.
 */
export function tryAddTag(tags: string[], raw: string): string[] | null {
  const tag = raw.trim()
  if (!tag || tags.length >= MAX_TAGS || tags.includes(tag))
    return null

  return [...tags, tag]
}
