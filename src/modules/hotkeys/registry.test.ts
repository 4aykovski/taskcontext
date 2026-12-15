import type { HotkeyCommand, HotkeyContext, HotkeyEvent } from './registry'
import { afterEach, describe, expect, it } from 'bun:test'
import { matchHotkey } from './hotkey-matcher'
import { registeredHotkeyCommands, registerHotkeyCommand } from './registry'

/** Нажатие клавиши: из модификаторов нажаты только переданные. */
function press(code: string, modifiers: Partial<HotkeyEvent> = {}): HotkeyEvent {
  return { code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, repeat: false, ...modifiers }
}

/** Команда одного вида: J с Ctrl/⌘. */
const openJournal: HotkeyCommand = {
  id: 'open-journal',
  keys: ['KeyJ'],
  modifiers: 'primary',
  run: () => {},
}

/** Команда другого вида: G с Ctrl/⌘. */
const openGraph: HotkeyCommand = {
  id: 'open-graph',
  keys: ['KeyG'],
  modifiers: 'primary',
  run: () => {},
}

const onTask: HotkeyContext = { editableFocus: false, viewType: 'taskcontext-task' }

/** Команда, которую реестр отдаёт событию, или «ничего». */
function matched(event: HotkeyEvent): HotkeyCommand | null {
  return matchHotkey(event, onTask, registeredHotkeyCommands())
}

/** Снятия регистрации текущего теста — afterEach чистит общий реестр. */
const unregisters: Array<() => void> = []

afterEach(() => {
  for (const unregister of unregisters)
    unregister()
  unregisters.length = 0
})

describe('registerHotkeyCommand', () => {
  it('после регистрации команда видна матчеру, после снятия её нет', () => {
    unregisters.push(registerHotkeyCommand(openJournal))

    expect(matched(press('KeyJ', { ctrlKey: true }))).toBe(openJournal)

    unregisters[0]!()
    expect(matched(press('KeyJ', { ctrlKey: true }))).toBeNull()
  })

  it('снятие одной команды оставляет в реестре команды других видов', () => {
    unregisters.push(registerHotkeyCommand(openJournal), registerHotkeyCommand(openGraph))

    unregisters[0]!()

    expect(matched(press('KeyJ', { ctrlKey: true }))).toBeNull()
    expect(matched(press('KeyG', { ctrlKey: true }))).toBe(openGraph)
  })
})
