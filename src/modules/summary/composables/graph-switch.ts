/**
 * Переключатель «Сводка | Граф» (дизайн §2.2 п. 1, ADR 0013): выбор «Граф»
 * открывает глобальный граф — команда `graph:open` за границей
 * `app-commands`, вкладка сводки остаётся открытой. Обратного
 * переключателя нет: граф — вкладка Obsidian, возврат — командой «Открыть
 * сводку» или щелчком по вкладке.
 */

/** Позиции переключателя: компонент живёт на сводке — «Сводка» текущая. */
export type GraphSwitchPosition = 'summary' | 'graph'

/** Действия переключателя без DOM: тестируются в `bun test`. */
export interface GraphSwitch {
  /** Выбор позиции: «Граф» — глобальный граф, «Сводка» — инертен. */
  select: (position: GraphSwitchPosition) => void
}

/** Повторный выбор «Граф» снова зовёт навигатор — дедупликации нет. */
export function createGraphSwitch(deps: { openGlobalGraph: () => void }): GraphSwitch {
  return {
    select(position) {
      if (position === 'graph')
        deps.openGlobalGraph()
    },
  }
}
