import { describe, expect, it } from 'bun:test'
import { ConflictError, FIELD_RULE_TEXTS, NotFoundError, ValidationError } from '@/model'
import { errorText, fieldErrorTexts, hasConflictCode, isNotFoundError, OPERATION_FAILED_MESSAGE } from './task-errors'

describe('ошибки модели для интерфейса страницы', () => {
  it('ValidationError даёт карту «поле → текст» строками языка', () => {
    const cause = new ValidationError({ title: FIELD_RULE_TEXTS.title_required, focus: FIELD_RULE_TEXTS.focus_max })

    expect(fieldErrorTexts(cause, 'ru')).toEqual({
      title: FIELD_RULE_TEXTS.title_required.ru,
      focus: FIELD_RULE_TEXTS.focus_max.ru,
    })
    expect(fieldErrorTexts(cause, 'en')!.title).toBe(FIELD_RULE_TEXTS.title_required.en)
  })

  it('не ошибка полей — карты нет', () => {
    expect(fieldErrorTexts(new ConflictError('task_not_active'), 'ru')).toBeNull()
    expect(fieldErrorTexts(new Error('сеть'), 'ru')).toBeNull()
    expect(fieldErrorTexts(null, 'ru')).toBeNull()
  })

  it('код конфликта читается и сравнивается', () => {
    const cause = new ConflictError('step_already_completed')

    expect(hasConflictCode(cause, 'step_already_completed')).toBe(true)
    expect(hasConflictCode(cause, 'open_step_exists')).toBe(false)
    expect(conflictAbsent(new Error('сеть'))).toBe(true)
  })

  it('не найдено — классом, не кодом', () => {
    expect(isNotFoundError(new NotFoundError())).toBe(true)
    expect(isNotFoundError(new ConflictError('task_not_active'))).toBe(false)
    expect(isNotFoundError(null)).toBe(false)
  })

  it('текст причины: конфликт объясняет себя, поля перечисляются, остальное — запасной', () => {
    expect(errorText(new ConflictError('task_not_active'), OPERATION_FAILED_MESSAGE, 'ru')).toBe('Завершить можно только задачу в работе')
    expect(errorText(new ConflictError('task_not_active'), OPERATION_FAILED_MESSAGE, 'en')).toBe('Only a task in progress can be completed')

    const fields = new ValidationError({ title: FIELD_RULE_TEXTS.title_required, deadline: FIELD_RULE_TEXTS.deadline_format })
    expect(errorText(fields, OPERATION_FAILED_MESSAGE, 'ru')).toBe(`${FIELD_RULE_TEXTS.title_required.ru}. ${FIELD_RULE_TEXTS.deadline_format.ru}`)

    expect(errorText(new Error('ECONNREFUSED'), OPERATION_FAILED_MESSAGE, 'ru')).toBe(OPERATION_FAILED_MESSAGE.ru)
    expect(errorText(new Error('ECONNREFUSED'), OPERATION_FAILED_MESSAGE, 'en')).toBe(OPERATION_FAILED_MESSAGE.en)
  })
})

/** Код конфликта отсутствует: не конфликт и не ошибка вовсе. */
function conflictAbsent(cause: unknown): boolean {
  return !hasConflictCode(cause, 'step_already_completed') && !hasConflictCode(cause, 'open_step_exists') && !hasConflictCode(cause, 'task_not_active')
}
