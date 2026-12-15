import type { App } from 'obsidian'
import type TaskContextPlugin from './main'
import { PluginSettingTab, Setting } from 'obsidian'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { TEXTS } from './settings-tab.texts'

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

    const locale = interfaceLocale()

    new Setting(containerEl)
      .setName(resolveText(TEXTS.name, locale))
      .setDesc(resolveText(TEXTS.description, locale))
      .addText((text) => {
        text
          .setValue(this.plugin.settings.tasksFolder)
          .onChange(async (value) => {
            await this.plugin.setTasksFolder(value)
          })
      })
  }
}
