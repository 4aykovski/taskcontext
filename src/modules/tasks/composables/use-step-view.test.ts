import type { StepsViewStorage } from './use-step-view'
import { describe, expect, it } from 'bun:test'
import { createStepView } from './use-step-view'

/** Подставное хранилище на карте: тот же контракт чтения/записи, что у localStorage. */
function fakeStorage(initial: Record<string, string> = {}): StepsViewStorage & { dump: () => Record<string, string> } {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    dump: () => Object.fromEntries(map),
  }
}

describe('createStepView', () => {
  it('без хранилища выдаёт умолчание «Журнал»', () => {
    expect(createStepView(null).view.value).toBe('journal')
  })

  it('восстанавливает сохранённый вид «Цепочка»', () => {
    const storage = fakeStorage({ 'taskcontext.task.steps': 'chain' })

    expect(createStepView(storage).view.value).toBe('chain')
  })

  it('неизвестное и пустое значение даёт умолчание «Журнал»', () => {
    const unknown = fakeStorage({ 'taskcontext.task.steps': 'tree' })
    expect(createStepView(unknown).view.value).toBe('journal')

    const empty = fakeStorage({ 'taskcontext.task.steps': '' })
    expect(createStepView(empty).view.value).toBe('journal')
  })

  it('переключает вид и сразу пишет выбор в хранилище', () => {
    const storage = fakeStorage()
    const view = createStepView(storage)

    view.setView('chain')

    expect(view.view.value).toBe('chain')
    expect(storage.dump()['taskcontext.task.steps']).toBe('chain')
  })

  it('повторная запись перезаписывает выбор', () => {
    const storage = fakeStorage()
    const view = createStepView(storage)

    view.setView('chain')
    view.setView('journal')

    expect(view.view.value).toBe('journal')
    expect(storage.dump()['taskcontext.task.steps']).toBe('journal')
  })

  it('при недоступном хранилище работает в памяти без записи', () => {
    const view = createStepView(null)

    view.setView('chain')

    expect(view.view.value).toBe('chain')
  })
})
