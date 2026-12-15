import type { TaskFormValues } from './create-request'
import { describe, expect, it } from 'bun:test'
import { buildCreateRequest } from './create-request'

function values(overrides: Partial<TaskFormValues> = {}): TaskFormValues {
  return {
    title: 'Собрать стенд',
    focus: 'Стенд поднимается одной командой',
    category: 'Инфра',
    tags: ['стенд'],
    deadline: '2026-12-31',
    ...overrides,
  }
}

describe('buildCreateRequest', () => {
  it('передаёт заполненную форму как есть', () => {
    expect(buildCreateRequest(values())).toEqual({
      title: 'Собрать стенд',
      focus: 'Стенд поднимается одной командой',
      category: 'Инфра',
      tags: ['стенд'],
      deadline: '2026-12-31',
    })
  })

  it('очищенная категория становится null', () => {
    expect(buildCreateRequest(values({ category: '' })).category).toBeNull()
    expect(buildCreateRequest(values({ category: '   ' })).category).toBeNull()
  })

  it('очищенный дедлайн становится null, дата проходит как есть', () => {
    expect(buildCreateRequest(values({ deadline: '' })).deadline).toBeNull()
    expect(buildCreateRequest(values({ deadline: '2027-01-05' })).deadline).toBe('2027-01-05')
  })

  it('название уходит как введено, без обрезки', () => {
    expect(buildCreateRequest(values({ title: '  Стенд  ' })).title).toBe('  Стенд  ')
  })
})
