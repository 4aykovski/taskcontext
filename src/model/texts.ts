/**
 * Двуязычные тексты модели: ключ — правило, значение — текст на двух
 * языках (ADR 0014: интерфейс выбирает язык). Тексты правил полей перенесены
 * из `KeepContext/core` (`internal/service/tasks/validation.go` и таблиц
 * конфликтов), английские — перевод; текст пояснения связи — по тикету #4,
 * в Go его не было. Правила тега — из тикета #4 и ADR 0009 по официальной
 * справке Obsidian, а не из Go: у Go теги были свободным текстом.
 */

/** Язык интерфейса. */
export type Locale = 'ru' | 'en'

/** Текст на двух языках; язык выбирает `resolveText` по настройкам интерфейса. */
export interface BilingualText {
  ru: string
  en: string
}

/** Ключи правил полей: имя нарушенного правила становится значением `fields` ошибки. */
export type FieldRuleKey
  = | 'title_required'
    | 'title_max'
    | 'title_characters'
    | 'focus_max'
    | 'category_max'
    | 'tags_max'
    | 'tag_required'
    | 'tag_max'
    | 'tag_characters'
    | 'tag_letter'
    | 'tags_unique'
    | 'deadline_format'
    | 'step_title_required'
    | 'step_title_max'
    | 'step_description_max'
    | 'plan_item_text_required'
    | 'plan_item_text_max'
    | 'note_text_required'
    | 'note_text_max'
    | 'question_text_required'
    | 'question_text_max'
    | 'link_url'
    | 'link_title_max'
    | 'relation_explanation_max'
    | 'relation_explanation_characters'
    | 'relation_self_reference'
    | 'relation_type_unknown'

/** Тексты правил полей: ключ правила → текст на двух языках. */
export const FIELD_RULE_TEXTS: Record<FieldRuleKey, BilingualText> = {
  title_required: {
    ru: 'Укажите название — по нему задача находится в командной строке',
    en: 'Enter a title — tasks are found by it in the command palette',
  },
  title_max: {
    ru: 'Название не может быть длиннее 200 символов',
    en: 'The title cannot be longer than 200 characters',
  },
  title_characters: {
    ru: 'Название не может содержать `#`, `[`, `]`, `^` и `|` — по названию задача находится и связывается',
    en: 'The title cannot contain `#`, `[`, `]`, `^` or `|` — tasks are found and linked by their title',
  },
  focus_max: {
    ru: 'Фокус не может быть длиннее 2000 символов',
    en: 'The focus cannot be longer than 2000 characters',
  },
  category_max: {
    ru: 'Категория не может быть длиннее 60 символов',
    en: 'The category cannot be longer than 60 characters',
  },
  tags_max: {
    ru: 'Тегов не может быть больше 20',
    en: 'There can be at most 20 tags',
  },
  tag_required: {
    ru: 'Тег не может быть пустым',
    en: 'A tag cannot be empty',
  },
  tag_max: {
    ru: 'Тег не может быть длиннее 40 символов',
    en: 'A tag cannot be longer than 40 characters',
  },
  tag_characters: {
    ru: 'В теге можно использовать только буквы, цифры, `_`, `-`, `/` и общепринятые символы, без пробелов',
    en: 'A tag can only use letters, numbers, `_`, `-`, `/` and common symbols, with no spaces',
  },
  tag_letter: {
    ru: 'Тег должен содержать хотя бы одну букву',
    en: 'A tag must contain at least one letter',
  },
  tags_unique: {
    ru: 'Теги не должны повторяться',
    en: 'Tags must not repeat',
  },
  deadline_format: {
    ru: 'Дата должна быть в формате ГГГГ-ММ-ДД',
    en: 'The date must be in the YYYY-MM-DD format',
  },
  step_title_required: {
    ru: 'Введите название шага',
    en: 'Enter the step title',
  },
  step_title_max: {
    ru: 'Название шага не может быть длиннее 300 символов',
    en: 'The step title cannot be longer than 300 characters',
  },
  step_description_max: {
    ru: 'Описание шага не может быть длиннее 10 000 символов',
    en: 'The step description cannot be longer than 10,000 characters',
  },
  plan_item_text_required: {
    ru: 'Введите текст пункта плана',
    en: 'Enter the plan item text',
  },
  plan_item_text_max: {
    ru: 'Пункт плана не может быть длиннее 500 символов',
    en: 'The plan item cannot be longer than 500 characters',
  },
  note_text_required: {
    ru: 'Введите текст заметки',
    en: 'Enter the note text',
  },
  note_text_max: {
    ru: 'Заметка не может быть длиннее 5000 символов',
    en: 'The note cannot be longer than 5000 characters',
  },
  question_text_required: {
    ru: 'Введите текст вопроса',
    en: 'Enter the question text',
  },
  question_text_max: {
    ru: 'Вопрос не может быть длиннее 500 символов',
    en: 'The question cannot be longer than 500 characters',
  },
  link_url: {
    ru: 'Проверьте ссылку — она должна начинаться с http:// или https://',
    en: 'Check the link — it must start with http:// or https://',
  },
  link_title_max: {
    ru: 'Название ссылки не может быть длиннее 200 символов',
    en: 'The link title cannot be longer than 200 characters',
  },
  relation_explanation_max: {
    ru: 'Пояснение не может быть длиннее 200 символов',
    en: 'The explanation cannot be longer than 200 characters',
  },
  relation_explanation_characters: {
    ru: 'Пояснение не может содержать `[`, `]` и переводы строк — они не удерживаются записью связи',
    en: 'The explanation cannot contain `[`, `]` or line breaks — the relation entry cannot hold them',
  },
  relation_self_reference: {
    ru: 'Задача не может быть связана сама с собой',
    en: 'A task cannot be related to itself',
  },
  relation_type_unknown: {
    ru: 'Неизвестный тип связи',
    en: 'Unknown relation type',
  },
}

/** Коды конфликта — прежние, как в бывшем API (ADR 0014): интерфейс ветвится по ним как раньше. */
export type ConflictCode
  = | 'task_not_active'
    | 'task_not_completed'
    | 'task_already_archived'
    | 'task_not_archived'
    | 'open_step_exists'
    | 'step_already_completed'
    | 'next_step_completed'
    | 'step_not_completed'
    | 'relation_exists'
    | 'epic_cycle'

/** Тексты кодов конфликта: интерфейс решает по коду, что показать (ADR 0014). */
export const CONFLICT_TEXTS: Record<ConflictCode, BilingualText> = {
  task_not_active: {
    ru: 'Завершить можно только задачу в работе',
    en: 'Only a task in progress can be completed',
  },
  task_not_completed: {
    ru: 'Вернуть в работу можно только завершённую задачу',
    en: 'Only a completed task can be reopened',
  },
  task_already_archived: {
    ru: 'Задача уже в архиве',
    en: 'The task is already archived',
  },
  task_not_archived: {
    ru: 'Разархивировать можно только задачу в архиве',
    en: 'Only an archived task can be unarchived',
  },
  open_step_exists: {
    ru: 'Текущий шаг уже есть',
    en: 'The current step already exists',
  },
  step_already_completed: {
    ru: 'Шаг уже завершён',
    en: 'The step is already completed',
  },
  next_step_completed: {
    ru: 'Следующий шаг уже завершён',
    en: 'The next step is already completed',
  },
  step_not_completed: {
    ru: 'Шаг не завершён',
    en: 'The step is not completed',
  },
  relation_exists: {
    ru: 'Такая связь между этими задачами уже есть',
    en: 'This relation between the tasks already exists',
  },
  epic_cycle: {
    ru: 'Связь «эпик» не может замкнуть цикл',
    en: 'An epic relation cannot close a cycle',
  },
}

/** Ключи «не найдено»: пропавшая задача или связь между задачами. */
export type NotFoundKey = 'task_not_found' | 'relation_not_found'

/** Тексты «не найдено»: строку для языка выбирает `resolveText` (ADR 0014). */
export const NOT_FOUND_TEXTS: Record<NotFoundKey, BilingualText> = {
  task_not_found: {
    ru: 'Задача не найдена',
    en: 'The task is not found',
  },
  relation_not_found: {
    ru: 'Связь не найдена',
    en: 'The relation is not found',
  },
}

/**
 * Выбор языка двуязычного текста — единственная точка, где текст
 * превращается в строку; интерфейс и тесты #5 зовут её с нужным языком.
 */
export function resolveText(text: BilingualText, locale: Locale): string {
  return text[locale]
}
