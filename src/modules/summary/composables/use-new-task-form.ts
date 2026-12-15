import type { Ref } from 'vue'
import type { TaskFormValues } from '@/modules/tasks/composables/create-request'
import { ref, watch } from 'vue'

/** Пустые значения формы «Новой задачи»: все поля свободны. */
function emptyValues(): TaskFormValues {
  return { title: '', focus: '', category: '', tags: [], deadline: '' }
}

/** Опции формы: каркас дорабатывает открытие после сброса. */
export interface NewTaskFormOptions {
  /** Окно открылось: сброс выполнен, каркас ставит фокус в название (§2.5). */
  onOpen?: () => void
}

/**
 * Состояние формы «Новой задачи» (дизайн §2.5). Открытие окна управляемое
 * (`open` — модель родителя): reka-ui зовёт `update:open` только на своё
 * закрытие, поэтому сброс висит на смене `open` — форма пустая при каждом
 * открытии, откуда бы его ни открыли: команда, пустое состояние сводки,
 * повторное открытие после ошибки записи.
 */
export function useNewTaskForm(open: Ref<boolean>, options: NewTaskFormOptions = {}) {
  /** Значения формы; при открытии — пустые. */
  const values = ref<TaskFormValues>(emptyValues())

  /** Карта ошибок валидации по именам полей; null — ошибок нет. */
  const errors = ref<Record<string, string> | null>(null)

  /** Создание в полёте: кнопка «Создать» крутит индикатор (§3.1). */
  const submitting = ref(false)

  /** Сброс к пустой форме, без ошибок и полёта. */
  function reset(): void {
    values.value = emptyValues()
    errors.value = null
    submitting.value = false
  }

  watch(open, (next) => {
    if (!next)
      return
    reset()
    options.onOpen?.()
  })

  return { values, errors, submitting, reset }
}
