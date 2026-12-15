import type { App, Command, Plugin, TFile, WorkspaceLeaf } from 'obsidian'
import type { TaskNavigator } from './navigator'
import { beforeEach, describe, expect, it, mock } from 'bun:test'

/** Базовый класс вида из подменённого модуля: instanceof FileView в commands. */
class MockFileView {
  file: TFile | null = null
}

/** Лист с видом и файлом: то, что спрашивают команды у рабочего пространства. */
class FakeLeaf {
  readonly view: MockFileView & { getViewType: () => string }
  readonly viewStates: unknown[] = []

  constructor(type: string, file: string | null = null) {
    const view = new MockFileView()
    // Настоящий vault отдаёт файлы как TFile — проверка instanceof в task-file.
    view.file = file === null ? null : (new FakeTFile(file) as unknown as TFile)
    this.view = Object.assign(view, { getViewType: () => type })
  }

  getViewState() {
    return { type: this.view.getViewType(), state: this.view.file === null ? {} : { file: this.view.file.path } }
  }

  async setViewState(state: { type: string }): Promise<void> {
    this.viewStates.push(state)
  }
}

/** Подменённое рабочее пространство: активный лист, обход листов, новый таб. */
class FakeWorkspace {
  readonly leaves: FakeLeaf[] = []
  activeLeaf: FakeLeaf | null = null
  readonly newTabs: FakeLeaf[] = []
  activeFileOverride: TFile | null = null

  iterateAllLeaves(callback: (leaf: never) => unknown): void {
    for (const leaf of this.leaves)
      callback(leaf as never)
  }

  getLeaf(_mode?: boolean | 'tab'): WorkspaceLeaf {
    const leaf = new FakeLeaf('empty')
    this.leaves.push(leaf)
    this.newTabs.push(leaf)
    return leaf as unknown as WorkspaceLeaf
  }

  getActiveFile(): TFile | null {
    if (this.activeFileOverride !== null)
      return this.activeFileOverride
    return this.activeLeaf?.view.file ?? null
  }
}

/** Заметки vault и кэш метаданных: маркер `taskcontext: task`. */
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
} as unknown as App

/** В bun у пакета obsidian только типы: модуль подменяется целиком. */
mock.module('obsidian', () => ({
  TFile: FakeTFile,
  FileView: MockFileView,
  WorkspaceLeaf: FakeLeaf,
  // Подпись команды резолвится при регистрации по языку Obsidian.
  moment: Object.assign(() => 'ru', { locale: () => 'ru' }),
}))

// Динамический импорт обязателен: подмена модуля должна отработать до первой загрузки.
const { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } = await import('@/views/view-types')
const { registerNavigationCommands, resolveTaskFile, TASK_CONTEXT_COMMANDS } = await import('./commands')
const { resolveText } = await import('@/model')

/** Одна запись таблицы: оба языка есть, непустые и разные (ADR 0008). */
function expectBilingual(name: string, text: { ru: string, en: string }): void {
  expect(text.ru.trim(), `${name}: пустой ru`).not.toBe('')
  expect(text.en.trim(), `${name}: пустой en`).not.toBe('')
  expect(text.ru, `${name}: ru совпал с en`).not.toBe(text.en)
}

describe('TASK_CONTEXT_COMMANDS — таблица подписей двуязычная', () => {
  it('у каждой команды есть ru и en, обе непустые и разные', () => {
    expect(TASK_CONTEXT_COMMANDS.length).toBeGreaterThan(0)
    for (const command of TASK_CONTEXT_COMMANDS)
      expectBilingual(`commands.${command.id}`, command.name)
  })
})

/** Что навигатор получил от команд. */
const navigatorCalls: Array<{ method: string, args: unknown[] }> = []

/** Навигатор-зонд: записывает вызовы, ничего не делает. */
const navigator = {
  openSummary: (...args: unknown[]) => navigatorCalls.push({ method: 'openSummary', args }),
  openTaskFile: (...args: unknown[]) => navigatorCalls.push({ method: 'openTaskFile', args }),
  openGlobalGraph: (...args: unknown[]) => navigatorCalls.push({ method: 'openGlobalGraph', args }),
  openLocalGraph: (...args: unknown[]) => navigatorCalls.push({ method: 'openLocalGraph', args }),
  openNewTask: (...args: unknown[]) => navigatorCalls.push({ method: 'openNewTask', args }),
} as unknown as TaskNavigator

const registered: Command[] = []
const fakePlugin = {
  app: FAKE_APP,
  addCommand: (command: Command) => registered.push(command),
} as unknown as Plugin

/** Путь файла задачи: активный файл с маркером и открытые виды. */
const TASK_PATH = 'Задачи/Дизайн.md'
/** id той же задачи: граф открывается по id, путь даёт шлюз. */
const TASK_ID = '01JTEST00000000000000000001'

/** Регистрирует команды с элементом-подменой вместо document.activeElement. */
function makeCommands(activeElement: EventTarget | null = null) {
  registered.length = 0
  registerNavigationCommands(fakePlugin, {
    navigator,
    activeElement: () => activeElement,
    openNewTask: () => navigatorCalls.push({ method: 'openNewTask', args: [] }),
    taskIdForPath: path => (path === TASK_PATH ? TASK_ID : null),
  })
  const byId = new Map(registered.map(command => [command.id, command]))
  return {
    openSummary: byId.get('open-summary')!,
    openGraph: byId.get('open-graph')!,
    openTask: byId.get('open-task')!,
    newTask: byId.get('new-task')!,
    showOnGraph: byId.get('show-on-graph')!,
  }
}

/** Активный лист на нужном виде. */
function setActive(type: string, file: string | null = null): FakeLeaf {
  const leaf = new FakeLeaf(type, file)
  workspace.leaves.push(leaf)
  workspace.activeLeaf = leaf
  return leaf
}

beforeEach(() => {
  workspace.leaves.length = 0
  workspace.activeLeaf = null
  workspace.newTabs.length = 0
  workspace.activeFileOverride = null
  vaultFiles.clear()
  fileCaches.clear()
  navigatorCalls.length = 0
})

describe('Команды Obsidian', () => {
  it('регистрация читает таблицу: каждая строка — одна команда со своим id и подписью', () => {
    makeCommands()

    expect(registered).toHaveLength(TASK_CONTEXT_COMMANDS.length)
    for (const [index, spec] of TASK_CONTEXT_COMMANDS.entries()) {
      expect(registered[index]?.id).toBe(spec.id)
      // Подпись двуязычная (ADR 0008), в палитру уходит строка языка Obsidian.
      expect(registered[index]?.name).toBe(resolveText(spec.name, 'ru'))
    }
  })

  it('пять команд с русскими подписями: сводка, граф, как задачу, новая задача, на графе', () => {
    makeCommands()

    expect(registered.map(command => command.id)).toEqual(['open-summary', 'open-graph', 'open-task', 'new-task', 'show-on-graph'])
    expect(registered.map(command => command.name)).toEqual(['Открыть сводку', 'Открыть граф связей', 'Открыть как задачу', 'Создать задачу', 'Показать на графе'])
  })

  it('open-summary: действует отовсюду, кроме поля ввода — и с граф Obsidian тоже', () => {
    const { openSummary } = makeCommands()

    setActive(VIEW_TYPE_TASK)
    expect(openSummary.checkCallback!(true)).toBe(true)
    expect(openSummary.checkCallback!(false)).toBe(true)
    expect(navigatorCalls).toEqual([{ method: 'openSummary', args: [] }])

    setActive(VIEW_TYPE_SUMMARY)
    expect(openSummary.checkCallback!(true)).toBe(true)

    // Тикет #18 ведёт пользователя на нативный граф — дорога назад в сводку
    // не молчит там, хотя это не вид TaskContext.
    navigatorCalls.length = 0
    setActive('graph')
    expect(openSummary.checkCallback!(true)).toBe(true)

    navigatorCalls.length = 0
    setActive('markdown')
    expect(openSummary.checkCallback!(true)).toBe(true)
    expect(openSummary.checkCallback!(false)).toBe(true)
    expect(navigatorCalls).toEqual([{ method: 'openSummary', args: [] }])
  })

  it('команды молчат при фокусе в редактируемом поле', () => {
    const commands = makeCommands({ tagName: 'INPUT' } as unknown as EventTarget)

    setActive(VIEW_TYPE_TASK)
    expect(commands.openSummary.checkCallback!(true)).toBe(false)
    expect(commands.openTask.checkCallback!(true)).toBe(false)
    expect(commands.openGraph.checkCallback!(true)).toBe(false)
    expect(commands.showOnGraph.checkCallback!(true)).toBe(false)
    expect(navigatorCalls).toEqual([])
  })

  it('show-on-graph: активный файл задачи открывает локальный граф с центром на ней', () => {
    noteFile(TASK_PATH, true)
    const { showOnGraph } = makeCommands()
    setActive('markdown', TASK_PATH)

    expect(showOnGraph.checkCallback!(true)).toBe(true)
    expect(navigatorCalls).toEqual([])

    expect(showOnGraph.checkCallback!(false)).toBe(true)
    expect(navigatorCalls).toEqual([{ method: 'openLocalGraph', args: [TASK_ID] }])
  })

  it('show-on-graph: без активного файла задачи берёт файл открытого вида задачи', () => {
    noteFile(TASK_PATH, true)
    const { showOnGraph } = makeCommands()
    const taskLeaf = new FakeLeaf(VIEW_TYPE_TASK, TASK_PATH)
    workspace.leaves.push(taskLeaf)
    setActive('markdown', 'Заметки/Обычная.md')

    expect(showOnGraph.checkCallback!(false)).toBe(true)
    expect(navigatorCalls).toEqual([{ method: 'openLocalGraph', args: [TASK_ID] }])
  })

  it('show-on-graph: обычная заметка без открытых видов задачи — не действует', () => {
    noteFile('Заметки/Обычная.md', false)
    const { showOnGraph } = makeCommands()
    setActive('markdown', 'Заметки/Обычная.md')

    expect(showOnGraph.checkCallback!(true)).toBe(false)
    expect(showOnGraph.checkCallback!(false)).toBe(false)
    expect(navigatorCalls).toEqual([])
  })

  it('open-task: активный файл с маркером подменяется видом в той же вкладке', () => {
    noteFile(TASK_PATH, true)
    const { openTask } = makeCommands()
    const active = setActive('markdown', TASK_PATH)

    expect(openTask.checkCallback!(true)).toBe(true)
    expect(openTask.checkCallback!(false)).toBe(true)
    expect(navigatorCalls[0]).toEqual({
      method: 'openTaskFile',
      args: [TASK_PATH, { leaf: active }],
    })
  })

  it('open-task: сводка в активном листе не подменяется', () => {
    noteFile(TASK_PATH, true)
    const { openTask } = makeCommands()
    const taskLeaf = new FakeLeaf(VIEW_TYPE_TASK, TASK_PATH)
    workspace.leaves.push(taskLeaf)
    setActive(VIEW_TYPE_SUMMARY)

    expect(openTask.checkCallback!(true)).toBe(true)
    expect(navigatorCalls).toEqual([])

    expect(openTask.checkCallback!(false)).toBe(true)
    expect(navigatorCalls[0]).toEqual({
      method: 'openTaskFile',
      args: [TASK_PATH],
    })
  })

  it('open-task: без задачи ни в активном файле, ни в открытых видах — не действует', () => {
    noteFile('Заметки/Обычная.md', false)
    const { openTask } = makeCommands()
    setActive('markdown', 'Заметки/Обычная.md')

    expect(openTask.checkCallback!(true)).toBe(false)
    expect(openTask.checkCallback!(false)).toBe(false)
    expect(navigatorCalls).toEqual([])
  })

  it('open-graph: на виде задачи открывает глобальный граф командой Obsidian', () => {
    const { openGraph } = makeCommands()
    setActive(VIEW_TYPE_TASK, TASK_PATH)

    expect(openGraph.checkCallback!(true)).toBe(true)
    expect(openGraph.checkCallback!(false)).toBe(true)
    expect(navigatorCalls).toEqual([{ method: 'openGlobalGraph', args: [] }])
  })

  it('open-graph: действует и на сводке — граф не привязан к файлу задачи', () => {
    const { openGraph } = makeCommands()
    setActive(VIEW_TYPE_SUMMARY)

    expect(openGraph.checkCallback!(true)).toBe(true)
    expect(openGraph.checkCallback!(false)).toBe(true)
    expect(navigatorCalls).toEqual([{ method: 'openGlobalGraph', args: [] }])
  })

  it('new-task: действует на видах TaskContext и зовёт окно новой задачи', () => {
    const { newTask } = makeCommands()

    setActive(VIEW_TYPE_SUMMARY)
    expect(newTask.checkCallback!(true)).toBe(true)

    navigatorCalls.length = 0
    newTask.checkCallback!(false)
    expect(navigatorCalls).toEqual([{ method: 'openNewTask', args: [] }])
  })

  it('new-task: вне видов TaskContext не действует', () => {
    const { newTask } = makeCommands()
    setActive('markdown')

    expect(newTask.checkCallback!(true)).toBe(false)
    expect(newTask.checkCallback!(false)).toBe(false)
    expect(navigatorCalls).toEqual([])
  })

  it('checkCallback с checking=true ничего не исполняет', () => {
    noteFile(TASK_PATH, true)
    const { openTask } = makeCommands()
    setActive(VIEW_TYPE_TASK, TASK_PATH)

    openTask.checkCallback!(true)
    openTask.checkCallback!(true)

    expect(navigatorCalls).toEqual([])
  })
})

describe('Правило «когда молчать» против таблицы', () => {
  it('вне видов TaskContext молчат все строки, кроме «Открыть сводку», действие не исполняется', () => {
    makeCommands()
    const byId = new Map(registered.map(command => [command.id, command]))

    setActive('markdown')
    for (const spec of TASK_CONTEXT_COMMANDS) {
      const command = byId.get(spec.id)
      expect(command).toBeDefined()
      // Сводка открывается и с нативного графа (ADR 0011, тикет #18), остальные
      // переходы между экранами TaskContext — только оттуда.
      expect(command!.checkCallback!(true), spec.id).toBe(spec.id === 'open-summary')
    }
    // checking=true проверку не исполняет.
    expect(navigatorCalls).toEqual([])
  })
})

describe('resolveTaskFile: файл задачи для команд', () => {
  it('активный файл с маркером выигрывает', () => {
    noteFile(TASK_PATH, true)
    setActive('markdown', TASK_PATH)

    const file = resolveTaskFile(FAKE_APP)

    expect(file?.path).toBe(TASK_PATH)
  })

  it('без маркера на активном файле берётся файл открытого вида задачи', () => {
    noteFile(TASK_PATH, true)
    const taskLeaf = new FakeLeaf(VIEW_TYPE_TASK, TASK_PATH)
    workspace.leaves.push(taskLeaf)
    setActive('markdown', 'Заметки/Обычная.md')

    const file = resolveTaskFile(FAKE_APP)

    expect(file?.path).toBe(TASK_PATH)
  })
})

/** Регистрирует заметку в подменённом vault с маркером или без. */
function noteFile(path: string, marked: boolean): void {
  vaultFiles.set(path, new FakeTFile(path))
  if (marked)
    fileCaches.set(path, { frontmatter: { taskcontext: 'task' } })
}
