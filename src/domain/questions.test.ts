import type { Fixture } from './test-helpers'
import type { NotFoundError, Task, ValidationError } from '@/model'
import { describe, expect, it } from 'bun:test'
import { FIELD_RULE_TEXTS } from '@/model'
import { createQuestion, deleteQuestion, reopenQuestion, resolveQuestion } from './questions'
import { createTask } from './task'
import { fixture, T0, T1, T2, T3 } from './test-helpers'

/** Кириллическая строка заданной длины в символах. */
const ru = (n: number): string => 'я'.repeat(n)

/** Задача с одним открытым вопросом, созданным в T0. */
function taskWithQuestion(): { task: Task, questionId: string, fx: Fixture } {
  const fx = fixture()
  const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
  const moved = createQuestion(task, { text: 'Нужен ли офлайн-режим?' }, fx.deps)
  return { task: moved.task, questionId: moved.question.id, fx }
}

/** Задача с вопросом, решённым в T1. */
function taskWithResolvedQuestion(): { task: Task, questionId: string, fx: Fixture } {
  const { task, questionId, fx } = taskWithQuestion()
  fx.clock.set(T1)
  return { task: resolveQuestion(task, questionId, fx.deps).task, questionId, fx }
}

describe('createQuestion — создание вопроса', () => {
  it('чеканит открытый вопрос: created_at от часов, resolved_at пуст, updated_at задачи двигается', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    const moved = createQuestion(task, { text: 'Нужен ли офлайн-режим?' }, fx.deps)

    expect(moved.question.id).toBe(fx.ids()[1])
    expect(moved.question.text).toBe('Нужен ли офлайн-режим?')
    expect(moved.question.created_at).toBe(T0)
    expect(moved.question.resolved).toBe(false)
    expect(moved.question.resolved_at).toBeNull()
    expect(moved.task.updated_at).toBe(T0)
    expect(moved.task.open_questions).toBe(1)
  })

  it('второй вопрос ложится в конец списка — порядок создания', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = createQuestion(task, { text: 'Первый' }, fx.deps)
    fx.clock.set(T1)
    const second = createQuestion(first.task, { text: 'Второй' }, fx.deps)

    expect(second.task.questions).toHaveLength(2)
    expect(second.task.questions[0].id).toBe(first.question.id)
    expect(second.task.questions[1].id).toBe(second.question.id)
  })

  it('текст хранится обрезанным; пустой — question_text_required, длиннее 500 — question_text_max', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    const moved = createQuestion(task, { text: '  Вопрос?  ' }, fx.deps)
    expect(moved.question.text).toBe('Вопрос?')

    try {
      createQuestion(task, { text: '   ' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.text).toEqual(FIELD_RULE_TEXTS.question_text_required)
    }

    try {
      createQuestion(task, { text: ru(501) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.text).toEqual(FIELD_RULE_TEXTS.question_text_max)
    }
    expect(task.questions).toHaveLength(0)
  })
})

describe('resolveQuestion — решение вопроса', () => {
  it('ставит resolved_at моментом решения и двигает updated_at задачи', () => {
    const { task, questionId, fx } = taskWithQuestion()
    fx.clock.set(T1)

    const moved = resolveQuestion(task, questionId, fx.deps)

    const question = moved.task.questions.find(candidate => candidate.id === questionId)!
    expect(question.resolved).toBe(true)
    expect(question.resolved_at).toBe(T1)
    expect(question.created_at).toBe(T0)
    expect(moved.task.updated_at).toBe(T1)
    expect(moved.task.open_questions).toBe(0)
  })

  it('повторное решение — no-op: resolved_at и updated_at на месте', () => {
    const { task, questionId, fx } = taskWithResolvedQuestion()
    fx.clock.set(T2)

    const moved = resolveQuestion(task, questionId, fx.deps)

    expect(moved.task.updated_at).toBe(T1)
    expect(moved.task.questions[0].resolved_at).toBe(T1)
  })

  it('неизвестный вопрос — NotFoundError «Вопрос не найден», документ не тронут', () => {
    const { task, fx } = taskWithQuestion()

    try {
      resolveQuestion(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Вопрос не найден')
    }
    expect(task.updated_at).toBe(T0)
  })
})

describe('reopenQuestion — возврат вопроса', () => {
  it('снимает resolved_at и двигает updated_at задачи', () => {
    const { task, questionId, fx } = taskWithResolvedQuestion()
    fx.clock.set(T2)

    const moved = reopenQuestion(task, questionId, fx.deps)

    const question = moved.task.questions.find(candidate => candidate.id === questionId)!
    expect(question.resolved).toBe(false)
    expect(question.resolved_at).toBeNull()
    expect(moved.task.updated_at).toBe(T2)
    expect(moved.task.open_questions).toBe(1)
  })

  it('повторный возврат открытого — no-op: updated_at не двигается', () => {
    const { task, questionId, fx } = taskWithQuestion()
    fx.clock.set(T1)

    const moved = reopenQuestion(task, questionId, fx.deps)

    expect(moved.task.updated_at).toBe(T0)
  })

  it('неизвестный вопрос — NotFoundError, документ не тронут', () => {
    const { task, fx } = taskWithQuestion()

    try {
      reopenQuestion(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Вопрос не найден')
    }
    expect(task.updated_at).toBe(T0)
  })
})

describe('deleteQuestion — удаление вопроса', () => {
  it('вырезает вопрос и двигает updated_at задачи', () => {
    const { task, questionId, fx } = taskWithResolvedQuestion()
    fx.clock.set(T3)

    const moved = deleteQuestion(task, questionId, fx.deps)

    expect(moved.questions).toHaveLength(0)
    expect(moved.updated_at).toBe(T3)
  })

  it('неизвестный вопрос — NotFoundError, updated_at на месте', () => {
    const { task, fx } = taskWithQuestion()

    try {
      deleteQuestion(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Вопрос не найден')
    }
    expect(task.questions).toHaveLength(1)
    expect(task.updated_at).toBe(T0)
  })

  it('входной документ не мутируется', () => {
    const { task, questionId, fx } = taskWithQuestion()
    const before = structuredClone(task)
    fx.clock.set(T1)

    const moved = deleteQuestion(task, questionId, fx.deps)

    expect(task).toEqual(before)
    expect(moved.questions).toHaveLength(0)
  })
})
