import { describe, expect, it, mock } from 'bun:test'

// Таблица команд живёт в navigation/commands.ts, который типами пользуется
// obsidian: в bun у пакета только типы — модуль подменяется до первой
// загрузки, тестируемые модули импортируются динамически (AGENTS.md).
mock.module('obsidian', () => ({
  // Ровно то, что грузится таблицей команд: FileView — commands.ts,
  // TFile — task-file.ts, WorkspaceLeaf — типы листа в navigator.ts.
  FileView: class MockFileView {},
  TFile: class MockTFile {},
  WorkspaceLeaf: class MockWorkspaceLeaf {},
}))

// Динамический импорт обязателен: подмена модуля должна отработать до загрузки.
const { TASK_CONTEXT_COMMANDS } = await import('@/navigation/commands')
const { formatHotkeys, profileHotkeyRows } = await import('./obsidian-hotkeys')

describe('formatHotkeys — метки назначений Obsidian', () => {
  it('на Apple модификаторы символами, буквы заглавными', () => {
    expect(formatHotkeys([{ modifiers: ['Mod'], key: 's' }, { modifiers: ['Alt'], key: 'n' }], true)).toEqual(['⌘ S', '⌥ N'])
  })

  it('на остальных платформах модификаторы словами', () => {
    expect(formatHotkeys([{ modifiers: ['Mod'], key: 's' }, { modifiers: ['Mod', 'Shift'], key: 'p' }], false)).toEqual(['Ctrl S', 'Ctrl Shift P'])
  })

  it('Enter подписывается стрелкой', () => {
    expect(formatHotkeys([{ modifiers: ['Mod'], key: 'Enter' }], false)).toEqual(['Ctrl ↵'])
  })

  it('хоткей без клавиши или с неизвестным модификатором не подписывается', () => {
    expect(formatHotkeys([{ modifiers: ['Mod'], key: null }, { modifiers: ['Hyper'], key: 'k' }], false)).toEqual([])
  })
})

describe('profileHotkeyRows — строки блока «Горячие клавиши»', () => {
  it('команды профиля — таблица команд, без менеджера — «не назначено»', () => {
    const rows = profileHotkeyRows({} as never, false, 'ru')

    // Имена — из таблицы команд: профиль и палитра Obsidian не расходятся.
    expect(rows.map(row => row.name)).toEqual(TASK_CONTEXT_COMMANDS.map(command => command.name.ru))
    expect(rows.every(row => row.keys.length === 0)).toBe(true)
  })

  it('назначения читаются только из customKeys: у команд клавиш по умолчанию нет', () => {
    const app = {
      hotkeysManager: {
        customKeys: {
          'taskcontext:open-summary': [{ modifiers: ['Mod'], key: 's' }],
          // Пользователь сам назначил «Создать задачу» — дефолтов
          // у команд нет (ADR 0008), это его выбор в настройках Obsidian.
          'taskcontext:new-task': [{ modifiers: ['Mod'], key: 'n' }],
        },
      },
    } as never

    const rows = profileHotkeyRows(app, false, 'ru')
    expect(rows[0]!.keys).toEqual(['Ctrl S'])
    expect(rows[1]!.keys).toEqual([])
    expect(rows[3]!.keys).toEqual(['Ctrl N'])
  })
})
