import type { WorkspaceLeaf } from 'obsidian'
import type { Task } from '@/model'
import type { TaskPageHost } from '@/modules/tasks/composables/page-host'
import type { TaskNavigator } from '@/navigation/navigator'
import type { TaskGateway } from '@/shared/data'
import { shallowRef } from 'vue'
import { NotFoundError } from '@/model'
import { registerHotkeyCommand } from '@/modules/hotkeys/registry'
import { BrokenTaskError } from '@/shared/data'
import { VIEW_TYPE_TASK } from './view-types'

/**
 * Состояние вида задачи без DOM (ADR 0011): подписка на шлюз по id файла,
 * ветвление «документ / не найдена / структура нарушена / ошибка загрузки»
 * и хоткей «Следующий шаг» реестра. Вид (`task-view.ts`) держит сырой
 * текст Obsidian и монтирует интерфейс; вся проверяемая логика — здесь.
 *
 * Адрес страницы — путь файла: `taskIdForPath` даёт id поверх индекса
 * шлюза, и подписка следует за id — переименование файла вид замечает
 * событием rename и переопределяет путь. Документ интерфейсу отдаёт только
 * шлюз: запись операции и правка руками в «Как markdown» приходят одной
 * подпиской, файл удалён — подписка зовёт с `null`, и вид переходит
 * в ветвление по текущему состоянию индекса.
 */

/** Зависимости модели: шлюз, навигатор и лист вида. */
export interface TaskViewModelDeps {
  gateway: TaskGateway
  navigator: TaskNavigator
  /** Лист вида: «Как markdown» открывает его же; тип нужен только подписи. */
  leaf: WorkspaceLeaf
  /** Активен ли лист вида сейчас: хоткей регистрируется только у активного. */
  isActive: () => boolean
}

export class TaskViewModel {
  private readonly deps: TaskViewModelDeps

  /** Документ задачи из подписки вида; null — документа нет. */
  readonly task = shallowRef<Task | null>(null)

  /** Документ грузится или перечитывается: страница показывает скелет. */
  readonly loading = shallowRef(true)

  /** Задача не найдена: файл удалён или путь — не задача. */
  readonly notFound = shallowRef(false)

  /** Нарушенная структура: перечень проблем из `BrokenTaskError`. */
  readonly broken = shallowRef<BrokenTaskError | null>(null)

  /** Ошибка загрузки, которую модель не ветвит: страница даёт «Повторить». */
  readonly loadError = shallowRef<unknown>(null)

  /** id открытой задачи; '' — пока не определён. */
  readonly taskId = shallowRef('')

  /** Путь файла задачи — адрес страницы. */
  readonly filePath = shallowRef('')

  /** Снятие подписки шлюза; null — подписки нет. */
  private unsubscribe: (() => void) | null = null

  /** id, на который оформлена подписка. */
  private subscribedId = ''

  /** Номер последнего запущенного перечитывания: поздние ответы мимо. */
  private refreshToken = 0

  /** Действие хоткея «Следующий шаг» — его регистрирует страница. */
  private nextStepRun: (() => void) | null = null

  /** Снятие регистрации хоткея; null — вкладка не активна. */
  private hotkeyUnregister: (() => void) | null = null

  /** Разовый запрос фокуса первого шага: его ставит вид из состояния вида. */
  private pendingFirstStepFocus = false

  /** Бегунок фокуса в строку первого шага: его регистрирует страница. */
  private firstStepFocusRun: (() => void) | null = null

  /** Контекст страницы задачи: строится один, вид provides его при монтировании. */
  private readonly pageHost: TaskPageHost

  constructor(deps: TaskViewModelDeps) {
    this.deps = deps
    this.pageHost = {
      task: this.task,
      loading: this.loading,
      notFound: this.notFound,
      broken: this.broken,
      loadError: this.loadError,
      taskId: this.taskId,
      filePath: this.filePath,
      leaf: deps.leaf,
      navigator: deps.navigator,
      gateway: deps.gateway,
      reload: () => this.refresh(),
      setNextStepRunner: (run) => {
        this.nextStepRun = run
      },
      setFirstStepFocusRunner: (run) => {
        this.firstStepFocusRun = run
      },
    }
  }

  /** Контекст страницы задачи: один объект на всю жизнь вида. */
  host(): TaskPageHost {
    return this.pageHost
  }

  /**
   * Разовый запрос из состояния вида (`focus: 'first-step'`, открытие
   * задачи после создания): первый приход документа уводит фокус в строку
   * первого шага; перечитывания и подписка фокус не повторяют.
   */
  requestFocusFirstStep(): void {
    this.pendingFirstStepFocus = true
  }

  /** Заголовок вкладки: название задачи, без документа — имя файла. */
  displayTitle(): string {
    const task = this.task.value
    if (task !== null)
      return task.title

    const path = this.filePath.value
    const name = path.split('/').pop() ?? ''
    return name.replace(/\.md$/, '')
  }

  /** Меняет путь файла (setState вида, rename) и перечитывает состояние. */
  async setPath(path: string): Promise<void> {
    this.filePath.value = path
    await this.refresh()
  }

  /**
   * Перечитывает состояние по пути: id поверх индекса, документ через
   * `getTask`, нарушенный файл — по ошибке чтения или по нарушенной записи
   * индекса (id не читается). Идентичность меняется — подписка
   * переоформляется. Позднее перечитывание мимо: к моменту ответа путь мог
   * смениться, и применяется только самое свежее.
   */
  async refresh(): Promise<void> {
    const token = ++this.refreshToken
    this.loading.value = true

    const path = this.filePath.value
    const id = path === '' ? null : this.deps.gateway.taskIdForPath(path)

    if (id !== this.subscribedId)
      this.resubscribe(id)

    if (id === null) {
      const item = this.deps.gateway.listBrokenTasks().find(candidate => candidate.path === path)
      if (token !== this.refreshToken)
        return

      if (item !== undefined) {
        this.showBroken(new BrokenTaskError(item))
      }
      else {
        this.showNotFound()
      }

      // Ветка тоже завершается терминальным состоянием: скелет «Загружаем
      // задачу…» не остаётся навсегда (удалённый или нечитаемый файл).
      this.loading.value = false
      return
    }

    this.taskId.value = id

    try {
      const doc = await this.deps.gateway.getTask(id)
      if (token !== this.refreshToken)
        return

      this.showTask(doc)
    }
    catch (cause) {
      if (token !== this.refreshToken)
        return

      if (cause instanceof BrokenTaskError) {
        this.showBroken(cause)
      }
      else if (cause instanceof NotFoundError) {
        this.showNotFound()
      }
      else {
        this.loadError.value = cause
        this.task.value = null
        this.broken.value = null
        this.notFound.value = false
      }
    }
    finally {
      if (token === this.refreshToken)
        this.loading.value = false
    }
  }

  /** Активность вкладки: хоткей «Следующий шаг» зарегистрирован только у активного вида. */
  setActive(active: boolean): void {
    if (active && this.hotkeyUnregister === null) {
      this.hotkeyUnregister = registerHotkeyCommand({
        id: 'next-step',
        keys: ['Enter', 'NumpadEnter'],
        modifiers: 'primary',
        viewTypes: [VIEW_TYPE_TASK],
        run: () => this.nextStepRun?.(),
      })
      return
    }

    if (!active && this.hotkeyUnregister !== null) {
      this.hotkeyUnregister()
      this.hotkeyUnregister = null
    }
  }

  /** Вид закрыт: подписка и хоткей снимаются, поздние перечитывания мимо. */
  dispose(): void {
    this.refreshToken += 1
    this.setActive(false)
    this.nextStepRun = null
    this.pendingFirstStepFocus = false
    this.firstStepFocusRun = null
    this.resubscribe(null)
  }

  /** Переоформляет подписку: id сменился или документа больше нет. */
  private resubscribe(id: string | null): void {
    this.unsubscribe?.()
    this.unsubscribe = null
    this.subscribedId = ''

    if (id === null) {
      this.taskId.value = ''
      return
    }

    this.subscribedId = id
    this.taskId.value = id
    this.unsubscribe = this.deps.gateway.subscribe(id, (task) => {
      // null — запись исчезла или испортилась: ветвление по индексу.
      if (task === null) {
        void this.refresh()
        return
      }

      this.showTask(task)
    })
  }

  private showTask(task: Task): void {
    this.task.value = task
    this.broken.value = null
    this.notFound.value = false
    this.loadError.value = null

    // Разовый запрос исполняется первым приходом документа и стирается:
    // подписка и перечитывание фокус не повторяют.
    if (this.pendingFirstStepFocus) {
      this.pendingFirstStepFocus = false
      this.firstStepFocusRun?.()
    }
  }

  private showNotFound(): void {
    this.task.value = null
    this.broken.value = null
    this.notFound.value = true
    this.loadError.value = null
  }

  private showBroken(error: BrokenTaskError): void {
    this.task.value = null
    this.broken.value = error
    this.notFound.value = false
    this.loadError.value = null
  }
}
