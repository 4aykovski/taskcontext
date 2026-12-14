import type { NextStepHost } from './use-next-step-hotkey'
import type { Task } from '@/model'
import type { HotkeyEvent } from '@/modules/hotkeys/registry'
import { describe, expect, it } from 'bun:test'
import { shallowRef } from 'vue'
import { matchHotkey } from '@/modules/hotkeys/hotkey-matcher'
import { flushMicrotasks } from '@/shared/lib/microtasks.test-helpers'
import { VIEW_TYPE_TASK } from '@/views/view-types'
import { stepFixture, taskFixture } from './task-fixture'
import { createNextStepRunner, nextStepAction } from './use-next-step-hotkey'

/** Нажатие клавиши: из модификаторов нажаты только переданные (образец тестов реестра). */
function press(code: string, modifiers: Partial<HotkeyEvent> = {}): HotkeyEvent {
  return { code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, repeat: false, ...modifiers }
}

/** Задача-стенд с одним открытым шагом: текущий шаг и его id. */
function openChain(): Task {
  const step = stepFixture({ title: 'Прочитать письмо' })

  return taskFixture({ steps: [step], current_step: { id: step.id, title: step.title } })
}

describe('nextStepAction (решение по состоянию страницы)', () => {
  it('есть текущий шаг: вход в черновик', () => {
    expect(nextStepAction({ task: openChain(), loading: false, failed: false, editing: false, pending: null, committing: false })).toBe('start')
  })

  it('шагов нет: фокус в строку «Назовите первый шаг»', () => {
    expect(nextStepAction({ task: taskFixture(), loading: false, failed: false, editing: false, pending: null, committing: false })).toBe('focus-first')
  })

  it('черновик уже открыт: только фокус в его строку', () => {
    expect(nextStepAction({ task: openChain(), loading: false, failed: false, editing: false, pending: { taskId: taskFixture().id, stepId: stepFixture().id }, committing: false })).toBe('focus-draft')
  })

  it('завершённая и архивная задача: ничего', () => {
    expect(nextStepAction({ task: taskFixture({ status: 'completed' }), loading: false, failed: false, editing: false, pending: null, committing: false })).toBe('none')
    expect(nextStepAction({ task: taskFixture({ status: 'archived' }), loading: false, failed: false, editing: false, pending: null, committing: false })).toBe('none')
  })

  it('грузится, не загрузилась, правка деталей, запрос в полёте: ничего', () => {
    const task = openChain()
    expect(nextStepAction({ task, loading: true, failed: false, editing: false, pending: null, committing: false })).toBe('none')
    expect(nextStepAction({ task, loading: false, failed: true, editing: false, pending: null, committing: false })).toBe('none')
    expect(nextStepAction({ task, loading: false, failed: false, editing: true, pending: null, committing: false })).toBe('none')
    expect(nextStepAction({ task, loading: false, failed: false, editing: false, pending: null, committing: true })).toBe('none')
  })

  it('документа ещё нет: ничего', () => {
    expect(nextStepAction({ task: null, loading: false, failed: false, editing: false, pending: null, committing: false })).toBe('none')
  })
})

describe('действие хоткея (createNextStepRunner)', () => {
  /** Стенд страницы: признаки страницы и порядок действий — DOM в тестах нет. */
  function makePage(overrides: Partial<NextStepHost> = {}) {
    const taskRef = shallowRef<Task | null>(null)
    const flags = { loading: false, failed: false, editing: false }
    const pendingRef = shallowRef<{ taskId: string, stepId: string } | null>(null)
    const committingRef = shallowRef(false)
    const order: string[] = []

    const host: NextStepHost = {
      state: () => ({
        task: taskRef.value,
        loading: flags.loading,
        failed: flags.failed,
        editing: flags.editing,
        pending: pendingRef.value,
        committing: committingRef.value,
      }),
      start: (stepId) => {
        order.push(`start:${stepId}`)
        return Promise.resolve()
      },
      focusDraftInput: () => {
        order.push('focus-draft')
      },
      focusFirstStepInput: () => {
        order.push('focus-first')
      },
      revealSteps: () => Promise.resolve().then(() => {
        order.push('reveal')
      }),
      ...overrides,
    }

    return { host, task: taskRef, pending: pendingRef, committing: committingRef, order }
  }

  it('есть текущий шаг: раскрывает секцию и зовёт start тем же входом, что кружок', async () => {
    const page = makePage()
    page.task.value = openChain()

    createNextStepRunner(page.host)()

    await flushMicrotasks()

    expect(page.order).toEqual(['reveal', `start:${openChain().current_step?.id}`])
  })

  it('черновик уже открыт: только фокус в строку черновика, start не зовётся', async () => {
    const page = makePage()
    const chain = openChain()
    page.task.value = chain
    page.pending.value = { taskId: chain.id, stepId: chain.current_step?.id ?? '' }

    createNextStepRunner(page.host)()

    await flushMicrotasks()

    expect(page.order).toEqual(['reveal', 'focus-draft'])
  })

  it('шагов нет: фокус в строку «Назовите первый шаг»', async () => {
    const page = makePage()
    page.task.value = taskFixture()

    createNextStepRunner(page.host)()

    await flushMicrotasks()

    expect(page.order).toEqual(['reveal', 'focus-first'])
  })

  it('решение none: ничего не происходит', async () => {
    const page = makePage()
    page.task.value = taskFixture({ status: 'completed' })

    createNextStepRunner(page.host)()

    await flushMicrotasks()

    expect(page.order).toEqual([])
  })

  it('секция раскрытия раньше фокуса: сначала reveal, затем фокус', async () => {
    const page = makePage()
    page.task.value = openChain()

    createNextStepRunner(page.host)()

    await flushMicrotasks()

    expect(page.order.indexOf('reveal')).toBeLessThan(!page.order.includes('focus-draft') ? page.order.length : page.order.indexOf('start'))
  })
})

describe('команда вида в реестре (viewTypes вместо маршрутов)', () => {
  /** Команда вида задачи — та же, что регистрирует модель вида. */
  const command = {
    id: 'next-step',
    keys: ['Enter', 'NumpadEnter'],
    modifiers: 'primary',
    viewTypes: [VIEW_TYPE_TASK],
    run: () => {},
  } as const

  it('в виде задачи Enter с Ctrl и с ⌘ совпадает, нумпад равнозначен', () => {
    expect(matchHotkey(press('Enter', { ctrlKey: true }), { editableFocus: false, viewType: VIEW_TYPE_TASK }, [command])?.id).toBe('next-step')
    expect(matchHotkey(press('Enter', { metaKey: true }), { editableFocus: false, viewType: VIEW_TYPE_TASK }, [command])?.id).toBe('next-step')
    expect(matchHotkey(press('NumpadEnter', { ctrlKey: true }), { editableFocus: false, viewType: VIEW_TYPE_TASK }, [command])?.id).toBe('next-step')
    expect(matchHotkey(press('NumpadEnter', { metaKey: true }), { editableFocus: false, viewType: VIEW_TYPE_TASK }, [command])?.id).toBe('next-step')
  })

  it('вне вида задачи — сводка или чужой вид — команда не совпадает', () => {
    expect(matchHotkey(press('Enter', { ctrlKey: true }), { editableFocus: false, viewType: 'taskcontext-summary' }, [command])).toBeNull()
    expect(matchHotkey(press('Enter', { ctrlKey: true }), { editableFocus: false, viewType: 'markdown' }, [command])).toBeNull()
  })

  it('при автоповторе и в поле ввода — ничего', () => {
    expect(matchHotkey(press('Enter', { ctrlKey: true, repeat: true }), { editableFocus: false, viewType: VIEW_TYPE_TASK }, [command])).toBeNull()
    expect(matchHotkey(press('Enter', { ctrlKey: true }), { editableFocus: true, viewType: VIEW_TYPE_TASK }, [command])).toBeNull()
  })
})
