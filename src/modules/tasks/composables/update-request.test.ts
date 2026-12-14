import { describe, expect, it } from 'bun:test'
import { taskFixture } from './task-fixture'
import { buildUpdateRequest, taskFormValues } from './update-request'

describe('taskFormValues (форма из документа)', () => {
  it('предзаполняет форму значениями документа', () => {
    const task = taskFixture()

    expect(taskFormValues(task)).toEqual({
      title: task.title,
      focus: task.focus,
      category: 'Инфра',
      tags: ['стенд'],
      deadline: '2026-12-31',
    })
  })

  it('превращает отсутствующие значения в пустые строки и копирует список тегов', () => {
    const task = taskFixture({ category: null, deadline: null, tags: ['а'] })

    const values = taskFormValues(task)

    expect(values.category).toBe('')
    expect(values.deadline).toBe('')
    expect(values.tags).toEqual(['а'])
    expect(values.tags).not.toBe(task.tags)
  })
})

describe('buildUpdateRequest (тело правки)', () => {
  it('несёт только изменившиеся поля', () => {
    const task = taskFixture()

    const body = buildUpdateRequest({ ...taskFormValues(task), focus: 'Новая цель' }, task)

    expect(body).toEqual({ focus: 'Новая цель' })
  })

  it('даёт пустое тело, когда ничего не изменилось', () => {
    const task = taskFixture()

    expect(buildUpdateRequest(taskFormValues(task), task)).toEqual({})
  })

  it('очищает категорию null после очистки ввода', () => {
    const task = taskFixture()

    const body = buildUpdateRequest({ ...taskFormValues(task), category: '   ' }, task)

    expect(body).toEqual({ category: null })
  })

  it('очищает дедлайн null, а новую дату отправляет как есть', () => {
    const task = taskFixture()

    const cleared = buildUpdateRequest({ ...taskFormValues(task), deadline: '' }, task)

    expect(cleared).toEqual({ deadline: null })

    const moved = buildUpdateRequest({ ...taskFormValues(task), deadline: '2027-02-01' }, task)

    expect(moved).toEqual({ deadline: '2027-02-01' })
  })

  it('замечает изменение состава и порядка тегов', () => {
    const task = taskFixture()

    const removed = buildUpdateRequest({ ...taskFormValues(task), tags: [] }, task)

    expect(removed).toEqual({ tags: [] })

    const reordered = buildUpdateRequest({ ...taskFormValues(task), tags: ['стенд', 'новый'] }, task)

    expect(reordered).toEqual({ tags: ['стенд', 'новый'] })

    const same = buildUpdateRequest({ ...taskFormValues(task), tags: ['стенд'] }, task)

    expect(same).toEqual({})
  })

  it('ставит категорию, которой у задачи не было', () => {
    const task = taskFixture({ category: null })

    const body = buildUpdateRequest({ ...taskFormValues(task), category: 'Работа' }, task)

    expect(body).toEqual({ category: 'Работа' })
  })
})
