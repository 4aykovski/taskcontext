import type { TaskNavigator } from './navigation/navigator'
import type { TaskContextSettings } from './settings'
import type { TaskGateway } from '@/shared/data'
import { normalizePath, Plugin, TFile } from 'obsidian'
import { formatTimestamp } from '@/file'
import { resolveText } from '@/model'
import { createTaskGateway } from '@/shared/data'
import { createObsidianTaskStorage } from '@/shared/data/obsidian-storage'
import { createUlidGenerator } from '@/shared/data/ulid'
import { SummaryView } from '@/views/summary-view'
import { TaskView } from '@/views/task-view'
import { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } from '@/views/view-types'
import { createHotkeyListener } from './hotkeys/listener'
import { interfaceLocale } from './modules/tasks/composables/locale'
import { leafOfTaskFile, leafOfTaskViewFile, registerNavigationCommands } from './navigation/commands'
import { ENTRY_POINT_TEXTS } from './navigation/entry-point.texts'
import { OpenInterceptor } from './navigation/intercept'
import { createNavigator } from './navigation/navigator'
import { isTaskPath } from './navigation/task-file'
import { activeViewType } from './navigation/workspace'
import { DEFAULT_SETTINGS, resolveSettings } from './settings'
import { TaskContextSettingTab } from './settings-tab'
import './styles.css'

/**
 * Плагин TaskContext: настройки, вкладка настроек, шлюз задач и навигация —
 * перехват открытия, навигатор поверх листов, команды Obsidian, один
 * слушатель хоткеев и точки входа — лента и контекстное меню файла (ADR
 * 0011). Виды среза 3 берут шлюз из `plugin.gateway` и навигатор из
 * `plugin.navigator`; оба доступны в консоли DevTools как
 * `app.plugins.plugins.taskcontext.gateway` / `.navigator`.
 */
export default class TaskContextPlugin extends Plugin {
  /** Настройки: в onload заполняются из data.json поверх умолчаний. */
  settings: TaskContextSettings = { ...DEFAULT_SETTINGS }

  /** Шлюз задач: строится в onload с хранилищем Obsidian, снимается в onunload. */
  gateway: TaskGateway | null = null

  /** Навигатор поверх листов: единственный интерфейс переходов для видов — листы виды не выбирают сами (ADR 0011). */
  navigator: TaskNavigator | null = null

  /** Перехват открытия файлов с маркером; ставится и снимается вместе с плагином. */
  private interceptor: OpenInterceptor | null = null

  /** Открытые виды сводки: окно новой задачи открывает один из них. */
  private summaryViews = new Set<SummaryView>()

  /** Запрос окна новой задачи пришёл до создания вкладки сводки — исполнится в её `onOpen`. */
  private pendingNewTask = false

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
      onNewTask: () => this.openNewTask(),
    })

    // Команды Obsidian (ADR 0008) — одна таблица в `commands.ts`: id и
    // подписи у команд, профиля и тестов общие; клавиш по умолчанию нет.
    registerNavigationCommands(this, {
      navigator: this.navigator,
      activeElement: () => document.activeElement,
      openNewTask: () => this.openNewTask(),
      taskIdForPath: path => gateway.taskIdForPath(path),
    })

    // Точки входа ADR 0011: иконка в ленте открывает сводку, контекстное
    // меню файла с маркером предлагает те же пункты, что заголовок вида
    // задачи, — «Как задача» и «Как markdown». Подписи ставятся один раз
    // при загрузке: смена языка Obsidian применяется перезапуском (ADR 0008).
    const locale = interfaceLocale()
    const texts = ENTRY_POINT_TEXTS
    this.addRibbonIcon('layout-list', resolveText(texts.ribbon, locale), () => {
      this.navigator?.openSummary()
    })

    this.registerEvent(
      this.app.workspace.on('file-menu', (menu, file) => {
        if (!(file instanceof TFile) || !isTaskPath(this.app, file.path))
          return

        menu.addItem((item) => {
          item
            .setTitle(resolveText(texts.openAsTask, locale))
            .setIcon('square-kanban')
            .onClick(() => {
              // Активный markdown с этим файлом подменяется в той же вкладке.
              const leaf = leafOfTaskFile(this.app, file)
              this.navigator?.openTaskFile(file.path, leaf === undefined ? undefined : { leaf })
            })
        })

        menu.addItem((item) => {
          item
            .setTitle(resolveText(texts.openAsMarkdown, locale))
            .setIcon('file-text')
            .onClick(() => {
              // Вкладка вида задачи переводится своя; не открыт — новая вкладка.
              const leaf = leafOfTaskViewFile(this.app, file.path) ?? this.app.workspace.getLeaf('tab')
              this.navigator?.openMarkdown(leaf, file.path)
            })
        })
      }),
    )

    // Один слушатель хоткеев на плагин (§3.5): контекст — активный вид.
    this.registerDomEvent(window, 'keydown', createHotkeyListener({
      navigator: this.navigator,
      activeViewType: () => activeViewType(this.app),
    }))

    // Виды (ADR 0011): задача — файловый вид, один на файл; сводка — один
    // на окно, состояние первого открытия несёт вкладка статуса.
    this.registerView(VIEW_TYPE_TASK, leaf => new TaskView(leaf, this))
    this.registerView(VIEW_TYPE_SUMMARY, leaf => new SummaryView(leaf, this))
  }

  /** Вид сводки создан: он кандидат на окно новой задачи (команда и хоткей). */
  registerSummaryView(view: SummaryView): void {
    this.summaryViews.add(view)
  }

  /** Вид сводки закрыт: из кандидатов он выходит. */
  unregisterSummaryView(view: SummaryView): void {
    this.summaryViews.delete(view)
  }

  /**
   * Окно новой задачи (§2.5): в активной сводке — сразу в ней; сводка,
   * открытая в другой вкладке, активируется и окно открывается в ней —
   * повторного `onOpen` у такой вкладки не будет. Вкладки сводки нет —
   * она создаётся, и запрос переживает асинхронное создание: окно
   * откроется в `onOpen` сводки.
   */
  openNewTask(): void {
    const active = this.app.workspace.activeLeaf
    for (const view of this.summaryViews) {
      if (view.leaf === active) {
        view.requestNewTask()
        return
      }
    }

    const revealed = this.summaryViews.values().next()
    if (revealed.done !== true) {
      this.app.workspace.setActiveLeaf(revealed.value.leaf)
      revealed.value.requestNewTask()
      return
    }

    this.pendingNewTask = true
    this.navigator?.openSummary()
  }

  /** Снимает запрос окна новой задачи; true — запрос был и исполнен сейчас. */
  consumePendingNewTask(): boolean {
    const pending = this.pendingNewTask
    this.pendingNewTask = false
    return pending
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
    this.summaryViews.clear()
    this.pendingNewTask = false
  }
}
