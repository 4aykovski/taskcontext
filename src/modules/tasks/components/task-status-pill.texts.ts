import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'

/** Тексты статусной таблетки блока фокуса (дизайн §2.4.1) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Задача в работе: без даты. */
  inProgress: { ru: 'В работе', en: 'In progress' },
  /** Завершённая задача без времени: время приходит почти всегда. */
  completed: { ru: 'Завершена', en: 'Completed' },
  /** Задача в архиве без времени архивации. */
  archived: { ru: 'В архиве', en: 'Archived' },
} satisfies Record<string, BilingualText>

/** Строка завершённой задачи: «Завершена 10 дек» / “Completed Dec 10”. */
export function completedLine(date: string, locale: Locale): string {
  return resolveText({ ru: `Завершена ${date}`, en: `Completed ${date}` }, locale)
}

/** Строка задачи в архиве: «В архиве с 10 дек» / “Archived since Dec 10”. */
export function archivedSince(date: string, locale: Locale): string {
  return resolveText({ ru: `В архиве с ${date}`, en: `Archived since ${date}` }, locale)
}
