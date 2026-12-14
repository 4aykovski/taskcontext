import type { App, Plugin, TFile, WorkspaceLeaf } from 'obsidian'
import type { TaskNavigator } from './navigator'
import { FileView } from 'obsidian'
import { isEditableTarget } from '@/modules/hotkeys/editable-target'
import { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } from '@/views/view-types'
import { fileAtPath, isTaskPath } from './task-file'
import { isTaskcontextViewActive } from './workspace'

/**
 * Команды Obsidian вместо своей командной строки (решение 1, ADR 0008):
 * «Открыть сводку», «Открыть граф связей», «Открыть как задачу», «Создать
 * задачу». Клавиш по умолчанию нет — сочетания §3.5 пользователь назначает
 * командам в настройках Obsidian. Команды с `checkCallback` действуют по
 * правилу §3.5 «когда молчать»: фокус не в редактируемом поле; переходы
 * между экранами TaskContext — только оттуда. Граница `app.commands` —
 * `./app-commands`.
 */

/** Зависимости команд: навигатор, элемент с фокусом и окно новой задачи. */
export interface NavigationCommandDeps {
  /** Навигатор: переходы команд — только через него, виды листы не выбирают сами (ADR 0011). */
  navigator: TaskNavigator
  /** Элемент с фокусом ввода: в Obsidian это `document.activeElement`. */
  activeElement: () => EventTarget | null
  /** Окно новой задачи: плагин решает, в какой сводке его открыть (§2.5). */
  openNewTask: () => void
}

/** Команда плагина: id, подпись и регистрация — один источник для палитры, профиля и тестов. */
export interface TaskContextCommandSpec {
  /** id без префикса плагина: в палитре Obsidian — `taskcontext:<id>`. */
  readonly id: string
  /** Подпись в палитре Obsidian и в блоке «Горячие клавиши» профиля. */
  readonly name: string
  /** Регистрирует команду на плагине: правило «когда молчать» внутри. */
  readonly register: (plugin: Plugin, deps: NavigationCommandDeps) => void
}

/**
 * Таблица команд TaskContext (ADR 0008, §3.5): порядок — порядок палитры.
 * Регистрация команд, профиль «Горячие клавиши» и тесты читают id и
 * подписи отсюда и только отсюда.
 */
export const TASK_CONTEXT_COMMANDS: readonly TaskContextCommandSpec[] = [
  { id: 'open-summary', name: 'Открыть сводку', register: registerOpenSummary },
  { id: 'open-graph', name: 'Открыть граф связей', register: registerOpenGraph },
  { id: 'open-task', name: 'Открыть как задачу', register: registerOpenTask },
  { id: 'new-task', name: 'Создать задачу', register: registerNewTask },
]

/** Регистрирует команды навигации на плагине по таблице. */
export function registerNavigationCommands(plugin: Plugin, deps: NavigationCommandDeps): void {
  for (const command of TASK_CONTEXT_COMMANDS)
    command.register(plugin, deps)
}

/** Файл листа вида задачи: файловый вид несёт файл (ADR 0011). */
function fileOfTaskLeaf(app: App, leaf: WorkspaceLeaf): TFile | null {
  if (leaf.view.getViewType() !== VIEW_TYPE_TASK)
    return null
  return leaf.view instanceof FileView ? fileAtPath(app, leaf.view.file?.path) : null
}

/**
 * Файл задачи для команд: активный файл с маркером, иначе файл любого
 * открытого вида задачи.
 */
export function resolveTaskFile(app: App): TFile | null {
  const active = app.workspace.getActiveFile()
  if (active !== null && isTaskPath(app, active.path))
    return active

  let found: TFile | null = null
  app.workspace.iterateAllLeaves((leaf) => {
    if (found !== null)
      return
    const file = fileOfTaskLeaf(app, leaf)
    if (file !== null)
      found = file
  })

  return found
}

/**
 * Лист для «Открыть как задачу»: активный markdown с этим файлом подменяется
 * в той же вкладке (возврат из «Как markdown»); сводка не подменяется — для
 * остальных случаев работают правила вкладок навигатора.
 */
export function leafOfTaskFile(app: App, file: TFile): WorkspaceLeaf | undefined {
  const active = app.workspace.activeLeaf
  if (active === null || active.view.getViewType() === VIEW_TYPE_SUMMARY)
    return undefined

  if (active.view.getViewType() === VIEW_TYPE_TASK)
    return active

  const activeFile = active.getViewState().state?.file
  return activeFile === file.path ? active : undefined
}

/** Лист вида задачи с этим файлом: его же переводит «Как markdown» из меню файла (ADR 0011). */
export function leafOfTaskViewFile(app: App, path: string): WorkspaceLeaf | null {
  let found: WorkspaceLeaf | null = null
  app.workspace.iterateAllLeaves((leaf) => {
    if (found !== null)
      return
    const file = leaf.getViewState().state?.file
    if (leaf.view.getViewType() === VIEW_TYPE_TASK && file === path)
      found = leaf
  })
  return found
}

/** «Открыть сводку»: одна вкладка на окно — правила вкладок у навигатора. */
function registerOpenSummary(plugin: Plugin, deps: NavigationCommandDeps): void {
  plugin.addCommand({
    id: 'open-summary',
    name: 'Открыть сводку',
    checkCallback: (checking: boolean) => {
      if (!isTaskcontextViewActive(plugin.app) || isEditableTarget(deps.activeElement()))
        return false

      if (!checking)
        deps.navigator.openSummary()
      return true
    },
  })
}

/** «Открыть граф связей»: штатный граф Obsidian — карта всех связей (ADR 0013). */
function registerOpenGraph(plugin: Plugin, deps: NavigationCommandDeps): void {
  plugin.addCommand({
    id: 'open-graph',
    name: 'Открыть граф связей',
    checkCallback: (checking: boolean) => {
      if (!isTaskcontextViewActive(plugin.app) || isEditableTarget(deps.activeElement()))
        return false

      if (!checking)
        deps.navigator.openGlobalGraph()
      return true
    },
  })
}

/** «Открыть как задачу»: работает и от markdown, не только от видов TaskContext. */
function registerOpenTask(plugin: Plugin, deps: NavigationCommandDeps): void {
  plugin.addCommand({
    id: 'open-task',
    name: 'Открыть как задачу',
    checkCallback: (checking: boolean) => {
      const file = resolveTaskFile(plugin.app)
      if (file === null || isEditableTarget(deps.activeElement()))
        return false

      if (!checking) {
        const leaf = leafOfTaskFile(plugin.app, file)
        deps.navigator.openTaskFile(file.path, leaf === undefined ? undefined : { leaf })
      }
      return true
    },
  })
}

/** «Создать задачу»: окно открывает плагин — он знает открытые сводки (§2.5). */
function registerNewTask(plugin: Plugin, deps: NavigationCommandDeps): void {
  plugin.addCommand({
    id: 'new-task',
    name: 'Создать задачу',
    checkCallback: (checking: boolean) => {
      if (!isTaskcontextViewActive(plugin.app) || isEditableTarget(deps.activeElement()))
        return false

      if (!checking)
        deps.openNewTask()
      return true
    },
  })
}
