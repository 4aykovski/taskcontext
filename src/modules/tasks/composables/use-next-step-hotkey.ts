import type { StepDraftTarget } from './use-step-draft'
import type { Task } from '@/model'

/**
 * Хоткей «Следующий шаг» (дизайн §3.5): на странице задачи `Ctrl/⌘+Enter`
 * вне полей ввода приводит в строку следующего шага — как клик по кружку
 * текущего шага. Реестр знает типы видов вместо маршрутов: команда
 * действует только в виде задачи (`VIEW_TYPE_TASK`) и молчит в
 * редактируемых полях общим правилом слушателя плагина. Регистрацию ведёт
 * вид: команда живёт, пока вкладка активна, и в реестре она ровно одна на
 * момент нажатия.
 */

/** Снимок состояния страницы задачи в момент нажатия. */
export interface NextStepState {
  /** Документ открытой задачи; null — пока его нет. */
  task: Task | null
  /** Документ грузится: первая загрузка или перечитывание. */
  loading: boolean
  /** Документ не загрузился: страница показывает ошибку. */
  failed: boolean
  /** Открыта правка деталей: секция шагов не смонтирована. */
  editing: boolean
  /** Черновик завершения уже открыт. */
  pending: StepDraftTarget | null
  /** Завершение шага отправляется. */
  committing: boolean
}

/** Страница задачи, с которой работает команда. */
export interface NextStepHost {
  /** Состояние страницы на момент нажатия. */
  state: () => NextStepState
  /** Вход в черновик завершения — тот же, что клик по кружку. */
  start: (stepId: string) => Promise<void>
  /** Фокус в строку черновика «Следующий шаг…». */
  focusDraftInput: () => void
  /** Фокус в строку «Назовите первый шаг». */
  focusFirstStepInput: () => void
  /** Показывает секцию шагов; разрешается, когда она на экране. */
  revealSteps: () => Promise<void>
}

/** Решение по состоянию страницы: что делает команда. */
export type NextStepAction = 'none' | 'focus-draft' | 'focus-first' | 'start'

/**
 * Решение — чистая функция состояния: обходит проверки по порядку и
 * возвращает первое сработавшее.
 *
 * | Проверка по порядку                              | Действие      |
 * | ----------------------------------------------- | ------------- |
 * | задачи нет, грузится, не загрузилась, правка деталей | `none`    |
 * | статус не `active`                              | `none`        |
 * | `committing` — завершение отправляется          | `none`        |
 * | `pending` — черновик уже открыт                 | `focus-draft` |
 * | `steps` пуста                                   | `focus-first` |
 * | иначе                                           | `start`       |
 */
export function nextStepAction(state: NextStepState): NextStepAction {
  const { task } = state

  // Секции шагов нет на экране: документа нет, он в полёте или скрыт формой.
  if (!task || state.loading || state.failed || state.editing)
    return 'none'

  // Завершённая и архивная задача шагов не завершает — как и кружок.
  if (task.status !== 'active')
    return 'none'

  // Защиту от задвоения наследует поток черновика: пока ответ в полёте.
  if (state.committing)
    return 'none'

  if (state.pending)
    return 'focus-draft'

  return task.steps.length === 0 ? 'focus-first' : 'start'
}

/**
 * Действие хоткея страницы: его вид кладёт в команду реестра
 * (`Ctrl/⌘+Enter`, также нумпад), а команда действует только в виде
 * задачи и молчит в полях общим правилом слушателя плагина.
 */
export function createNextStepRunner(host: NextStepHost): () => void {
  /**
   * Читает состояние страницы, раскрывает секцию шагов и исполняет
   * решение. `start` — тот же вход, что кружок: машина сама ставит фокус
   * после кадра, её проверки остаются вторым рубежом. `focus-draft` вход
   * не зовёт: при открытом черновике машина выходит раньше и фокус не
   * ставит, поэтому фокус ставит сама команда.
   */
  async function execute(): Promise<void> {
    const state = host.state()
    const action = nextStepAction(state)

    if (action === 'none')
      return

    // Фокус в скрытую панель ничего не делает: сначала секция выходит на экран.
    await host.revealSteps()

    if (action === 'focus-draft')
      host.focusDraftInput()
    else if (action === 'focus-first')
      host.focusFirstStepInput()
    else if (state.task?.current_step)
      await host.start(state.task.current_step.id)
  }

  return () => void execute()
}
