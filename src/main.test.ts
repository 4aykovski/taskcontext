import type { App, PluginManifest, ViewState, WorkspaceLeaf } from 'obsidian'
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'

/** Содержимое data.json подменённого Obsidian. */
let dataJson: unknown
/** Вкладки настроек, зарегистрированные плагином. */
const settingTabs: unknown[] = []
/** Ссылки на события, зарегистрированные через registerEvent плагина. */
const eventRefs: unknown[] = []
/** Команды, зарегистрированные через addCommand плагина. */
const addedCommands: Array<{ id: string, name: string, checkCallback?: (checking: boolean) => boolean }> = []
/** DOM-события, зарегистрированные через registerDomEvent плагина. */
const domEvents: Array<{ el: unknown, type: string, handler: (event: unknown) => void }> = []
/** Фабрики видов, зарегистрированные через registerView плагина. */
const registeredViews = new Map<string, (leaf: never) => unknown>()
/** Иконки в ленте, зарегистрированные плагином. */
const ribbonIcons: Array<{ icon: string, title: string, callback: () => void }> = []
/** События рабочего пространства, зарегистрированные через `workspace.on`. */
const workspaceHandlers: Array<{ name: string, callback: unknown }> = []
/** Листы, активированные через `workspace.setActiveLeaf`. */
const activatedLeaves: unknown[] = []

/** Заметки vault: путь → файл; кэш метаданных: путь → свойства. */
const vaultFiles = new Map<string, unknown>()
const fileCaches = new Map<string, { frontmatter?: Record<string, unknown> }>()

/** Класс файла из подменённого модуля — instanceof в task-file сверяет с ним. */
class MockTFile {
  path: string
  extension = 'md'
  constructor(path: string) {
    this.path = path
  }
}

/** Лист подменённого WorkspaceLeaf: записывает состояния и закрытие. */
class FakeLeaf {
  view: { getType: () => string, getViewType: () => string, file: unknown }
  readonly viewStates: ViewState[] = []
  detached = false
  private currentType: string
  private readonly filePath: string | null

  constructor(type: string, file: string | null = null) {
    this.currentType = type
    this.filePath = file
    this.view = { getType: () => this.currentType, getViewType: () => this.currentType, file: null }
  }

  getViewState(): ViewState {
    return { type: this.currentType, state: this.filePath === null ? {} : { file: this.filePath } }
  }

  async setViewState(state: ViewState): Promise<void> {
    this.viewStates.push(state)
    this.currentType = state.type
  }

  detach(): void {
    this.detached = true
  }
}

/** Листы рабочего пространства подменённого Obsidian. */
const workspaceLeaves: FakeLeaf[] = []

const EVENT_REF = { fake: 'event-ref' }
const FAKE_APP = {
  workspace: {
    iterateAllLeaves: (callback: (leaf: never) => unknown) => {
      for (const leaf of workspaceLeaves)
        callback(leaf as never)
    },
    getLeaf: () => {
      const leaf = new FakeLeaf('empty')
      workspaceLeaves.push(leaf)
      return leaf
    },
    setActiveLeaf: (leaf: unknown) => {
      activatedLeaves.push(leaf)
    },
    on: (name: string, callback: unknown) => {
      workspaceHandlers.push({ name, callback })
      return EVENT_REF
    },
    activeLeaf: null,
    getActiveFile: () => null,
  },
  vault: {
    on: () => EVENT_REF,
    getMarkdownFiles: () => [],
    getAbstractFileByPath: (path: string) => vaultFiles.get(path) ?? null,
  },
  metadataCache: {
    on: () => EVENT_REF,
    getFileCache: (file: { path: string }) => fileCaches.get(file.path) ?? null,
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

    addCommand(command: { id: string, name: string, checkCallback?: (checking: boolean) => boolean }): unknown {
      addedCommands.push(command)
      return command
    }

    registerDomEvent(el: unknown, type: string, handler: (event: unknown) => void): void {
      domEvents.push({ el, type, handler })
    }

    addRibbonIcon(icon: string, title: string, callback: () => void): unknown {
      ribbonIcons.push({ icon, title, callback })
      return null
    }

    registerView(type: string, viewCreator: (leaf: never) => unknown): void {
      registeredViews.set(type, viewCreator)
    }
  },
  PluginSettingTab: class {},
  Setting: class {},
  TFile: MockTFile,
  // Вид задачи — наследник TextFileView: каркас базового класса — только
  // лист и сырой текст, настоящую обвязку Obsidian проверяет человек.
  TextFileView: class MockTextFileView {
    leaf: unknown
    data = ''

    constructor(leaf: unknown) {
      this.leaf = leaf
    }

    addAction(): unknown {
      return null
    }

    getState(): Record<string, unknown> {
      return {}
    }

    async setState(): Promise<void> {}
  },
  // Команды навигации проверяют файловый вид через instanceof FileView.
  FileView: class MockFileView {
    file: unknown = null
  },
  // Вид сводки — наследник ItemView: каркас — лист, приложение и
  // сериализация состояния; монтирование интерфейса проверяет человек.
  ItemView: class MockItemView {
    leaf: unknown
    app = FAKE_APP

    constructor(leaf: unknown) {
      this.leaf = leaf
    }

    async setState(): Promise<void> {}

    getState(): Record<string, unknown> {
      return {}
    }
  },
  WorkspaceLeaf: FakeLeaf,
  normalizePath: fakeNormalizePath,
  // Язык интерфейса ошибок: язык Obsidian в тестах — русский.
  moment: Object.assign(() => 'ru', { locale: () => 'ru' }),
}))

// main.ts вешает слушатель хоткеев на window: в bun DOM нет — каркасом служит сам globalThis.
// Правило «когда молчать» читает document.activeElement: без DOM фокуса нет.
const windowHost = globalThis as unknown as { window: unknown, document: { activeElement: EventTarget | null, createElement: () => Record<string, never> } }
windowHost.window = globalThis
windowHost.document = { activeElement: null, createElement: () => ({}) }

// Динамический импорт здесь обязателен: `mock.module` обязан отработать до
// первой загрузки ./main, который статически импортирует obsidian.
const { default: TaskContextPlugin } = await import('./main')
const { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } = await import('@/views/view-types')
const { SummaryView } = await import('@/views/summary-view')

/** Меню контекстного меню файла: пункты с заголовками и действиями. */
class FakeMenuItem {
  title = ''
  icon = ''
  clicks: Array<() => void> = []

  setTitle(title: string): this {
    this.title = title
    return this
  }

  setIcon(icon: string): this {
    this.icon = icon
    return this
  }

  onClick(callback: () => void): this {
    this.clicks.push(callback)
    return this
  }
}

class FakeMenu {
  readonly items: FakeMenuItem[] = []

  addItem(callback: (item: FakeMenuItem) => unknown): this {
    const item = new FakeMenuItem()
    this.items.push(item)
    callback(item)
    return this
  }

  get titles(): string[] {
    return this.items.map(item => item.title)
  }
}

/** Обработчик `file-menu`, зарегистрированный плагином. */
function fileMenuHandler(): (menu: FakeMenu, file: unknown) => void {
  const handler = workspaceHandlers.find(event => event.name === 'file-menu')
  expect(handler).toBeDefined()
  return handler!.callback as (menu: FakeMenu, file: unknown) => void
}

/** Экземпляр класса из динамического импорта: тип — через typeof класса. */
type SummaryViewInstance = InstanceType<typeof SummaryView>

/**
 * Подменяет `requestNewTask` вида сводки записью вызовов: тест читает,
 * кого из видов попросили открыть окно. Возвращает снятие подмены.
 */
function spyRequestNewTask(): { requested: SummaryViewInstance[], restore: () => void } {
  const requested: SummaryViewInstance[] = []
  const original = SummaryView.prototype.requestNewTask
  SummaryView.prototype.requestNewTask = function (this: SummaryViewInstance) {
    requested.push(this)
  }
  return {
    requested,
    restore: () => {
      SummaryView.prototype.requestNewTask = original
    },
  }
}

/**
 * Загруженные плагины текущего теста: тест перезагрузки грузит второй —
 * afterEach выгружает все, снимая каждый поставленный патч перехвата.
 */
const loadedPlugins: Array<InstanceType<typeof TaskContextPlugin>> = []

/** Создаёт экземпляр плагина и загружает его — начало каждого теста. */
async function loadPlugin(): Promise<InstanceType<typeof TaskContextPlugin>> {
  const loaded = new TaskContextPlugin(FAKE_APP, FAKE_MANIFEST)
  loadedPlugins.push(loaded)
  await loaded.onload()
  return loaded
}

beforeEach(() => {
  dataJson = null
  settingTabs.length = 0
  eventRefs.length = 0
  addedCommands.length = 0
  domEvents.length = 0
  registeredViews.clear()
  vaultFiles.clear()
  fileCaches.clear()
  workspaceLeaves.length = 0
  ribbonIcons.length = 0
  workspaceHandlers.length = 0
  activatedLeaves.length = 0
  // Листы удалены — активный лист тоже: устаревшая ссылка привела бы
  // правила вкладок (leafOfTaskFile, taskLeaf) мимо пустого пространства.
  FAKE_APP.workspace.activeLeaf = null
})

afterEach(() => {
  // Патчи снимаются в обратном порядке: каждый возвращает прототип
  // к тому, что было при его установке.
  for (const loaded of [...loadedPlugins].reverse())
    loaded.onunload()
  loadedPlugins.length = 0
})

/** Регистрирует заметку с маркером `taskcontext: task` или без. */
function noteFile(path: string, marked: boolean): void {
  vaultFiles.set(path, new MockTFile(path))
  if (marked)
    fileCaches.set(path, { frontmatter: { taskcontext: 'task' } })
}

describe('TaskContextPlugin', () => {
  it('без data.json папка для новых задач — TaskContext/', async () => {
    const loaded = await loadPlugin()

    expect(loaded.settings.tasksFolder).toBe('TaskContext/')
  })

  it('папка из data.json восстанавливается при загрузке', async () => {
    dataJson = { tasksFolder: 'Работа/Задачи' }

    const loaded = await loadPlugin()

    expect(loaded.settings.tasksFolder).toBe('Работа/Задачи')
  })

  it('onload регистрирует вкладку настроек', async () => {
    await loadPlugin()

    expect(settingTabs).toHaveLength(1)
  })

  it('onload строит шлюз задач на хранилище Obsidian', async () => {
    const loaded = await loadPlugin()

    expect(loaded.gateway).not.toBeNull()
    // Пустой vault — пустой ответ шлюза: провода дотянуты до хранилища.
    expect(await loaded.gateway!.getTaskCounts()).toEqual({ active: 0, completed: 0, archived: 0 })
  })

  it('onload подписывает хранилище и рабочее пространство через registerEvent плагина', async () => {
    await loadPlugin()

    // Четыре события vault (create/modify/delete/rename), changed и resolved
    // кэша метаданных плюс контекстное меню файла.
    expect(eventRefs).toHaveLength(7)
  })

  it('введённая папка нормализуется и сохраняется в data.json', async () => {
    const loaded = await loadPlugin()

    await loaded.setTasksFolder('  Работа\\Задачи/ ')

    expect(loaded.settings.tasksFolder).toBe('Работа/Задачи')
    expect(dataJson).toEqual({ tasksFolder: 'Работа/Задачи' })
  })

  it('пустая папка — корень vault', async () => {
    const loaded = await loadPlugin()

    await loaded.setTasksFolder('   ')

    expect(loaded.settings.tasksFolder).toBe('/')
    expect(dataJson).toEqual({ tasksFolder: '/' })
  })

  it('сохранённая папка читается обратно при перезагрузке плагина', async () => {
    const loaded = await loadPlugin()
    await loaded.setTasksFolder('Inbox/')

    // Перезагрузка: первый экземпляр выгружается до загрузки второго.
    loaded.onunload()
    const reloaded = await loadPlugin()

    expect(reloaded.settings.tasksFolder).toBe('Inbox')
  })
})

describe('Проводка навигации (ADR 0011)', () => {
  it('onload ставит патч перехвата: файл с маркером открывается видом задачи', async () => {
    const before = FakeLeaf.prototype.setViewState
    noteFile('Задачи/Дизайн.md', true)
    await loadPlugin()
    expect(FakeLeaf.prototype.setViewState).not.toBe(before)

    const leaf = new FakeLeaf('empty')
    await leaf.setViewState({ type: 'markdown', state: { file: 'Задачи/Дизайн.md' } })

    expect(leaf.viewStates[0]).toEqual({ type: VIEW_TYPE_TASK, state: { file: 'Задачи/Дизайн.md' } })
  })

  it('onload строит навигатор поверх листов и шлюза', async () => {
    const loaded = await loadPlugin()

    // Неизвестный id через настоящий taskPath шлюза — переход без действий.
    expect(loaded.navigator).not.toBeNull()
    expect(() => loaded.navigator!.openTask('01JUNKNOWN000000000000000009')).not.toThrow()
    expect(workspaceLeaves).toHaveLength(0)
  })

  it('onload регистрирует четыре команды с русскими подписями и checkCallback', async () => {
    await loadPlugin()

    expect(addedCommands.map(command => command.id)).toEqual(['open-summary', 'open-graph', 'open-task', 'new-task'])
    expect(addedCommands.map(command => command.name)).toEqual(['Открыть сводку', 'Открыть граф связей', 'Открыть как задачу', 'Создать задачу'])
    expect(addedCommands.every(command => typeof command.checkCallback === 'function')).toBe(true)
  })

  it('onload ставит один keydown-слушатель на window', async () => {
    await loadPlugin()

    expect(domEvents).toHaveLength(1)
    expect(domEvents[0]!.type).toBe('keydown')
    expect(domEvents[0]!.el).toBe(window)
  })

  it('onunload первым снимает патч: конвертация вкладки не перехватывается снова', async () => {
    const before = FakeLeaf.prototype.setViewState
    noteFile('Задачи/Дизайн.md', true)
    const loaded = await loadPlugin()
    const taskLeaf = new FakeLeaf(VIEW_TYPE_TASK, 'Задачи/Дизайн.md')
    workspaceLeaves.push(taskLeaf)

    loaded.onunload()

    // Если бы патч стоял во время конвертации, markdown снова стал бы видом задачи.
    expect(taskLeaf.viewStates[0]).toEqual({
      type: 'markdown',
      state: { file: 'Задачи/Дизайн.md' },
      active: false,
    })
    expect(taskLeaf.detached).toBe(false)
    expect(FakeLeaf.prototype.setViewState).toBe(before)
  })

  it('onunload закрывает вкладки сводки и обнуляет навигацию', async () => {
    const loaded = await loadPlugin()
    const summaryLeaf = new FakeLeaf(VIEW_TYPE_SUMMARY)
    workspaceLeaves.push(summaryLeaf)

    loaded.onunload()

    expect(summaryLeaf.detached).toBe(true)
    expect(summaryLeaf.viewStates).toHaveLength(0)
    expect(loaded.navigator).toBeNull()
    expect(loaded.gateway).toBeNull()
  })

  it('после onunload открытие заметок работает как прежде', async () => {
    noteFile('Задачи/Дизайн.md', true)
    const loaded = await loadPlugin()
    loaded.onunload()

    const leaf = new FakeLeaf('empty')
    await leaf.setViewState({ type: 'markdown', state: { file: 'Задачи/Дизайн.md' } })

    expect(leaf.viewStates[0]).toEqual({ type: 'markdown', state: { file: 'Задачи/Дизайн.md' } })
  })
})

describe('Проводка вида сводки и окна новой задачи (тикеты 3.2–3.3)', () => {
  it('onload регистрирует виды задачи и сводки', async () => {
    await loadPlugin()

    expect([...registeredViews.keys()].sort()).toEqual([VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK])
  })

  it('фабрика вида строит сводку своего типа и принимает статус первого открытия', async () => {
    await loadPlugin()
    const leaf = new FakeLeaf('empty')
    const view = registeredViews.get(VIEW_TYPE_SUMMARY)!(leaf as never) as {
      getViewType: () => string
      getDisplayText: () => string
      getIcon: () => string
      setState: (state: unknown, result: unknown) => Promise<void>
      model: { initialStatus: { value: unknown } }
    }

    expect(view.getViewType()).toBe(VIEW_TYPE_SUMMARY)
    expect(view.getDisplayText()).toBe('TaskContext: сводка')
    expect(view.getIcon()).toBe('layout-list')

    await view.setState({ status: 'archived' }, {})
    expect(view.model.initialStatus.value).toBe('archived')
  })

  it('команда «Создать задачу» зарегистрирована без клавиш по умолчанию', async () => {
    await loadPlugin()

    const command = addedCommands.find(entry => entry.id === 'new-task')
    expect(command).toBeDefined()
    expect(command?.name).toBe('Создать задачу')
    // Подставка плагина записывает только id, имя и checkCallback — остальная
    // форма команды проверяется приведением к ней.
    const recorded = command as { hotkeys?: unknown[] }
    // Назначение живёт в настройках Obsidian (ADR 0008): у команды даже
    // исключения нет — Alt+N остаётся за пользователем.
    expect(recorded.hotkeys).toBeUndefined()
    expect(typeof command?.checkCallback).toBe('function')
  })

  it('команда «Создать задачу» с активной сводкой открывает окно в ней и не оставляет запрос', async () => {
    const loaded = await loadPlugin()
    const command = addedCommands.find(entry => entry.id === 'new-task')

    // Активный лист — не TaskContext: команда недоступна.
    expect(command?.checkCallback!(true)).toBe(false)

    const summaryLeaf = new FakeLeaf(VIEW_TYPE_SUMMARY)
    workspaceLeaves.push(summaryLeaf)
    const view = registeredViews.get(VIEW_TYPE_SUMMARY)!(summaryLeaf as never) as SummaryViewInstance
    // Активный лист типизирован WorkspaceLeaf: подставка структурно беднее.
    FAKE_APP.workspace.activeLeaf = summaryLeaf as unknown as WorkspaceLeaf
    expect(command?.checkCallback!(true)).toBe(true)

    // Исполнение: вкладка сводки уже открыта — окно открывается в ней,
    // запроса, дожидующегося onOpen, не остаётся.
    const { requested, restore } = spyRequestNewTask()
    try {
      command?.checkCallback!(false)
    }
    finally {
      restore()
    }

    expect(requested).toEqual([view])
    expect(activatedLeaves).toEqual([])
    expect(loaded.consumePendingNewTask()).toBe(false)
    expect(loaded.consumePendingNewTask()).toBe(false)
  })

  it('команда «Создать задачу» с неактивной сводкой активирует её вкладку и открывает окно в ней', async () => {
    const loaded = await loadPlugin()
    const command = addedCommands.find(entry => entry.id === 'new-task')

    // Активна страница задачи, сводка открыта в соседней вкладке: повторного
    // onOpen у сводки не будет — окно открывается в ней сразу.
    const taskLeaf = new FakeLeaf(VIEW_TYPE_TASK, 'Задачи/Дизайн.md')
    workspaceLeaves.push(taskLeaf)
    FAKE_APP.workspace.activeLeaf = taskLeaf as unknown as WorkspaceLeaf
    const summaryLeaf = new FakeLeaf(VIEW_TYPE_SUMMARY)
    workspaceLeaves.push(summaryLeaf)
    registeredViews.get(VIEW_TYPE_SUMMARY)!(summaryLeaf as never)

    expect(command?.checkCallback!(true)).toBe(true)

    const { requested, restore } = spyRequestNewTask()
    try {
      command?.checkCallback!(false)
    }
    finally {
      restore()
    }

    expect(activatedLeaves).toEqual([summaryLeaf])
    expect(requested).toHaveLength(1)
    expect(loaded.consumePendingNewTask()).toBe(false)
  })

  it('navigator.openNewTask без открытой сводки открывает вкладку и оставляет запрос окна', async () => {
    const loaded = await loadPlugin()

    loaded.navigator!.openNewTask()

    const summaryLeaf = workspaceLeaves.at(-1)!
    expect(summaryLeaf.viewStates[0]).toEqual({ type: VIEW_TYPE_SUMMARY, state: {}, active: true })
    expect(loaded.consumePendingNewTask()).toBe(true)
  })
})

describe('Проводка вида задачи (ADR 0011, тикет 3.1)', () => {
  it('onload регистрирует вид задачи своего типа', async () => {
    await loadPlugin()

    expect(registeredViews.has(VIEW_TYPE_TASK)).toBe(true)
    expect(typeof registeredViews.get(VIEW_TYPE_TASK)).toBe('function')
  })

  it('фабрика вида строит вид, привязанный к файлу и шлюзу', async () => {
    await loadPlugin()
    const leaf = new FakeLeaf('empty')

    const view = registeredViews.get(VIEW_TYPE_TASK)!(leaf as never) as {
      getViewType: () => string
      getIcon: () => string
      getState: () => Record<string, unknown>
      model: { displayTitle: () => string, filePath: { value: string } }
    }

    expect(view.getViewType()).toBe(VIEW_TYPE_TASK)
    expect(view.getIcon()).toBe('square-kanban')

    // Путь файла приходит состоянием вида и возвращается раскладке:
    // без файла состояния нет, с файлом — getState несёт его.
    expect(view.getState().file).toBeUndefined()
    view.model.filePath.value = 'Задачи/Дизайн.md'
    expect(view.getState()).toEqual({ file: 'Задачи/Дизайн.md' })
  })

  it('у шлюза есть поиски пути: фабрика вида опирается на них', async () => {
    const loaded = await loadPlugin()

    expect(typeof loaded.gateway!.taskPath).toBe('function')
    expect(typeof loaded.gateway!.taskIdForPath).toBe('function')
    expect(loaded.gateway!.taskIdForPath('Нет такой.md')).toBeNull()
  })
})

describe('Проводка окна новой задачи (тикеты 3.2–3.3, продолжение)', () => {
  it('onunload снимает запрос окна новой задачи', async () => {
    const loaded = await loadPlugin()
    loaded.navigator!.openNewTask()
    loaded.onunload()

    expect(loaded.consumePendingNewTask()).toBe(false)
  })
})

describe('Точки входа ADR 0011', () => {
  it('иконка в ленте открывает сводку через навигатор', async () => {
    const loaded = await loadPlugin()

    expect(ribbonIcons).toHaveLength(1)
    expect(ribbonIcons[0]!.title).toBe('Открыть сводку')

    ribbonIcons[0]!.callback()

    // Одна вкладка на окно: сводка открывается новым табом, окна новой
    // задачи лента не заказывает.
    const summaryLeaf = workspaceLeaves.at(-1)!
    expect(summaryLeaf.viewStates[0]).toEqual({ type: VIEW_TYPE_SUMMARY, state: {}, active: true })
    expect(loaded.consumePendingNewTask()).toBe(false)
  })

  it('в контекстном меню файла с маркером — «Как задача» и «Как markdown»', async () => {
    await loadPlugin()
    noteFile('Задачи/Дизайн.md', true)
    const menu = new FakeMenu()
    fileMenuHandler()(menu, vaultFiles.get('Задачи/Дизайн.md'))

    expect(menu.titles).toEqual(['Как задача', 'Как markdown'])

    // «Как задача»: активного листа нет — правила вкладок навигатора
    // заводят новый таб с видом задачи.
    menu.items[0]!.clicks[0]!()
    const taskLeaf = workspaceLeaves.at(-1)!
    expect(taskLeaf.viewStates[0]).toEqual({
      type: VIEW_TYPE_TASK,
      state: { file: 'Задачи/Дизайн.md' },
      active: true,
    })
  })

  it('«Как markdown» из меню переводит вкладку вида задачи с этим файлом', async () => {
    await loadPlugin()
    noteFile('Задачи/Дизайн.md', true)
    const taskLeaf = new FakeLeaf(VIEW_TYPE_TASK, 'Задачи/Дизайн.md')
    workspaceLeaves.push(taskLeaf)
    const menu = new FakeMenu()
    fileMenuHandler()(menu, vaultFiles.get('Задачи/Дизайн.md'))

    menu.items[1]!.clicks[0]!()

    expect(taskLeaf.viewStates[0]).toEqual({
      type: 'markdown',
      state: { file: 'Задачи/Дизайн.md' },
      active: true,
    })
  })

  it('у файла без маркера пунктов «Как задача» и «Как markdown» нет', async () => {
    await loadPlugin()
    noteFile('Заметки/Обычная.md', false)
    const menu = new FakeMenu()
    fileMenuHandler()(menu, vaultFiles.get('Заметки/Обычная.md'))

    expect(menu.titles).toEqual([])
    expect(workspaceLeaves).toHaveLength(0)
  })
})
