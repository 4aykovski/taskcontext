import type { Ref } from 'vue'
import type { TaskCard } from '@/model'
import type { TaskListParams, TaskStatusCounts } from '@/shared/data'
import { readonly, ref, shallowRef, watch } from 'vue'
import { collectAllPages } from '@/shared/lib/paged'
import { useSummaryNumbers } from './use-summary-numbers'

/** Размер страницы: шлюз отдаёт по 50 (§7.3), сводка догружает до total. */
const PAGE_SIZE = 50

/** Активные задачи свежим изменением — состояние по умолчанию. */
const DEFAULT_PARAMS: TaskListParams = { status: 'active', sort: 'updated' }

/**
 * Источник параметров страницы: готовый объект (не меняется) или
 * функция-геттер, читающая реактивное состояние вида, — смена вкладки,
 * сортировки или фильтров перезапускает загрузку.
 */
export type ParamsSource = TaskListParams | (() => TaskListParams)

/** Ответ одной страницы списка: карточки, честный total и счётчики. */
export interface TaskListResponse {
  items: TaskCard[]
  total: number
  counts: TaskStatusCounts
}

/** Загружает одну страницу списка: шлюз вида; подставная функция в тестах. */
export type ListLoader = (params: TaskListParams) => Promise<TaskListResponse>

/** Что читает страница сводки: данные, состояния и перезапуск загрузки. */
export interface SummaryTasks {
  /** Все карточки статуса: собранные страницы подряд. */
  items: Readonly<Ref<readonly TaskCard[]>>
  /** Общее число задач под фильтрами из последнего ответа. */
  total: Readonly<Ref<number>>
  /** Счётчики трёх статусов владельца без учёта фильтров. */
  counts: Readonly<Ref<TaskStatusCounts | null>>
  /** Идёт загрузка хотя бы одной страницы. */
  pending: Readonly<Ref<boolean>>
  /** Причина падения, если загрузка не удалась. */
  error: Readonly<Ref<unknown>>
  /** Перезапускает загрузку с первой страницы. */
  reload: () => Promise<void>
}

interface UseSummaryTasksOptions {
  /** Параметры каждого запроса страницы: объект или реактивный источник. */
  params?: ParamsSource
  /** Загрузчик страницы — шлюз вида; подставка в тестах. */
  load: ListLoader
}

/**
 * Загружает список сводки: страницу 1 и затем сразу все следующие по 50,
 * пока собранное не догонит `total` (§7.3 — пейджера и бесконечной
 * прокрутки нет). Пустая страница при живом `total` останавливает цикл:
 * между страницами задачи могли удалиться, и гнаться за уплывшим числом
 * нечем. Смена реактивного источника параметров перезапускает загрузку;
 * первая — за `reload()` страницы. Ответ запуска, устаревшего к моменту
 * прихода, состояние не меняет: вкладка уже показывает свежий список.
 * Успешная загрузка отдаёт id карточек в память номеров сводки — в порядке сетки.
 */
export function useSummaryTasks(options: UseSummaryTasksOptions): SummaryTasks {
  const { params = DEFAULT_PARAMS, load } = options

  const items = shallowRef<TaskCard[]>([])
  const total = ref(0)
  const counts = shallowRef<TaskStatusCounts | null>(null)
  const pending = ref(false)
  const error = shallowRef<unknown>(null)

  /** Номер запуска загрузки: ответы устаревших запусков состояние не трогают. */
  let run = 0

  async function reload(): Promise<void> {
    const current = ++run
    pending.value = true
    error.value = null

    try {
      const base = typeof params === 'function' ? params() : params

      const collected = await collectAllPages<TaskCard, TaskListResponse>(
        page => load({ ...base, page, limit: PAGE_SIZE }),
        {
          isStale: () => current !== run,
          onPage: (response) => {
            counts.value = response.counts
          },
        },
      )

      // Пока страница была в полёте, параметры сменились и начался новый
      // запуск: этот устарел — ничего не пишем.
      if (collected === null)
        return

      items.value = collected.items
      total.value = collected.total
      useSummaryNumbers().remember(collected.items.map(task => task.id))
    }
    catch (cause) {
      // Падение устаревшего запуска не показывает чужую ошибку.
      if (current === run)
        error.value = cause
    }
    finally {
      if (current === run)
        pending.value = false
    }
  }

  // Реактивные параметры (вкладка, сортировка, фильтры) сами перезапускают
  // загрузку; обычный объект источников не имеет — watcher не нужен.
  if (typeof params === 'function') {
    watch(params, () => {
      void reload()
    })
  }

  // Настроение «только для чтения» даёт сам тип SummaryTasks: без глубокого
  // readonly() элементы остаются обычными карточками — v-for передаёт их
  // в пропсы без переприсваиваний и копий.
  return {
    items: items as Readonly<Ref<TaskCard[]>>,
    total: readonly(total),
    counts: readonly(counts),
    pending: readonly(pending),
    error: readonly(error),
    reload,
  }
}
