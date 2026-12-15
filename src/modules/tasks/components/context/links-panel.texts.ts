import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'

/** Тексты вкладки «Ссылки» (дизайн §2.4.3) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Подпись поля адреса. */
  urlLabel: { ru: 'Ссылка', en: 'Link' },
  /** Подпись поля названия ссылки. */
  titleLabel: { ru: 'Название', en: 'Title' },
  /** Плейсхолдер поля названия: название необязательно. */
  titlePlaceholder: { ru: 'не обязательно', en: 'optional' },
  /** Кнопка добавления ссылки. */
  add: { ru: 'Добавить', en: 'Add' },
  /** Ошибка адреса до запроса: формулировка дизайна §2.4.3. */
  urlError: {
    ru: 'Проверьте ссылку — она должна начинаться с http:// или https://',
    en: 'Check the link — it must start with http:// or https://',
  },
  /** Пустой список: подсказка про документы и референсы. */
  empty: {
    ru: 'Ссылок нет. Держите здесь документы и референсы, к которым возвращаетесь по ходу задачи.',
    en: 'No links yet. Keep the documents and references you return to during the task here.',
  },
} satisfies Record<string, BilingualText>

/** Подпись кнопки удаления: «Удалить ссылку «{название}»» / “Delete link “{title}””. */
export function removeAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Удалить ссылку «${title}»`, en: `Delete link “${title}”` }, locale)
}
