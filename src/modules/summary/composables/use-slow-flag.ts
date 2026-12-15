import type { Ref, WatchSource } from 'vue'
import type { TimerClock } from '@/shared/lib/clock'
import { readonly, ref, watch } from 'vue'
import { realTimerClock } from '@/shared/lib/clock'

/**
 * Видимость «медленного» состояния (дизайн §2.2 п. 8): флаг взводится,
 * только когда источник активен дольше порога — скелет сводки не мелькает
 * при быстрой загрузке, — и снимается сразу, как только источник гаснет.
 * Часы инжектируются (AGENTS.md: время в тестах инжектируется), приложение
 * использует настоящие.
 */
export function useSlowFlag(
  source: WatchSource<boolean>,
  delayMs: number,
  clock: TimerClock = realTimerClock,
): Readonly<Ref<boolean>> {
  const visible = ref(false)

  let timer: unknown

  watch(source, (active) => {
    clock.clearTimeout(timer)

    if (active) {
      timer = clock.setTimeout(() => {
        visible.value = true
      }, delayMs)
    }
    else {
      visible.value = false
    }
    // Синхронно: порог держит сам таймер, а гаснущая загрузка должна
    // снимать флаг немедленно, без очереди отрисовки.
  }, { immediate: true, flush: 'sync' })

  return readonly(visible)
}
