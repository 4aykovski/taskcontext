import type { TaskContextSettings } from './settings'
import type { TaskGateway } from '@/shared/data'
import { normalizePath, Plugin } from 'obsidian'
import { formatTimestamp } from '@/file'
import { createTaskGateway } from '@/shared/data'
import { createObsidianTaskStorage } from '@/shared/data/obsidian-storage'
import { createUlidGenerator } from '@/shared/data/ulid'
import { DEFAULT_SETTINGS, resolveSettings } from './settings'
import { TaskContextSettingTab } from './settings-tab'
import './styles.css'

/**
 * Плагин TaskContext: настройки, вкладка настроек и шлюз задач — единственная
 * точка доступа видов к файлам задач (ADR 0009). Виды среза 3 берут шлюз из
 * `plugin.gateway`; он же доступен в консоли DevTools как
 * `app.plugins.plugins.taskcontext.gateway`.
 */
export default class TaskContextPlugin extends Plugin {
  /** Настройки: в onload заполняются из data.json поверх умолчаний. */
  settings: TaskContextSettings = { ...DEFAULT_SETTINGS }

  /** Шлюз задач: строится в onload с хранилищем Obsidian, снимается в onunload. */
  gateway: TaskGateway | null = null

  /**
   * Папка, введённая в настройках: нормализуется `normalizePath()` и
   * сохраняется в data.json. Нормализация на сохранении, а не на каждом
   * нажатии: иначе нельзя набрать путь с промежуточным слэшем.
   */
  async setTasksFolder(rawFolder: string): Promise<void> {
    this.settings.tasksFolder = normalizePath(rawFolder)
    await this.saveSettings()
  }

  /** Записывает настройки в data.json. */
  async saveSettings(): Promise<void> {
    await this.saveData(this.settings)
  }

  async onload(): Promise<void> {
    this.settings = resolveSettings(await this.loadData())
    this.addSettingTab(new TaskContextSettingTab(this.app, this))

    this.gateway = await createTaskGateway({
      storage: createObsidianTaskStorage(this.app, ref => this.registerEvent(ref)),
      now: () => formatTimestamp(new Date()),
      nextId: createUlidGenerator(),
      getTasksFolder: () => this.settings.tasksFolder,
    })
  }

  /** Отпускает шлюз: подписка на события vault больше не нужна. */
  onunload(): void {
    this.gateway?.dispose()
    this.gateway = null
  }
}
