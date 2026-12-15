import type { Fixture } from './test-helpers'
import type { NotFoundError, Task, ValidationError } from '@/model'
import { describe, expect, it } from 'bun:test'
import { FIELD_RULE_TEXTS } from '@/model'
import { createLink, deleteLink } from './links'
import { createTask } from './task'
import { fixture, T0, T1, T2 } from './test-helpers'

/** Кириллическая строка заданной длины в символах. */
const ru = (n: number): string => 'я'.repeat(n)

/** Задача с одной ссылкой на example.com, созданной в T0. */
function taskWithLink(): { task: Task, linkId: string, fx: Fixture } {
  const fx = fixture()
  const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
  const moved = createLink(task, { url: 'https://example.com', title: 'Example' }, fx.deps)
  return { task: moved.task, linkId: moved.link.id, fx }
}

describe('createLink — создание ссылки', () => {
  it('чеканит ссылку: created_at от часов, updated_at задачи двигается', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    const moved = createLink(task, { url: 'https://shadcn-vue.com/docs', title: 'Command — shadcn-vue' }, fx.deps)

    expect(moved.link.id).toBe(fx.ids()[1])
    expect(moved.link.url).toBe('https://shadcn-vue.com/docs')
    expect(moved.link.title).toBe('Command — shadcn-vue')
    expect(moved.link.created_at).toBe(T0)
    expect(moved.task.updated_at).toBe(T0)
    expect(moved.task.links).toHaveLength(1)
  })

  it('пустое название заменяется доменом адреса без www; заданное хранится как есть', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    const byDomain = createLink(task, { url: 'https://www.example.com/path', title: '   ' }, fx.deps)
    expect(byDomain.link.title).toBe('example.com')

    const bareDomain = createLink(byDomain.task, { url: 'https://shadcn-vue.com', title: '' }, fx.deps)
    expect(bareDomain.link.title).toBe('shadcn-vue.com')

    const written = createLink(bareDomain.task, { url: 'https://example.org', title: 'Example' }, fx.deps)
    expect(written.link.title).toBe('Example')
  })

  it('адрес хранится обрезанным и целиком', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    const moved = createLink(task, { url: '  https://www.example.com/path  ' }, fx.deps)

    expect(moved.link.url).toBe('https://www.example.com/path')
    expect(moved.link.title).toBe('example.com')
  })

  it('вторая ссылка ложится в конец списка — порядок добавления', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = createLink(task, { url: 'https://example.com', title: 'Первая' }, fx.deps)
    fx.clock.set(T1)
    const second = createLink(first.task, { url: 'https://example.org', title: 'Вторая' }, fx.deps)

    expect(second.task.links).toHaveLength(2)
    expect(second.task.links[0].id).toBe(first.link.id)
    expect(second.task.links[1].id).toBe(second.link.id)
    expect(second.task.links[1].created_at).toBe(T1)
  })

  it('таблица правил адреса: пустой, ftp, без схемы, пустой host — link_url; отклонённая ссылка ничего не пишет', () => {
    const cases = [
      { name: 'пустой адрес', url: '   ' },
      { name: 'схема ftp', url: 'ftp://example.com' },
      { name: 'без схемы', url: 'example.com' },
      { name: 'пустой host', url: 'https://' },
    ]

    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    for (const { name, url } of cases) {
      try {
        createLink(task, { url }, fx.deps)
        expect.unreachable()
      }
      catch (error) {
        expect((error as ValidationError).fields.url, name).toEqual(FIELD_RULE_TEXTS.link_url)
      }
    }

    try {
      createLink(task, { url: 'https://example.com', title: ru(201) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.title).toEqual(FIELD_RULE_TEXTS.link_title_max)
    }
    expect(task.links).toHaveLength(0)
  })
})

describe('deleteLink — удаление ссылки', () => {
  it('вырезает ссылку и двигает updated_at задачи', () => {
    const { task, linkId, fx } = taskWithLink()
    fx.clock.set(T1)

    const moved = deleteLink(task, linkId, fx.deps)

    expect(moved.links).toHaveLength(0)
    expect(moved.updated_at).toBe(T1)
  })

  it('неизвестная ссылка — NotFoundError «Ссылка не найдена», updated_at на месте', () => {
    const { task, fx } = taskWithLink()
    fx.clock.set(T2)

    try {
      deleteLink(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Ссылка не найдена')
    }
    expect(task.links).toHaveLength(1)
    expect(task.updated_at).toBe(T0)
  })

  it('входной документ не мутируется', () => {
    const { task, linkId, fx } = taskWithLink()
    const before = structuredClone(task)
    fx.clock.set(T1)

    const moved = deleteLink(task, linkId, fx.deps)

    expect(task).toEqual(before)
    expect(moved.links).toHaveLength(0)
  })
})
