import type { App, PluginManifest } from 'obsidian'
import { beforeEach, describe, expect, it, mock } from 'bun:test'

/** Содержимое data.json подменённого Obsidian. */
let dataJson: unknown
/** Вкладки настроек, зарегистрированные плагином. */
const settingTabs: unknown[] = []
/** Ссылки на события, зарегистрированные через registerEvent плагина. */
const eventRefs: unknown[] = []

// Подменённый App: vault и кэш метаданных пусты — в хранилище нет файлов,
// шлюз строится с пустым индексом; поведение живого vault проверяет человек.
const EVENT_REF = { fake: 'event-ref' }
const FAKE_APP = {
  vault: {
    on: () => EVENT_REF,
    getMarkdownFiles: () => [],
    getAbstractFileByPath: () => null,
  },
  metadataCache: {
    on: () => EVENT_REF,
  },
} as unknown as App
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

    registerEvent(ref: unknown): void {
      eventRefs.push(ref)
    }
  },
  PluginSettingTab: class {},
  Setting: class {},
  TFile: class {},
  normalizePath: fakeNormalizePath,
}))

// Динамический импорт здесь обязателен: `mock.module` обязан отработать до
// первой загрузки ./main, который статически импортирует obsidian.
const { default: TaskContextPlugin } = await import('./main')

/** Создаёт экземпляр плагина и загружает его — начало каждого теста. */
async function loadPlugin(): Promise<InstanceType<typeof TaskContextPlugin>> {
  const plugin = new TaskContextPlugin(FAKE_APP, FAKE_MANIFEST)
  await plugin.onload()
  return plugin
}

beforeEach(() => {
  dataJson = null
  settingTabs.length = 0
  eventRefs.length = 0
})

describe('TaskContextPlugin', () => {
  it('без data.json папка для новых задач — TaskContext/', async () => {
    const plugin = await loadPlugin()

    expect(plugin.settings.tasksFolder).toBe('TaskContext/')
  })

  it('папка из data.json восстанавливается при загрузке', async () => {
    dataJson = { tasksFolder: 'Работа/Задачи' }

    const plugin = await loadPlugin()

    expect(plugin.settings.tasksFolder).toBe('Работа/Задачи')
  })

  it('onload регистрирует вкладку настроек', async () => {
    await loadPlugin()

    expect(settingTabs).toHaveLength(1)
  })

  it('onload строит шлюз задач на хранилище Obsidian', async () => {
    const plugin = await loadPlugin()

    expect(plugin.gateway).not.toBeNull()
    // Пустой vault — пустой ответ шлюза: провода дотянуты до хранилища.
    expect(await plugin.gateway!.getTaskCounts()).toEqual({ active: 0, completed: 0, archived: 0 })
  })

  it('onload подписывает хранилище на события через registerEvent плагина', async () => {
    await loadPlugin()

    // Четыре события vault (create/modify/delete/rename) плюс changed и resolved кэша метаданных.
    expect(eventRefs).toHaveLength(6)
  })

  it('onunload снимает шлюз и обнуляет доступ к нему', async () => {
    const plugin = await loadPlugin()

    plugin.onunload()

    expect(plugin.gateway).toBeNull()
  })

  it('введённая папка нормализуется и сохраняется в data.json', async () => {
    const plugin = await loadPlugin()

    await plugin.setTasksFolder('  Работа\\Задачи/ ')

    expect(plugin.settings.tasksFolder).toBe('Работа/Задачи')
    expect(dataJson).toEqual({ tasksFolder: 'Работа/Задачи' })
  })

  it('пустая папка — корень vault', async () => {
    const plugin = await loadPlugin()

    await plugin.setTasksFolder('   ')

    expect(plugin.settings.tasksFolder).toBe('/')
    expect(dataJson).toEqual({ tasksFolder: '/' })
  })

  it('сохранённая папка читается обратно при перезагрузке плагина', async () => {
    const plugin = await loadPlugin()
    await plugin.setTasksFolder('Inbox/')

    const reloaded = await loadPlugin()

    expect(reloaded.settings.tasksFolder).toBe('Inbox')
  })
})
