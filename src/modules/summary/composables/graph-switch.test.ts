import { describe, expect, it } from 'bun:test'
import { createGraphSwitch } from './graph-switch'

/** Переключатель со счётчиком открытий графа. */
function makeSwitch() {
  const calls: string[] = []
  const graph = createGraphSwitch({ openGlobalGraph: () => calls.push('openGlobalGraph') })
  return { graph, calls }
}

describe('Переключатель «Сводка | Граф» (ADR 0013)', () => {
  it('выбор «Граф» открывает глобальный граф', () => {
    const { graph, calls } = makeSwitch()

    graph.select('graph')

    expect(calls).toEqual(['openGlobalGraph'])
  })

  it('выбор «Сводка» инертен — вкладка и так открыта', () => {
    const { graph, calls } = makeSwitch()

    graph.select('summary')

    expect(calls).toEqual([])
  })

  it('повторный выбор «Граф» снова зовёт навигатор — дедупликации нет', () => {
    const { graph, calls } = makeSwitch()

    graph.select('graph')
    graph.select('graph')

    expect(calls).toEqual(['openGlobalGraph', 'openGlobalGraph'])
  })
})
