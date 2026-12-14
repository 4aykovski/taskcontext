import type { TaskNavigator } from '@/navigation/navigator'
import type { TaskListParams } from '@/shared/data'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { matchHotkey } from '@/modules/hotkeys/hotkey-matcher'
import { registeredHotkeyCommands } from '@/modules/hotkeys/registry'
import { fakeTimerClock } from '@/shared/lib/clock.test-helpers'
import { hideToast, useToast } from '@/shared/ui/toast'
import { setToastClock } from '@/shared/ui/toast/use-toast'
import { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } from '@/views/view-types'
import { NUMBER_BY_CODE, registerSummaryNumbersHotkey } from './hotkeys'

/** Открытые навигатором задачи — записи вызовов читают тесты. */
function makeNavigator(): { opened: string[], navigator: TaskNavigator } {
  const opened: string[] = []
  // Полный интерфейс не нужен: переход по номеру зовёт только openTask.
  const navigator = { openTask: (id: string) => void opened.push(id) } as unknown as TaskNavigator
  return { opened, navigator }
}

const IDS = ['card-a', 'card-b', 'card-c']

const unregisters: Array<() => void> = []

function setup(memory: readonly string[] = [], params: TaskListParams = { status: 'active', sort: 'updated' }) {
  const { opened, navigator } = makeNavigator()
  let ids: readonly string[] = memory
  // Карточка-минимум: переход по номеру читает только id.
  const card = (id: string) => ({
    id,
    title: id,
    focus: '',
    category: null,
    tags: [],
    deadline: null,
    status: 'active' as const,
    created_at: '',
    updated_at: '',
    completed_at: null,
    archived_at: null,
    current_step: null,
    steps_done: 0,
    open_questions: 0,
    is_epic: false,
    relations_count: 0,
  })
  const unregister = registerSummaryNumbersHotkey({
    navigator,
    load: async () => {
      // Подставка шлюза: ответ — начало списка по параметрам вида.
      return { items: IDS.map(card), total: IDS.length, counts: { active: IDS.length, completed: 0, archived: 0 } }
    },
    numbers: () => ids,
    remember: (next) => {
      ids = next
    },
    params: () => params,
    // Язык тостов фиксированный: подстановки Obsidian у теста нет.
    locale: () => 'ru',
  })
  unregisters.push(unregister)
  return { opened, navigator, unregister }
}

afterEach(() => {
  for (const unregister of unregisters.reverse())
    unregister()
  unregisters.length = 0
})

/** Дренаж микрозадач до настоящего сигнала: открытие или тост (без таймеров). */
async function until(condition: () => boolean): Promise<void> {
  for (let i = 0; i < 50 && !condition(); i++)
    await Promise.resolve()
}

function keyEvent(code: string, modifiers: Partial<{ ctrlKey: boolean, metaKey: boolean, shiftKey: boolean, altKey: boolean }> = {}) {
  return {
    code,
    ctrlKey: modifiers.ctrlKey ?? false,
    metaKey: modifiers.metaKey ?? false,
    shiftKey: modifiers.shiftKey ?? false,
    altKey: modifiers.altKey ?? false,
    repeat: false,
  }
}

const context = (editableFocus: boolean, viewType: string = VIEW_TYPE_SUMMARY) => ({ editableFocus, viewType })

beforeEach(() => {
  hideToast()
  setToastClock(fakeTimerClock())
})

describe('registerSummaryNumbersHotkey — команда «задача из сводки»', () => {
  it('цифры 1…9, 0 есть в таблице клавиш — и на нумпаде, и на верхнем ряду', () => {
    expect(NUMBER_BY_CODE.get('Digit1')).toBe(1)
    expect(NUMBER_BY_CODE.get('Numpad1')).toBe(1)
    expect(NUMBER_BY_CODE.get('Digit9')).toBe(9)
    expect(NUMBER_BY_CODE.get('Digit0')).toBe(10)
    expect(NUMBER_BY_CODE.get('Numpad0')).toBe(10)
    expect(NUMBER_BY_CODE.get('DigitK')).toBeUndefined()
  })

  it('команда в реестре: модификатор primary, виды — сводка и страница задачи', async () => {
    const { unregister } = setup()

    const command = registeredHotkeyCommands().find(entry => entry.id === 'open-summary-task')
    expect(command).toBeDefined()
    expect(command?.modifiers).toBe('primary')
    // Дизайн §3.5: цифры открывают задачу с любого экрана — и на странице
    // задачи тоже, по последнему показанному списку.
    expect(command?.viewTypes).toEqual([VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK])
    expect(command?.inEditable).toBeUndefined()

    unregister()
  })

  it('Ctrl+цифра по памяти номеров открывает задачу без запроса', () => {
    const { opened, navigator, unregister } = setup(['card-a', 'card-b', 'card-c'])

    const event = keyEvent('Digit2', { ctrlKey: true })
    const command = matchHotkey(event, context(false), registeredHotkeyCommands())
    expect(command?.id).toBe('open-summary-task')
    command!.run(navigator, event)

    expect(opened).toEqual(['card-b'])
    unregister()
  })

  it('цифры молчат в редактируемом поле', () => {
    setup()
    const event = keyEvent('Digit2', { ctrlKey: true })
    expect(matchHotkey(event, context(true), registeredHotkeyCommands())).toBeNull()
  })

  it('цифры действуют на странице задачи и молчат вне видов TaskContext', () => {
    setup()
    const event = keyEvent('Digit2', { ctrlKey: true })

    // Страница задачи — тоже вид TaskContext: номер открывает задачу.
    expect(matchHotkey(event, context(false, VIEW_TYPE_TASK), registeredHotkeyCommands())?.id).toBe('open-summary-task')

    // Посторонний вид — молчание.
    expect(matchHotkey(event, context(false, 'markdown'), registeredHotkeyCommands())).toBeNull()
  })

  it('Shift+цифра не совпадает — строгие модификаторы', () => {
    setup()
    const event = keyEvent('Digit2', { ctrlKey: true, shiftKey: true })
    expect(matchHotkey(event, context(false), registeredHotkeyCommands())).toBeNull()
  })

  it('промах по номеру: тост о доступных задачах, отписка снимает команду', async () => {
    const { navigator, unregister } = setup()
    const event = keyEvent('Digit7', { ctrlKey: true })
    const command = matchHotkey(event, context(false), registeredHotkeyCommands())
    command!.run(navigator, event)
    await until(() => useToast().toast.value !== null)

    expect(useToast().toast.value?.message).toBe('В сводке всего 3 задачи')

    unregister()
    expect(matchHotkey(event, context(false), registeredHotkeyCommands())).toBeNull()
  })
})
