import type { BilingualText, Locale } from '@/model'
import { resolveText } from '@/model'

/**
 * Тексты вкладки «Связи» (дизайн §2.4.3) на двух языках (ADR 0008):
 * подписи, которые панель берёт из таблицы, а не литералом в разметке.
 */
export const TEXTS = {
  /** Подсказка иконной кнопки «На графе» (тикет #18). */
  showOnGraph: { ru: 'На графе', en: 'Show on graph' },
  /** Подпись поля выбора цели. */
  formLabel: { ru: 'Связать с задачей', en: 'Relate to a task' },
  /** Пустой пункт выбора цели. */
  targetPlaceholder: { ru: 'Выберите задачу…', en: 'Choose a task…' },
  /** Подпись группы типа связи. */
  kindLabel: { ru: 'Тип связи', en: 'Relation type' },
  /** Имя группы роли-направления эпика для скринридера. */
  epicDirectionAria: { ru: 'Какая задача является эпиком', en: 'Which task is the epic' },
  /** Имя группы роли-направления зависимости для скринридера. */
  dependencyDirectionAria: { ru: 'Направление зависимости', en: 'Dependency direction' },
  /** Кнопка создания связи. */
  add: { ru: 'Добавить связь', en: 'Add relation' },
  /** Форма без целей: других задач нет. */
  noTargets: { ru: 'Других задач пока нет — создайте ещё одну, чтобы связать их.', en: 'No other tasks yet — create one more to relate them.' },
  /** Пустой список связей: подсказка про граф. */
  empty: {
    ru: 'Связей пока нет. Отметьте эпик, зависимость или смежную задачу — и посмотрите структуру на графе.',
    en: 'No relations yet. Mark an epic, a dependency or a related task — and look at the structure on the graph.',
  },
} satisfies Record<string, BilingualText>

/** Подсказка перехода к эпику на графе: «Эпик «{название}» на графе» / “Epic “{title}” on the graph”. */
export function epicGraphAria(title: string, locale: Locale): string {
  return resolveText({ ru: `Эпик «${title}» на графе`, en: `Epic “${title}” on the graph` }, locale)
}
