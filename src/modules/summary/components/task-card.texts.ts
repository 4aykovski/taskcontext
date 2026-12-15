import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'
import { formatTimestamp } from '@/shared/lib/dates'

/** Тексты карточки задачи (дизайн §4) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Бейдж эпика. */
  epic: { ru: 'Эпик', en: 'Epic' },
  /** У задачи в работе шаг ещё не назван. */
  noStep: { ru: 'Шаг не назван', en: 'Step not named yet' },
} satisfies Record<string, BilingualText>

/** Строка завершённой задачи: «Завершена 10 дек» / «Completed Dec 10». */
export function completedLine(completedAt: string, locale: Locale): string {
  const date = formatTimestamp(completedAt, locale)
  return resolveText({ ru: `Завершена ${date}`, en: `Completed ${date}` }, locale)
}

/** Строка задачи в архиве: «В архиве с 10 дек» / «Archived since Dec 10». */
export function archivedLine(archivedAt: string, locale: Locale): string {
  const date = formatTimestamp(archivedAt, locale)
  return resolveText({ ru: `В архиве с ${date}`, en: `Archived since ${date}` }, locale)
}

/** Подсказка и подпись счётчика связей: «Связей: 2» / «Relations: 2». */
export function relationsLabel(count: number, locale: Locale): string {
  return resolveText({ ru: `Связей: ${count}`, en: `Relations: ${count}` }, locale)
}

/** Подсказка и подпись времени изменения: «Изменено 25 минут назад» / «Updated 25 minutes ago». */
export function updatedLabel(full: string, locale: Locale): string {
  return resolveText({ ru: `Изменено ${full}`, en: `Updated ${full}` }, locale)
}
