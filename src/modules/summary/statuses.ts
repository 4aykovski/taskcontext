import type { BilingualText, Locale, TaskStatus } from '@/model'
import type { TaskStatusCounts } from '@/shared/data'
import { resolveText } from '@/model'

/** Строка таблицы статусов: значение, подпись и класс точки состояния. */
export interface StatusMeta {
  value: TaskStatus
  /** Подпись вкладки сводки и счётчика профиля, на двух языках (ADR 0008). */
  label: BilingualText
  /** Единственное число для инспектора графа: «В работе» / «Завершена» / «В архиве». */
  single: BilingualText
  /** Класс точки состояния рядом с подписью (§2.2 п. 2). */
  dot: string
  /**
   * Подпись в мета-строке карточки связи: «завершена» / «в архиве»;
   * у задачи в работе мета-подписи нет.
   */
  meta: BilingualText | null
}

/**
 * Единая таблица статусов: подписи, точки и мета-подписи вкладок сводки,
 * счётчиков профиля сводки и карточек связей не должны расходиться.
 */
export const STATUS_BY_VALUE: Record<TaskStatus, StatusMeta> = {
  // Термин статуса — из глоссария: «В работе» (не «активная»).
  active: { value: 'active', label: { ru: 'В работе', en: 'In progress' }, single: { ru: 'В работе', en: 'In progress' }, dot: 'bg-primary', meta: null },
  completed: { value: 'completed', label: { ru: 'Завершённые', en: 'Completed' }, single: { ru: 'Завершена', en: 'Completed' }, dot: 'bg-success', meta: { ru: 'завершена', en: 'completed' } },
  archived: { value: 'archived', label: { ru: 'Архив', en: 'Archive' }, single: { ru: 'В архиве', en: 'Archived' }, dot: 'bg-fg-3', meta: { ru: 'в архиве', en: 'archived' } },
}

/** Статусы в порядке дизайна (§2.2 п. 2). */
export const STATUS_TABS: readonly StatusMeta[] = [
  STATUS_BY_VALUE.active,
  STATUS_BY_VALUE.completed,
  STATUS_BY_VALUE.archived,
]

/** Мета-подпись статуса для карточки связи на языке интерфейса; у «В работе» её нет. */
export function statusMetaText(value: TaskStatus, locale: Locale): string {
  const meta = STATUS_BY_VALUE[value].meta
  return meta === null ? '' : resolveText(meta, locale)
}

/** Счётчик статуса из ответа списка; до первого ответа — ноль. */
export function statusCountOf(counts: TaskStatusCounts | null, value: TaskStatus): number {
  return counts?.[value] ?? 0
}
