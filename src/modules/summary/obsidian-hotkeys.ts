import type { App } from 'obsidian'

/**
 * Назначенные хоткеи команд Obsidian для блока «Горячие клавиши» профиля
 * (§2.3, тикет #14). У `app.hotkeysManager` нет типов в obsidian.d.ts —
 * чтение кастомных назначений изолировано здесь; отсутствие менеджера
 * или назначения означает «не назначено», а не ошибку страницы.
 */

/** Форма хоткея Obsidian: модификаторы (`Modifier`) и главная клавиша. */
export interface ObsidianHotkey {
  modifiers: readonly string[]
  key: string | null
}

/** Строка блока «Горячие клавиши»: команда и её назначение. */
export interface HotkeyRow {
  /** Подпись команды из палитры Obsidian. */
  name: string
  /** Метки назначенных сочетаний; пусто — «не назначено». */
  keys: string[]
}

/** Команды TaskContext в профиле: id и подписи — как в палитре Obsidian. */
const PROFILE_COMMANDS: ReadonlyArray<{ id: string, name: string }> = [
  { id: 'taskcontext:open-summary', name: 'Открыть сводку' },
  { id: 'taskcontext:open-graph', name: 'Открыть граф связей' },
  { id: 'taskcontext:open-task', name: 'Открыть как задачу' },
  { id: 'taskcontext:new-task', name: 'Создать задачу' },
]

/** Метки модификаторов: на Apple — символы, на остальных — слова. */
function modifierLabel(modifier: string, apple: boolean): string | null {
  switch (modifier) {
    case 'Mod':
      return apple ? '⌘' : 'Ctrl'
    case 'Ctrl':
      return apple ? '⌃' : 'Ctrl'
    case 'Meta':
      return apple ? '⌘' : 'Meta'
    case 'Alt':
      return apple ? '⌥' : 'Alt'
    case 'Shift':
      return apple ? '⇧' : 'Shift'
    default:
      return null
  }
}

/** Главная клавиша меткой: буквы — заглавными, прочее — как записано. */
function keyLabel(key: string): string {
  if (key.length === 1)
    return key.toUpperCase()
  if (key === 'Enter')
    return '↵'
  return key
}

/**
 * Метки сочетаний одного хоткея (§2.3): модификаторы по платформе, клавиша
 * в конце. Неизвестный модификатор или клавиша без клавиши сочетание не
 * подписывают — частичная метка ввела бы в заблуждение.
 */
export function formatHotkeys(hotkeys: readonly ObsidianHotkey[], apple: boolean): string[] {
  const labels: string[] = []

  for (const hotkey of hotkeys) {
    if (hotkey.key === null || hotkey.key === '')
      continue

    const modifiers = hotkey.modifiers
      .map(modifier => modifierLabel(modifier, apple))
      .filter((label): label is string => label !== null)
    if (modifiers.length !== hotkey.modifiers.length)
      continue

    labels.push([...modifiers, keyLabel(hotkey.key)].join(' '))
  }

  return labels
}

/**
 * `App.hotkeysManager` не входит в публичные типы obsidian.d.ts — граница
 * чтения кастомных назначений (по образцу `src/navigation/app-commands.ts`):
 * менеджера нет — назначений нет, не ошибка страницы.
 */
interface HotkeysManagerApi {
  customKeys?: Record<string, ObsidianHotkey[]>
}

/** Кастомные назначения команд Obsidian; менеджера нет — пусто. */
function customHotkeys(app: App, commandId: string): ObsidianHotkey[] {
  const manager = (app as unknown as { hotkeysManager?: HotkeysManagerApi }).hotkeysManager
  return manager?.customKeys?.[commandId] ?? []
}

/**
 * Строки блока «Горячие клавиши» профиля: команды #11 и «Создать задачу»
 * с назначениями пользователя; без назначения — пустой список ключей,
 * подпись «не назначено» рисует компонент.
 */
export function profileHotkeyRows(app: App, apple: boolean): HotkeyRow[] {
  return PROFILE_COMMANDS.map(({ id, name }) => ({
    name,
    keys: formatHotkeys(customHotkeys(app, id), apple),
  }))
}
