import type { App, WorkspaceLeaf } from 'obsidian'
import type { OpenInterceptor } from './intercept'
import type { TaskStatus } from '@/model'
import { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } from '@/views/view-types'
import { executeCommandById } from './app-commands'

/**
 * Навигатор TaskContext — единственный интерфейс переходов вместо vue-router
 * (ADR 0011). Все переходы идут поверх листов Obsidian: правила вкладок —
 * открытая вкладка этого файла (или вкладка сводки — «одна вкладка на окно»)
 * активируется; иначе лист из опций; иначе активный лист, если это вид
 * задачи (переход задача→задача); иначе новый таб `getLeaf('tab')`. Повторный
 * переход к открытому экрану ничего не меняет — возврат к сводке сохраняет
 * фильтры и скролл.
 */
export interface NavigatorDeps {
  app: App
  /** Путь файла задачи по id — шлюз: к задачам ведёт только шлюз (ADR 0009). */
  taskPath: (id: string) => string | null
  /** Перехват открытия: здесь живёт память «Как markdown» на вкладке. */
  interceptor: OpenInterceptor
  /**
   * Окно новой задачи: его зовёт плагин — он решает, в какой сводке открыть
   * (§2.5). Не передан — `openNewTask()` молчит.
   */
  onNewTask?: () => void
}

/** Интерфейс навигации: его потребляют виды (#13, #14) через `plugin.navigator`. */
export interface TaskNavigator {
  /**
   * Открывает задачу по id: путь даёт шлюз; неизвестный id — ничего не
   * меняет. `focusFirstStep` — разовый запрос вида «попасть в строку
   * первого шага» (открытие задачи после создания); состояние вида несёт
   * его значением `focus: 'first-step'`, поэтому восстановление раскладки
   * его не повторяет.
   */
  openTask: (id: string, options?: { leaf?: WorkspaceLeaf, focusFirstStep?: boolean }) => void
  /** Открывает файл как вид задачи в выбранном листе по правилам вкладок. */
  openTaskFile: (path: string, options?: { leaf?: WorkspaceLeaf, focusFirstStep?: boolean }) => void
  /** Открывает сводку (одна вкладка на окно); статус — вкладка статуса при первом открытии. */
  openSummary: (options?: { status?: TaskStatus }) => void
  /** «Как markdown»: помечает вкладку и переводит её в редактор с тем же файлом. */
  openMarkdown: (leaf: WorkspaceLeaf, path: string) => void
  /** Новая задача: окно поверх сводки открывает плагин (§2.5). */
  openNewTask: () => void
  /** Локальный граф с центром на файле задачи (ADR 0013). */
  openLocalGraph: (taskId: string) => void
  /** Глобальный граф — штатная команда `graph:open` Obsidian. */
  openGlobalGraph: () => void
}

/** Тип вида на листе: у листа без вида — null. */
function viewTypeOf(leaf: WorkspaceLeaf): string {
  return leaf.view.getViewType()
}

/** Файл листа из состояния вида: у файловых видов state.file — путь. */
function fileOfLeaf(leaf: WorkspaceLeaf): string | null {
  const file = leaf.getViewState().state?.file
  return typeof file === 'string' ? file : null
}

/** Лист вида задачи с этим файлом: повторный переход ничего не меняет. */
function leafWithTaskFile(app: App, path: string): WorkspaceLeaf | null {
  let found: WorkspaceLeaf | null = null
  app.workspace.iterateAllLeaves((leaf) => {
    if (found !== null)
      return
    if (viewTypeOf(leaf) === VIEW_TYPE_TASK && fileOfLeaf(leaf) === path)
      found = leaf
  })
  return found
}

/** Лист сводки: одна вкладка на окно. */
function leafWithSummary(app: App): WorkspaceLeaf | null {
  let found: WorkspaceLeaf | null = null
  app.workspace.iterateAllLeaves((leaf) => {
    if (found === null && viewTypeOf(leaf) === VIEW_TYPE_SUMMARY)
      found = leaf
  })
  return found
}

/**
 * Лист для вида задачи по правилам вкладок: открытая вкладка с этим файлом,
 * лист из опций, активный вид задачи, новый таб. Открытая вкладка уже
 * активирована — смены состояния ей не нужно.
 */
function taskLeaf(app: App, path: string, optionLeaf?: WorkspaceLeaf): { leaf: WorkspaceLeaf, alreadyOpen: boolean } {
  const openLeaf = leafWithTaskFile(app, path)
  if (openLeaf !== null) {
    app.workspace.setActiveLeaf(openLeaf)
    return { leaf: openLeaf, alreadyOpen: true }
  }

  if (optionLeaf !== undefined)
    return { leaf: optionLeaf, alreadyOpen: false }

  const active = app.workspace.activeLeaf
  if (active !== null && viewTypeOf(active) === VIEW_TYPE_TASK)
    return { leaf: active, alreadyOpen: false }

  return { leaf: app.workspace.getLeaf('tab'), alreadyOpen: false }
}

export function createNavigator(deps: NavigatorDeps): TaskNavigator {
  const { app, interceptor } = deps

  function openTaskFile(path: string, options?: { leaf?: WorkspaceLeaf, focusFirstStep?: boolean }): void {
    const { leaf, alreadyOpen } = taskLeaf(app, path, options?.leaf)
    // Пометка «Как markdown» снимается: файл снова открывается видом задачи.
    interceptor.forgetMarkdownChoice(leaf)
    if (alreadyOpen) {
      // Повторный переход ничего не меняет: вкладка активируется как есть.
      return
    }

    // Запрос фокуса — значение в состоянии вида: восстановление раскладки
    // его не повторяет (getState вида его не пишет).
    const focus = options?.focusFirstStep === true ? { focus: 'first-step' } : {}
    void leaf.setViewState({ type: VIEW_TYPE_TASK, state: { file: path, ...focus }, active: true })
  }

  return {
    openTask(id, options) {
      const path = deps.taskPath(id)
      if (path !== null)
        openTaskFile(path, options)
    },

    openTaskFile,

    openSummary(options) {
      const openLeaf = leafWithSummary(app)
      if (openLeaf !== null) {
        // Одна вкладка на окно: повторный переход ничего не меняет —
        // фильтры и скролл сводки остаются как были.
        app.workspace.setActiveLeaf(openLeaf)
        return
      }

      const status = options?.status
      void app.workspace.getLeaf('tab').setViewState({
        type: VIEW_TYPE_SUMMARY,
        state: status === undefined ? {} : { status },
        active: true,
      })
    },

    openMarkdown(leaf, path) {
      interceptor.rememberMarkdownChoice(leaf)
      void leaf.setViewState({ type: 'markdown', state: { file: path }, active: true })
    },

    openNewTask() {
      // Исполнение у плагина: он знает открытые сводки и запрос до создания вкладки.
      deps.onNewTask?.()
    },

    openLocalGraph(taskId) {
      const path = deps.taskPath(taskId)
      if (path === null)
        return

      void app.workspace.getLeaf('tab').setViewState({ type: 'localgraph', state: { file: path }, active: true })
    },

    openGlobalGraph() {
      executeCommandById(app, 'graph:open')
    },
  }
}
