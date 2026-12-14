import type { Ref } from 'vue'
import type { SummaryRestore } from './use-summary-view'

/** Что делает загрузка, у которой запроса возврата не было. */
export type WhenNoRestore = 'focus-title' | 'none'

/** Зависимости возврата на сводку: память ухода вида и действия страницы. */
export interface ReturnRestoreDeps {
  /** Отдаёт сохранённый уход один раз; после чтения память пуста. */
  takeRestore: () => SummaryRestore | null
  /** Возвращает уход в память ухода: падение загрузки запрос не тратит. */
  rememberLeave: (scrollY: number, taskId: string | null) => void
  /** Применение запроса после успешной загрузки: скролл и фокус (§2.1). */
  apply: (saved: SummaryRestore) => Promise<void> | void
  /** Фокус на заголовке экрана: открытие без запроса и падение загрузки. */
  focusTitle: () => void
}

/**
 * Возврат на сводку (дизайн §2.1): запрос возврата — скролл и карточка —
 * читается из памяти ухода ДО загрузки списка и применяется после ответа.
 * Порядок важен: чтение после ответа промахнулось бы мимо возврата, ради
 * которого загрузка началась, а возврат, случившийся, пока загрузка была
 * в полёте, был бы потрачен чужим чтением. Падение загрузки запрос не
 * тратит — он возвращается в память ухода, его применит «Повторить».
 */
export function createReturnRestore(deps: ReturnRestoreDeps) {
  return {
    /**
     * Читает запрос возврата, запускает загрузку и применяет запрос после
     * ответа. Без запроса решает `whenNoRestore`: открытие страницы ставит
     * фокус на заголовок (`focus-title`), повторная активация вкладки
     * сводки ничего не делает (`none`) — фоновой перезагрузке фокус
     * отбирать нельзя.
     */
    async load(
      error: Readonly<Ref<unknown>>,
      run: () => Promise<void>,
      whenNoRestore: WhenNoRestore = 'focus-title',
    ): Promise<void> {
      const saved = deps.takeRestore()
      await run()

      if (error.value) {
        if (saved !== null)
          deps.rememberLeave(saved.scrollY, saved.taskId)
        deps.focusTitle()
        return
      }

      if (saved === null) {
        if (whenNoRestore === 'focus-title')
          deps.focusTitle()
        return
      }

      await deps.apply(saved)
    },
  }
}
