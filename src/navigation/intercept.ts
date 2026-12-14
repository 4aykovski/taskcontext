import type { App, ViewState } from 'obsidian'
import { around } from 'monkey-around'
import { WorkspaceLeaf } from 'obsidian'
import { VIEW_TYPE_TASK } from '@/views/view-types'
import { isTaskPath } from './task-file'

/**
 * Перехват открытия файла (ADR 0011): обёртка `WorkspaceLeaf.setViewState`
 * через monkey-around подменяет тип вида для файлов с маркером
 * `taskcontext: task`. Работает для проводника, быстрого переключателя и
 * ссылок из других заметок — все они открывают файл через setViewState.
 *
 * Правило ADR: падать мягко. Если цель патча не нашлась (внутренности
 * Obsidian изменились), перехват не включается, заметки открываются
 * как обычно. Выбор «Как markdown» помнится на вкладке: помеченный leaf
 * перехват не трогает.
 */
export class OpenInterceptor {
  private app: App

  /** Снятие обёртки monkey-around; null — перехват не включён. */
  private uninstallPatch: (() => void) | null = null

  /** Вкладки, где пользователь выбрал «Как markdown»: перехват не действует. */
  private markdownLeaves = new WeakSet<WorkspaceLeaf>()

  constructor(app: App) {
    this.app = app
  }

  /** Включён ли перехват. */
  get installed(): boolean {
    return this.uninstallPatch !== null
  }

  /**
   * Ставит обёртку. Возвращает false, если цель не нашлась или патч упал:
   * открытие заметок тогда остаётся прежним.
   */
  install(): boolean {
    if (typeof WorkspaceLeaf.prototype.setViewState !== 'function') {
      console.warn('[taskcontext] WorkspaceLeaf.setViewState не найден — перехват открытия не включён')
      return false
    }

    try {
      this.uninstallPatch = around(WorkspaceLeaf.prototype, {
        setViewState: old => this.wrapSetViewState(old),
      })
    }
    catch (cause) {
      this.uninstallPatch = null
      console.warn('[taskcontext] Патч setViewState не удался — заметки открываются как обычно', cause)
      return false
    }

    return true
  }

  /** Снимает обёртку. Дальше заметки открываются как обычно. */
  uninstall(): void {
    this.uninstallPatch?.()
    this.uninstallPatch = null
  }

  /** Помечает вкладку выбором «Как markdown»: перехват её не трогает. */
  rememberMarkdownChoice(leaf: WorkspaceLeaf): void {
    this.markdownLeaves.add(leaf)
  }

  /** Снимает пометку: следующий переход к файлу снова откроет вид задачи. */
  forgetMarkdownChoice(leaf: WorkspaceLeaf): void {
    this.markdownLeaves.delete(leaf)
  }

  /** Обёртка setViewState: подменяет тип вида у файлов с маркером. */
  private wrapSetViewState(
    old: (viewState: ViewState, eState?: unknown) => Promise<void>,
  ): (viewState: ViewState, eState?: unknown) => Promise<void> {
    const app = this.app
    const markdownLeaves = this.markdownLeaves

    return function (this: WorkspaceLeaf, viewState: ViewState, eState?: unknown) {
      return old.call(this, rewriteViewState(app, markdownLeaves, this, viewState), eState)
    }
  }
}

/** Подменяет состояние вида, если открывается файл с маркером. */
function rewriteViewState(
  app: App,
  markdownLeaves: WeakSet<WorkspaceLeaf>,
  leaf: WorkspaceLeaf,
  viewState: ViewState,
): ViewState {
  if (viewState.type !== 'markdown')
    return viewState

  if (markdownLeaves.has(leaf))
    return viewState

  const path = viewState.state?.file
  if (typeof path !== 'string' || !isTaskPath(app, path))
    return viewState

  return {
    ...viewState,
    type: VIEW_TYPE_TASK,
    state: { file: path },
  }
}
