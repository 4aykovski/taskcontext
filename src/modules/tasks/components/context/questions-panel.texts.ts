import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'

/** Тексты вкладки «Вопросы» (дизайн §2.4.3) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Подпись поля нового вопроса. */
  composerLabel: { ru: 'Новый вопрос', en: 'New question' },
  /** Плейсхолдер поля нового вопроса. */
  composerPlaceholder: { ru: 'Что ещё нужно выяснить?', en: 'What else needs to be clarified?' },
  /** Кнопка добавления вопроса. */
  add: { ru: 'Добавить', en: 'Add' },
  /** Подсказка под полем нового вопроса. */
  composerHint: { ru: 'Enter — добавить вопрос', en: 'Enter — add a question' },
  /** Пустой список открытых вопросов. */
  empty: { ru: 'Открытых вопросов нет.', en: 'No open questions.' },
  /** Подсказка кружка открытого вопроса. */
  resolveAria: { ru: 'Отметить вопрос решённым', en: 'Mark the question resolved' },
  /** Подсказка кружка решённого вопроса. */
  reopenAria: { ru: 'Вернуть вопрос в открытые', en: 'Reopen the question' },
  /** Подсказка корзины вопроса. */
  removeAria: { ru: 'Удалить вопрос', en: 'Delete question' },
} satisfies Record<string, BilingualText>

/** Метка решённого вопроса: «решено 10 дек» / “resolved Dec 10”; без времени — просто «решено». */
export function resolvedLabel(resolvedAt: string | null, locale: Locale): string {
  return resolveText(
    resolvedAt === null
      ? { ru: 'решено', en: 'resolved' }
      : { ru: `решено ${resolvedAt}`, en: `resolved ${resolvedAt}` },
    locale,
  )
}

/** Заголовок свёрнутой группы решённых: «Решённые (3)» / “Resolved (3)”. */
export function resolvedGroup(count: number, locale: Locale): string {
  return resolveText({ ru: `Решённые (${count})`, en: `Resolved (${count})` }, locale)
}
