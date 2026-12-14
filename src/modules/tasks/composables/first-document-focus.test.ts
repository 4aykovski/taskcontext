import type { Task } from '@/model'
import { describe, expect, it } from 'bun:test'
import { effectScope, shallowRef } from 'vue'
import { flushMicrotasks } from '@/shared/lib/microtasks.test-helpers'
import { createFirstDocumentFocus } from './first-document-focus'
import { taskFixture } from './task-fixture'

const DOC: Task = taskFixture()

/** Стенд фокуса: документ, порядок фокусов и запрос первого шага. */
function makeStand(task = shallowRef<Task | null>(null), editing = false) {
  const focus: string[] = []
  const scope = effectScope()
  const requestFirstStep = scope.run(() => createFirstDocumentFocus({
    task,
    editing: () => editing,
    focusTitle: () => focus.push('title'),
    focusFirstStepInput: () => focus.push('first-step'),
  }))!

  return { task, focus, requestFirstStep, stop: () => scope.stop() }
}

describe('фокус первого документа страницы задачи', () => {
  it('открытие после создания: фокус в строку первого шага, заголовок не перебивает', async () => {
    const stand = makeStand()

    // Первый документ пришёл, и в тот же момент вид исполнил разовый
    // запрос (`showTask` модели: сначала документ, затем запрос):
    // фокус уходит в строку первого шага, заголовок не перебивает.
    stand.task.value = DOC
    stand.requestFirstStep()
    await flushMicrotasks()

    expect(stand.focus).toEqual(['first-step'])
    stand.stop()
  })

  it('обычная первая загрузка: фокус на заголовке', async () => {
    const stand = makeStand()

    stand.task.value = DOC
    await flushMicrotasks()

    expect(stand.focus).toEqual(['title'])
    stand.stop()
  })

  it('правка деталей открыта: первый приход фокус не трогает', async () => {
    const stand = makeStand(undefined, true)

    stand.task.value = DOC
    await flushMicrotasks()

    expect(stand.focus).toEqual([])
    stand.stop()
  })

  it('повторный приход документа фокус не повторяет', async () => {
    const stand = makeStand()
    stand.task.value = DOC
    await flushMicrotasks()
    expect(stand.focus).toEqual(['title'])

    stand.task.value = taskFixture({ title: 'Собрать стенд v2' })
    await flushMicrotasks()

    expect(stand.focus).toEqual(['title'])
    stand.stop()
  })
})
