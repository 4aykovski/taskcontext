import type { BilingualText } from '@/model'

/** Тексты вкладки «Заметки» (дизайн §2.4.3) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Пустая лента: что сюда попадает. */
  empty: {
    ru: 'Заметок нет. Сюда падает всё, что не помещается в шаг: наблюдения, идеи, подводные камни.',
    en: 'No notes yet. Everything that does not fit into a step lands here: observations, ideas, pitfalls.',
  },
  /** Тост после удаления записи. */
  deleted: { ru: 'Заметка удалена', en: 'Note deleted' },
  /** Отметка времени у изменённой записи. */
  editedMark: { ru: 'изменено', en: 'edited' },
  /** Подсказка иконной кнопки правки записи. */
  editAria: { ru: 'Изменить заметку', en: 'Edit note' },
  /** Подсказка иконной кнопки удаления записи. */
  removeAria: { ru: 'Удалить заметку', en: 'Delete note' },
  /** Имя поля правки записи для скринридера. */
  editTextAria: { ru: 'Текст заметки', en: 'Note text' },
  /** Кнопка отмены правки записи. */
  cancel: { ru: 'Отмена', en: 'Cancel' },
  /** Кнопка сохранения правки записи. */
  save: { ru: 'Сохранить', en: 'Save' },
  /** Подпись поля новой заметки. */
  composerLabel: { ru: 'Новая заметка', en: 'New note' },
  /** Плейсхолдер поля новой заметки. */
  composerPlaceholder: { ru: 'Напишите заметку', en: 'Write a note' },
  /** Кнопка добавления заметки. */
  add: { ru: 'Добавить', en: 'Add' },
} satisfies Record<string, BilingualText>
