import type { Ref } from 'vue'
import { readonly, ref, watch } from 'vue'
import { getSafeStorage } from '@/shared/lib/safe-storage'

/** Ключ вида секции шагов: «Журнал» или «Цепочка». */
const STORAGE_KEY = 'taskcontext.task.steps'

/** Виды секции шагов: журнал — по умолчанию, цепочка — по выбору. */
export type StepsView = 'journal' | 'chain'

const VIEWS: readonly StepsView[] = ['journal', 'chain']

const DEFAULT_VIEW: StepsView = 'journal'

/** Хранилище состояния: подмножество контракта localStorage (для подставок). */
export type StepsViewStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Читает сохранённый вид; неизвестное или повреждённое значение даёт умолчание. */
function loadView(storage: StepsViewStorage | null): StepsView {
  if (!storage)
    return DEFAULT_VIEW

  const raw = storage.getItem(STORAGE_KEY)

  return VIEWS.includes(raw as StepsView) ? raw as StepsView : DEFAULT_VIEW
}

/** Что читает секция шагов: выбранный вид и писатель. */
export interface StepsViewHandle {
  /** Выбранный вид, только для чтения. */
  view: Readonly<Ref<StepsView>>
  /** Переключает вид и сразу пишет выбор в хранилище. */
  setView: (view: StepsView) => void
}

/**
 * Состояние вида шагов на уровне модуля (правило AGENTS.md: состояние,
 * которое переживает уход со страницы, живёт в модуле и отдаётся через
 * `readonly`). Хранилище инжектится — `getSafeStorage()` в приложении,
 * подставка в тестах; недоступное хранилище переводит выбор в память.
 */
export function createStepView(storage: StepsViewStorage | null = getSafeStorage()): StepsViewHandle {
  const view = ref<StepsView>(loadView(storage))

  if (storage) {
    // Синхронно: хранилище не должно отстать от клика, даже если вкладку
    // закрыли сразу после переключения.
    watch(view, (value) => {
      try {
        storage.setItem(STORAGE_KEY, value)
      }
      catch {
        // Переполнение/запрет записи не ломает выбор — он живёт в памяти.
      }
    }, { flush: 'sync' })
  }

  /** Переключает вид секции шагов. */
  function setView(next: StepsView): void {
    view.value = next
  }

  return { view: readonly(view) as Readonly<Ref<StepsView>>, setView }
}

/** Единственный экземпляр приложения: вид шагов общий для всех задач. */
const handle: StepsViewHandle = createStepView()

/** Вид секции шагов для страницы: чтение через `readonly`, писатель рядом. */
export function useStepView(): StepsViewHandle {
  return handle
}
