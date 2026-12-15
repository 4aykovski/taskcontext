import type { BilingualText } from '@/model'
import { NOT_FOUND_TEXTS } from '@/model'

/** Тексты страницы «Задача» (дизайн §2.4) на двух языках (ADR 0008). */
export const TEXTS = {
  /** Состояние загрузки под скелетом блока фокуса. */
  loading: { ru: 'Загружаем задачу…', en: 'Loading the task…' },
  /** Заголовок состояния «Структура нарушена» (глоссарий). */
  brokenTitle: { ru: 'Структура нарушена', en: 'Structure is broken' },
  /** Пояснение состояния: файл не читается, правка руками в «Как markdown». */
  brokenHint: {
    ru: 'Файл не читается по правилам формата. Задача открывается только для чтения, исправить её можно руками в «Как markdown».',
    en: 'The file does not follow the format rules. The task opens read-only; fix it by hand in “As markdown”.',
  },
  /** Кнопка открытия файла как markdown. */
  openMarkdown: { ru: 'Как markdown', en: 'As markdown' },
  /** Заголовок состояния «Задача не найдена» — общий текст модели (ADR 0014). */
  notFoundTitle: NOT_FOUND_TEXTS.task_not_found,
  /** Пояснение состояния: файл удалён или путь — не задача. */
  notFoundHint: {
    ru: 'Возможно, файл был удалён или перестал быть задачей.',
    en: 'The file may have been deleted or is no longer a task.',
  },
  /** Кнопка возврата в сводку из состояния «не найдено». */
  backToSummary: { ru: 'К сводке', en: 'Back to summary' },
  /** Заголовок состояния ошибки загрузки. */
  loadFailedTitle: { ru: 'Не удалось загрузить задачу', en: 'Failed to load the task' },
  /** Запасной текст ошибки загрузки, который причина не объяснила. */
  loadFailed: { ru: 'Не удалось загрузить задачу', en: 'Failed to load the task' },
  /** Кнопка повтора загрузки. */
  retry: { ru: 'Повторить', en: 'Retry' },
  /** Вкладка шагов узкой раскладки. */
  stepsTab: { ru: 'Шаги', en: 'Steps' },
  /** Имя строки вкладок узкой раскладки для скринридера. */
  sectionsAria: { ru: 'Разделы задачи', en: 'Task sections' },
} satisfies Record<string, BilingualText>
