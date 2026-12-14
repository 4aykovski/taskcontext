import type { DomainDeps } from './deps'
import type { Note, Task, TaskNoteCreateRequest, TaskNoteUpdateRequest } from '@/model'
import { NotFoundError, validateNoteCreate, validateNoteUpdate } from '@/model'
import { cloneTask, withDerived } from './internal'

/**
 * Заметки — перенос `AddNote`/`UpdateNote`/`DeleteNote` из
 * `KeepContext/core` `internal/model/task_notes.go` и правил заявки из
 * `internal/service/tasks/notes.go`. Текст хранится обрезанным; заметки
 * идут в порядке написания — новая ложится в конец списка.
 */

/** Результат операции над заметкой: новый документ и сама заметка. */
export interface NoteResult {
  task: Task
  note: Note
}

/** Добавляет заметку: оба её момента — от одного чтения часов. */
export function createNote(task: Task, input: TaskNoteCreateRequest, deps: DomainDeps): NoteResult {
  const text = input.text.trim()

  const problem = validateNoteCreate({ text })
  if (problem !== null) {
    throw problem
  }

  const now = deps.now()

  const next = cloneTask(task)

  const note: Note = {
    id: deps.nextId(),
    text,
    created_at: now,
    updated_at: now,
  }

  next.notes.push(note)
  next.updated_at = now

  return { task: withDerived(next), note }
}

/** Правит текст заметки: оба updated_at двигаются только реальным изменением. */
export function updateNote(task: Task, noteId: string, input: TaskNoteUpdateRequest, deps: DomainDeps): NoteResult {
  const text = input.text.trim()

  const problem = validateNoteUpdate({ text })
  if (problem !== null) {
    throw problem
  }

  const next = cloneTask(task)

  const note = next.notes.find(candidate => candidate.id === noteId)
  if (note === undefined) {
    throw new NotFoundError('Заметка не найдена')
  }

  if (text !== note.text) {
    const now = deps.now()

    note.text = text
    note.updated_at = now
    next.updated_at = now
  }

  return { task: withDerived(next), note }
}

/** Вырезает заметку из документа и двигает updated_at задачи. */
export function deleteNote(task: Task, noteId: string, deps: DomainDeps): Task {
  const next = cloneTask(task)

  const index = next.notes.findIndex(note => note.id === noteId)
  if (index === -1) {
    throw new NotFoundError('Заметка не найдена')
  }

  next.notes.splice(index, 1)
  next.updated_at = deps.now()

  return withDerived(next)
}
