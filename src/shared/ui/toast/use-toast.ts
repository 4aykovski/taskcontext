import type { TimerClock } from '@/shared/lib/clock'
import { readonly, ref } from 'vue'
import { realTimerClock } from '@/shared/lib/clock'

/** Действие тоста: подпись кнопки (например, «Отменить») и колбэк. */
export interface ToastAction {
  label: string
  action: () => void
}

/** Тост на экране: сообщение и, если задано, действие. */
export interface ToastView {
  message: string
  actionLabel: string | null
  onAction: (() => void) | null
}

/** Длительность показа по умолчанию (дизайн §3.3): 5 секунд. */
export const TOAST_DURATION_MS = 5000

// Часы тоста: приложение использует настоящие, тесты подменяют через
// `setToastClock` (AGENTS.md: время в тестах инжектируется).
let clock: TimerClock = realTimerClock

/** Подменяет часы тоста; без аргумента возвращает настоящие. */
export function setToastClock(substitute: TimerClock = realTimerClock): void {
  clock = substitute
}

// Состояние модульное, одно на приложение (дизайн §3.3: одна штука на
// экране): регион монтируется в `AppLayout`, показывать можно из любого
// места, состояние переживает уход со страницы.
const view = ref<ToastView | null>(null)
let timer: unknown = null

function clearTimer(): void {
  if (timer !== null) {
    clock.clearTimeout(timer)
    timer = null
  }
}

/**
 * Показывает тост: новый заменяет прежний, таймер перезапускается.
 * Длительность инжектируется третьим аргументом (по умолчанию 5 секунд),
 * планировщик — часами `setToastClock`.
 */
export function showToast(message: string, action?: ToastAction, durationMs: number = TOAST_DURATION_MS): void {
  clearTimer()
  view.value = { message, actionLabel: action?.label ?? null, onAction: action?.action ?? null }
  timer = clock.setTimeout(() => {
    view.value = null
    timer = null
  }, durationMs)
}

/** Убирает тост без исполнения действия. */
export function hideToast(): void {
  clearTimer()
  view.value = null
}

/**
 * Тост-система приложения (дизайн §3.3): `readonly`-состояние для рендера,
 * `hide` и `runAction` для региона. Действие исполняется ровно один раз:
 * тост уходит перед колбэком. Показ из любого места — модульный
 * `showToast`.
 */
export function useToast() {
  function runAction(): void {
    const onAction = view.value?.onAction
    if (!onAction)
      return
    hideToast()
    onAction()
  }

  return { toast: readonly(view), hide: hideToast, runAction }
}
