import type { Ref } from 'vue'
import type { TaskStatus } from '@/model'
import type { TaskSort } from '@/shared/data'
import { computed, readonly, ref, watch } from 'vue'
import { getSafeStorage } from '@/shared/lib/safe-storage'

/** Ключ состояния сводки: статус, сортировка и фильтры одним куском. */
const STORAGE_KEY = 'taskcontext.summary'

/** Вид сводки по умолчанию: активные задачи свежим изменением, без фильтров. */
const DEFAULTS: Omit<SummaryView, 'tags'> = { status: 'active', sort: 'updated', category: null }

/** Свежие умолчания: массив тегов свой у каждого состояния — без общих ссылок. */
function freshDefaults(): SummaryView {
  return { ...DEFAULTS, tags: [] }
}

const STATUSES: readonly TaskStatus[] = ['active', 'completed', 'archived']
const SORTS: readonly TaskSort[] = ['updated', 'deadline']

/** Что пользователь выбрал на сводке и что должно пережить уход. */
export interface SummaryView {
  /** Вкладка статуса. */
  status: TaskStatus
  /** Порядок списка. */
  sort: TaskSort
  /** Выбранная категория; null — «Все». */
  category: string | null
  /** Выбранные теги, объединяются по «ИЛИ». */
  tags: string[]
}

/** Куда возвращать пользователя: позиция скролла и открытая им задача. */
export interface SummaryRestore {
  scrollY: number
  taskId: string | null
}

/** Хранилище состояния: подмножество контракта localStorage (для подставок). */
export type SummaryViewStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Читает сохранённый вид; битый JSON и неизвестные значения отбрасываются. */
function loadState(storage: SummaryViewStorage | null): SummaryView {
  if (!storage)
    return freshDefaults()

  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw)
      return freshDefaults()

    const parsed = JSON.parse(raw) as Partial<SummaryView>
    const status = STATUSES.includes(parsed.status as TaskStatus) ? parsed.status as TaskStatus : DEFAULTS.status
    const sort = SORTS.includes(parsed.sort as TaskSort) ? parsed.sort as TaskSort : DEFAULTS.sort
    const category = typeof parsed.category === 'string' && parsed.category.length > 0 ? parsed.category : null
    const tags = Array.isArray(parsed.tags) ? parsed.tags.filter((tag): tag is string => typeof tag === 'string' && tag.length > 0) : []

    return { status, sort, category, tags }
  }
  catch {
    // Битый JSON не должен ронять сводку — живём с умолчаниями.
    return freshDefaults()
  }
}

/** Что читает страница сводки: вид, писатели выбора и память возврата. */
export interface SummaryViewHandle {
  /** Выбранный вид, только для чтения. */
  state: Readonly<Ref<SummaryView>>
  /** Активны ли фильтры (категория или теги). */
  hasFilters: Readonly<Ref<boolean>>
  /** Переключает вкладку статуса. */
  setStatus: (status: TaskStatus) => void
  /** Переключает порядок списка. */
  setSort: (sort: TaskSort) => void
  /** Выбирает категорию; повторный клик по активной сбрасывает на «Все». */
  setCategory: (category: string | null) => void
  /** Переключает тег в наборе по «ИЛИ». */
  toggleTag: (tag: string) => void
  /** Чистит категорию и теги, не трогая статус и сортировку. */
  resetFilters: () => void
  /** Запоминает уход со сводки: скролл и, если ушёл в задачу, её id. */
  rememberLeave: (scrollY: number, taskId: string | null) => void
  /** Отдаёт сохранённый уход один раз; после чтения память пуста. */
  takeRestore: () => SummaryRestore | null
  /** Снимает память ухода: переход извне (командная строка) открывает вкладку сверху. */
  forgetRestore: () => void
}

/**
 * Состояние вида сводки на уровне модуля (правило AGENTS.md: состояние,
 * которое переживает уход со страницы, живёт в модуле и отдаётся через
 * `readonly`). Хранилище инжектится — `getSafeStorage()` в приложении,
 * подставка в тестах; недоступное хранилище переводит выбор в память.
 * Позиция скролла живёт только в памяти модуля: переживает уход со
 * страницы, не переживает перезагрузку.
 */
export function createSummaryView(storage: SummaryViewStorage | null = getSafeStorage()): SummaryViewHandle {
  const state = ref<SummaryView>(loadState(storage))
  const restore = ref<SummaryRestore | null>(null)

  if (storage) {
    // Синхронно: хранилище не должно отставать от выбора, даже если вкладку
    // закрывают сразу после клика.
    watch(state, (value) => {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(value))
      }
      catch {
        // Переполнение/запрет записи не ломают выбор — он живёт в памяти.
      }
    }, { deep: true, flush: 'sync' })
  }

  /** Переключает вкладку статуса. */
  function setStatus(status: TaskStatus): void {
    state.value = { ...state.value, status }
  }

  /** Переключает порядок списка. */
  function setSort(sort: TaskSort): void {
    state.value = { ...state.value, sort }
  }

  /** Выбирает категорию; повторный клик по активной сбрасывает на «Все». */
  function setCategory(category: string | null): void {
    state.value = { ...state.value, category: state.value.category === category ? null : category }
  }

  /** Переключает тег в наборе по «ИЛИ». */
  function toggleTag(tag: string): void {
    const tags = state.value.tags.includes(tag)
      ? state.value.tags.filter(kept => kept !== tag)
      : [...state.value.tags, tag]
    state.value = { ...state.value, tags }
  }

  /** Чистит категорию и теги, не трогая статус и сортировку. */
  function resetFilters(): void {
    state.value = { ...state.value, category: null, tags: [] }
  }

  /** Запоминает уход со сводки: скролл и, если ушёл в задачу, её id. */
  function rememberLeave(scrollY: number, taskId: string | null): void {
    restore.value = { scrollY, taskId }
  }

  /** Отдаёт сохранённый уход один раз; после чтения память пуста. */
  function takeRestore(): SummaryRestore | null {
    const saved = restore.value
    restore.value = null
    return saved
  }

  /** Снимает память ухода: переход извне открывает вкладку сверху, без чужого скролла. */
  function forgetRestore(): void {
    restore.value = null
  }

  const hasFilters = computed(() => state.value.category !== null || state.value.tags.length > 0)

  return {
    state: readonly(state) as Readonly<Ref<SummaryView>>,
    hasFilters: readonly(hasFilters),
    setStatus,
    setSort,
    setCategory,
    toggleTag,
    resetFilters,
    rememberLeave,
    takeRestore,
    forgetRestore,
  }
}

/** Единственный экземпляр приложения: сводка одна, состояние общее. */
const handle: SummaryViewHandle = createSummaryView()

/** Состояние вида сводки для страницы: чтение через `readonly`, писатели рядом. */
export function useSummaryView(): SummaryViewHandle {
  return handle
}
