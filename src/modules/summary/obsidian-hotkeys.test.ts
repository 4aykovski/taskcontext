import { describe, expect, it } from 'bun:test'
import { formatHotkeys, profileHotkeyRows } from './obsidian-hotkeys'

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
  it('четыре команды TaskContext, без менеджера — «не назначено»', () => {
    const rows = profileHotkeyRows({} as never, false)

    expect(rows.map(row => row.name)).toEqual(['Открыть сводку', 'Открыть граф связей', 'Открыть как задачу', 'Создать задачу'])
    expect(rows.every(row => row.keys.length === 0)).toBe(true)
  })

  it('кастомные назначения из hotkeysManager читаются по полному id', () => {
    const app = {
      hotkeysManager: {
        customKeys: {
          'taskcontext:open-summary': [{ modifiers: ['Mod'], key: 's' }],
          'taskcontext:new-task': [{ modifiers: ['Alt'], key: 'N' }],
        },
      },
    } as never

    const rows = profileHotkeyRows(app, false)
    expect(rows[0]!.keys).toEqual(['Ctrl S'])
    expect(rows[1]!.keys).toEqual([])
    expect(rows[3]!.keys).toEqual(['Alt N'])
  })
})
