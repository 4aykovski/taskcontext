import type { BilingualText } from '@/model'

/** Тексты блока нарушенных задач (тикет #14) на двух языках (ADR 0008); тексты проблем — в `@/file`. */
export const TEXTS = {
  /** Заголовок блока и подпись секции для скринридера. */
  heading: { ru: 'Нарушенные файлы задач', en: 'Files with broken structure' },
  /** Пояснение: что случилось и что делать. */
  body: {
    ru: 'Эти файлы не читаются по правилам формата. Откройте их как markdown и исправьте свойства руками — запись через интерфейс в них отклоняется.',
    en: 'These files do not follow the format rules. Open them as markdown and fix the properties by hand — writing through the interface is rejected.',
  },
} satisfies Record<string, BilingualText>
