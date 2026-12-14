import type { Ref } from 'vue'

/**
 * Что страница сводки делает после попытки загрузки списка: на успехе
 * возвращает скролл и фокус (§2.1); при падении сохранённый возврат не
 * тратится — его отдадут «Повторить» после успешной загрузки, а фокус
 * уходит на заголовок экрана. Ошибка читается из реактивного состояния
 * после завершения `reload()`, который гасит исключение сам.
 */
export async function afterListLoad(
  error: Readonly<Ref<unknown>>,
  restore: () => Promise<void> | void,
  focusTitle: () => void,
): Promise<void> {
  if (error.value) {
    focusTitle()
    return
  }

  await restore()
}
