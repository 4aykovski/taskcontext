import type { Note, Task } from '@/model'

/**
 * Чистые функции применения ответов заметок к локальному документу задачи
 * (решения оркестратора §2 п.14): `GET /tasks/{id}` после мутации не
 * делается. `updated_at` задачи не подменяется — время изменения приходит
 * со следующим чтением или с перечитыванием после конфликта.
 */

/**
 * Применяет созданную заметку к документу: дописывает её в конец списка —
 * лента хронологическая, новая запись снизу. Возвращает новый документ,
 * исходный не трогает.
 */
export function withCreatedNote(task: Task, note: Note): Task {
  return {
    ...task,
    notes: [...task.notes, note],
  }
}

/**
 * Применяет сохранённую заметку к документу: на запись с тем же id
 * копируются `text` и `updated_at` (время правки из документа), `created_at`
 * локальной записи сохраняется. Если заметки с таким id в документе нет,
 * применить нечего — документ возвращается как есть. Возвращает новый
 * документ, исходный не трогает.
 */
export function withUpdatedNote(task: Task, note: Note): Task {
  const index = task.notes.findIndex(candidate => candidate.id === note.id)

  if (index === -1)
    return task

  const notes = [...task.notes]

  const current = notes[index]

  if (!current)
    return task

  notes[index] = { ...current, text: note.text, updated_at: note.updated_at }

  return { ...task, notes }
}

/**
 * Убирает заметку из документа по id. Возвращает новый документ, исходный
 * не трогает; отсутствующая заметка оставляет список прежним.
 */
export function withoutNote(task: Task, noteId: string): Task {
  return {
    ...task,
    notes: task.notes.filter(note => note.id !== noteId),
  }
}
