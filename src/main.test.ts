import type { App, PluginManifest } from 'obsidian'
import { beforeEach, describe, expect, it, mock } from 'bun:test'

/** Содержимое data.json подменённого Obsidian. */
let dataJson: unknown
/** Вкладки настроек, зарегистрированные плагином. */
const settingTabs: unknown[] = []

// Подменённый App: подсистемы Obsidian тесту не нужны — настоящий
// плагин передаёт его только дальше, во вкладку настроек.
const FAKE_APP = { vault: {} } as unknown as App
const FAKE_MANIFEST: PluginManifest = {
  id: 'taskcontext',
  name: 'TaskContext',
  version: '0.0.0',
  minAppVersion: '1.15.1',
  description: '',
  author: 'test',
}

/**
 * `normalizePath` из obsidian.d.ts: прямые слэши без дублей и крайних,
 * обычные пробелы вместо неразрывных, NFC-нормализация; путь из одних
 * слэшей — корень vault «/». Фейк повторяет документированное поведение:
 * настоящий проверяет человек в живом Obsidian.
 */
function fakeNormalizePath(path: string): string {
  const normalized = path
    .normalize('NFC')
    .replace(/[\\/]+/g, '/')
    .replace(/\u00A0|\u202F/g, ' ')
    .trim()
  const trimmed = normalized.replace(/^\/+/, '').replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

/** В bun у пакета obsidian только типы: модуль подменяется целиком. */
mock.module('obsidian', () => ({
  Plugin: class {
    app = FAKE_APP
    manifest = FAKE_MANIFEST

    async loadData(): Promise<unknown> {
      return dataJson
    }

    async saveData(data: unknown): Promise<void> {
      dataJson = data
    }

    addSettingTab(tab: unknown): void {
      settingTabs.push(tab)
    }
  },
  PluginSettingTab: class {},
  Setting: class {},
  normalizePath: fakeNormalizePath,
}))

// Динамический импорт здесь обязателен: `mock.module` обязан отработать до
// первой загрузки ./main, который статически импортирует obsidian.
const { default: TaskContextPlugin } = await import('./main')

beforeEach(() => {
  dataJson = null
  settingTabs.length = 0
})

describe('TaskContextPlugin', () => {
  it('без data.json папка для новых задач — TaskContext/', async () => {
    const plugin = new TaskContextPlugin(FAKE_APP, FAKE_MANIFEST)
    await plugin.onload()

    expect(plugin.settings.tasksFolder).toBe('TaskContext/')
  })

  it('папка из data.json восстанавливается при загрузке', async () => {
    dataJson = { tasksFolder: 'Работа/Задачи' }

    const plugin = new TaskContextPlugin(FAKE_APP, FAKE_MANIFEST)
    await plugin.onload()

    expect(plugin.settings.tasksFolder).toBe('Работа/Задачи')
  })

  it('onload регистрирует вкладку настроек', async () => {
    const plugin = new TaskContextPlugin(FAKE_APP, FAKE_MANIFEST)
    await plugin.onload()

    expect(settingTabs).toHaveLength(1)
  })

  it('введённая папка нормализуется и сохраняется в data.json', async () => {
    const plugin = new TaskContextPlugin(FAKE_APP, FAKE_MANIFEST)
    await plugin.onload()

    await plugin.setTasksFolder('  Работа\\Задачи/ ')

    expect(plugin.settings.tasksFolder).toBe('Работа/Задачи')
    expect(dataJson).toEqual({ tasksFolder: 'Работа/Задачи' })
  })

  it('пустая папка — корень vault', async () => {
    const plugin = new TaskContextPlugin(FAKE_APP, FAKE_MANIFEST)
    await plugin.onload()

    await plugin.setTasksFolder('   ')

    expect(plugin.settings.tasksFolder).toBe('/')
    expect(dataJson).toEqual({ tasksFolder: '/' })
  })

  it('сохранённая папка читается обратно при перезагрузке плагина', async () => {
    const plugin = new TaskContextPlugin(FAKE_APP, FAKE_MANIFEST)
    await plugin.onload()
    await plugin.setTasksFolder('Inbox/')

    const reloaded = new TaskContextPlugin(FAKE_APP, FAKE_MANIFEST)
    await reloaded.onload()

    expect(reloaded.settings.tasksFolder).toBe('Inbox')
  })
})
