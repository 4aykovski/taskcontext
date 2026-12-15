import type { ViewStateResult, WorkspaceLeaf } from 'obsidian'
import type { Ref } from 'vue'
import type { ViewMount } from './mount'
import type TaskContextPlugin from '@/main'
import type { TaskStatus } from '@/model'
import { ItemView } from 'obsidian'
import { readonly, ref } from 'vue'
import { resolveText } from '@/model'
import { SUMMARY_HOST_KEY } from '@/modules/summary/host'
import SummaryPage from '@/modules/summary/pages/SummaryPage.vue'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { mountViewScreen } from './mount'
import { SummaryViewModel } from './summary-view-model'
import { TEXTS } from './summary-view.texts'
import { VIEW_TYPE_SUMMARY } from './view-types'

/** Каркас монтируется с широкой раскладкой выключенной: у сводки одна колонка (§2.2), раскладка §2.4 — только у страницы задачи. */
const SUMMARY_WIDE: Readonly<Ref<boolean>> = readonly(ref(false))

/**
 * Вид сводки (ADR 0011): один на окно — `navigator.openSummary()` активирует
 * открытую вкладку или заводит новую. Состояние вида несёт только вкладку
 * статуса первого открытия (`state: { status }` от навигатора); выбор
 * вкладки, сортировки и фильтров переживает уход в хранилище состояния
 * сводки, скролл и фокус возврата — в памяти модуля. Живые обновления —
 * подписка модели на перестроение индекса шлюза (`summary-view-model.ts`).
 */
export class SummaryView extends ItemView {
  /** Состояние вида без DOM: подписка, нарушенные файлы, хоткей цифр. */
  private readonly model: SummaryViewModel

  /** Смонтированный каркас Vue; null — вид ещё не открыт. */
  private mountHandle: ViewMount | null = null

  /** Плагин: вид сводки регистрируется в нём для команды «Создать задачу». */
  private readonly plugin: TaskContextPlugin

  constructor(leaf: WorkspaceLeaf, plugin: TaskContextPlugin) {
    super(leaf)
    this.plugin = plugin

    if (plugin.gateway === null || plugin.navigator === null)
      throw new Error('taskcontext: вид сводки создан до загрузки шлюза плагина')

    // Регистрируется в плагине: команда «Создать задачу» открывает окно
    // в активной сводке через `requestNewTask()`.
    plugin.registerSummaryView(this)

    this.model = new SummaryViewModel({
      gateway: plugin.gateway,
      navigator: plugin.navigator,
      newTabLeaf: () => this.app.workspace.getLeaf('tab'),
      viewport: () => this.contentEl,
      app: this.app,
      locale: () => interfaceLocale(),
    })
  }

  /**
   * Окно новой задачи в этой сводке: зовёт плагин (`plugin.openNewTask()`),
   * когда активная вкладка — эта; действие зарегистрирует страница.
   */
  requestNewTask(): void {
    this.model.host().openNewTask()
  }

  override getViewType(): string {
    return VIEW_TYPE_SUMMARY
  }

  override getDisplayText(): string {
    // Префикс бренда не переводится (ADR 0008); подпись ставится при
    // загрузке на языке Obsidian — таблица в соседнем `summary-view.texts.ts`.
    return `TaskContext: ${resolveText(TEXTS.title, interfaceLocale())}`
  }

  override getIcon(): string {
    return 'layout-list'
  }

  /** Читает вкладку статуса из setViewState — навигатор передаёт `state: { status }`. */
  override async setState(state: unknown, result: ViewStateResult): Promise<void> {
    let status: unknown
    if (typeof state === 'object' && state !== null && 'status' in state)
      status = state.status

    if (typeof status === 'string' && ['active', 'completed', 'archived'].includes(status))
      this.model.initialStatus.value = status as TaskStatus

    await super.setState(state, result)
  }

  override async onOpen(): Promise<void> {
    // Интерфейс: корень с ROOT_CLASS монтирует `mountViewScreen`; сводка —
    // одна колонка до 1200px, широкой раскладки §2.4 у неё нет.
    const root = document.createElement('div')
    this.contentEl.appendChild(root)

    this.mountHandle = mountViewScreen(root, {
      screen: SummaryPage,
      wide: SUMMARY_WIDE,
      extend: (app) => {
        app.provide(SUMMARY_HOST_KEY, this.model.host())
      },
    })

    // Слежение и хоткей живут, пока вкладка открыта; запрос окна новой
    // задачи, оставленный до создания вкладки, исполняется здесь.
    this.model.start()
    if (this.plugin.consumePendingNewTask())
      this.model.host().openNewTask()

    // Возврат на сводку (§2.1): вкладка снова активна — страница
    // перезагружает список и возвращает скролл и фокус ухода. Первая
    // активация — само открытие: Obsidian после `onOpen()` запускает
    // `setState` и `setActiveLeaf`, и событие доходит сюда уже с
    // зарегистрированным обработчиком; страницу дважды перезагружать
    // нельзя — пропуск делает модель (`onActivated`).
    this.registerEvent(this.app.workspace.on('active-leaf-change', (active) => {
      if (active === this.leaf)
        this.model.onActivated()
    }))
  }

  override async onClose(): Promise<void> {
    this.model.dispose()
    this.mountHandle?.destroy()
    this.mountHandle = null
    this.plugin.unregisterSummaryView(this)
  }
}
