import type { ListLoader } from './composables/use-summary-tasks'
import type { Locale } from '@/model'
import type { TaskNavigator } from '@/navigation/navigator'
import type { TaskListParams } from '@/shared/data'
import { registerHotkeyCommand } from '@/modules/hotkeys/registry'
import { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } from '@/views/view-types'
import { numberDigit, SUMMARY_NUMBER_COUNT } from './card-number'
import { summaryListParams } from './composables/list-params'
import { createOpenSummaryNumber } from './composables/open-summary-number'
import { useSummaryNumbers } from './composables/use-summary-numbers'
import { useSummaryView } from './composables/use-summary-view'

/** Ряды цифровых клавиш (`KeyboardEvent.code`): нумпад равнозначен верхнему ряду. */
const DIGIT_ROWS = ['Digit', 'Numpad']

/**
 * Клавиша → номер задачи сводки (дизайн §3.5): цифры номера — из правила
 * номеров (`card-number.ts`: `0` — десятая), на верхнем ряду и на нумпаде.
 */
export const NUMBER_BY_CODE = new Map<string, number>(
  Array.from({ length: SUMMARY_NUMBER_COUNT }, (_, index) => index + 1).flatMap(
    number => DIGIT_ROWS.map((row): [string, number] => [`${row}${numberDigit(number)}`, number]),
  ),
)

/** Зависимости хоткея «задача из сводки»: шлюз и навигатор вида; подставки в тестах. */
export interface SummaryNumbersHotkeyDeps {
  navigator: TaskNavigator
  /** Загружает страницу списка — шлюз вида; подставка в тестах. */
  load: ListLoader
  /** Память номеров: подставка в тестах; по умолчанию — модульная память сводки. */
  numbers?: () => readonly string[]
  /** Запись свежего списка: подставка в тестах; по умолчанию — модульная память. */
  remember?: (ids: readonly string[]) => void
  /** Параметры вида: подставка в тестах; по умолчанию — состояние сводки. */
  params?: () => TaskListParams
  /** Язык тостов — язык Obsidian: вид сводки даёт `interfaceLocale`, тест — фиксированный. */
  locale: () => Locale
}

/**
 * Регистрирует хоткей «задача из сводки» реестра единого слушателя (§3.5,
 * решение 4): память номеров и параметры вида — модульные экземпляры сводки,
 * поэтому порядок хоткея совпадает с порядком сетки по построению. Цифры
 * действуют в обоих видах TaskContext — сводке и странице задачи (§3.5:
 * «с любого экрана», порядок держится до возврата на сводку); молчат в
 * редактируемых полях: у команды нет `inEditable`, правило «когда молчать»
 * одно на реестр. Снятие — закрытие вида сводки.
 */
export function registerSummaryNumbersHotkey(deps: SummaryNumbersHotkeyDeps): () => void {
  const openSummaryNumber = createOpenSummaryNumber({
    numbers: deps.numbers ?? (() => useSummaryNumbers().ids.value),
    remember: deps.remember ?? useSummaryNumbers().remember,
    params: deps.params ?? (() => summaryListParams(useSummaryView().state.value)),
    load: deps.load,
    locale: deps.locale,
  })

  return registerHotkeyCommand({
    id: 'open-summary-task',
    keys: [...NUMBER_BY_CODE.keys()],
    modifiers: 'primary',
    viewTypes: [VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK],
    run(navigator, event) {
      // К исполнению матчер пропускает только клавиши команды — код в таблице есть.
      void openSummaryNumber.open(navigator, NUMBER_BY_CODE.get(event.code)!)
    },
  })
}
