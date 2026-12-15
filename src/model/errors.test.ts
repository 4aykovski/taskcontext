import type { ConflictCode } from './texts'
import { describe, expect, it } from 'bun:test'
import { ConflictError, NotFoundError, ValidationError } from './errors'
import { CONFLICT_TEXTS, NOT_FOUND_TEXTS } from './texts'

/** Все десять кодов конфликта — прежних, как в бывшем API. */
const CONFLICT_CODES: ConflictCode[] = [
  'task_not_active',
  'task_not_completed',
  'task_already_archived',
  'task_not_archived',
  'open_step_exists',
  'step_already_completed',
  'next_step_completed',
  'step_not_completed',
  'relation_exists',
  'epic_cycle',
]

describe('ValidationError', () => {
  it('несёт карту полей, собранную одной проверкой по нескольким полям', () => {
    const error = new ValidationError({
      title: { ru: 'Укажите название', en: 'Enter a title' },
      deadline: { ru: 'Дата должна быть в формате ГГГГ-ММ-ДД', en: 'The date must be in YYYY-MM-DD format' },
    })
    expect(error).toBeInstanceOf(Error)
    expect(error.fields.title?.ru).toBe('Укажите название')
    expect(error.fields.deadline?.en).toBe('The date must be in YYYY-MM-DD format')
  })
})

describe('ConflictError', () => {
  it('создаётся для каждого из десяти кодов', () => {
    for (const code of CONFLICT_CODES) {
      const error = new ConflictError(code)
      expect(error.code, code).toBe(code)
      expect(error).toBeInstanceOf(Error)
    }
  })

  it('несёт двуязычный текст для каждого кода', () => {
    for (const code of CONFLICT_CODES) {
      const error = new ConflictError(code)
      expect(error.text, code).toEqual(CONFLICT_TEXTS[code])
    }
  })
})

describe('NotFoundError', () => {
  it('создаётся без сообщения', () => {
    expect(new NotFoundError()).toBeInstanceOf(Error)
  })

  it('принимает сообщение вызывающего', () => {
    const error = new NotFoundError('Задача не найдена')
    expect(error.message).toBe('Задача не найдена')
  })

  it('несёт двуязычный текст рядом с прежним сообщением', () => {
    const error = new NotFoundError(NOT_FOUND_TEXTS.task_not_found.ru, NOT_FOUND_TEXTS.task_not_found)

    expect(error.message).toBe('Задача не найдена')
    expect(error.text).toEqual(NOT_FOUND_TEXTS.task_not_found)
  })

  it('без двуязычного текста поле пустое — прежним вызовам', () => {
    expect(new NotFoundError('Шаг не найден').text).toBeUndefined()
    expect(new NotFoundError().message).toBe('model: not found')
  })
})
