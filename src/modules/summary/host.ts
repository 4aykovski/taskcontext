import type { App } from 'obsidian'
import type { InjectionKey, ShallowRef } from 'vue'
import type { Locale, TaskStatus } from '@/model'
import type { TaskNavigator } from '@/navigation/navigator'
import type { BrokenTaskItem, TaskGateway } from '@/shared/data'
import { inject } from 'vue'

/**
 * Контекст страницы сводки, которым владеет вид (`src/views/summary-view.ts`)
 * — как `TaskPageHost` у страницы задачи: вид строит модель поверх шлюза и
 * навигатора плагина, страница и её компоненты читают всё из одного
 * контекста. Веб-версия передавала переходы через роутер и прямые вызовы
 * шлюза; здесь единственный шлюз живёт у плагина, а переходы — у навигатора.
 */
export interface SummaryPageHost {
  /** Приложение Obsidian: назначенные хоткеи профиля (`app.hotkeysManager`). */
  app: App

  /** Шлюз задач плагина: списки, фасеты, переходы статуса карточек. */
  gateway: TaskGateway

  /** Навигатор плагина: открытие карточки и файлов нарушенных задач. */
  navigator: TaskNavigator

  /** Язык текстов ошибок — язык Obsidian на момент показа. */
  locale: () => Locale

  /**
   * Вкладка статуса, заданная при первом открытии вида
   * (`navigator.openSummary({ status })`); null — вид открыт без статуса.
   */
  initialStatus: ShallowRef<TaskStatus | null>

  /** Нарушенные файлы из индекса: блок над сеткой, перечитывается по подписке. */
  broken: ShallowRef<BrokenTaskItem[]>

  /** Прокручиваемый контейнер вида: позиция возврата и проверка видимости карточки. */
  viewport: () => HTMLElement | null

  /**
   * Открывает файл нарушенной задачи «Как markdown» в новой вкладке:
   * сводка остаётся на месте, правка руками — единственный способ починки.
   */
  openBrokenFile: (path: string) => void

  /**
   * Окно новой задачи: страница регистрирует открытие модального окна,
   * вид зовёт его — в том числе из `plugin.openNewTask()` (команда и хоткей).
   */
  openNewTask: () => void

  /**
   * Вкладка сводки снова активна («← К сводке», команда, лента): страница
   * перезагружает список и возвращает скролл и фокус ухода (§2.1). Вид зовёт
   * на `active-leaf-change`, когда активным стал лист этой сводки.
   */
  restoreReturn: () => void

  /**
   * Действие перезагрузки страницы: его зовёт подписка на перестроение
   * индекса (шлюз `subscribeAll`) — список, счётчики и фасеты перечитываются
   * с защитой от гонок внутри самих загрузчиков.
   */
  setReloader: (run: (() => void) | null) => void

  /**
   * Действие возврата на сводку: его регистрирует страница; null — страница
   * ещё не смонтирована или уже размонтирована.
   */
  setReturnRestorer: (run: (() => void) | null) => void

  /**
   * Действие окна новой задачи: его регистрирует страница (модальное окно
   * живёт в ней), вид зовёт по `openNewTask` — команда плагина и пустое
   * состояние сводки.
   */
  setNewTaskOpener: (run: (() => void) | null) => void
}

/** Ключ контекста страницы сводки: его provides вид при монтировании. */
export const SUMMARY_HOST_KEY: InjectionKey<SummaryPageHost> = Symbol('taskcontext-summary-host')

/** Контекст страницы из внедрения; вне вида сводки не существует. */
export function useSummaryHost(): SummaryPageHost {
  const host = inject(SUMMARY_HOST_KEY)

  if (host === undefined)
    throw new Error('taskcontext: страница сводки вне вида — контекст не задан')

  return host
}
