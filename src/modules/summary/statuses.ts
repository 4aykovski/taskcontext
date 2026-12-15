import type { TaskStatus } from '@/model'
import type { TaskStatusCounts } from '@/shared/data'

/** Строка таблицы статусов: значение, подпись и класс точки состояния. */
export interface StatusMeta {
  value: TaskStatus
  label: string
  /** Единственное число для инспектора графа: «В работе» / «Завершена» / «В архиве». */
  single: string
  /** Класс точки состояния рядом с подписью (§2.2 п. 2). */
  dot: string
  /** Подпись в мета-строке карточки связи: «завершена» / «в архиве». */
  meta: string
}

/**
 * Единая таблица статусов: подписи, точки и мета-подписи вкладок сводки,
 * счётчиков профиля сводки и карточек связей не должны расходиться.
 */
export const STATUS_BY_VALUE: Record<TaskStatus, StatusMeta> = {
  // Термин статуса — из глоссария: «В работе» (не «активная»).
  active: { value: 'active', label: 'В работе', single: 'В работе', dot: 'bg-primary', meta: '' },
  completed: { value: 'completed', label: 'Завершённые', single: 'Завершена', dot: 'bg-success', meta: 'завершена' },
  archived: { value: 'archived', label: 'Архив', single: 'В архиве', dot: 'bg-fg-3', meta: 'в архиве' },
}

/** Статусы в порядке дизайна (§2.2 п. 2). */
export const STATUS_TABS: readonly StatusMeta[] = [
  STATUS_BY_VALUE.active,
  STATUS_BY_VALUE.completed,
  STATUS_BY_VALUE.archived,
]

/** Счётчик статуса из ответа списка; до первого ответа — ноль. */
export function statusCountOf(counts: TaskStatusCounts | null, value: TaskStatus): number {
  return counts?.[value] ?? 0
}
