import type { Link } from '@/model'
import { describe, expect, it } from 'bun:test'
import { withCreatedLink, withoutLink } from './link-changes'
import { taskFixture } from './task-fixture'

function linkFixture(overrides: Partial<Link> = {}): Link {
  return {
    id: '01J2C3D4E5F6G7H8J9K0M1N2P5',
    url: 'https://shadcn-vue.com',
    title: 'Command — shadcn-vue',
    created_at: '2026-12-07T10:00:00Z',
    ...overrides,
  }
}

describe('withCreatedLink', () => {
  it('дописывает ссылку в конец списка, исходный документ не меняет', () => {
    const task = taskFixture()
    const link = linkFixture()

    const updated = withCreatedLink(task, link)

    expect(updated.links).toEqual([link])
    expect(task.links).toEqual([])
    expect(updated).not.toBe(task)
  })
})

describe('withoutLink', () => {
  it('убирает ссылку по id и оставляет соседние', () => {
    const first = linkFixture()
    const second = linkFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', url: 'https://example.org' })
    const task = taskFixture({ links: [first, second] })

    const updated = withoutLink(task, first.id)

    expect(updated.links).toEqual([second])
    expect(task.links).toEqual([first, second])
  })

  it('отсутствующая ссылка оставляет список прежним', () => {
    const link = linkFixture()
    const task = taskFixture({ links: [link] })

    expect(withoutLink(task, 'нет-такой').links).toEqual([link])
  })
})
