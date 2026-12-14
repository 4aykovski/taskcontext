import type { ListLoader } from './use-summary-tasks'
import type { BilingualText, Locale } from '@/model'
import type { TaskNavigator } from '@/navigation/navigator'
import type { TaskListParams } from '@/shared/data'
import { resolveText } from '@/model'
import { plural } from '@/shared/lib/dates'
import { showToast } from '@/shared/ui/toast'
import { SUMMARY_NUMBER_COUNT } from '../card-number'

/** Тексты перехода по номеру (дизайн §3.5) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Тост: промах мимо всех номеров — задач в сводке нет вовсе. */
  empty: { ru: 'В сводке нет задач', en: 'The summary has no tasks' },
  /** Причина неудачи загрузки списка, если шлюз не объяснил сам. */
  listFailed: { ru: 'Не удалось загрузить список сводки', en: 'Failed to load the summary list' },
} satisfies Record<string, BilingualText>

/** Формы слова «задача» для счётчика тоста: русские три, английские две. */
const TASK_FORMS = {
  ru: { one: 'задача', few: 'задачи', many: 'задач' },
  en: { one: 'task', many: 'tasks' },
} as const

/** Зависимости перехода по номеру: в приложении — память, вид, шлюз и язык сводки. */
export interface OpenSummaryNumberDeps {
  /** Id карточек с номером — в порядке последнего показанного списка. */
  numbers: () => readonly string[]
  /** Запоминает id карточек свежего списка. */
  remember: (ids: readonly string[]) => void
  /** Параметры текущего вида сводки. */
  params: () => TaskListParams
  /** Загружает страницу списка: шлюз в приложении, подставка в тестах. */
  load: ListLoader
  /** Язык тостов — язык Obsidian: вид сводки даёт `interfaceLocale`, тест — фиксированный. */
  locale: () => Locale
}

/**
 * Тост о числе задач сводки (дизайн §3.3): какой номер ни нажми, задачи с
 * ним нет. По-русски 1 — «задача», 2–4 — «задачи», иначе «задач»; по-английски
 * 1 — «task», иначе «tasks»; число не больше десяти.
 */
export function summaryCountToast(count: number, locale: Locale): string {
  if (count === 0)
    return resolveText(TEXTS.empty, locale)

  const word = plural(count, locale, TASK_FORMS[locale])
  return resolveText(
    { ru: `В сводке всего ${count} ${word}`, en: `The summary has ${count} ${word}` },
    locale,
  )
}

/**
 * Переход к задаче сводки по номеру (дизайн §3.5): номер в памяти открывает
 * задачу без запроса, промах — одна загрузка начала списка с параметрами
 * вида, затем переход.
 */
export function createOpenSummaryNumber(deps: OpenSummaryNumberDeps) {
  const locale = deps.locale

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
        showToast(cause instanceof Error && cause.message !== '' ? cause.message : resolveText(TEXTS.listFailed, locale()))
        return
      }
      finally {
        loading = false
      }

      const ids = deps.numbers()
      id = ids[number - 1]

      if (id === undefined) {
        showToast(summaryCountToast(ids.length, locale()))
        return
      }
    }

    navigator.openTask(id)
  }

  return { open }
}
