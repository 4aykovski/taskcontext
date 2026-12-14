import type { ListLoader } from './use-summary-tasks'
import type { TaskNavigator } from '@/navigation/navigator'
import type { TaskListParams } from '@/shared/data'
import { plural } from '@/shared/lib/dates'
import { showToast } from '@/shared/ui/toast'
import { SUMMARY_NUMBER_COUNT } from '../card-number'

/** Зависимости перехода по номеру: в приложении — память, вид и шлюз сводки. */
export interface OpenSummaryNumberDeps {
  /** Id карточек с номером — в порядке последнего показанного списка. */
  numbers: () => readonly string[]
  /** Запоминает id карточек свежего списка. */
  remember: (ids: readonly string[]) => void
  /** Параметры текущего вида сводки. */
  params: () => TaskListParams
  /** Загружает страницу списка: шлюз в приложении, подставка в тестах. */
  load: ListLoader
}

/** Причина неудачи загрузки списка для тоста, если шлюз не объяснил сам. */
const LIST_FAILED_MESSAGE = 'Не удалось загрузить список сводки'

/**
 * Тост о числе задач сводки (дизайн §3.3): какой номер ни нажми, задачи с
 * ним нет. 1 — «задача», 2–4 — «задачи», иначе «задач»; число не больше десяти.
 */
export function summaryCountToast(count: number): string {
  if (count === 0)
    return 'В сводке нет задач'

  const word = plural(count, 'задача', 'задачи', 'задач')
  return `В сводке всего ${count} ${word}`
}

/**
 * Переход к задаче сводки по номеру (дизайн §3.5): номер в памяти открывает
 * задачу без запроса, промах — одна загрузка начала списка с параметрами
 * вида, затем переход.
 */
export function createOpenSummaryNumber(deps: OpenSummaryNumberDeps) {
  /** Загрузка начала списка в полёте: повторный промах не запускает второго запроса. */
  let loading = false

  /** Загружает начало списка — карточки с номерами — и запоминает их id. */
  async function refresh(): Promise<void> {
    const response = await deps.load({ ...deps.params(), page: 1, limit: SUMMARY_NUMBER_COUNT })
    deps.remember(response.items.map(task => task.id))
  }

  /** Открывает задачу сводки с этим номером (10 — клавиша `0`); навигатор даёт слушатель хоткеев. */
  async function open(navigator: TaskNavigator, number: number): Promise<void> {
    let id = deps.numbers()[number - 1]

    if (id === undefined) {
      // Повторный промах во время запроса ничего не делает: ни запроса, ни
      // тоста — результат приносит первое нажатие.
      if (loading)
        return

      loading = true
      try {
        await refresh()
      }
      catch (cause) {
        // Причина — текст ошибки шлюза; память прежняя, следующее нажатие
        // пробует снова.
        showToast(cause instanceof Error && cause.message !== '' ? cause.message : LIST_FAILED_MESSAGE)
        return
      }
      finally {
        loading = false
      }

      const ids = deps.numbers()
      id = ids[number - 1]

      if (id === undefined) {
        showToast(summaryCountToast(ids.length))
        return
      }
    }

    navigator.openTask(id)
  }

  return { open }
}
