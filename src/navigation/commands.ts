import type { App, Plugin, TFile, WorkspaceLeaf } from 'obsidian'
import type { TaskNavigator } from './navigator'
import type { BilingualText } from '@/model'
import { FileView } from 'obsidian'
import { resolveText } from '@/model'
import { isEditableTarget } from '@/modules/hotkeys/editable-target'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } from '@/views/view-types'
import { COMMAND_NAMES } from './commands.texts'
import { fileAtPath, isTaskPath } from './task-file'
import { isTaskcontextViewActive } from './workspace'

/**
 * Команды Obsidian вместо своей командной строки (решение 1, ADR 0008):
 * «Открыть сводку», «Открыть граф связей», «Открыть как задачу», «Создать
 * задачу», «Показать на графе» (ADR 0013). Клавиш по умолчанию нет —
 * сочетания §3.5 пользователь назначает
 * командам в настройках Obsidian. Команды с `checkCallback` действуют по
 * правилу §3.5 «когда молчать»: фокус не в редактируемом поле, а переходы
 * между экранами TaskContext — только из его видов. Исключение —
 * «Открыть сводку» (ADR 0011): сводка открывается лентой и командой
 * отовсюду, включая нативный граф (ADR 0013), куда пользователя ведут
 * тикеты связей, — иначе с графа нет дороги назад. Граница
 * `app.commands` — `./app-commands`.
 */

/** Зависимости команд: навигатор, элемент с фокусом и окно новой задачи. */
export interface NavigationCommandDeps {
  /** Навигатор: переходы команд — только через него, виды листы не выбирают сами (ADR 0011). */
  navigator: TaskNavigator
  /** Элемент с фокусом ввода: в Obsidian это `document.activeElement`. */
  activeElement: () => EventTarget | null
  /** Окно новой задачи: плагин решает, в какой сводке его открыть (§2.5). */
  openNewTask: () => void
  /** id задачи по пути файла: граф открывается по id, путь даёт шлюз (ADR 0009). */
  taskIdForPath: (path: string) => string | null
}

/** Команда плагина: id, подпись и правило «когда молчать» — один источник для палитры, профиля и тестов. */
export interface TaskContextCommandSpec {
  /** id без префикса плагина: в палитре Obsidian — `taskcontext:<id>`. */
  readonly id: string
  /** Подпись в палитре Obsidian и в блоке «Горячие клавиши» профиля, на двух языках (ADR 0008). */
  readonly name: BilingualText
  /**
   * Правило «когда молчать» и действие (§3.5): null — команда молчит
   * (не тот вид, поле ввода, нет задачи); действие исполняет
   * `checkCallback` — сама команда переходов листов не делает.
   */
  readonly resolve: (app: App, deps: NavigationCommandDeps) => (() => void) | null
}

/** Общее правило «когда молчать» (§3.5): вид TaskContext активен, фокус не в поле ввода. */
function readyForViewCommand(app: App, deps: NavigationCommandDeps): boolean {
  return isTaskcontextViewActive(app) && !isEditableTarget(deps.activeElement())
}

/**
 * Таблица команд TaskContext (ADR 0008, §3.5): порядок — порядок палитры.
 * Регистрация команд, профиль «Горячие клавиши» и тесты читают отсюда всё:
 * id и действия — те же значения, что уходят в `addCommand`, правилу
 * «когда молчать» и действию деваться некуда, расхождения с палитрой
 * невозможны. Подписи — из таблицы `COMMAND_NAMES` (`./commands.texts`,
 * без Obsidian): их же читают лента, подсказка сводки и тест-обход
 * реестров текстов.
 */
export const TASK_CONTEXT_COMMANDS: readonly TaskContextCommandSpec[] = [
  {
    id: 'open-summary',
    name: COMMAND_NAMES['open-summary'],
    // Сводка открывается отовсюду (ADR 0011): вид TaskContext не обязателен,
    // поле ввода — единственное «когда молчать».
    resolve: (_app, deps) =>
      isEditableTarget(deps.activeElement())
        ? null
        : () => deps.navigator.openSummary(),
  },
  {
    id: 'open-graph',
    name: COMMAND_NAMES['open-graph'],
    resolve: (app, deps) =>
      readyForViewCommand(app, deps)
        ? () => deps.navigator.openGlobalGraph()
        : null,
  },
  {
    id: 'open-task',
    name: COMMAND_NAMES['open-task'],
    resolve: (app, deps) => {
      const file = resolveTaskFile(app)
      if (file === null || isEditableTarget(deps.activeElement()))
        return null

      return () => {
        const leaf = leafOfTaskFile(app, file)
        deps.navigator.openTaskFile(file.path, leaf === undefined ? undefined : { leaf })
      }
    },
  },
  {
    id: 'new-task',
    name: COMMAND_NAMES['new-task'],
    resolve: (app, deps) =>
      readyForViewCommand(app, deps)
        ? () => deps.openNewTask()
        : null,
  },
  {
    id: 'show-on-graph',
    name: COMMAND_NAMES['show-on-graph'],
    resolve: (app, deps) => {
      const file = resolveTaskFile(app)
      if (file === null || isEditableTarget(deps.activeElement()))
        return null

      return () => {
        const id = deps.taskIdForPath(file.path)
        if (id !== null)
          deps.navigator.openLocalGraph(id)
      }
    },
  },
]

/** Регистрирует команды навигации на плагине: id и подпись — из таблицы, на языке Obsidian (ADR 0008). */
export function registerNavigationCommands(plugin: Plugin, deps: NavigationCommandDeps): void {
  const locale = interfaceLocale()
  for (const command of TASK_CONTEXT_COMMANDS) {
    plugin.addCommand({
      id: command.id,
      name: resolveText(command.name, locale),
      checkCallback: (checking: boolean) => {
        const run = command.resolve(plugin.app, deps)
        if (run === null)
          return false

        if (!checking)
          run()
        return true
      },
    })
  }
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
