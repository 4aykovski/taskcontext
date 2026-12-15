import type { WorkspaceLeaf } from 'obsidian'
import type { InjectionKey, ShallowRef } from 'vue'
import type { Task } from '@/model'
import type { TaskNavigator } from '@/navigation/navigator'
import type { BrokenTaskError, TaskGateway } from '@/shared/data'
import { inject } from 'vue'

/**
 * Состояние страницы задачи, которым владеет вид (`src/views/task-view.ts`):
 * вид подписан на шлюз, читает файл и решает, чем страница занята, — а
 * страница задачи (`TaskPage`) и её компоненты читают всё из одного
 * контекста. Веб-версия передавала то же через маршрут (`route.params.id`)
 * и прямые вызовы шлюза; здесь адрес страницы — путь файла, а единственный
 * шлюз живёт у плагина.
 */
export interface TaskPageHost {
  /** Документ задачи из подписки вида; null — документа нет (загрузка, ошибка, нарушенный файл). */
  task: ShallowRef<Task | null>

  /** Первая загрузка документа идёт: страница показывает скелет. */
  loading: ShallowRef<boolean>

  /** Задача не найдена: файл удалён, id не читается, путь — не задача. */
  notFound: ShallowRef<boolean>

  /** Нарушенная структура: перечень проблем из `BrokenTaskError`; null — не нарушена. */
  broken: ShallowRef<BrokenTaskError | null>

  /** Ошибка загрузки, которую модель не ветвит: страница даёт «Повторить». */
  loadError: ShallowRef<unknown>

  /** id открытой задачи; '' — пока не определён. Роль `route.params.id` веб-версии. */
  taskId: ShallowRef<string>

  /** Путь файла задачи — адрес страницы; «Как markdown» открывает его. */
  filePath: ShallowRef<string>

  /** Лист вида: «Как markdown» переводит его же, проверки активности идут по нему. */
  leaf: WorkspaceLeaf

  /** Навигатор плагина: все переходы страницы, включая «← К сводке». */
  navigator: TaskNavigator

  /** Шлюз задач плагина: операции страницы и панелей. */
  gateway: TaskGateway

  /** Молчаливое перечитывание документа: конфликт — документ меняли в другом месте. */
  reload: () => Promise<void>

  /**
   * Действие хоткея «Следующий шаг»: страница регистрирует исполнение,
   * вид зовёт его, пока вкладка активна (хоткей слушает активный вид —
   * реестр получает ровно одну команду вида задачи на момент нажатия).
   */
  setNextStepRunner: (run: (() => void) | null) => void

  /**
   * Разовый фокус в строку первого шага (открытие задачи после создания,
   * `focusFirstStep` в навигаторе): страница регистрирует исполнение, вид
   * исполняет запрос при первом приходе документа.
   */
  setFirstStepFocusRunner: (run: (() => void) | null) => void
}

/** Ключ контекста страницы задачи: его provides вид при монтировании. */
export const TASK_PAGE_HOST_KEY: InjectionKey<TaskPageHost> = Symbol('taskcontext-task-page-host')

/** Контекст страницы из внедрения; вне вида страницы не существует. */
export function useTaskPageHost(): TaskPageHost {
  const host = inject(TASK_PAGE_HOST_KEY)

  if (host === undefined)
    throw new Error('taskcontext: страница задачи вне вида — контекст не задан')

  return host
}

/** Шлюз для компонентов страницы: те же операции, что звал веб-вариант напрямую. */
export function useTaskGateway(): TaskGateway {
  return useTaskPageHost().gateway
}
