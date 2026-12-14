import type { App, WorkspaceLeaf } from 'obsidian'
import type { Locale, TaskStatus } from '@/model'
import type { SummaryPageHost } from '@/modules/summary/host'
import type { TaskNavigator } from '@/navigation/navigator'
import type { BrokenTaskItem, IndexSubscriber, TaskGateway } from '@/shared/data'
import { shallowRef } from 'vue'
import { registerSummaryNumbersHotkey } from '@/modules/summary/hotkeys'

/**
 * Состояние вида сводки без DOM (ADR 0011): подписка на перестроение
 * индекса шлюза (`subscribeAll`), перечень нарушенных файлов и хоткей
 * «задача из сводки» реестра. Вид (`summary-view.ts`) монтирует интерфейс
 * и держит лист; вся проверяемая логика — здесь. Страница сводки
 * перезагружает список, счётчики и фасеты через зарегистрированное
 * `setReloader` действие — защита от гонок внутри самих загрузчиков.
 */

/** Зависимости модели: шлюз, навигатор и лист вида. */
export interface SummaryViewModelDeps {
  gateway: TaskGateway
  navigator: TaskNavigator
  /** Новая вкладка окна: файлы нарушенных задач открываются в ней, сводка остаётся. */
  newTabLeaf: () => WorkspaceLeaf
  /** Прокручиваемый контейнер вида: позиция возврата страницы сводки. */
  viewport: () => HTMLElement | null
  /** Приложение Obsidian: назначенные хоткеи профиля. */
  app: App
  /** Вкладка статуса от навигатора; null — вид открыт без статуса. */
  initialStatus?: TaskStatus | null
  /** Язык текстов ошибок — язык Obsidian (фабрика вида даёт `interfaceLocale`). */
  locale: () => Locale
}

export class SummaryViewModel {
  /** Нарушенные файлы из индекса: блок над сеткой сводки. */
  readonly broken = shallowRef<BrokenTaskItem[]>([])

  /** Вкладка статуса, заданная при первом открытии (`openSummary({ status })`). */
  readonly initialStatus = shallowRef<TaskStatus | null>(null)

  /** Действие перезагрузки страницы; null — страница ещё не смонтирована. */
  private reloader: (() => void) | null = null

  /** Действие возврата на сводку; null — страница ещё не смонтирована. */
  private returnRestorer: (() => void) | null = null

  /** Лист уже активен хоть раз: первая активация — само открытие вкладки. */
  private activated = false

  /** Снятие подписки на перестроение индекса; null — подписки нет. */
  private unsubscribeAll: (() => void) | null = null

  /** Снятие регистрации хоткея цифр; null — команды в реестре нет. */
  private unregisterHotkey: (() => void) | null = null

  /** Контекст страницы сводки: строится один, вид provides его при монтировании. */
  private readonly pageHost: SummaryPageHost

  private readonly deps: SummaryViewModelDeps

  constructor(deps: SummaryViewModelDeps) {
    this.deps = deps
    this.initialStatus.value = deps.initialStatus ?? null
    this.pageHost = {
      app: deps.app,
      gateway: deps.gateway,
      navigator: deps.navigator,
      locale: deps.locale,
      initialStatus: this.initialStatus,
      broken: this.broken,
      viewport: deps.viewport,
      openBrokenFile: path => this.openBrokenFile(path),
      openNewTask: () => this.newTaskOpener?.(),
      restoreReturn: () => this.restoreReturn(),
      setReloader: (run) => {
        this.reloader = run
      },
      setReturnRestorer: (run) => {
        this.returnRestorer = run
      },
      setNewTaskOpener: (run) => {
        this.newTaskOpener = run
      },
    }
  }

  /** Действие окна новой задачи: его регистрирует страница сводки. */
  private newTaskOpener: (() => void) | null = null

  /**
   * Вкладка сводки снова активна: страница перезагружает список и возвращает
   * скролл и фокус ухода (§2.1). До монтирования страницы действия нет —
   * активация вкладки проходит мимо.
   */
  restoreReturn(): void {
    this.returnRestorer?.()
  }

  /**
   * Лист сводки стал активен. Первая активация — само открытие вкладки:
   * Obsidian после `open()` → `onOpen()` запускает `setState` и
   * `setActiveLeaf`, и событие `active-leaf-change` доходит сюда уже с
   * зарегистрированным обработчиком. Страница только что загрузила список,
   * и реставрация дала бы вторую перезагрузку — поэтому она пропускается.
   * Каждая следующая — возврат на сводку (§2.1).
   */
  onActivated(): void {
    if (this.activated)
      this.restoreReturn()

    this.activated = true
  }

  /** Контекст страницы сводки: один объект на всю жизнь вида. */
  host(): SummaryPageHost {
    return this.pageHost
  }

  /**
   * Начинает слежение: подписка на перестроение индекса (перезагрузка
   * страницы и нарушенных файлов) и хоткей «задача из сводки». Вид зовёт
   * из `onOpen`; повторный запуск без `dispose` подписку не дублирует.
   */
  start(): void {
    if (this.unsubscribeAll === null) {
      const subscriber: IndexSubscriber = () => this.onIndexRebuilt()
      this.unsubscribeAll = this.deps.gateway.subscribeAll(subscriber)
    }

    if (this.unregisterHotkey === null) {
      this.unregisterHotkey = registerSummaryNumbersHotkey({
        navigator: this.deps.navigator,
        load: params => this.deps.gateway.listTasks(params),
        locale: this.deps.locale,
      })
    }
  }

  /** Вид закрыт: подписка, хоткей и действия страницы снимаются. */
  dispose(): void {
    this.unsubscribeAll?.()
    this.unsubscribeAll = null
    this.unregisterHotkey?.()
    this.unregisterHotkey = null
    this.reloader = null
    this.returnRestorer = null
    this.newTaskOpener = null
    this.activated = false
  }

  /**
   * Перестроение индекса: перечень нарушенных перечитывается сразу,
   * страница перезагружает список, счётчики и фасеты своим действием —
   * поздние ответы прежних запусков мимо (счётчики выпусков).
   */
  private onIndexRebuilt(): void {
    this.broken.value = this.deps.gateway.listBrokenTasks()
    this.reloader?.()
  }

  /**
   * Файл нарушенной задачи «Как markdown» (тикет #14): новая вкладка —
   * сводка остаётся на месте; пометка «Как markdown» и перевод вкладки
   * живут в навигаторе.
   */
  private openBrokenFile(path: string): void {
    this.deps.navigator.openMarkdown(this.deps.newTabLeaf(), path)
  }
}
