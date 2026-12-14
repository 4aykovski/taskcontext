import type { BilingualText } from './texts'
import { describe, expect, it } from 'bun:test'
import { ValidationError } from './errors'
import {
  validateLinkCreate,
  validateNoteCreate,
  validateNoteUpdate,
  validatePlanItemCreate,
  validatePlanItemUpdate,
  validateQuestionCreate,
  validateStepAdvance,
  validateStepCreate,
  validateStepUpdate,
  validateTaskCreate,
  validateTaskUpdate,
} from './schemas'
import { FIELD_RULE_TEXTS } from './texts'

/** Кириллическая строка заданной длины в символах. */
const ru = (n: number): string => 'я'.repeat(n)

/** Текст поля ошибки совпадает с текстом правила из таблицы. */
function expectField(error: ValidationError, field: string, ruleKey: string): void {
  expect(error.fields[field]).toEqual(FIELD_RULE_TEXTS[ruleKey as keyof typeof FIELD_RULE_TEXTS] as BilingualText)
}

describe('validateTaskCreate — создание задачи', () => {
  it('валидная заявка без нарушений', () => {
    expect(validateTaskCreate({ title: 'Переезд' })).toBeNull()
    expect(validateTaskCreate({
      title: 'Переезд',
      focus: 'Собрать вещи',
      category: 'Дом',
      tags: ['переезд', 'дом'],
      deadline: '2027-01-15',
    })).toBeNull()
  })

  it('одна проверка собирает поля нескольких нарушений', () => {
    const error = validateTaskCreate({ title: '  ', focus: ru(2001), deadline: 'нет' })
    expect(error).toBeInstanceOf(ValidationError)
    expectField(error!, 'title', 'title_required')
    expectField(error!, 'focus', 'focus_max')
    expectField(error!, 'deadline', 'deadline_format')
  })

  it('необязательные поля можно не передавать', () => {
    expect(validateTaskCreate({ title: 'Переезд', category: null, tags: [], deadline: null })).toBeNull()
  })

  it('категория и дедлайн пустой строкой означают «нет значения» и валидны', () => {
    expect(validateTaskCreate({ title: 'Переезд', category: '', deadline: '' })).toBeNull()
  })

  it('нарушенные теги попадают в fields.tags текстом первого нарушенного правила', () => {
    expectField(validateTaskCreate({ title: 'Переезд', tags: ['ui', ''] })!, 'tags', 'tag_required')
    expectField(validateTaskCreate({ title: 'Переезд', tags: ['ui', 'ui'] })!, 'tags', 'tags_unique')
    expectField(validateTaskCreate({ title: 'Переезд', tags: Array.from({ length: 21 }, (_, i) => `т${i}`) })!, 'tags', 'tags_max')
  })
})

describe('validateTaskUpdate — правка деталей', () => {
  it('пустой патч «ничего не менять» валиден', () => {
    expect(validateTaskUpdate({})).toBeNull()
  })

  it('проверяются только присутствующие поля', () => {
    expect(validateTaskUpdate({ focus: ru(2001), deadline: 'нет' })).toBeInstanceOf(ValidationError)
    expect(validateTaskUpdate({ focus: ru(2000) })).toBeNull()
  })

  it('очищающие значения валидны: пустая строка и null', () => {
    expect(validateTaskUpdate({ focus: '', category: '', deadline: '', tags: [] })).toBeNull()
    expect(validateTaskUpdate({ category: null, deadline: null })).toBeNull()
  })

  it('пустое название остаётся нарушением, а пустая категория — нет', () => {
    expectField(validateTaskUpdate({ title: '  ' })!, 'title', 'title_required')
    expect(validateTaskUpdate({ category: '' })).toBeNull()
  })

  it('нарушенные дедлайн и теги собираются одной проверкой', () => {
    const error = validateTaskUpdate({ deadline: '2026-02-30', tags: ['ui', 'ui'] })
    expectField(error!, 'deadline', 'deadline_format')
    expectField(error!, 'tags', 'tags_unique')
  })
})

describe('validateStepCreate и validateStepAdvance — первый шаг и завершение', () => {
  it('валидные названия', () => {
    expect(validateStepCreate({ title: 'Собрать коробки' })).toBeNull()
    expect(validateStepAdvance({ next_title: 'Перевезти вещи' })).toBeNull()
  })

  it('пустое название — нарушение обязательности', () => {
    expectField(validateStepCreate({ title: '' })!, 'title', 'step_title_required')
    expectField(validateStepAdvance({ next_title: '  ' })!, 'next_title', 'step_title_required')
  })

  it('лимит 300 символов', () => {
    expect(validateStepCreate({ title: ru(300) })).toBeNull()
    expectField(validateStepCreate({ title: ru(301) })!, 'title', 'step_title_max')
  })
})

describe('validateStepUpdate — правка шага', () => {
  it('пустой патч валиден', () => {
    expect(validateStepUpdate({})).toBeNull()
  })

  it('пустое описание — законная очистка, пустое название — нарушение', () => {
    expect(validateStepUpdate({ description: '' })).toBeNull()
    expectField(validateStepUpdate({ title: '' })!, 'title', 'step_title_required')
  })

  it('нарушенные название и описание собираются вместе', () => {
    const error = validateStepUpdate({ title: ru(301), description: ru(10001) })
    expectField(error!, 'title', 'step_title_max')
    expectField(error!, 'description', 'step_description_max')
  })
})

describe('validatePlanItemCreate и validatePlanItemUpdate — пункты плана', () => {
  it('валидный текст', () => {
    expect(validatePlanItemCreate({ text: 'Проверить с диктором' })).toBeNull()
    expect(validatePlanItemUpdate({ text: ru(500) })).toBeNull()
  })

  it('пустой и длинный текст — нарушения', () => {
    expectField(validatePlanItemCreate({ text: ' ' })!, 'text', 'plan_item_text_required')
    expectField(validatePlanItemUpdate({ text: ru(501) })!, 'text', 'plan_item_text_max')
  })
})

describe('validateNoteCreate и validateNoteUpdate — заметки', () => {
  it('валидный текст', () => {
    expect(validateNoteCreate({ text: 'Клавиатура на iOS не даёт фокус сразу' })).toBeNull()
    expect(validateNoteUpdate({ text: ru(5000) })).toBeNull()
  })

  it('пустой и длинный текст — нарушения', () => {
    expectField(validateNoteCreate({ text: '' })!, 'text', 'note_text_required')
    expectField(validateNoteUpdate({ text: ru(5001) })!, 'text', 'note_text_max')
  })
})

describe('validateQuestionCreate — вопросы', () => {
  it('валидный текст', () => {
    expect(validateQuestionCreate({ text: 'Что показывать при пустом вводе?' })).toBeNull()
  })

  it('пустой и длинный текст — нарушения', () => {
    expectField(validateQuestionCreate({ text: '  ' })!, 'text', 'question_text_required')
    expectField(validateQuestionCreate({ text: ru(501) })!, 'text', 'question_text_max')
  })
})

describe('validateLinkCreate — ссылки', () => {
  it('валидная ссылка без названия', () => {
    expect(validateLinkCreate({ url: 'https://www.shadcn-vue.com/' })).toBeNull()
    expect(validateLinkCreate({ url: 'http://example.com', title: '' })).toBeNull()
  })

  it('нарушенный адрес и название собираются одной проверкой', () => {
    const error = validateLinkCreate({ url: 'ftp://example.com', title: ru(201) })
    expectField(error!, 'url', 'link_url')
    expectField(error!, 'title', 'link_title_max')
  })

  it('пустое название не нарушение — домен подставляет сервис (#6)', () => {
    expect(validateLinkCreate({ url: 'https://example.com', title: '' })).toBeNull()
  })
})
