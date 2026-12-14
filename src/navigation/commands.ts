import type { App, Plugin, TFile, WorkspaceLeaf } from 'obsidian'
import type { TaskNavigator } from './navigator'
import { FileView } from 'obsidian'
import { isEditableTarget } from '@/modules/hotkeys/editable-target'
import { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } from '@/views/view-types'
import { fileAtPath, isTaskPath } from './task-file'
import { isTaskcontextViewActive } from './workspace'

/**
 * Команды Obsidian вместо своей командной строки (решение 1, ADR 0008):
 * «Открыть сводку», «Открыть граф связей», «Открыть как задачу». Клавиш по
 * умолчанию нет — сочетания §3.5 пользователь назначает командам в
 * настройках Obsidian. Команды с `checkCallback` действуют по правилу
 * §3.5 «когда молчать»: фокус не в редактируемом поле; переходы между
 * экранами TaskContext — только оттуда. Граница `app.commands` —
 * `./app-commands`.
 */

/** Зависимости команд: навигатор, поиски шлюза (C3) и элемент с фокусом. */
export interface NavigationCommandDeps {
  navigator: TaskNavigator
  /** id задачи по пути файла — шлюз (C3), для «Открыть граф связей». */
  taskIdForPath: (path: string) => string | null
  /** Элемент с фокусом ввода: в Obsidian это `document.activeElement`. */
  activeElement: () => EventTarget | null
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
function leafOfTaskFile(app: App, file: TFile): WorkspaceLeaf | undefined {
  const active = app.workspace.activeLeaf
  if (active === null || active.view.getViewType() === VIEW_TYPE_SUMMARY)
    return undefined

  if (active.view.getViewType() === VIEW_TYPE_TASK)
    return active

  const activeFile = active.getViewState().state?.file
  return activeFile === file.path ? active : undefined
}

/** Регистрирует команды навигации на плагине. */
export function registerNavigationCommands(plugin: Plugin, deps: NavigationCommandDeps): void {
  const app = plugin.app

  plugin.addCommand({
    id: 'open-summary',
    name: 'Открыть сводку',
    checkCallback: (checking: boolean) => {
      if (!isTaskcontextViewActive(app) || isEditableTarget(deps.activeElement()))
        return false

      if (!checking)
        deps.navigator.openSummary()
      return true
    },
  })

  plugin.addCommand({
    id: 'open-graph',
    name: 'Открыть граф связей',
    checkCallback: (checking: boolean) => {
      const file = resolveTaskFile(app)
      const taskId = file === null ? null : deps.taskIdForPath(file.path)
      if (taskId === null || !isTaskcontextViewActive(app) || isEditableTarget(deps.activeElement()))
        return false

      if (!checking)
        deps.navigator.openLocalGraph(taskId)
      return true
    },
  })

  plugin.addCommand({
    id: 'open-task',
    name: 'Открыть как задачу',
    checkCallback: (checking: boolean) => {
      const file = resolveTaskFile(app)
      if (file === null || isEditableTarget(deps.activeElement()))
        return false

      if (!checking) {
        const leaf = leafOfTaskFile(app, file)
        deps.navigator.openTaskFile(file.path, leaf === undefined ? undefined : { leaf })
      }
      return true
    },
  })
}
