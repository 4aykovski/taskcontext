import type { TaskNavigator } from '@/navigation/navigator'

/**
 * Реестр глобальных хоткеев (дизайн §3.5), перенесённый из веб-версии:
 * контекст маршрута стал типом активного вида, исполнение получает
 * навигатор вместо роутера. Команды в реестр добавляют виды (#13, #14);
 * слушатель один — в плагине (`src/hotkeys`).
 */
export interface HotkeyCommand {
  id: string
  /** Коды клавиш (`KeyboardEvent.code`). */
  keys: readonly string[]
  /** Модификатор: `primary` — Ctrl или ⌘, `alt` — Alt (⌥). */
  modifiers: 'primary' | 'alt'
  /** Посторонний модификатор отменяет совпадение (по умолчанию да). */
  strictModifiers?: boolean
  /** Типы видов, где команда действует; без поля — любой вид TaskContext. */
  viewTypes?: readonly string[]
  /** Действует при фокусе в редактируемом поле (по умолчанию нет). */
  inEditable?: boolean
  /** Исполняет команду: навигатор даёт слушатель, событие — форма нажатия. */
  run: (navigator: TaskNavigator, event: HotkeyEvent) => void
}

/** Форма события: снимок `KeyboardEvent` без DOM. */
export interface HotkeyEvent {
  code: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
  repeat: boolean
}

/** Снимок контекста нажатия: его собирает слушатель плагина. */
export interface HotkeyContext {
  /** Фокус в редактируемом поле: там хоткеи молчат, кроме `inEditable` (§3.5). */
  editableFocus: boolean
  /** Тип активного вида TaskContext: он решает, чьи команды слышны. */
  viewType: string
}

/** Зарегистрированные команды: матчер видит то, что зарегистрировано в момент события. */
const commands: HotkeyCommand[] = []

/** Команды реестра на данный момент. */
export function registeredHotkeyCommands(): readonly HotkeyCommand[] {
  return commands
}

/** Добавляет команду в реестр и возвращает снятие регистрации. */
export function registerHotkeyCommand(command: HotkeyCommand): () => void {
  commands.push(command)

  return () => {
    const index = commands.indexOf(command)
    if (index !== -1)
      commands.splice(index, 1)
  }
}
