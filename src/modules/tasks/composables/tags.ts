import { LIMITS, tagProblem } from '@/model'

/**
 * Правило тегов одно, в модели (`tagProblem`, ADR 0009): до `LIMITS.tags`
 * уникальных без учёта регистра, каждый непустой, без пробелов, до
 * `LIMITS.tag` символов и хотя бы с одной буквой — правила тега Obsidian.
 * Лимит длины набираемого держит `maxlength` поля; лимит количества и
 * правила значения — здесь.
 */

/**
 * Добавляет тег к списку и возвращает НОВЫЙ массив либо `null`, когда
 * добавлять нечего: пустой ввод (и из одних пробелов), значение вне
 * правил модели, повтор без учёта регистра, теги заполнили лимит.
 * Исходный массив не меняется.
 */
export function tryAddTag(tags: string[], raw: string): string[] | null {
  const tag = raw.trim()
  if (tag === '' || tags.length >= LIMITS.tags || tagProblem([tag]) !== null)
    return null

  // Дубликат — без учёта регистра, как у тегов Obsidian: «Инфра» и «инфра»
  // один тег (правило `tagProblem` модели).
  const key = tag.toLowerCase()
  if (tags.some(existing => existing.toLowerCase() === key))
    return null

  return [...tags, tag]
}
