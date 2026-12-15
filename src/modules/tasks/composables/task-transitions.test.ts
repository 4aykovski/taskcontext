import type { Mock } from 'bun:test'
import type { TaskTransitionsHost } from './task-transitions'
import type { Task, TaskStatus } from '@/model'
import type { TaskGateway } from '@/shared/data'
import { beforeEach, describe, expect, it, mock } from 'bun:test'
import { ref, shallowRef } from 'vue'
import { FAILED_TEXTS as CARD_FAILED_TEXTS, TRANSITIONS as CARD_TRANSITIONS, UNDO_TEXTS as CARD_UNDO_TEXTS } from '@/modules/summary/composables/card-transitions'
import { hideToast, useToast } from '@/shared/ui/toast'
import { taskFixture } from './task-fixture'
import { createTaskTransitions, FAILED_TEXTS, mainTransitionEvent, TRANSITIONS, UNDO_TEXTS } from './task-transitions'

// Шлюз подменяется объектом: потоки получают его через host.gateway —
// тот же шов, что у страницы.
function statusMock(status: TaskStatus): Mock<(id: string) => Promise<Task>> {
  return mock((id: string) => Promise.resolve(taskFixture({ id, status })))
}

const completeTaskMock = statusMock('completed')
const reopenTaskMock = statusMock('active')
const archiveTaskMock = statusMock('archived')
const unarchiveTaskMock = statusMock('active')

const fakeGateway = {
  completeTask: completeTaskMock,
  reopenTask: reopenTaskMock,
  archiveTask: archiveTaskMock,
  unarchiveTask: unarchiveTaskMock,
} as unknown as TaskGateway

describe('тексты переходов совпадают у карточки сводки и страницы (одна строка на язык)', () => {
  it('тосты, «Отменить» и запасной текст не расходятся между поверхностями', () => {
    for (const [kind, transition] of Object.entries(TRANSITIONS)) {
      const card = CARD_TRANSITIONS[kind as keyof typeof TRANSITIONS]
      expect(card).toBeDefined()
      expect(transition.toast).toEqual(card.toast)
    }
    expect(UNDO_TEXTS).toEqual(CARD_UNDO_TEXTS)
    expect(FAILED_TEXTS).toEqual(CARD_FAILED_TEXTS)
  })

  it('английский возврат из архива — «Task unarchived», как на карточке', () => {
    expect(TRANSITIONS.unarchive.toast.en).toBe('Task unarchived')
    expect(FAILED_TEXTS.en).toBe('Failed to change status')
  })
})

describe('mainTransitionEvent (главное действие по статусу)', () => {
  it('активной задаче — «Завершить»', () => {
    expect(mainTransitionEvent('active')).toBe('complete')
  })

  it('завершённой — «Вернуть в работу»', () => {
    expect(mainTransitionEvent('completed')).toBe('reopen')
  })

  it('архивной — «Разархивировать»', () => {
    expect(mainTransitionEvent('archived')).toBe('unarchive')
  })
})

/** Стенд страницы: открытая задача, адрес и запись применений/перезагрузок. */
function makeHost(overrides: Partial<TaskTransitionsHost> = {}) {
  const task = shallowRef<Task | null>(null)
  const routeId = ref('')
  const calls = {
    apply: [] as Task[],
    reload: 0,
    focusMain: 0,
  }
  const host: TaskTransitionsHost = {
    gateway: fakeGateway,
    locale: 'ru',
    task: () => task.value,
    routeId: () => routeId.value,
    busy: () => {},
    apply: updated => calls.apply.push(updated),
    editing: () => false,
    focusMain: () => {
      calls.focusMain += 1
    },
    reload: () => {
      calls.reload += 1
      return Promise.resolve()
    },
    ...overrides,
  }
  return { host, task, routeId, calls }
}

beforeEach(() => {
  hideToast()
  completeTaskMock.mockClear()
  reopenTaskMock.mockClear()
  archiveTaskMock.mockClear()
  unarchiveTaskMock.mockClear()
})

describe('поток переходов статуса (привязка к задаче)', () => {
  it('«Отменить» выполняет обратный переход по id задачи из тоста, а не открытой', async () => {
    const hold = Promise.withResolvers<Task>()
    completeTaskMock.mockImplementation(() => hold.promise)
    const { host, task, routeId } = makeHost()
    task.value = taskFixture({ id: 'A' })
    routeId.value = 'A'

    const flow = createTaskTransitions(host)
    const running = flow.run('complete')

    // Пользователь не дожидается ответа и открывает задачу B: тост живёт,
    // страница показывает уже другую задачу.
    task.value = taskFixture({ id: 'B' })
    routeId.value = 'B'

    hold.resolve(taskFixture({ id: 'A', status: 'completed' }))
    await running
    useToast().runAction()

    expect(reopenTaskMock.mock.calls[0]).toEqual(['A'])
  })

  it('поздний ответ по задаче A не заменяет документ открытой задачи B', async () => {
    const hold = Promise.withResolvers<Task>()
    completeTaskMock.mockImplementation(() => hold.promise)
    const documentB = taskFixture({ id: 'B' })
    const { host, task, routeId, calls } = makeHost()
    task.value = taskFixture({ id: 'A' })
    routeId.value = 'A'

    const flow = createTaskTransitions(host)
    const running = flow.run('complete')
    task.value = documentB
    routeId.value = 'B'

    hold.resolve(taskFixture({ id: 'A', status: 'completed' }))
    await running

    expect(calls.apply).toEqual([])
  })

  it('«Отменить» по чужой задаче не подменяет её документ ответом', async () => {
    completeTaskMock.mockImplementation(() => Promise.resolve(taskFixture({ id: 'A', status: 'completed' })))
    const undo = Promise.withResolvers<Task>()
    reopenTaskMock.mockImplementation(() => undo.promise)
    const documentB = taskFixture({ id: 'B' })
    const { host, task, routeId, calls } = makeHost()
    task.value = taskFixture({ id: 'A' })
    routeId.value = 'A'

    const flow = createTaskTransitions(host)
    const running = flow.run('complete')
    task.value = documentB
    routeId.value = 'B'
    await running
    useToast().runAction()

    undo.resolve(taskFixture({ id: 'A', status: 'active' }))
    await Promise.resolve()

    expect(calls.apply).toEqual([])
  })

  it('на той же задаче ответ заменяет документ, а «Отменить» возвращает статус', async () => {
    const hold = Promise.withResolvers<Task>()
    completeTaskMock.mockImplementation(() => hold.promise)
    const { host, task, routeId, calls } = makeHost()
    const taskA = taskFixture({ id: 'A' })
    task.value = taskA
    routeId.value = 'A'

    const flow = createTaskTransitions(host)
    const running = flow.run('complete')
    hold.resolve(taskFixture({ id: 'A', status: 'completed' }))
    await running

    expect(calls.apply).toEqual([taskFixture({ id: 'A', status: 'completed' })])

    reopenTaskMock.mockImplementation(() => Promise.resolve(taskA))
    useToast().runAction()
    await Promise.resolve()
    await Promise.resolve()

    expect(calls.apply[1]).toEqual(taskA)
    expect(calls.focusMain).toBeGreaterThan(0)
  })

  it('пока переход выполняется, повторный запуск невозможен', async () => {
    const hold = Promise.withResolvers<Task>()
    completeTaskMock.mockImplementation(() => hold.promise)
    const { host, task, routeId } = makeHost()
    task.value = taskFixture({ id: 'A' })
    routeId.value = 'A'

    const flow = createTaskTransitions(host)
    const first = flow.run('complete')
    const second = flow.run('complete')

    hold.resolve(taskFixture({ id: 'A', status: 'completed' }))
    await first
    expect(await second).toBe(false)
    expect(completeTaskMock).toHaveBeenCalledTimes(1)
  })

  it('неудавшийся переход перезагружает документ, пока задача открыта', async () => {
    completeTaskMock.mockImplementation(() => Promise.reject(new Error('Сеть недоступна')))
    const { host, task, routeId, calls } = makeHost()
    task.value = taskFixture({ id: 'A' })
    routeId.value = 'A'

    const flow = createTaskTransitions(host)
    const succeeded = await flow.run('complete')

    expect(succeeded).toBe(false)
    expect(calls.reload).toBe(1)
  })

  it('неудавшийся переход по ушедшей задаче не перезагружает открытую', async () => {
    const hold = Promise.withResolvers<Task>()
    completeTaskMock.mockImplementation(() => hold.promise)
    const { host, task, routeId, calls } = makeHost()
    task.value = taskFixture({ id: 'A' })
    routeId.value = 'A'

    const flow = createTaskTransitions(host)
    const running = flow.run('complete')
    task.value = taskFixture({ id: 'B' })
    routeId.value = 'B'
    hold.reject(new Error('Сеть недоступна'))
    await running

    expect(calls.reload).toBe(0)
  })
})
