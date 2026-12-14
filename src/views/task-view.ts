import type { ViewStateResult, WorkspaceLeaf } from 'obsidian'
import type { ViewMount } from './mount'
import type TaskContextPlugin from '@/main'
import { TextFileView, TFile } from 'obsidian'
import { ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { TASK_PAGE_HOST_KEY } from '@/modules/tasks/composables/page-host'
import { RELATIONS_DEPS } from '@/modules/tasks/composables/relations-deps'
import TaskPage from '@/modules/tasks/pages/TaskPage.vue'
import { ENTRY_POINT_TEXTS } from '@/navigation/entry-point-texts'
import { mountViewScreen } from './mount'
import { TaskViewModel } from './task-view-model'
import { VIEW_TYPE_TASK } from './view-types'
import { observeWideLayout } from './wide-layout'

/**
 * Вид задачи (ADR 0011): файловый вид `TextFileView`, одна вкладка на
 * файл. Состояние вида несёт путь файла — раскладка Obsidian
 * восстанавливает вид при перезапуске; сырой текст вид только держит
 * (`setViewData` — чтобы сохранение Obsidian при выгрузке осталось
 * безопасным), документ интерфейсу отдаёт шлюз через подписку модели
 * (`task-view-model.ts`). Кнопка в заголовке вида и кнопка нарушенной
 * страницы зовут `plugin.navigator.openMarkdown` — выбор «Как markdown»
 * и перевод вкладки живут в навигаторе тикета #11.
 */
export class TaskView extends TextFileView {
  /** Состояние вида без DOM: подписка, ветвление состояний, хоткей. */
  private readonly model: TaskViewModel

  /** Смонтированный каркас Vue; null — вид ещё не открыт. */
  private mountHandle: ViewMount | null = null

  /** Снятие подписки на ширину контейнера. */
  private wideDispose: (() => void) | null = null

  constructor(leaf: WorkspaceLeaf, plugin: TaskContextPlugin) {
    super(leaf)

    if (plugin.gateway === null || plugin.navigator === null)
      throw new Error('taskcontext: вид задачи создан до загрузки шлюза плагина')

    this.model = new TaskViewModel({
      gateway: plugin.gateway,
      navigator: plugin.navigator,
      leaf,
      isActive: () => this.app.workspace.activeLeaf === leaf,
    })
  }

  /** Снятие каркаса вида ведёт onClose: данных в самом виде нет. */
  override clear(): void {}

  override getViewType(): string {
    return VIEW_TYPE_TASK
  }

  override getDisplayText(): string {
    return this.model.displayTitle()
  }

  override getIcon(): string {
    return 'square-kanban'
  }

  /** Состояние вида для сериализации раскладки: путь файла. */
  override getState(): Record<string, unknown> {
    return { ...super.getState(), file: this.model.filePath.value || undefined }
  }

  /** Читает путь из setViewState — навигатор и перехват передают `state: { file }`. */
  override async setState(state: unknown, result: ViewStateResult): Promise<void> {
    let path: unknown
    let focus: unknown
    if (typeof state === 'object' && state !== null) {
      if ('file' in state)
        path = state.file
      if ('focus' in state)
        focus = state.focus
    }

    // Разовый запрос навигатора (`focus: 'first-step'`, открытие задачи
    // после создания): первый приход документа уводит фокус в строку
    // первого шага. Восстановление раскладки его не несёт.
    if (focus === 'first-step')
      this.model.requestFocusFirstStep()

    if (typeof path === 'string')
      await this.model.setPath(path)

    await super.setState(state, result)
  }

  /** Сырой текст для пути сохранения Obsidian: вид его не редактирует. */
  override setViewData(data: string, _clear: boolean): void {
    this.data = data
  }

  override getViewData(): string {
    return this.data
  }

  override async onOpen(): Promise<void> {
    if (this.model.filePath.value === '') {
      // Обходной путь: состояние могло не дойти до setState. Берём из leaf.
      const fromLeaf = this.leaf.getViewState().state?.file
      if (typeof fromLeaf === 'string')
        this.model.filePath.value = fromLeaf
    }

    // Тумблер заголовка вида: та же вкладка переключается на markdown,
    // пометка выбора и перевод — в навигаторе (ADR 0011). Подпись — на
    // языке Obsidian при загрузке: смена языка идёт перезапуском (ADR 0008).
    this.addAction('file-text', resolveText(ENTRY_POINT_TEXTS.openAsMarkdown, interfaceLocale()), () => {
      const path = this.model.filePath.value
      if (path !== '')
        this.model.host().navigator.openMarkdown(this.leaf, path)
    })

    // Интерфейс: корень с ROOT_CLASS монтирует `mountViewScreen`; порог
    // раскладки меряется по корню страницы — границе контейнерных
    // запросов внутри main без его полей (§2.4), не окна и не contentEl:
    // contentEl шире на поля main, и вкладки расходились бы с сеткой в
    // 1024–1071px.
    const root = document.createElement('div')
    this.contentEl.appendChild(root)

    const wide = ref(false)
    const host = this.model.host()
    const mountHandle = mountViewScreen(root, {
      screen: TaskPage,
      wide,
      extend: (app) => {
        app.provide(TASK_PAGE_HOST_KEY, host)

        // Вкладка «Связи» (#12): шлюз с операциями связей и навигатор
        // перехода к соседней задаче; интерфейс RelationNavigator —
        // минимальный, адаптер опускает опции листа.
        app.provide(RELATIONS_DEPS, {
          gateway: host.gateway,
          navigator: {
            openTask: (id: string) => host.navigator.openTask(id),
            openLocalGraph: (id: string) => host.navigator.openLocalGraph(id),
          },
        })
      },
    })

    // Граница смонтирована: раскладка стартует по её текущей ширине и
    // следует за изменениями наблюдателем; снятие — в onClose.
    this.mountHandle = mountHandle
    this.wideDispose = observeWideLayout(mountHandle.pageRoot, wide, ResizeObserver)

    // Правка файла руками в «Как markdown»: шлюз пересобирает индекс и
    // будит подписку сам; вид на событии лишь переопределяет идентичность
    // (id мог появиться, исчезнуть или смениться).
    this.registerEvent(this.app.vault.on('modify', (abstract) => {
      if (abstract instanceof TFile && abstract.path === this.model.filePath.value)
        void this.model.refresh()
    }))

    // Хоткей «Следующий шаг» слушает активный вид: команда реестра —
    // ровно одна, у активной вкладки.
    this.registerEvent(this.app.workspace.on('active-leaf-change', (active) => {
      this.model.setActive(active === this.leaf)
    }))
    this.model.setActive(this.app.workspace.activeLeaf === this.leaf)

    await this.model.refresh()
  }

  /** Файл переименован: путь — адрес страницы, подписка следует за id. */
  override async onRename(file: TFile): Promise<void> {
    super.onRename(file)
    await this.model.setPath(file.path)
  }

  override async onClose(): Promise<void> {
    this.model.dispose()
    this.mountHandle?.destroy()
    this.mountHandle = null
    this.wideDispose?.()
    this.wideDispose = null
  }
}
