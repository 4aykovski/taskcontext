import type { Fixture } from './test-helpers'
import type { NotFoundError, Task } from '@/model'
import { describe, expect, it } from 'bun:test'
import { FIELD_RULE_TEXTS, ValidationError } from '@/model'
import { createNote, deleteNote, updateNote } from './notes'
import { createTask } from './task'
import { fixture, T0, T1, T2 } from './test-helpers'

/** Кириллическая строка заданной длины в символах. */
const ru = (n: number): string => 'я'.repeat(n)

/** Задача с одной заметкой «Черновик», созданной в T0. */
function taskWithNote(): { task: Task, noteId: string, fx: Fixture } {
  const fx = fixture()
  const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
  const moved = createNote(task, { text: 'Черновик' }, fx.deps)
  return { task: moved.task, noteId: moved.note.id, fx }
}

describe('createNote — создание заметки', () => {
  it('чеканит заметку: оба момента от одного чтения часов, updated_at задачи двигается', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    const moved = createNote(task, { text: 'Проверить пустой ввод' }, fx.deps)

    expect(moved.note.id).toBe(fx.ids()[1])
    expect(moved.note.text).toBe('Проверить пустой ввод')
    expect(moved.note.created_at).toBe(T0)
    expect(moved.note.updated_at).toBe(T0)
    expect(moved.task.updated_at).toBe(T0)
    expect(moved.task.notes).toHaveLength(1)
  })

  it('вторая заметка ложится в конец списка — хронологический порядок', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)
    const first = createNote(task, { text: 'Первая' }, fx.deps)
    fx.clock.set(T1)
    const second = createNote(first.task, { text: 'Вторая' }, fx.deps)

    expect(second.task.notes).toHaveLength(2)
    expect(second.task.notes[0].id).toBe(first.note.id)
    expect(second.task.notes[1].id).toBe(second.note.id)
    expect(second.task.notes[1].created_at).toBe(T1)
  })

  it('текст хранится обрезанным', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    const moved = createNote(task, { text: '  Проверить ввод  ' }, fx.deps)

    expect(moved.note.text).toBe('Проверить ввод')
  })

  it('пустой текст — note_text_required, длиннее 5000 — note_text_max; отклонённая заметка ничего не пишет', () => {
    const fx = fixture()
    const task = createTask({ title: 'Разобрать входящие' }, fx.deps)

    try {
      createNote(task, { text: '   ' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.text).toEqual(FIELD_RULE_TEXTS.note_text_required)
    }

    try {
      createNote(task, { text: ru(5001) }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as ValidationError).fields.text).toEqual(FIELD_RULE_TEXTS.note_text_max)
    }
    expect(task.notes).toHaveLength(0)
  })

  it('правила полей проверяются до поиска заметки: пустой текст — валидация, не 404', () => {
    const { task, fx } = taskWithNote()

    try {
      updateNote(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', { text: '   ' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect(error).toBeInstanceOf(ValidationError)
    }
    expect(task.notes[0].text).toBe('Черновик')
  })
})

describe('updateNote — правка заметки', () => {
  it('меняет текст: created_at на месте, updated_at заметки и задачи — момент правки', () => {
    const { task, noteId, fx } = taskWithNote()
    fx.clock.set(T2)

    const moved = updateNote(task, noteId, { text: 'Готовый текст' }, fx.deps)

    const note = moved.task.notes.find(candidate => candidate.id === noteId)!
    expect(note.text).toBe('Готовый текст')
    expect(note.created_at).toBe(T0)
    expect(note.updated_at).toBe(T2)
    expect(moved.task.updated_at).toBe(T2)
  })

  it('тот же текст — no-op: оба updated_at на месте', () => {
    const { task, noteId, fx } = taskWithNote()
    fx.clock.set(T1)

    const moved = updateNote(task, noteId, { text: 'Черновик' }, fx.deps)

    expect(moved.task.updated_at).toBe(T0)
    expect(moved.task.notes[0].updated_at).toBe(T0)
  })

  it('неизвестная заметка — NotFoundError «Заметка не найдена», документ не тронут', () => {
    const { task, fx } = taskWithNote()

    try {
      updateNote(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', { text: 'Текст' }, fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Заметка не найдена')
    }
    expect(task.updated_at).toBe(T0)
  })
})

describe('deleteNote — удаление заметки', () => {
  it('вырезает заметку и двигает updated_at задачи', () => {
    const { task, noteId, fx } = taskWithNote()
    fx.clock.set(T1)

    const moved = deleteNote(task, noteId, fx.deps)

    expect(moved.notes).toHaveLength(0)
    expect(moved.updated_at).toBe(T1)
  })

  it('неизвестная заметка — NotFoundError, updated_at на месте', () => {
    const { task, fx } = taskWithNote()

    try {
      deleteNote(task, '01ARZ3NDEKTSV4RRFFQ69G5FAV', fx.deps)
      expect.unreachable()
    }
    catch (error) {
      expect((error as NotFoundError).message).toBe('Заметка не найдена')
    }
    expect(task.notes).toHaveLength(1)
    expect(task.updated_at).toBe(T0)
  })

  it('входной документ не мутируется', () => {
    const { task, noteId, fx } = taskWithNote()
    const before = structuredClone(task)
    fx.clock.set(T1)

    const moved = deleteNote(task, noteId, fx.deps)

    expect(task).toEqual(before)
    expect(moved.notes).toHaveLength(0)
  })
})
