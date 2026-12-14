import type { TaskContextSettings } from './settings'
import { normalizePath, Plugin } from 'obsidian'
import { DEFAULT_SETTINGS, resolveSettings } from './settings'
import { TaskContextSettingTab } from './settings-tab'
import './styles.css'

/**
 * Каркас плагина TaskContext: настройки и вкладка настроек. Модель файла
 * задачи, шлюз над vault, виды и команды приходят срезами 2–3.
 */
export default class TaskContextPlugin extends Plugin {
  /** Настройки: в onload заполняются из data.json поверх умолчаний. */
  settings: TaskContextSettings = { ...DEFAULT_SETTINGS }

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
  }
}
