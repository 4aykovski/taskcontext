import type { Locale } from '@/model'
import type { PluralForms } from '@/shared/lib/dates'
import { plural } from '@/shared/lib/dates'

/** Формы счётчика: у русского «1 выполнен», у остальных «выполнено» — правило трёх форм сведено к двум словам. */
export const DONE_FORMS: Record<Locale, PluralForms> = {
  ru: { one: 'выполнен', few: 'выполнено', many: 'выполнено' },
  en: { one: 'done', many: 'done' },
}

/**
 * Счётчик выполненных шагов в заголовке секции (решения оркестратора §2
 * п.4, дизайн §2.4.2): «1 выполнен», иначе «выполнено»; при нуле секция
 * прячет счётчик. Язык — явный параметр (ADR 0008), как у соседей
 * из `@/shared/lib/dates`.
 */
export function stepsDoneLabel(count: number, locale: Locale): string {
  return `${count} ${plural(count, locale, DONE_FORMS[locale])}`
}
