import type { HotkeyEvent } from '@/modules/hotkeys/registry'
import type { TaskNavigator } from '@/navigation/navigator'
import { isEditableTarget } from '@/modules/hotkeys/editable-target'
import { matchHotkey } from '@/modules/hotkeys/hotkey-matcher'
import { registeredHotkeyCommands } from '@/modules/hotkeys/registry'
import { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } from '@/views/view-types'

/**
 * Единственный слушатель хоткеев плагина (дизайн §3.5, решение 4): keydown
 * на window отвечает, только когда активный лист — вид задачи или сводки,
 * в редактируемых полях молчит, на совпадении гасит событие и исполняет
 * ровно одну команду. Зарегистрированные команды слушают через реестр
 * `src/modules/hotkeys`; наборы клавиш команд Obsidian с ними не
 * пересекаются — двойного срабатывания нет.
 */
export interface HotkeyListenerDeps {
  /** Навигатор — исполнение команд реестра. */
  navigator: TaskNavigator
  /** Тип активного вида; null — вид TaskContext не активен. */
  activeViewType: () => string | null
}

/** Снимок нажатия: форма события реестра вместо DOM-объекта. */
function hotkeyEventOf(event: KeyboardEvent): HotkeyEvent {
  return {
    code: event.code,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    repeat: event.repeat,
  }
}

/** Создаёт обработчик keydown: его плагин вешает на window через registerDomEvent. */
export function createHotkeyListener(deps: HotkeyListenerDeps): (event: KeyboardEvent) => void {
  return (event) => {
    const viewType = deps.activeViewType()
    if (viewType !== VIEW_TYPE_TASK && viewType !== VIEW_TYPE_SUMMARY)
      return

    const hotkeyEvent = hotkeyEventOf(event)
    const command = matchHotkey(hotkeyEvent, { editableFocus: isEditableTarget(event.target), viewType }, registeredHotkeyCommands())
    if (command === null)
      return

    // Гасится только совпавшее сочетание: остальное — не наше.
    event.preventDefault()
    command.run(deps.navigator, hotkeyEvent)
  }
}
