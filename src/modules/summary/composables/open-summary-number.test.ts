import type { ListLoader } from './use-summary-tasks'
import type { TaskCard } from '@/model'
import type { TaskNavigator } from '@/navigation/navigator'
import type { TaskListParams } from '@/shared/data'
import { beforeEach, describe, expect, it, mock } from 'bun:test'
import { fakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { hideToast, useToast } from '@/shared/ui/toast'
import { setToastClock } from '@/shared/ui/toast/use-toast'
import { createOpenSummaryNumber, summaryCountToast } from './open-summary-number'

/** Десять id по порядку списка — карточки с номерами 1…9, 0. */
const TEN_IDS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']

/** Карточка-минимум: переход по номеру читает только id. */
function card(id: string): TaskCard {
  return {
    id,
    title: id,
    focus: '',
    category: null,
    tags: [],
    deadline: null,
    status: 'active',
    created_at: '',
    updated_at: '',
    completed_at: null,
    archived_at: null,
    current_step: null,
    steps_done: 0,
    open_questions: 0,
    is_epic: false,
    relations_count: 0,
  }
}

/** Ответ списка из карточек с этими id подряд. */
function pageOf(ids: readonly string[]): { items: TaskCard[], total: number, counts: { active: number, completed: number, archived: number } } {
  return {
    items: ids.map(card),
    total: ids.length,
    counts: { active: ids.length, completed: 0, archived: 0 },
  }
}

/**
 * Стенд перехода по номеру: память номеров, вид сводки, загрузчик и
 * навигатор впрыснуты — записи вызовов читают тесты.
 */
function setup(ids: readonly string[], view: TaskListParams = { status: 'active', sort: 'updated' }) {
  const memory = { ids: ids as readonly string[] }
  const load = mock<ListLoader>(() => {
    throw new Error('загрузчик не замокан')
  })
  const opened: string[] = []
  const navigator = { openTask: (id: string) => void opened.push(id) } as unknown as TaskNavigator
  const { open } = createOpenSummaryNumber({
    numbers: () => memory.ids,
    remember: (next) => {
      memory.ids = next
    },
    params: () => view,
    load,
    locale: () => 'ru',
  })
  return { memory, load, opened, navigator, open }
}

beforeEach(() => {
  hideToast()
  // Часы тоста инжектированы: показ проверяют без настоящего времени.
  setToastClock(fakeTimerClock())
})

describe('summaryCountToast — тост о доступных номерах', () => {
  it('пустая память — «В сводке нет задач»', () => {
    expect(summaryCountToast(0, 'ru')).toBe('В сводке нет задач')
    expect(summaryCountToast(0, 'en')).toBe('The summary has no tasks')
  })

  it('формы числа: 1 задача, 2–4 задачи, 5+ задач', () => {
    expect(summaryCountToast(1, 'ru')).toBe('В сводке всего 1 задача')
    expect(summaryCountToast(2, 'ru')).toBe('В сводке всего 2 задачи')
    expect(summaryCountToast(5, 'ru')).toBe('В сводке всего 5 задач')
    expect(summaryCountToast(10, 'ru')).toBe('В сводке всего 10 задач')
  })

  it('по-английски две формы: 1 task, 2 tasks', () => {
    expect(summaryCountToast(1, 'en')).toBe('The summary has 1 task')
    expect(summaryCountToast(2, 'en')).toBe('The summary has 2 tasks')
    expect(summaryCountToast(10, 'en')).toBe('The summary has 10 tasks')
  })
})

describe('переход к задаче сводки по номеру', () => {
  it('номер в памяти — переход через навигатор без запроса', async () => {
    const { navigator, open, load, opened } = setup(['a', 'b', 'c'])

    await open(navigator, 3)

    expect(opened).toEqual(['c'])
    expect(load).not.toHaveBeenCalled()
  })

  it('ноль открывает десятую задачу списка — без запроса', async () => {
    const { navigator, open, load, opened } = setup(TEN_IDS)

    await open(navigator, 10)

    expect(opened).toEqual(['10'])
    expect(load).not.toHaveBeenCalled()
  })

  it('память пуста: один запрос page=1, limit=10 с параметрами вида; память заполнена и первая задача открыта', async () => {
    const { navigator, open, load, opened, memory } = setup([])
    load.mockResolvedValue(pageOf(['a1', 'a2', 'a3']))

    await open(navigator, 1)

    expect(load).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledWith({ status: 'active', sort: 'updated', page: 1, limit: 10 })
    expect(memory.ids).toEqual(['a1', 'a2', 'a3'])
    expect(opened).toEqual(['a1'])
  })

  it('задачи с номером нет: тост «В сводке нет задач», перехода нет', async () => {
    const { navigator, open, load, opened } = setup([])
    load.mockResolvedValue(pageOf([]))

    await open(navigator, 4)

    expect(opened).toEqual([])
    expect(useToast().toast.value?.message).toBe('В сводке нет задач')
  })

  it('число доступных задач — в тосте с правильной формой слова', async () => {
    const { navigator, open, load } = setup([])
    load.mockResolvedValue(pageOf(['a', 'b', 'c']))

    await open(navigator, 7)

    expect(useToast().toast.value?.message).toBe('В сводке всего 3 задачи')
  })

  it('загрузка упала: тост с текстом ошибки, память прежняя', async () => {
    const { navigator, open, load, memory } = setup(['kept'])
    load.mockRejectedValue(new Error('хранилище недоступно'))

    await open(navigator, 5)

    expect(useToast().toast.value?.message).toBe('хранилище недоступно')
    expect(memory.ids).toEqual(['kept'])
  })

  it('повторный промах во время запроса: ни второго запроса, ни тоста', async () => {
    const { navigator, open, load, opened } = setup([])
    const hold = Promise.withResolvers<ReturnType<typeof pageOf>>()
    load.mockImplementation(() => hold.promise)

    const first = open(navigator, 2)
    const second = open(navigator, 3)
    hold.resolve(pageOf([]))
    await Promise.all([first, second])

    expect(load).toHaveBeenCalledTimes(1)
    expect(opened).toEqual([])
    expect(useToast().toast.value?.message).toBe('В сводке нет задач')
  })
})
