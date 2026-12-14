import { inject } from 'vue'
import { PORTAL_TARGET_KEY } from '@/views/portal'

/**
 * Селектор контейнера порталов вида (`src/views/portal.ts`): reka-ui
 * монтирует подложки и содержимое (диалог, меню, поповер) через
 * `document.querySelector`, и без портала в контейнер всё уходит в body —
 * за пределы области стилей `.taskcontext` (ADR 0012). Вне вида компонента
 * не существует — отсутствие контейнера ошибка проводки, а не состояние.
 */
export function usePortalTarget(): string {
  const target = inject(PORTAL_TARGET_KEY)

  if (target === undefined)
    throw new Error('taskcontext: портал вне вида — контейнер не задан')

  return target
}
