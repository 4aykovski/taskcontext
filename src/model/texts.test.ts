import { describe, expect, it } from 'bun:test'
import { CONFLICT_TEXTS, FIELD_RULE_TEXTS, NOT_FOUND_TEXTS, resolveText } from './texts'

describe('resolveText — выбор языка двуязычного текста', () => {
  it('возвращает русский текст для ru', () => {
    expect(resolveText({ ru: 'Задача', en: 'Task' }, 'ru')).toBe('Задача')
  })

  it('возвращает английский текст для en', () => {
    expect(resolveText({ ru: 'Задача', en: 'Task' }, 'en')).toBe('Task')
  })
})

describe('FIELD_RULE_TEXTS — тексты правил полей', () => {
  it('содержит ровно ключи правил полей', () => {
    expect(Object.keys(FIELD_RULE_TEXTS).sort()).toEqual([
      'category_max',
      'deadline_format',
      'focus_max',
      'link_title_max',
      'link_url',
      'note_text_max',
      'note_text_required',
      'plan_item_text_max',
      'plan_item_text_required',
      'question_text_max',
      'question_text_required',
      'relation_explanation_characters',
      'relation_explanation_max',
      'relation_self_reference',
      'relation_type_unknown',
      'step_description_max',
      'step_title_max',
      'step_title_required',
      'tag_characters',
      'tag_letter',
      'tag_max',
      'tag_required',
      'tags_max',
      'tags_unique',
      'title_characters',
      'title_max',
      'title_required',
    ])
  })

  it('у каждого правила есть непустые тексты на двух языках', () => {
    for (const [rule, text] of Object.entries(FIELD_RULE_TEXTS)) {
      expect(text.ru, rule).not.toBe('')
      expect(text.en, rule).not.toBe('')
    }
  })
})

describe('CONFLICT_TEXTS — тексты кодов конфликта', () => {
  it('содержит ровно десять кодов конфликтов', () => {
    expect(Object.keys(CONFLICT_TEXTS).sort()).toEqual([
      'epic_cycle',
      'next_step_completed',
      'open_step_exists',
      'relation_exists',
      'step_already_completed',
      'step_not_completed',
      'task_already_archived',
      'task_not_active',
      'task_not_archived',
      'task_not_completed',
    ])
  })

  it('у каждого кода есть непустые тексты на двух языках', () => {
    for (const [code, text] of Object.entries(CONFLICT_TEXTS)) {
      expect(text.ru, code).not.toBe('')
      expect(text.en, code).not.toBe('')
    }
  })
})

describe('NOT_FOUND_TEXTS — тексты «не найдено»', () => {
  it('содержит ровно два ключа — задача и связь', () => {
    expect(Object.keys(NOT_FOUND_TEXTS).sort()).toEqual(['relation_not_found', 'task_not_found'])
  })

  it('у каждого ключа есть непустые тексты на двух языках', () => {
    for (const [key, text] of Object.entries(NOT_FOUND_TEXTS)) {
      expect(text.ru, key).not.toBe('')
      expect(text.en, key).not.toBe('')
    }
  })

  it('задача и связь несут формулировки на двух языках', () => {
    expect(resolveText(NOT_FOUND_TEXTS.task_not_found, 'ru')).toBe('Задача не найдена')
    expect(resolveText(NOT_FOUND_TEXTS.task_not_found, 'en')).toBe('The task is not found')
    expect(resolveText(NOT_FOUND_TEXTS.relation_not_found, 'ru')).toBe('Связь не найдена')
    expect(resolveText(NOT_FOUND_TEXTS.relation_not_found, 'en')).toBe('The relation is not found')
  })
})
