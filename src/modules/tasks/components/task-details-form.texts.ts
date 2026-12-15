import type { BilingualText } from '@/model'

/** Тексты формы деталей задачи (дизайн §2.4.1) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Имя формы для скринридера. */
  formAria: { ru: 'Детали задачи', en: 'Task details' },
  /** Запасной текст ошибки без карты полей (сеть, 500). */
  saveFailed: { ru: 'Не удалось сохранить задачу', en: 'Failed to save the task' },
  /** Кнопка отмены правки. */
  cancel: { ru: 'Отмена', en: 'Cancel' },
  /** Кнопка сохранения. */
  save: { ru: 'Сохранить', en: 'Save' },
  /** Подпись кнопки, пока запрос идёт. */
  saving: { ru: 'Сохранение…', en: 'Saving…' },
} satisfies Record<string, BilingualText>
