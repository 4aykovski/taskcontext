import type { App } from 'obsidian'
import type TaskContextPlugin from './main'
import { PluginSettingTab, Setting } from 'obsidian'

/**
 * Тексты вкладки — в одном месте рядом с вкладкой; слой переводов
 * (тикет 5.2) заменит их на ru/en по языку Obsidian.
 */
const TEXTS = {
  /** Название поля. */
  name: 'Папка для новых задач',
  /** Пояснение поля. */
  description: 'Заметки новых задач создаются в этой папке vault.',
} as const

/**
 * Вкладка настроек «TaskContext»: пока одно поле — папка новых задач.
 * Нативный DOM Obsidian (без Vue и классов Tailwind): вкладка выглядит
 * как остальной Obsidian и ничего не доказывает про стили плагина.
 */
export class TaskContextSettingTab extends PluginSettingTab {
  private readonly plugin: TaskContextPlugin

  constructor(app: App, plugin: TaskContextPlugin) {
    super(app, plugin)
    this.plugin = plugin
  }

  /** Obsidian вызывает display() при каждом открытии вкладки. */
  display(): void {
    const { containerEl } = this
    containerEl.empty()

    new Setting(containerEl)
      .setName(TEXTS.name)
      .setDesc(TEXTS.description)
      .addText((text) => {
        text
          .setValue(this.plugin.settings.tasksFolder)
          .onChange(async (value) => {
            await this.plugin.setTasksFolder(value)
          })
      })
  }
}
