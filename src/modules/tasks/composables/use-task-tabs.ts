import type { Ref } from 'vue'
import { readonly, ref, watch } from 'vue'

/**
 * Каркас вкладок страницы задачи (дизайн §2.4, §2.4.3): на узкой
 * раскладке вкладки «Шаги · контекстные», по умолчанию «Шаги»; на широкой
 * шаги живут в основной колонке, а панель показывает контекстные вкладки.
 * Логика выбора чистая: ширина приходит `Ref`-ом, поэтому смену раскладки
 * можно проверить без DOM. Список контекстных вкладок — данные: #29–#31
 * добавляют свои id, не трогая этот модуль.
 */

/** Одна вкладка панели; `count` — необязательный счётчик (например, открытые вопросы). */
export interface TaskTab {
  id: string
  label: string
  count?: number
}

/** Id вкладки шагов: она есть только в узкой раскладке. */
export const STEPS_TAB_ID = 'steps'

export interface TaskTabsHandle {
  /** Активная вкладка; на узкой может быть «Шаги», на широкой — только контекст. */
  active: Readonly<Ref<string>>
  /** Выбор вкладки; неизвестный id игнорируется. */
  setActive: (id: string) => void
}

/**
 * Создаёт состояние вкладок. На старте широкая раскладка открывает первую
 * контекстную вкладку, узкая — «Шаги». При переходе в узкую активной
 * становится «Шаги» (дизайн §2.4: «в узкой раскладке открываются шаги»),
 * при переходе в широкую — первая контекстная, если активна была «Шаги».
 * Ручной выбор контекстной вкладки смену раскладки переживает.
 */
export function createTaskTabs(
  wide: Readonly<Ref<boolean>>,
  contextIds: readonly string[],
): TaskTabsHandle {
  const firstContext = contextIds[0] ?? STEPS_TAB_ID

  const active = ref(wide.value ? firstContext : STEPS_TAB_ID)

  watch(wide, (isWide) => {
    if (isWide) {
      if (active.value === STEPS_TAB_ID)
        active.value = firstContext
    }
    else {
      active.value = STEPS_TAB_ID
    }
  }, { flush: 'sync' })

  function setActive(id: string): void {
    if (id !== STEPS_TAB_ID && !contextIds.includes(id))
      return

    active.value = id
  }

  return { active: readonly(active) as Readonly<Ref<string>>, setActive }
}
