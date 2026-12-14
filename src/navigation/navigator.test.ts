import type { App, TFile, ViewState, WorkspaceLeaf } from 'obsidian'
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'

/** Лист с записью состояний: что навигатор передал setViewState. */
class FakeLeaf {
  readonly viewStates: ViewState[] = []
  detached = false
  view: { getViewType: () => string, file: TFile | null }

  constructor(type: string, file: string | null = null) {
    this.view = {
      getViewType: () => type,
      file: file === null ? null : ({ path: file } as TFile),
    }
  }

  getViewState(): ViewState {
    return { type: this.view.getViewType(), state: this.view.file === null ? {} : { file: this.view.file.path } }
  }

  async setViewState(state: ViewState): Promise<void> {
    this.viewStates.push(state)
    this.view = {
      getViewType: () => state.type,
      file: typeof state.state?.file === 'string' ? ({ path: state.state.file } as TFile) : null,
    }
  }

  detach(): void {
    this.detached = true
  }
}

/** Подменённое рабочее пространство: список листов, новый таб, активный лист. */
class FakeWorkspace {
  readonly leaves: FakeLeaf[] = []
  activeLeaf: FakeLeaf | null = null
  readonly activated: FakeLeaf[] = []
  readonly newTabs: FakeLeaf[] = []
  readonly commands: string[] = []

  iterateAllLeaves(callback: (leaf: never) => unknown): void {
    for (const leaf of this.leaves)
      callback(leaf as never)
  }

  getLeaf(_mode?: 'tab'): WorkspaceLeaf {
    const leaf = new FakeLeaf('empty')
    this.newTabs.push(leaf)
    // Настоящий Obsidian сам включает новый лист в обход по всем листам.
    this.leaves.push(leaf)
    return leaf as unknown as WorkspaceLeaf
  }

  setActiveLeaf(leaf: WorkspaceLeaf): void {
    this.activated.push(leaf as unknown as FakeLeaf)
    this.activeLeaf = leaf as unknown as FakeLeaf
  }

  getActiveFile(): TFile | null {
    return this.activeLeaf?.view.file ?? null
  }
}

/** Заметки vault и кэш метаданных — для настоящего перехватчика в памяти «Как markdown». */
const vaultFiles = new Map<string, unknown>()
const fileCaches = new Map<string, { frontmatter?: Record<string, unknown> }>()

class FakeTFile {
  path: string
  extension = 'md'
  constructor(path: string) {
    this.path = path
  }
}

const workspace = new FakeWorkspace()
const FAKE_APP = {
  workspace,
  vault: { getAbstractFileByPath: (path: string) => vaultFiles.get(path) ?? null },
  metadataCache: { getFileCache: (file: { path: string }) => fileCaches.get(file.path) ?? null },
  commands: { executeCommandById: (id: string) => workspace.commands.push(id) },
} as unknown as App

/** В bun у пакета obsidian только типы: модуль подменяется целиком. */
mock.module('obsidian', () => ({
  TFile: FakeTFile,
  WorkspaceLeaf: FakeLeaf,
}))

// Динамический импорт обязателен: подмена модуля должна отработать до первой загрузки.
const { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } = await import('@/views/view-types')
const { createNavigator } = await import('./navigator')
const { OpenInterceptor } = await import('./intercept')

/** Пути задач: известный id и неизвестный. */
const TASK_PATH = 'Задачи/Дизайн.md'
const taskPaths = (id: string): string | null => (id === '01JTEST00000000000000000001' ? TASK_PATH : null)

/** Навигатор с настоящим перехватчиком и записью «новой задачи». */
function makeNavigator(options: { onNewTask?: () => void } = {}) {
  const interceptor = new OpenInterceptor(FAKE_APP)
  const newTaskCalls: number[] = []
  const navigator = createNavigator({
    app: FAKE_APP,
    taskPath: taskPaths,
    interceptor,
    onNewTask: options.onNewTask ?? (() => {
      newTaskCalls.push(1)
    }),
  })
  return { navigator, interceptor, newTaskCalls }
}

beforeEach(() => {
  workspace.leaves.length = 0
  workspace.activeLeaf = null
  workspace.activated.length = 0
  workspace.newTabs.length = 0
  workspace.commands.length = 0
  vaultFiles.clear()
  fileCaches.clear()
})

afterEach(() => {
  new OpenInterceptor(FAKE_APP).uninstall()
})

describe('Навигатор поверх листов (ADR 0011)', () => {
  it('openTask открывает новый таб с видом задачи по пути из шлюза', () => {
    const { navigator } = makeNavigator()

    navigator.openTask('01JTEST00000000000000000001')

    expect(workspace.newTabs).toHaveLength(1)
    expect(workspace.newTabs[0]!.viewStates[0]).toEqual({
      type: VIEW_TYPE_TASK,
      state: { file: TASK_PATH },
      active: true,
    })
  })

  it('openTask неизвестного id — ни листа, ни состояния', () => {
    const { navigator } = makeNavigator()

    navigator.openTask('01JUNKNOWN000000000000000009')

    expect(workspace.newTabs).toHaveLength(0)
  })

  it('openTaskFile идёт в лист из опций', () => {
    const { navigator } = makeNavigator()
    const optionLeaf = new FakeLeaf('markdown')
    workspace.leaves.push(optionLeaf)

    navigator.openTaskFile(TASK_PATH, { leaf: optionLeaf as unknown as WorkspaceLeaf })

    expect(optionLeaf.viewStates[0]).toEqual({ type: VIEW_TYPE_TASK, state: { file: TASK_PATH }, active: true })
    expect(workspace.newTabs).toHaveLength(0)
  })

  it('открытая вкладка вида задачи с этим файлом активируется без смены состояния', () => {
    const { navigator } = makeNavigator()
    const existing = new FakeLeaf(VIEW_TYPE_TASK, TASK_PATH)
    workspace.leaves.push(existing)

    navigator.openTaskFile(TASK_PATH)

    expect(workspace.activated).toEqual([existing])
    expect(existing.viewStates).toHaveLength(0)
    expect(workspace.newTabs).toHaveLength(0)
  })

  it('переход задача→задача подменяет активный лист вида задачи', () => {
    const { navigator } = makeNavigator()
    const other = 'Задачи/Другая.md'
    const active = new FakeLeaf(VIEW_TYPE_TASK, other)
    workspace.leaves.push(active)
    workspace.activeLeaf = active

    navigator.openTaskFile(TASK_PATH)

    expect(active.viewStates[0]).toEqual({ type: VIEW_TYPE_TASK, state: { file: TASK_PATH }, active: true })
    expect(workspace.newTabs).toHaveLength(0)
  })

  it('сводка в активном листе не подменяется — открывается новый таб', () => {
    const { navigator } = makeNavigator()
    const summary = new FakeLeaf(VIEW_TYPE_SUMMARY)
    workspace.leaves.push(summary)
    workspace.activeLeaf = summary

    navigator.openTaskFile(TASK_PATH)

    expect(workspace.newTabs).toHaveLength(1)
    expect(workspace.newTabs[0]!.viewStates[0]).toEqual({
      type: VIEW_TYPE_TASK,
      state: { file: TASK_PATH },
      active: true,
    })
  })

  it('openSummary без вкладки сводки открывает новый таб с состоянием статуса', () => {
    const { navigator } = makeNavigator()

    navigator.openSummary({ status: 'completed' })

    expect(workspace.newTabs).toHaveLength(1)
    expect(workspace.newTabs[0]!.viewStates[0]).toEqual({
      type: VIEW_TYPE_SUMMARY,
      state: { status: 'completed' },
      active: true,
    })
  })

  it('openSummary без статуса открывает сводку с пустым состоянием', () => {
    const { navigator } = makeNavigator()

    navigator.openSummary()

    expect(workspace.newTabs[0]!.viewStates[0]).toEqual({ type: VIEW_TYPE_SUMMARY, state: {}, active: true })
  })

  it('повторный openSummary только активирует открытую вкладку — фильтры и скролл на месте', () => {
    const { navigator } = makeNavigator()

    navigator.openSummary()
    navigator.openSummary({ status: 'completed' })

    expect(workspace.newTabs).toHaveLength(1)
    const summaryTab = workspace.newTabs[0]!
    expect(summaryTab.viewStates).toHaveLength(1)
    expect(workspace.activated).toEqual([summaryTab])
  })

  it('открытая вкладка сводки находится и без нового перехода', () => {
    const { navigator } = makeNavigator()
    const summary = new FakeLeaf(VIEW_TYPE_SUMMARY)
    workspace.leaves.push(summary)

    navigator.openSummary({ status: 'completed' })

    expect(workspace.activated).toEqual([summary])
    expect(summary.viewStates).toHaveLength(0)
    expect(workspace.newTabs).toHaveLength(0)
  })

  it('openMarkdown помечает вкладку «Как markdown» и переводит её в markdown', async () => {
    noteFile(TASK_PATH, true)
    const { navigator, interceptor } = makeNavigator()
    const leaf = new FakeLeaf(VIEW_TYPE_TASK, TASK_PATH)
    workspace.leaves.push(leaf)
    const workspaceLeaf = leaf as unknown as WorkspaceLeaf

    navigator.openMarkdown(workspaceLeaf, TASK_PATH)

    expect(leaf.viewStates[0]).toEqual({ type: 'markdown', state: { file: TASK_PATH }, active: true })
    // Пометка живая: следующее открытие файла перехват не подменяет.
    interceptor.install()
    await workspaceLeaf.setViewState(markdownState(TASK_PATH))
    expect(leaf.viewStates[1]).toEqual(markdownState(TASK_PATH))
  })

  it('openTaskFile снимает пометку вкладки — перехват снова открывает вид', async () => {
    noteFile(TASK_PATH, true)
    const { navigator, interceptor } = makeNavigator()
    const leaf = new FakeLeaf('markdown', TASK_PATH)
    workspace.leaves.push(leaf)
    const workspaceLeaf = leaf as unknown as WorkspaceLeaf
    interceptor.rememberMarkdownChoice(workspaceLeaf)

    navigator.openTaskFile(TASK_PATH, { leaf: workspaceLeaf })

    expect(leaf.viewStates[0]).toEqual({ type: VIEW_TYPE_TASK, state: { file: TASK_PATH }, active: true })
    interceptor.install()
    await workspaceLeaf.setViewState(markdownState(TASK_PATH))
    expect(leaf.viewStates[1]?.type).toBe(VIEW_TYPE_TASK)
  })

  it('openLocalGraph открывает локальный граф с центром на файле задачи', () => {
    const { navigator } = makeNavigator()

    navigator.openLocalGraph('01JTEST00000000000000000001')

    expect(workspace.newTabs[0]!.viewStates[0]).toEqual({
      type: 'localgraph',
      state: { file: TASK_PATH },
      active: true,
    })
  })

  it('openLocalGraph неизвестной задачи — ни листа, ни состояния', () => {
    const { navigator } = makeNavigator()

    navigator.openLocalGraph('01JUNKNOWN000000000000000009')

    expect(workspace.newTabs).toHaveLength(0)
  })

  it('openGlobalGraph выполняет команду graph:open через границу app.commands', () => {
    const { navigator } = makeNavigator()

    navigator.openGlobalGraph()

    expect(workspace.commands).toEqual(['graph:open'])
  })

  it('openNewTask до тикета #14 — переданный обработчик, без него молчит', () => {
    const { navigator, newTaskCalls } = makeNavigator()
    navigator.openNewTask()
    expect(newTaskCalls).toEqual([1])

    const silent = createNavigator({ app: FAKE_APP, taskPath: taskPaths, interceptor: new OpenInterceptor(FAKE_APP) })
    expect(() => silent.openNewTask()).not.toThrow()
    expect(newTaskCalls).toEqual([1])
  })
})

/** Регистрирует заметку в подменённом vault с маркером или без. */
function noteFile(path: string, marked: boolean): void {
  vaultFiles.set(path, new FakeTFile(path))
  if (marked)
    fileCaches.set(path, { frontmatter: { taskcontext: 'task' } })
}

/** Состояние markdown-вида для пути. */
function markdownState(path: string): ViewState {
  return { type: 'markdown', state: { file: path } }
}
