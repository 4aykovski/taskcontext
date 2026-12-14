import type { HotkeyCommand, HotkeyContext, HotkeyEvent } from './registry'

/**
 * Держит ли событие модификатор команды: `primary` — Ctrl или ⌘, `alt` —
 * только Alt. У команды со строгими модификаторами посторонний модификатор
 * отменяет совпадение (дизайн §3.5).
 */
function modifiersHeld(event: HotkeyEvent, command: HotkeyCommand): boolean {
  const required = command.modifiers === 'alt' ? event.altKey : event.ctrlKey || event.metaKey

  if (!required)
    return false

  if (command.strictModifiers === false)
    return true

  return command.modifiers === 'alt'
    ? !event.ctrlKey && !event.metaKey && !event.shiftKey
    : !event.shiftKey && !event.altKey
}

/**
 * Событие → команда или «ничего» (дизайн §3.5). Чистая функция: форма
 * события и снимок контекста вместо DOM, автоповтор не исполняет команд.
 * Первая совпавшая команда одна — двойного срабатывания нет.
 */
export function matchHotkey(event: HotkeyEvent, context: HotkeyContext, commands: readonly HotkeyCommand[]): HotkeyCommand | null {
  if (event.repeat)
    return null

  return commands.find(command => matches(command, event, context)) ?? null
}

/** Совпадает ли нажатие с командой: клавиша с модификатором, вид и правила «когда молчать». */
function matches(command: HotkeyCommand, event: HotkeyEvent, context: HotkeyContext): boolean {
  if (!command.keys.includes(event.code) || !modifiersHeld(event, command))
    return false

  if (command.viewTypes !== undefined && !command.viewTypes.includes(context.viewType))
    return false

  if (context.editableFocus && !command.inEditable)
    return false

  return true
}
