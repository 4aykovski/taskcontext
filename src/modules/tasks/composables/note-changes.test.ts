import type { Note } from '@/model'
import { describe, expect, it } from 'bun:test'
import { withCreatedNote, withoutNote, withUpdatedNote } from './note-changes'
import { taskFixture } from './task-fixture'

function noteFixture(overrides: Partial<Note> = {}): Note {
  return {
    id: '01J2C3D4E5F6G7H8J9K0M1N2P4',
    text: 'Проверить пустой ввод',
    created_at: '2026-12-07T10:00:00Z',
    updated_at: '2026-12-07T10:00:00Z',
    ...overrides,
  }
}

describe('withCreatedNote', () => {
  it('дописывает заметку в конец ленты и не трогает исходный документ', () => {
    const task = taskFixture()
    const note = noteFixture()

    const next = withCreatedNote(task, note)

    expect(next.notes).toEqual([note])
    expect(task.notes).toEqual([])
    expect(next).not.toBe(task)
  })

  it('держит хронологический порядок: новые снизу', () => {
    const first = noteFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P4', text: 'Первая' })
    const second = noteFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P5', text: 'Вторая' })

    const next = withCreatedNote(withCreatedNote(taskFixture(), first), second)

    expect(next.notes.map(note => note.text)).toEqual(['Первая', 'Вторая'])
  })
})

describe('withUpdatedNote', () => {
  it('заменяет текст и время правки, сохраняя время создания', () => {
    const note = noteFixture()
    const task = withCreatedNote(taskFixture(), note)
    const edited = noteFixture({ text: 'Готовый текст', updated_at: '2026-12-07T12:00:00Z' })

    const next = withUpdatedNote(task, edited)

    expect(next.notes[0]).toEqual({
      id: note.id,
      text: 'Готовый текст',
      created_at: '2026-12-07T10:00:00Z',
      updated_at: '2026-12-07T12:00:00Z',
    })
    expect(task.notes[0]?.text).toBe('Проверить пустой ввод')
  })

  it('оставляет документ как есть, если заметки с таким id нет', () => {
    const task = taskFixture()

    expect(withUpdatedNote(task, noteFixture())).toBe(task)
  })
})

describe('withoutNote', () => {
  it('убирает заметку по id и не трогает исходный документ', () => {
    const note = noteFixture()
    const task = withCreatedNote(taskFixture(), note)

    const next = withoutNote(task, note.id)

    expect(next.notes).toEqual([])
    expect(task.notes).toHaveLength(1)
  })

  it('отсутствующую заметку оставляет список прежним', () => {
    const note = noteFixture()
    const task = withCreatedNote(taskFixture(), note)

    expect(withoutNote(task, '01J2C3D4E5F6G7H8J9K0M1N2P9').notes).toEqual([note])
  })
})
