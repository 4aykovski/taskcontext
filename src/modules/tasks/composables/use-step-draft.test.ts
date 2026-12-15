import type { DescriptionAutosave } from './use-description-autosave'
import type { StepDraftFlow, StepDraftHost } from './use-step-draft'
import type { Step, Task } from '@/model'
import type { StepAdvanceResult, StepUndoAdvanceResult, TaskGateway } from '@/shared/data'
import { beforeEach, describe, expect, it, mock } from 'bun:test'
import { ref, shallowRef } from 'vue'
import { ConflictError } from '@/model'
import { fakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { flushMicrotasks } from '@/shared/lib/microtasks.test-helpers'
import { hideToast, useToast } from '@/shared/ui/toast'
import { setToastClock } from '@/shared/ui/toast/use-toast'
import { OPERATION_FAILED_MESSAGE } from './task-errors'
import { stepFixture, taskFixture } from './task-fixture'
import { createDescriptionAutosave } from './use-description-autosave'
import { createStepDraft } from './use-step-draft'

// Шлюз подменяется объектом: машина получает его через host.gateway —
// тот же шов, что у страницы.
const advanceStepMock = mock((_taskId: string, _stepId: string, _nextTitle: string): Promise<StepAdvanceResult> => {
  throw new Error('advanceStep не замокан')
})
const undoAdvanceMock = mock((_taskId: string, _stepId: string): Promise<StepUndoAdvanceResult> => {
  throw new Error('undoAdvanceStep не замокан')
})

const fakeGateway = {
  advanceStep: advanceStepMock,
  undoAdvanceStep: undoAdvanceMock,
} as unknown as TaskGateway

/** Ответ advance по умолчанию: шаг завершён, следующий открыт. */
function advanceResult(task: Task): StepAdvanceResult {
  const done = stepFixture({ id: task.current_step?.id ?? stepFixture().id, done: true, completed_at: '2026-12-06T12:00:00Z' })

  const next = stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', title: 'Ответить на письмо' })

  return { done, next }
}

/** Шаг-преемник ответа advance: открытый, с названием из запроса. */
function answerWith(stepId: string, nextTitle: string): StepAdvanceResult {
  return {
    done: stepFixture({ id: stepId, done: true, completed_at: '2026-12-06T12:00:00Z' }),
    next: stepFixture({ id: '01J2C3D4E5F6G7H8J9K0M1N2P6', title: nextTitle }),
  }
}

/** Стенд страницы: открытая задача, адрес и записи применений и фокусов. */
function makeHost(overrides: Partial<StepDraftHost> = {}) {
  const task = shallowRef<Task | null>(null)
  const routeId = ref('')
  const calls = {
    apply: [] as Task[],
    reload: 0,
    focusDraftInput: 0,
    focusCurrentTitle: 0,
    alertHint: 0,
  }
  const host: StepDraftHost = {
    gateway: fakeGateway,
    locale: 'ru',
    task: () => task.value,
    routeId: () => routeId.value,
    apply: (updated) => {
      task.value = updated
      calls.apply.push(updated)
    },
    reload: () => {
      calls.reload += 1
      return Promise.resolve()
    },
    focusDraftInput: () => {
      calls.focusDraftInput += 1
    },
    focusCurrentTitle: () => {
      calls.focusCurrentTitle += 1
    },
    alertHint: () => {
      calls.alertHint += 1
    },
    ...overrides,
  }
  return { host, task, routeId, calls }
}

/** Задача-стенд с одним открытым шагом: текущий шаг и его id. */
function openChain(): Task {
  const step = stepFixture({ title: 'Прочитать письмо' })

  return taskFixture({ steps: [step], current_step: { id: step.id, title: step.title } })
}

beforeEach(() => {
  hideToast()
  advanceStepMock.mockClear()
  undoAdvanceMock.mockClear()
  advanceStepMock.mockImplementation(() => {
    throw new Error('advanceStep не замокан')
  })
  undoAdvanceMock.mockImplementation(() => {
    throw new Error('undoAdvanceStep не замокан')
  })
  setToastClock(fakeTimerClock())
})

describe('черновик завершения (машина состояний)', () => {
  it('черновик одной страницы не занимает машину другой: состояние у экземпляра', async () => {
    const standA = makeHost()
    const documentA = openChain()
    standA.task.value = documentA
    standA.routeId.value = documentA.id
    const flowA = createStepDraft(standA.host)

    const standB = makeHost()
    const documentB = openChain()
    standB.task.value = documentB
    standB.routeId.value = documentB.id
    const flowB = createStepDraft(standB.host)

    await flowA.start(documentA.current_step!.id)
    await flowB.start(documentB.current_step!.id)

    // Две вкладки задачи: открытый черновик в A не мешает начать в B.
    expect(flowA.state.pending.value).toEqual({ taskId: documentA.id, stepId: documentA.current_step!.id })
    expect(flowB.state.pending.value).toEqual({ taskId: documentB.id, stepId: documentB.current_step!.id })
  })

  it('клик по кружку открывает черновик: на сервер ничего не уходит, фокус в поле', async () => {
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)

    expect(flow.state.pending.value).toEqual({ taskId: document.id, stepId: document.current_step!.id })
    expect(advanceStepMock).not.toHaveBeenCalled()
    expect(calls.focusDraftInput).toBe(1)
  })

  it('кружок не текущего шага и второй кружок черновик не открывают', async () => {
    const { host, task, routeId } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start('01J2C3D4E5F6G7H8J9K0M1N2P9')

    expect(flow.state.pending.value).toBeNull()

    await flow.start(document.current_step!.id)
    await flow.start(document.current_step!.id)

    expect(flow.state.pending.value).toEqual({ taskId: document.id, stepId: document.current_step!.id })
    expect(advanceStepMock).not.toHaveBeenCalled()
  })

  it('завершённая и архивная задача черновик не открывают: машина отказывает', async () => {
    for (const status of ['completed', 'archived'] as const) {
      const { host, task, routeId, calls } = makeHost()
      const step = stepFixture({ title: 'Прочитать письмо' })
      const document = taskFixture({ status, steps: [step], current_step: { id: step.id, title: step.title } })
      task.value = document
      routeId.value = document.id

      const flow = createStepDraft(host)
      await flow.start(document.current_step!.id)

      expect(flow.state.pending.value).toBeNull()
      expect(calls.focusDraftInput).toBe(0)
      expect(advanceStepMock).not.toHaveBeenCalled()
    }
  })

  it('Enter с текстом завершает шаг: advance, документ применён, тост и фокус на новом шаге', async () => {
    const hold = Promise.withResolvers<StepAdvanceResult>()
    advanceStepMock.mockImplementation(() => hold.promise)
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)

    const running = flow.commit('  Ответить на письмо  ')

    // Ответ ещё в полёте: черновик держится.
    expect(flow.state.pending.value).not.toBeNull()

    hold.resolve(advanceResult(document))
    await running
    await flushMicrotasks()

    expect(advanceStepMock.mock.calls[0]).toEqual([document.id, document.current_step!.id, 'Ответить на письмо'])
    expect(flow.state.pending.value).toBeNull()
    expect(calls.apply).toHaveLength(1)
    expect(task.value?.steps_done).toBe(1)
    expect(task.value?.current_step?.title).toBe('Ответить на письмо')
    expect(useToast().toast.value).toMatchObject({ message: 'Шаг завершён', actionLabel: 'Отменить' })
    expect(calls.focusCurrentTitle).toBe(1)
  })

  it('уход из поля с текстом отправляет тот же advance', async () => {
    advanceStepMock.mockImplementation((_taskId, stepId, nextTitle) => Promise.resolve(answerWith(stepId, nextTitle)))
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)
    await flow.commit('Ответить на письмо')
    await flushMicrotasks()

    expect(advanceStepMock).toHaveBeenCalledTimes(1)
    expect(calls.focusCurrentTitle).toBe(1)
    expect(task.value?.steps_done).toBe(1)
  })

  it('пустое название ничего не отправляет и черновик не трогает', async () => {
    const { host, task, routeId } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)
    await flow.commit('   ')

    expect(advanceStepMock).not.toHaveBeenCalled()
    expect(flow.state.pending.value).not.toBeNull()
  })

  it('уход из пустого поля кликом или Tab отменяет черновик с тостом-объяснением', async () => {
    const { host, task, routeId } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)
    flow.discard()

    expect(flow.state.pending.value).toBeNull()
    expect(advanceStepMock).not.toHaveBeenCalled()
    expect(useToast().toast.value).toMatchObject({
      message: 'Шаг не завершён — следующий шаг не назван',
      actionLabel: null,
    })
  })

  it('Esc отменяет черновик без тоста и возвращает фокус на название шага', async () => {
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)
    flow.escape()
    await flushMicrotasks()

    expect(flow.state.pending.value).toBeNull()
    expect(advanceStepMock).not.toHaveBeenCalled()
    expect(useToast().toast.value).toBeNull()
    expect(calls.focusCurrentTitle).toBe(1)
  })

  it('Enter в пустом поле мигает подсказкой и ничего не отправляет', async () => {
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)
    flow.alertHint()

    expect(calls.alertHint).toBe(1)
    expect(advanceStepMock).not.toHaveBeenCalled()
    expect(flow.state.pending.value).not.toBeNull()
  })

  it('уход с маршрута отменяет черновик без тоста', async () => {
    const { host, task, routeId } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)
    flow.reset()

    expect(flow.state.pending.value).toBeNull()
    expect(useToast().toast.value).toBeNull()
    expect(advanceStepMock).not.toHaveBeenCalled()
  })

  it('409 сбрасывает черновик, перечитывает документ и показывает сообщение сервера', async () => {
    const conflict = new ConflictError('step_already_completed')

    advanceStepMock.mockImplementation(() => Promise.reject(conflict))
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)
    await flow.commit('Ответить на письмо')
    await flushMicrotasks()

    expect(flow.state.pending.value).toBeNull()
    expect(calls.reload).toBe(1)
    expect(useToast().toast.value).toMatchObject({ message: 'Шаг уже завершён', actionLabel: null })
  })

  it('сетевая неудача сохраняет черновик и введённый текст, тост — «сервер недоступен»', async () => {
    advanceStepMock.mockImplementation(() => Promise.reject(new TypeError('fetch failed')))
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)
    await flow.commit('Ответить на письмо')
    await flushMicrotasks()

    // Сеть недоступна: черновик остаётся на экране с набранным названием.
    expect(flow.state.pending.value).toEqual({ taskId: document.id, stepId: document.current_step!.id })
    expect(calls.reload).toBe(0)
    expect(useToast().toast.value).toMatchObject({ message: OPERATION_FAILED_MESSAGE.ru })
  })

  it('поздний ответ по задаче A не заменяет документ открытой задачи B', async () => {
    const hold = Promise.withResolvers<StepAdvanceResult>()
    advanceStepMock.mockImplementation(() => hold.promise)
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)

    const running = flow.commit('Ответить на письмо')

    // Пользователь не дожидается ответа и открывает задачу B.
    const other = openChain()
    task.value = taskFixture({ id: 'B', steps: other.steps })
    routeId.value = 'B'

    hold.resolve(advanceResult(document))
    await running
    await flushMicrotasks()

    expect(calls.apply).toEqual([])

    // Черновик завершён на сервере: состояние машины снято.
    expect(flow.state.pending.value).toBeNull()
  })

  it('тост успеха заменяет прежний тост и живёт 5 секунд на подменённых часах', async () => {
    const clock = fakeTimerClock()
    setToastClock(clock)
    advanceStepMock.mockImplementation((_taskId, stepId, nextTitle) => Promise.resolve(answerWith(stepId, nextTitle)))
    const { host, task, routeId } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow: StepDraftFlow = createStepDraft(host)
    await flow.start(document.current_step!.id)
    await flow.commit('Ответить на письмо')
    await flushMicrotasks()

    expect(clock.timers[0]?.delayMs).toBe(5000)

    clock.advance(5000)

    expect(useToast().toast.value).toBeNull()
  })

  /** Ответ undo по умолчанию: возвращённый шаг — открытый, completed_at null. */
  function undoAnswerWith(stepId: string, title: string): StepUndoAdvanceResult {
    return { done: stepFixture({ id: stepId, title, done: false, completed_at: null }) }
  }

  /** Проводит черновик до тоста успеха: кружок → название → тост «Шаг завершён». */
  async function commitToToast(host: StepDraftHost): Promise<void> {
    advanceStepMock.mockImplementation((_taskId, stepId, nextTitle) => Promise.resolve(answerWith(stepId, nextTitle)))

    const flow = createStepDraft(host)

    await flow.start(host.task()!.current_step!.id)

    await flow.commit('Ответить на письмо')

    await flushMicrotasks()
  }

  it('«Отменить» в тосте откатывает ход: undo-advance, документ применён, фокус на возвращённом названии', async () => {
    undoAdvanceMock.mockImplementation((_taskId, stepId) => Promise.resolve(undoAnswerWith(stepId, 'Прочитать письмо')))
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    await commitToToast(host)

    expect(task.value?.steps_done).toBe(1)

    useToast().runAction()
    await flushMicrotasks()

    expect(undoAdvanceMock.mock.calls[0]).toEqual([document.id, document.current_step!.id])
    expect(calls.apply).toHaveLength(2)
    expect(task.value?.steps).toHaveLength(1)
    expect(task.value?.steps_done).toBe(0)
    expect(task.value?.current_step?.id).toBe(document.current_step!.id)
    // Ход применён: фокус после commit и после undo — на названии шага.
    expect(calls.focusCurrentTitle).toBe(2)
    // Тост уходит при клике по действию — пути назад с экрана больше нет.
    expect(useToast().toast.value).toBeNull()
  })

  it('«Отменить» с другой страницы правит захваченную задачу: запрос уходит, документ открытой задачи не трогается', async () => {
    undoAdvanceMock.mockImplementation((_taskId, stepId) => Promise.resolve(undoAnswerWith(stepId, 'Прочитать письмо')))
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    await commitToToast(host)

    // Пользователь ушёл на задачу B и жмёт «Отменить» в тосте задачи A.
    routeId.value = '01J2C3D4E5F6G7H8J9K0M1N2P9'

    useToast().runAction()
    await flushMicrotasks()

    expect(undoAdvanceMock.mock.calls[0]).toEqual([document.id, document.current_step!.id])
    // Ход применён при commit, undo с другой страницы документ не трогает.
    expect(calls.apply).toHaveLength(1)
    expect(calls.reload).toBe(0)
    // Фокус был только после commit; undo с другой страницы его не зовёт.
    expect(calls.focusCurrentTitle).toBe(1)
  })

  it('409 на undo перечитывает документ молча: без тоста', async () => {
    const conflict = new ConflictError('next_step_completed')

    undoAdvanceMock.mockImplementation(() => Promise.reject(conflict))
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    await commitToToast(host)

    useToast().runAction()
    await flushMicrotasks()

    expect(calls.reload).toBe(1)
    // Ход применён при commit; undo документ не применял.
    expect(calls.apply).toHaveLength(1)
    expect(useToast().toast.value).toBeNull()
  })

  it('сетевая неудача undo объясняется тостом с причиной', async () => {
    undoAdvanceMock.mockImplementation(() => Promise.reject(new TypeError('fetch failed')))
    const { host, task, routeId, calls } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    await commitToToast(host)

    useToast().runAction()
    await flushMicrotasks()

    expect(calls.reload).toBe(0)
    expect(calls.apply).toHaveLength(1)
    expect(useToast().toast.value).toMatchObject({ message: OPERATION_FAILED_MESSAGE.ru })
  })

  it('после тоста отменить нечем: действие ушло вместе с тостом', async () => {
    const clock = fakeTimerClock()
    setToastClock(clock)
    const { host, task, routeId } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    await commitToToast(host)

    clock.advance(5000)

    expect(useToast().toast.value).toBeNull()

    useToast().runAction()
    await flushMicrotasks()

    expect(undoAdvanceMock).not.toHaveBeenCalled()
  })

  /** Несохранённая правка описания задачи: автосохранение с отложенным ответом. */
  function pendingDescription(taskId: string, order: string[]): { autosave: DescriptionAutosave, resolveSave: (step: Step) => void } {
    const hold = Promise.withResolvers<Step>()

    const autosave = createDescriptionAutosave({
      taskId,
      locale: 'ru',
      save: (text) => {
        order.push(`save:${text}`)

        return hold.promise
      },
      clock: fakeTimerClock(),
    })

    autosave.schedule('Черновик описания')

    return { autosave, resolveSave: step => hold.resolve(step) }
  }

  it('несохранённая правка описания уходит прежде advance: ход ждёт сохранения', async () => {
    const order: string[] = []

    const { autosave, resolveSave } = pendingDescription('01J2C3D4E5F6G7H8J9K0M1N2P3', order)

    try {
      const { host, task, routeId } = makeHost()
      const document = openChain()
      task.value = document
      routeId.value = document.id

      const flow = createStepDraft(host)
      await flow.start(document.current_step!.id)

      advanceStepMock.mockImplementation((_taskId, stepId, nextTitle) => {
        order.push('advance')

        return Promise.resolve(answerWith(stepId, nextTitle))
      })

      const running = flow.commit('Ответить на письмо')

      // Ответ сохранения ещё в полёте: advance не отправлен.
      await flushMicrotasks()

      expect(order).toEqual(['save:Черновик описания'])

      // Автосохранение отвечает — только теперь уходит ход.
      resolveSave(stepFixture({ description: 'Черновик описания' }))
      await running
      await flushMicrotasks()

      expect(order).toEqual(['save:Черновик описания', 'advance'])
    }
    finally {
      autosave.dispose()
    }
  })

  it('перед undo несохранённая правка описания тоже уходит первой', async () => {
    const order: string[] = []

    const { host, task, routeId } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    // Черновик доводится до тоста успеха: правка описания заводится после —
    // иначе commit сам смыл бы её до advance.
    await commitToToast(host)

    const { autosave, resolveSave } = pendingDescription('01J2C3D4E5F6G7H8J9K0M1N2P3', order)

    try {
      undoAdvanceMock.mockImplementation((_taskId, stepId) => {
        order.push('undo')

        return Promise.resolve(undoAnswerWith(stepId, 'Прочитать письмо'))
      })

      useToast().runAction()
      await flushMicrotasks()

      // Правка ещё не сохранена: undo ждёт её.
      expect(order).toEqual(['save:Черновик описания'])

      resolveSave(stepFixture({ description: 'Черновик описания' }))
      await flushMicrotasks()

      expect(order).toEqual(['save:Черновик описания', 'undo'])
    }
    finally {
      autosave.dispose()
    }
  })

  it('без несохранённых правок ход уходит сразу: смывание ничего не ждёт', async () => {
    const order: string[] = []

    const { host, task, routeId } = makeHost()
    const document = openChain()
    task.value = document
    routeId.value = document.id

    const flow = createStepDraft(host)
    await flow.start(document.current_step!.id)

    advanceStepMock.mockImplementation((_taskId, stepId, nextTitle) => {
      order.push('advance')

      return Promise.resolve(answerWith(stepId, nextTitle))
    })

    await flow.commit('Ответить на письмо')
    await flushMicrotasks()

    expect(order).toEqual(['advance'])
  })
})
