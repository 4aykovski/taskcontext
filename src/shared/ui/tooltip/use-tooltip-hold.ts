import type { Ref } from 'vue'
import type { TimerClock } from '@/shared/lib/clock'
import { getCurrentScope, onScopeDispose, ref } from 'vue'
import { realTimerClock } from '@/shared/lib/clock'

/** Нажатие на триггер: подсказке важен только тип указателя. */
export interface PointerPress {
  pointerType: string
}

/** Порог удержания до показа подсказки. */
export const HOLD_MS = 500

/** Управление подсказкой иконной кнопки на тач-указателях. */
export interface TooltipHold {
  /** Показывать ли подсказку. */
  open: Ref<boolean>
  /** `pointerdown` на триггере: старт удержания (касание или перо). */
  press: (event: PointerPress) => void
  /** `pointerup`/`pointercancel`/`pointerleave`: отмена невызревшего удержания. */
  release: () => void
  /** Был ли клик завершением удержания-подсказки; снимает метку. */
  consumeClick: () => boolean
  /** Закрыть подсказку и снять запланированное удержание. */
  close: () => void
}

/**
 * Удержание касания для подсказки (дизайн §2.4.1): Reka тач-наведение
 * игнорирует, поэтому подсказку иконной кнопки на тач-указателях
 * открывает долгое нажатие. Клик, завершивший такое удержание,
 * подавляется — показ подсказки не должен выполнить действие кнопки;
 * обычное касание подсказку не открывает и действие выполняет. Порог и
 * часы инжектируются (AGENTS.md: время в тестах инжектируется).
 */
export function useTooltipHold(options: { holdMs?: number, clock?: TimerClock } = {}): TooltipHold {
  const holdMs = options.holdMs ?? HOLD_MS
  const clock = options.clock ?? realTimerClock
  const open = ref(false)
  let handle: unknown = null
  // Подсказка открыта именно этим удержанием: следующий клик подавляется.
  let armed = false

  function cancelPending(): void {
    if (handle !== null) {
      clock.clearTimeout(handle)
      handle = null
    }
  }

  function press(event: PointerPress): void {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen')
      return
    armed = false
    cancelPending()
    handle = clock.setTimeout(() => {
      handle = null
      armed = true
      open.value = true
    }, holdMs)
  }

  function release(): void {
    cancelPending()
  }

  function consumeClick(): boolean {
    const wasArmed = armed
    armed = false
    return wasArmed
  }

  function close(): void {
    cancelPending()
    armed = false
    open.value = false
  }

  if (getCurrentScope())
    onScopeDispose(close)

  return { open, press, release, consumeClick, close }
}
