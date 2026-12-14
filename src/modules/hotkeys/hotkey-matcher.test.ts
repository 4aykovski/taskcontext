import type { HotkeyCommand, HotkeyContext, HotkeyEvent } from './registry'
import { describe, expect, it } from 'bun:test'
import { matchHotkey } from './hotkey-matcher'

/** Нажатие клавиши: из модификаторов нажаты только переданные. */
function press(code: string, modifiers: Partial<HotkeyEvent> = {}): HotkeyEvent {
  return { code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, repeat: false, ...modifiers }
}

/** Команда вида задачи из спеки: «следующий шаг», Enter с Ctrl/⌘ (#13). */
const nextStep: HotkeyCommand = {
  id: 'next-step',
  keys: ['Enter', 'NumpadEnter'],
  modifiers: 'primary',
  viewTypes: ['taskcontext-task'],
  run: () => {},
}

/** Буквенный хоткей из спеки: N только с Alt (⌥), на любом виде. */
const newTask: HotkeyCommand = {
  id: 'new-task',
  keys: ['KeyN'],
  modifiers: 'alt',
  run: () => {},
}

/** Вне поля ввода, активный вид задачи. */
const onTask: HotkeyContext = { editableFocus: false, viewType: 'taskcontext-task' }

/** Тот же фокус на сводке. */
const onSummary: HotkeyContext = { ...onTask, viewType: 'taskcontext-summary' }

/** Фокус в редактируемом поле. */
const inField: HotkeyContext = { ...onTask, editableFocus: true }

describe('matchHotkey', () => {
  it('возвращает команду, чья клавиша нажата с её модификатором', () => {
    expect(matchHotkey(press('Enter', { ctrlKey: true }), onTask, [nextStep])).toBe(nextStep)
  })

  it('primary — клавиша нажата с Ctrl или ⌘; без модификатора — «ничего»', () => {
    expect(matchHotkey(press('Enter', { metaKey: true }), onTask, [nextStep])).toBe(nextStep)
    expect(matchHotkey(press('Enter'), onTask, [nextStep])).toBeNull()
  })

  it('alt — клавиша нажата с одним Alt; с Ctrl, ⌘ или Shift — «ничего»', () => {
    expect(matchHotkey(press('KeyN', { altKey: true }), onTask, [newTask])).toBe(newTask)
    expect(matchHotkey(press('KeyN', { altKey: true, ctrlKey: true }), onTask, [newTask])).toBeNull()
    expect(matchHotkey(press('KeyN', { altKey: true, shiftKey: true }), onTask, [newTask])).toBeNull()
    expect(matchHotkey(press('KeyN'), onTask, [newTask])).toBeNull()
  })

  it('у строгой команды посторонний модификатор при primary отменяет совпадение', () => {
    expect(matchHotkey(press('Enter', { ctrlKey: true, shiftKey: true }), onTask, [nextStep])).toBeNull()
    expect(matchHotkey(press('Enter', { metaKey: true, altKey: true }), onTask, [nextStep])).toBeNull()
  })

  it('автоповтор от удержания клавиши не возвращает команду', () => {
    expect(matchHotkey(press('Enter', { ctrlKey: true, repeat: true }), onTask, [nextStep])).toBeNull()
    expect(matchHotkey(press('KeyN', { altKey: true, repeat: true }), onTask, [newTask])).toBeNull()
  })

  it('команда с viewTypes действует только на своих видах, без viewTypes — на любом', () => {
    expect(matchHotkey(press('Enter', { ctrlKey: true }), onSummary, [nextStep])).toBeNull()
    expect(matchHotkey(press('KeyN', { altKey: true }), onSummary, [newTask])).toBe(newTask)
  })

  it('в редактируемом поле команда молчит', () => {
    expect(matchHotkey(press('Enter', { ctrlKey: true }), inField, [nextStep])).toBeNull()
    expect(matchHotkey(press('KeyN', { altKey: true }), inField, [newTask])).toBeNull()
  })

  it('первая совпавшая команда одна — двойного срабатывания нет', () => {
    const second = { ...nextStep, id: 'next-step-copy' }
    expect(matchHotkey(press('Enter', { ctrlKey: true }), onTask, [nextStep, second])).toBe(nextStep)
  })

  it('посторонняя клавиша — «ничего»', () => {
    expect(matchHotkey(press('KeyP', { ctrlKey: true }), onTask, [nextStep, newTask])).toBeNull()
  })
})
