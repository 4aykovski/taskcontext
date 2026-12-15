import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'

/** Тексты вида «Журнал» (дизайн §2.4.2) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Пунктирная карточка черновика над логом. */
  draftCard: { ru: 'Шаг завершён — назовите следующий', en: 'Step completed — name the next one' },
  /** Заголовок плоского лога выполненных; слово не склоняется (решения §2 п.13). */
  doneHeading: { ru: 'Выполнено', en: 'Done' },
  /** Отметка времени завершаемого шага: полная форма — в подсказке. */
  justNow: { ru: 'сейчас', en: 'now' },
} satisfies Record<string, BilingualText>

/** Номер текущего шага в мета-строке: «Шаг 3» / “Step 3”. */
export function stepNumberLine(number: number, locale: Locale): string {
  return resolveText({ ru: `Шаг ${number}`, en: `Step ${number}` }, locale)
}

/** Метка времени старта в мета-строке: «начато 25 минут назад» / “started 25 minutes ago”. */
export function startedAt(label: string, locale: Locale): string {
  return resolveText({ ru: `начато ${label}`, en: `started ${label}` }, locale)
}
