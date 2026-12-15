import type { BilingualText } from '@/model'

/**
 * Тексты структурных проблем файла (ADR 0009) — на двух языках из модели
 * (ADR 0014): второго механизма текстов нет. Место нарушения живёт отдельно
 * (`FileProblemPlace`): интерфейс показывает его рядом с текстом.
 */
export type FileProblemKey
  = | 'marker_missing'
    | 'marker_invalid'
    | 'key_missing'
    | 'key_type'
    | 'status_invalid'
    | 'tags_invalid'
    | 'deadline_invalid'
    | 'time_invalid'
    | 'id_invalid'
    | 'comment_missing'
    | 'comment_id'
    | 'comment_time'
    | 'step_line'
    | 'plan_line'
    | 'note_line'
    | 'link_line'
    | 'question_line'
    | 'duplicate_child_id'
    | 'chain_done_after_open'
    | 'chain_open_not_last'
    | 'section_repeated'
    | 'step_checkbox'
    | 'question_checkbox'

/** Тексты структурных проблем: ключ проблемы → текст на двух языках. */
export const FILE_PROBLEM_TEXTS: Record<FileProblemKey, BilingualText> = {
  marker_missing: {
    ru: 'В свойствах нет маркера задачи taskcontext: task',
    en: 'The task marker taskcontext: task is missing from the properties',
  },
  marker_invalid: {
    ru: 'Свойство taskcontext — не значение task',
    en: 'The taskcontext property is not the value task',
  },
  key_missing: {
    ru: 'Отсутствует обязательное свойство плагина',
    en: 'A required plugin property is missing',
  },
  key_type: {
    ru: 'Свойство плагина должно быть строкой',
    en: 'The plugin property must be a string',
  },
  status_invalid: {
    ru: 'Статус — не одно из значений: active, completed, archived',
    en: 'The status is not one of: active, completed, archived',
  },
  tags_invalid: {
    ru: 'Теги — не список строк',
    en: 'The tags are not a list of strings',
  },
  deadline_invalid: {
    ru: 'Дедлайн — не дата в формате YYYY-MM-DD',
    en: 'The deadline is not a date in YYYY-MM-DD format',
  },
  time_invalid: {
    ru: 'Значение — не время в формате ISO 8601 UTC',
    en: 'The value is not an ISO 8601 UTC timestamp',
  },
  id_invalid: {
    ru: 'id задачи — не ULID в верхнем регистре',
    en: 'The task id is not an uppercase ULID',
  },
  comment_missing: {
    ru: 'У строки ребёнка нет целого комментария <!-- … --> в конце строки',
    en: 'The child line has no intact <!-- … --> comment at its end',
  },
  comment_id: {
    ru: 'В комментарии ребёнка нет id',
    en: 'The child comment has no id',
  },
  comment_time: {
    ru: 'Время в комментарии ребёнка отсутствует или не читается',
    en: 'A timestamp in the child comment is missing or unreadable',
  },
  step_line: {
    ru: 'Строка шага — не пункт списка с чекбоксом',
    en: 'The step line is not a list item with a checkbox',
  },
  plan_line: {
    ru: 'Строка пункта плана — не нумерованный пункт списка',
    en: 'The plan item line is not a numbered list item',
  },
  note_line: {
    ru: 'Строка заметки — не пункт списка',
    en: 'The note line is not a list item',
  },
  link_line: {
    ru: 'Строка ссылки — не markdown-ссылка [название](адрес)',
    en: 'The link line is not a markdown link [title](url)',
  },
  question_line: {
    ru: 'Строка вопроса — не пункт списка с чекбоксом',
    en: 'The question line is not a list item with a checkbox',
  },
  duplicate_child_id: {
    ru: 'id ребёнка повторяется в файле',
    en: 'The child id is duplicated in the file',
  },
  chain_done_after_open: {
    ru: 'Выполненный шаг стоит после незавершённого',
    en: 'A completed step comes after an unfinished step',
  },
  chain_open_not_last: {
    ru: 'Незавершённый шаг не последний в цепочке',
    en: 'An unfinished step is not the last one in the chain',
  },
  section_repeated: {
    ru: 'Раздел плагина повторяется в файле — оставьте один',
    en: 'A plugin section appears more than once in the file — keep one',
  },
  step_checkbox: {
    ru: 'Чекбокс и время завершения в комментарии расходятся: [x] требует c:, у [ ] времени c: быть не должно',
    en: 'The checkbox and the completion time in the comment disagree: [x] requires c:, [ ] must not have c:',
  },
  question_checkbox: {
    ru: 'Чекбокс и время решения в комментарии расходятся: [x] требует r:, у [ ] времени r: быть не должно',
    en: 'The checkbox and the resolution time in the comment disagree: [x] requires r:, [ ] must not have r:',
  },
}

/**
 * Текст проблемы «два файла претендуют на одну задачу» — живёт рядом
 * с `FILE_PROBLEM_TEXTS`: это проблема файла, а не индекса; индекс лишь
 * находит повтор id и вешает проблему на оба файла.
 */
export const DUPLICATE_ID_TEXT: BilingualText = {
  ru: 'Два файла претендуют на одну задачу: id повторяется в двух файлах',
  en: 'Two files claim the same task: the id repeats across two files',
}
