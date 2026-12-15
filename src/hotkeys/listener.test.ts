import type { HotkeyCommand } from '@/modules/hotkeys/registry'
import type { TaskNavigator } from '@/navigation/navigator'
import { afterEach, describe, expect, it } from 'bun:test'
import { registerHotkeyCommand } from '@/modules/hotkeys/registry'
import { createHotkeyListener } from './listener'

/** Снятый навигатор и активный вид: их подает каждый тест. */
const navigator = {} as TaskNavigator
let activeViewType: string | null = null

/** Нажатие: обычный объект вместо KeyboardEvent — DOM в тестах нет. */
function keydown(code: string, options: { ctrl?: boolean, alt?: boolean, target?: EventTarget | null } = {}): KeyboardEvent {
  let prevented = 0
  const event = {
    code,
    ctrlKey: options.ctrl ?? false,
    metaKey: false,
    shiftKey: false,
    altKey: options.alt ?? false,
    repeat: false,
    target: options.target ?? ({ tagName: 'DIV' } as unknown as EventTarget),
    preventDefault: () => {
      prevented += 1
    },
  }
  Object.defineProperty(event, 'prevented', { get: () => prevented })
  return event as unknown as KeyboardEvent
}

/** Журнал исполнений команд-зондов. */
const runs: string[] = []
const unregisters: Array<() => void> = []

/** Команда-зонд: пишет факт исполнения в журнал. */
function probeCommand(id: string, viewTypes?: readonly string[]): HotkeyCommand {
  return {
    id,
    keys: ['KeyJ'],
    modifiers: 'primary',
    ...(viewTypes === undefined ? {} : { viewTypes }),
    run: () => {
      runs.push(id)
    },
  }
}

afterEach(() => {
  for (const unregister of unregisters)
    unregister()
  unregisters.length = 0
  runs.length = 0
  activeViewType = null
})

describe('Слушатель хоткеев плагина (§3.5)', () => {
  it('на виде задачи исполняет совпавшую команду и гасит событие', () => {
    unregisters.push(registerHotkeyCommand(probeCommand('probe')))
    activeViewType = 'taskcontext-task'
    const listener = createHotkeyListener({ navigator, activeViewType: () => activeViewType })

    const event = keydown('KeyJ', { ctrl: true })
    listener(event)

    expect(runs).toEqual(['probe'])
    expect((event as unknown as { prevented: number }).prevented).toBe(1)
  })

  it('вне видов TaskContext молчит: ни команды, ни preventDefault', () => {
    unregisters.push(registerHotkeyCommand(probeCommand('probe')))
    activeViewType = 'markdown'
    const listener = createHotkeyListener({ navigator, activeViewType: () => activeViewType })

    const event = keydown('KeyJ', { ctrl: true })
    listener(event)

    expect(runs).toEqual([])
    expect((event as unknown as { prevented: number }).prevented).toBe(0)
  })

  it('без активного листа молчит', () => {
    unregisters.push(registerHotkeyCommand(probeCommand('probe')))
    activeViewType = null
    const listener = createHotkeyListener({ navigator, activeViewType: () => activeViewType })

    const event = keydown('KeyJ', { ctrl: true })
    listener(event)

    expect(runs).toEqual([])
  })

  it('в редактируемом поле молчит', () => {
    unregisters.push(registerHotkeyCommand(probeCommand('probe')))
    activeViewType = 'taskcontext-task'
    const listener = createHotkeyListener({ navigator, activeViewType: () => activeViewType })

    const event = keydown('KeyJ', { ctrl: true, target: { tagName: 'TEXTAREA' } as unknown as EventTarget })
    listener(event)

    expect(runs).toEqual([])
    expect((event as unknown as { prevented: number }).prevented).toBe(0)
  })

  it('два вида открыты — контекст берётся у активного: команда сводки не исполняется на задаче', () => {
    unregisters.push(
      registerHotkeyCommand(probeCommand('on-summary', ['taskcontext-summary'])),
      registerHotkeyCommand(probeCommand('on-task', ['taskcontext-task'])),
    )
    // Оба вида открыты, но слушатель спрашивает только активный вид.
    activeViewType = 'taskcontext-summary'
    const listener = createHotkeyListener({ navigator, activeViewType: () => activeViewType })

    listener(keydown('KeyJ', { ctrl: true }))

    expect(runs).toEqual(['on-summary'])
  })

  it('совпадение одно на нажатие, даже если две команды ждут одну клавишу', () => {
    unregisters.push(registerHotkeyCommand(probeCommand('first')), registerHotkeyCommand(probeCommand('second')))
    activeViewType = 'taskcontext-task'
    const listener = createHotkeyListener({ navigator, activeViewType: () => activeViewType })

    listener(keydown('KeyJ', { ctrl: true }))

    expect(runs).toEqual(['first'])
  })
})
