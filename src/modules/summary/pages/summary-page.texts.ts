import type { BilingualText, Locale } from '@/model'

/** Тексты страницы сводки (§2.2) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Заголовок экрана. */
  heading: { ru: 'Сводка', en: 'Summary' },
  /** Кнопка сброса активных фильтров. */
  resetFilters: { ru: 'Сбросить фильтры', en: 'Reset filters' },
  /** Заголовок состояния ошибки загрузки. */
  loadFailed: { ru: 'Не удалось загрузить задачи', en: 'Failed to load tasks' },
  /** Кнопка повторной загрузки. */
  retry: { ru: 'Повторить', en: 'Retry' },
  /** Подпись скелета для скринридера. */
  skeletonAria: { ru: 'Загрузка задач', en: 'Loading tasks' },
  /** Кнопка окна новой задачи. */
  newTask: { ru: 'Новая задача', en: 'New task' },
  /** Подсказка под «Новой задачей»: путь через палитру Obsidian. */
  newTaskHint: {
    ru: 'или команда Obsidian «TaskContext: Создать задачу»',
    en: 'or the Obsidian command “TaskContext: New task”',
  },
  /** Пустое состояние: фильтры активны и никого не нашли (§2.2 п. 5). */
  filteredEmpty: { ru: 'Под эти фильтры ничего не подходит', en: 'Nothing matches these filters' },
  /** Пустое состояние: задач нет вовсе. */
  noTasks: { ru: 'Пока нет задач', en: 'No tasks yet' },
  noTasksBody: {
    ru: 'Создайте первую — в ней вы записываете шаги, заметки и вопросы по мере работы.',
    en: 'Create the first one — steps, notes and questions are recorded there as you work.',
  },
  /** Пустая вкладка «В работе»: работа сделана. */
  allDone: { ru: 'Все задачи завершены', en: 'All tasks are completed' },
  /** Пустая вкладка «В работе»: задач в работе нет. */
  noActive: { ru: 'Нет задач в работе', en: 'No tasks in progress' },
  /** Переход к завершённым из пустой вкладки «В работе». */
  toCompleted: { ru: 'К завершённым', en: 'To completed' },
  /** Пустая вкладка «Завершённые». */
  noCompleted: { ru: 'Завершённых задач нет', en: 'No completed tasks' },
  /** Пустая вкладка «Архив». */
  emptyArchive: { ru: 'Архив пуст', en: 'The archive is empty' },
} satisfies Record<string, BilingualText>

/** Строка доли показанного при активных фильтрах: «Показано N из M» / «Showing N of M». */
export function shownCount(total: number, statusCount: number, locale: Locale): string {
  return locale === 'en' ? `Showing ${total} of ${statusCount}` : `Показано ${total} из ${statusCount}`
}
