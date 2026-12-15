import type { BilingualText } from '@/model'

/** Тексты поля «Дедлайн» с календарём (дизайн §2.5) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Подпись поля. */
  label: { ru: 'Дедлайн', en: 'Deadline' },
  /** Пустое поле: приглашение выбрать дату. */
  placeholder: { ru: 'Выберите дату', en: 'Pick a date' },
  /** Имя диалога календаря для скринридера. */
  dialogAria: { ru: 'Выбор даты', en: 'Date picker' },
  /** Кнопка листания месяца назад. */
  prevMonth: { ru: 'Предыдущий месяц', en: 'Previous month' },
  /** Кнопка листания месяца вперёд. */
  nextMonth: { ru: 'Следующий месяц', en: 'Next month' },
  /** Кнопка «Очистить»: стереть дедлайн. */
  clear: { ru: 'Очистить', en: 'Clear' },
  /** Кнопка «Сегодня»: выбрать сегодняшний день. */
  today: { ru: 'Сегодня', en: 'Today' },
  /** Имя группы дней месяца для скринридера. */
  daysGroupAria: { ru: 'Дни месяца', en: 'Days of the month' },
} satisfies Record<string, BilingualText>
