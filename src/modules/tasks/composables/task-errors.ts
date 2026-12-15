import type { BilingualText, ConflictCode, Locale } from '@/model'
import { ConflictError, NotFoundError, resolveText, ValidationError } from '@/model'

/**
 * Помощники ошибок модели для интерфейса страницы задачи: прежний
 * `api-error` веб-версии читал коды HTTP-ответов, здесь ошибки типизированы
 * классами (ADR 0014), и ветвление идёт по типу и коду. Тексты правил
 * и конфликтов двуязычные — строку для языка выбирает вызывающий
 * (`resolveText`), поэтому все функции принимают `Locale` параметром и
 * остаются чистыми: язык интерфейса читает `interfaceLocale` из `./locale`.
 */

/** Запасной текст операции, у которой причина не объясняется типом ошибки. */
export const OPERATION_FAILED_MESSAGE: BilingualText = { ru: 'Не удалось выполнить действие', en: 'The action failed' }

/** Карта «поле → текст правила» из `ValidationError`, строками языка; не ошибка полей — null. */
export function fieldErrorTexts(cause: unknown, locale: Locale): Record<string, string> | null {
  if (!(cause instanceof ValidationError))
    return null

  const fields: Record<string, string> = {}
  for (const [name, text] of Object.entries(cause.fields))
    fields[name] = text[locale]

  return fields
}

/** Код конфликта из `ConflictError`; не конфликт — null. */
export function conflictCode(cause: unknown): ConflictCode | null {
  return cause instanceof ConflictError ? cause.code : null
}

/** Конфликт с конкретным кодом: таблицы «молчаливое перечитывание или текст». */
export function hasConflictCode(cause: unknown, code: ConflictCode): boolean {
  return conflictCode(cause) === code
}

/** Задача (или её ребёнок) исчезла: чужое или несуществующее id. */
export function isNotFoundError(cause: unknown): boolean {
  return cause instanceof NotFoundError
}

/** Текст причины для тоста или формы: конфликт объясняет себя, поля перечисляются, остальное — запасной текст. */
export function errorText(cause: unknown, fallback: BilingualText, locale: Locale): string {
  if (cause instanceof ConflictError)
    return cause.text[locale]

  if (cause instanceof ValidationError) {
    const parts = Object.values(cause.fields).map(text => text[locale])
    if (parts.length > 0)
      return parts.join('. ')
  }

  return resolveText(fallback, locale)
}
