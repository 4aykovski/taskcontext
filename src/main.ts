import type { TaskNavigator } from './navigation/navigator'
import type { TaskContextSettings } from './settings'
import type { TaskGateway } from '@/shared/data'
import { normalizePath, Plugin } from 'obsidian'
import { formatTimestamp } from '@/file'
import { createTaskGateway } from '@/shared/data'
import { createObsidianTaskStorage } from '@/shared/data/obsidian-storage'
import { createUlidGenerator } from '@/shared/data/ulid'
import { TaskView } from '@/views/task-view'
import { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } from '@/views/view-types'
import { createHotkeyListener } from './hotkeys/listener'
import { registerNavigationCommands } from './navigation/commands'
import { OpenInterceptor } from './navigation/intercept'
import { createNavigator } from './navigation/navigator'
import { activeViewType } from './navigation/workspace'
import { DEFAULT_SETTINGS, resolveSettings } from './settings'
import { TaskContextSettingTab } from './settings-tab'
import './styles.css'

/**
 * Плагин TaskContext: настройки, вкладка настроек, шлюз задач и навигация —
 * перехват открытия, навигатор поверх листов, команды Obsidian и один
 * слушатель хоткеев (ADR 0011). Виды среза 3 берут шлюз из `plugin.gateway`
 * и навигатор из `plugin.navigator`; оба доступны в консоли DevTools как
 * `app.plugins.plugins.taskcontext.gateway` / `.navigator`.
 */
export default class TaskContextPlugin extends Plugin {
  /** Настройки: в onload заполняются из data.json поверх умолчаний. */
  settings: TaskContextSettings = { ...DEFAULT_SETTINGS }

  /** Шлюз задач: строится в onload с хранилищем Obsidian, снимается в onunload. */
  gateway: TaskGateway | null = null

  /** Навигатор поверх листов: единственный интерфейс переходов для видов (C1). */
  navigator: TaskNavigator | null = null

  /** Перехват открытия файлов с маркером; ставится и снимается вместе с плагином. */
  private interceptor: OpenInterceptor | null = null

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

    const gateway = await createTaskGateway({
      storage: createObsidianTaskStorage(this.app, ref => this.registerEvent(ref)),
      now: () => formatTimestamp(new Date()),
      nextId: createUlidGenerator(),
      getTasksFolder: () => this.settings.tasksFolder,
    })
    this.gateway = gateway

    // Перехват открытия (ADR 0011): если цель патча не нашлась, заметки
    // открываются как прежде — предупреждение уже в консоли.
    this.interceptor = new OpenInterceptor(this.app)
    this.interceptor.install()

    this.navigator = createNavigator({
      app: this.app,
      taskPath: id => gateway.taskPath(id),
      interceptor: this.interceptor,
    })

    registerNavigationCommands(this, {
      navigator: this.navigator,
      taskIdForPath: path => gateway.taskIdForPath(path),
      activeElement: () => document.activeElement,
    })

    // Один слушатель хоткеев на плагин (§3.5): контекст — активный вид.
    this.registerDomEvent(window, 'keydown', createHotkeyListener({
      navigator: this.navigator,
      activeViewType: () => activeViewType(this.app),
    }))

    // Вид задачи (ADR 0011): файловый вид, один на файл; состояние вида —
    // путь файла, раскладка Obsidian восстанавливает вкладки перезапуском.
    this.registerView(VIEW_TYPE_TASK, leaf => new TaskView(leaf, this))
  }

  /**
   * Снимает навигацию и шлюз: первым — патч перехвата, затем вкладки вида
   * задачи переводятся в markdown с тем же файлом и остаются открытыми,
   * вкладки сводки закрываются — вида без файла не остаётся (ADR 0011).
   */
  onunload(): void {
    this.interceptor?.uninstall()

    this.app.workspace.iterateAllLeaves((leaf) => {
      const state = leaf.getViewState()
      if (state.type === VIEW_TYPE_SUMMARY) {
        leaf.detach()
        return
      }
      if (state.type !== VIEW_TYPE_TASK)
        return

      const file = state.state?.file
      if (typeof file !== 'string') {
        leaf.detach()
        return
      }

      // Та же вкладка остаётся открытой в редакторе.
      void leaf.setViewState({ type: 'markdown', state: { file }, active: state.active === true })
    })

    this.navigator = null
    this.interceptor = null
    this.gateway?.dispose()
    this.gateway = null
  }
}
