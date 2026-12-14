import type { BilingualText, ConflictCode } from './texts'
import { CONFLICT_TEXTS } from './texts'

/**
 * Ошибки модели — перенос формы ошибок бывшего API (ADR 0014): валидация
 * несёт карту «поле → текст», конфликт — код и двуязычный текст, пропавшее
 * id — сообщение, а когда место ошибки знает текст — и двуязычный текст.
 * HTTP-маппинга больше нет: интерфейс работает с типами напрямую.
 */

/** Нарушены правила полей: одна проверка собирает карту по всем нарушенным полям сразу. */
export class ValidationError extends Error {
  /** Карта «имя поля как в бывшем API (snake_case) → двуязычный текст правила». */
  readonly fields: Record<string, BilingualText>

  constructor(fields: Record<string, BilingualText>) {
    super('model: field rules failed')
    this.name = 'ValidationError'
    this.fields = fields
  }
}

/** Действие противоречит состоянию документа: код решает, что показать интерфейсу. */
export class ConflictError extends Error {
  readonly code: ConflictCode
  /** Текст для показа на двух языках; строку для языка выбирает `resolveText`. */
  readonly text: BilingualText

  constructor(code: ConflictCode) {
    super(CONFLICT_TEXTS[code].ru)
    this.name = 'ConflictError'
    this.code = code
    this.text = CONFLICT_TEXTS[code]
  }
}

/** id не найден: чужая или неизвестная задача, шаг, заметка, ссылка, вопрос или пункт плана. */
export class NotFoundError extends Error {
  /** Двуязычный текст «не найдено», когда место ошибки знает его; без него интерфейс показывает запасной. */
  readonly text?: BilingualText

  constructor(message = 'model: not found', text?: BilingualText) {
    super(message)
    this.name = 'NotFoundError'
    this.text = text
  }
}
