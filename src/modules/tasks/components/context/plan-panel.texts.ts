import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'

/** Тексты вкладки «План» (дизайн §2.4.3) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Заголовок вкладки в режиме чтения. */
  heading: { ru: 'План', en: 'Plan' },
  /** Подсказка иконной кнопки входа в правку. */
  editAria: { ru: 'Редактировать план', en: 'Edit plan' },
  /** Кнопка выхода из режима правки. */
  done: { ru: 'Готово', en: 'Done' },
  /** Пустой план: подсказка про карандаш. */
  empty: { ru: 'Плана нет. Нажмите на карандаш, чтобы набросать шаги.', en: 'No plan yet. Click the pencil to sketch the steps.' },
  /** Подпись поля нового пункта. */
  newItem: { ru: 'Новый пункт', en: 'New item' },
  /** Подсказка под полем нового пункта. */
  newHint: { ru: 'Enter — добавить пункт', en: 'Enter — add an item' },
} satisfies Record<string, BilingualText>

/** Имя поля пункта в правке: «Пункт 2» / “Item 2”. */
export function itemAria(number: number, locale: Locale): string {
  return resolveText({ ru: `Пункт ${number}`, en: `Item ${number}` }, locale)
}

/** Подпись кнопки удаления пункта: «Удалить пункт 2» / “Delete item 2”. */
export function removeItemAria(number: number, locale: Locale): string {
  return resolveText({ ru: `Удалить пункт ${number}`, en: `Delete item ${number}` }, locale)
}
