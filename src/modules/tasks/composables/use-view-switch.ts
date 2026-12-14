import type { Ref } from 'vue'
import type { TimerClock } from '@/shared/lib/clock'
import { readonly, ref } from 'vue'
import { realTimerClock } from '@/shared/lib/clock'

/**
 * Окно, в котором события, пришедшие после клика по переключателю вида,
 * считаются частью этой смены вида. События раскладываются по задачам
 * браузера (pointerdown, mousedown, focusout, click), поэтому окно —
 * короткий таймер, а не микротаска.
 */
export const VIEW_SWITCH_WINDOW_MS = 250

export interface ViewSwitchSuppression {
  /** Идёт ли сейчас подавление событий смены вида. */
  switching: Readonly<Ref<boolean>>

  /** Отмечает начало смены вида: следующий уход из поля — её часть. */
  mark: () => void

  /** true — событие пришло из клика по переключателю вида. */
  suppressed: () => boolean

  /** Снимает таймер (уход из секции). */
  dispose: () => void
}

/**
 * Подавление отмены черновика на смену вида (решения §2 п.15): клик по
 * переключателю уводит фокус из поля, и уход из пустого поля не должен
 * отменять черновик. Тот же флаг глушит и `commit` при непустом тексте —
 * смена вида черновик сохраняет, запросов и тостов нет. Часы инжектятся
 * (AGENTS.md): приложение использует настоящие, тесты — фейковые.
 */
export function createViewSwitchSuppression(
  clock: TimerClock = realTimerClock,
): ViewSwitchSuppression {
  const switching = ref(false)

  let timer: unknown = null

  function mark(): void {
    switching.value = true

    if (timer !== null)
      clock.clearTimeout(timer)

    timer = clock.setTimeout(() => {
      switching.value = false
      timer = null
    }, VIEW_SWITCH_WINDOW_MS)
  }

  function dispose(): void {
    if (timer !== null) {
      clock.clearTimeout(timer)
      timer = null
    }

    switching.value = false
  }

  return {
    switching: readonly(switching) as Readonly<Ref<boolean>>,
    mark,
    suppressed: () => switching.value,
    dispose,
  }
}
