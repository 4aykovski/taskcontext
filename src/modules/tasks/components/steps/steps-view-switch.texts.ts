import type { BilingualText } from '@/model'

/** Тексты переключателя вида шагов (дизайн §2.4.2) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Имя группы для скринридера. */
  groupAria: { ru: 'Вид шагов', en: 'Steps view' },
  /** Вид по умолчанию: карточка текущего шага и плоский лог. */
  journal: { ru: 'Журнал', en: 'Journal' },
  /** Вид одной нитью шагов. */
  chain: { ru: 'Цепочка', en: 'Chain' },
} satisfies Record<string, BilingualText>
