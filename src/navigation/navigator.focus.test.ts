import type { App, ViewState, WorkspaceLeaf } from 'obsidian'
import type { OpenInterceptor } from './intercept'
import { describe, expect, it } from 'bun:test'
import { createNavigator } from './navigator'

/**
 * Разовый запрос фокуса первого шага в состоянии вида (открытие задачи
 * после создания): навигатор несёт `focus: 'first-step'` в состояние вида
 * задачи, а вид его исполняет. Состояние вида сериализуется Obsidian'ом,
 * поэтому запрос — значение, а не вызов: восстановление раскладки его не
 * повторяет (`getState` вида его не пишет).
 */

/** Лист с записью состояний: тест читает, что навигатор передал setViewState. */
class FakeLeaf {
  readonly viewStates: ViewState[] = []
  view = { getViewType: () => 'empty' }

  getViewState(): ViewState {
    return { type: this.view.getViewType(), state: {} }
  }

  async setViewState(state: ViewState): Promise<void> {
    this.viewStates.push(state)
    const type = state.type
    this.view.getViewType = () => type
  }
}

/** Рабочее пространство без открытых листов задач: каждый переход — новый таб. */
function makeApp(): { app: App, leaves: FakeLeaf[] } {
  const leaves: FakeLeaf[] = []
  const app = {
    workspace: {
      iterateAllLeaves: (_callback: (leaf: never) => unknown) => {},
      getLeaf: () => {
        const leaf = new FakeLeaf()
        leaves.push(leaf)
        return leaf as unknown as WorkspaceLeaf
      },
      setActiveLeaf: () => {},
      activeLeaf: null,
    },
  } as unknown as App

  return { app, leaves }
}

function makeNavigator(app: App): TaskNavigatorLike {
  return createNavigator({
    app,
    taskPath: id => (id === 'task-1' ? 'Задачи/Дизайн.md' : null),
    // Тесту перехода доступны только два метода перехвата: остальное —
    // внутренности monkey-around, до которых переход не дотягивается.
    interceptor: {
      forgetMarkdownChoice: () => {},
      rememberMarkdownChoice: () => {},
    } as unknown as OpenInterceptor,
  })
}

interface TaskNavigatorLike {
  openTask: (id: string, options?: { focusFirstStep?: boolean }) => void
}

describe('openTask: разовый фокус первого шага', () => {
  it('с focusFirstStep состояние вида несёт focus: «first-step»', async () => {
    const { app, leaves } = makeApp()

    makeNavigator(app).openTask('task-1', { focusFirstStep: true })

    expect(leaves[0]!.viewStates[0]?.state).toEqual({ file: 'Задачи/Дизайн.md', focus: 'first-step' })
  })

  it('без опции состояние вида прежнее — только файл', async () => {
    const { app, leaves } = makeApp()

    makeNavigator(app).openTask('task-1')

    expect(leaves[0]!.viewStates[0]?.state).toEqual({ file: 'Задачи/Дизайн.md' })
  })
})
