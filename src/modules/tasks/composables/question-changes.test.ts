import type { Question } from '@/model'
import { describe, expect, it } from 'bun:test'
import { openQuestionCount, withCreatedQuestion, withoutQuestion, withQuestion } from './question-changes'
import { taskFixture } from './task-fixture'

function questionFixture(overrides: Partial<Question> = {}): Question {
  return {
    id: '01J2C3D4E5F6G7H8J9K0M1N2P4',
    text: 'Нужен ли офлайн-режим?',
    created_at: '2026-12-07T10:00:00Z',
    resolved: false,
    resolved_at: null,
    ...overrides,
  }
}

describe('withCreatedQuestion', () => {
  it('дописывает вопрос в конец и не трогает исходный документ', () => {
    const task = taskFixture()
    const question = questionFixture()

    const next = withCreatedQuestion(task, question)

    expect(next.questions).toEqual([question])
    expect(task.questions).toEqual([])
    expect(next).not.toBe(task)
  })

  it('держит порядок создания: новые снизу', () => {
    const first = questionFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P4', text: 'Первый' })
    const second = questionFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P5', text: 'Второй' })

    const next = withCreatedQuestion(withCreatedQuestion(taskFixture(), first), second)

    expect(next.questions.map(question => question.text)).toEqual(['Первый', 'Второй'])
  })
})

describe('withQuestion', () => {
  it('заменяет запись по id ответом сервера целиком', () => {
    const question = questionFixture()
    const task = withCreatedQuestion(taskFixture(), question)
    const resolved = questionFixture({
      resolved: true,
      resolved_at: '2026-12-07T12:00:00Z',
    })

    const next = withQuestion(task, resolved)

    expect(next.questions[0]).toEqual(resolved)
    expect(task.questions[0]?.resolved).toBe(false)
    expect(next).not.toBe(task)
  })

  it('оставляет документ как есть, если вопроса с таким id нет', () => {
    const task = taskFixture()

    expect(withQuestion(task, questionFixture())).toBe(task)
  })
})

describe('withoutQuestion', () => {
  it('убирает вопрос по id и не трогает исходный документ', () => {
    const question = questionFixture()
    const task = withCreatedQuestion(taskFixture(), question)

    const next = withoutQuestion(task, question.id)

    expect(next.questions).toEqual([])
    expect(task.questions).toHaveLength(1)
  })

  it('отсутствующий вопрос оставляет список прежним', () => {
    const question = questionFixture()
    const task = withCreatedQuestion(taskFixture(), question)

    expect(withoutQuestion(task, '01J2C3D4E5F6G7H8J9K0M1N2P9').questions).toEqual([question])
  })
})

describe('openQuestionCount', () => {
  it('считает только открытые вопросы', () => {
    const task = taskFixture({
      questions: [
        questionFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P4' }),
        questionFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P5', resolved: true, resolved_at: '2026-12-07T12:00:00Z' }),
        questionFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6' }),
      ],
    })

    expect(openQuestionCount(task)).toBe(2)
  })

  it('на пустом списке даёт ноль', () => {
    expect(openQuestionCount(taskFixture())).toBe(0)
  })
})
