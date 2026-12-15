import type { BilingualText, FieldRuleKey } from './texts'
import { FIELD_RULE_TEXTS } from './texts'

/**
 * Правила полей — перенос `KeepContext/core` `internal/service/tasks/validation.go`
 * и тегов `docs/api.yml` (ADR 0014). Каждое правило возвращает двуязычный
 * текст нарушенного правила или null у чистого значения.
 *
 * Отступления от Go по формулировкам тикета #4 (решение ревью среза 2):
 * название судится после обрезки по краям (в Go обрезки не было — только
 * проверка пустоты), теги проверяются по правилам тега Obsidian (в Go они
 * были свободным текстом). Обрезку по краям, которую в Go делает сервис
 * перед правилами детей (название шага, тексты заметки, вопроса, пункта
 * плана, адрес и название ссылки), делает слой операций (#6) — так слои
 * повторяют Go. Подробности — в отчёте тикета #4.
 */

/** Лимиты полей дизайн §7.1: длины считаются символами (кодовыми точками), как руны в Go. */
export const LIMITS = {
  title: 200,
  focus: 2000,
  category: 60,
  tags: 20,
  tag: 40,
  stepTitle: 300,
  stepDescription: 10000,
  planItem: 500,
  note: 5000,
  question: 500,
  linkTitle: 200,
  relationExplanation: 200,
} as const

/** Правило поля: двуязычный текст нарушенного правила или null. */
export type FieldRule = (value: string) => BilingualText | null

/** Длина строки в кодовых точках — `[...value].length`, как `utf8.RuneCountInString` в Go. */
function runes(value: string): number {
  return [...value].length
}

/** Пустота по краям обрезается: строка из одних пробелов пуста. */
function isBlank(value: string): boolean {
  return value.trim() === ''
}

/** Нарушение правила по его ключу в таблице текстов. */
function broken(key: FieldRuleKey): BilingualText {
  return FIELD_RULE_TEXTS[key]
}

/** Только лимит длины: пустое значение законно (очистка поля). */
function lengthRule(key: FieldRuleKey, limit: number): FieldRule {
  return value => runes(value) > limit ? broken(key) : null
}

/** Обязательность плюс лимит: из одних пробелов — нарушение обязательности. */
function requiredLengthRule(requiredKey: FieldRuleKey, lengthKey: FieldRuleKey, limit: number): FieldRule {
  return (value) => {
    if (isBlank(value)) {
      return broken(requiredKey)
    }
    return runes(value) > limit ? broken(lengthKey) : null
  }
}

/** Символы, ломающие wikilink и имя файла: `#` читается подзаголовком ссылки, `[`/`]` ломают скобки, `^` — идентификатор блока, `|` — алиас (ADR 0009, ADR 0010). */
const TITLE_FORBIDDEN = /[#[\]^|]/

/** Название задачи, 1–200 после обрезки по краям: обязательно, из одних пробелов считается пустым (тикет #4); #6 и #7 хранят обрезанное название. Запрещённые символы отклоняются: название — имя файла и цель связей. */
export function titleRule(value: string): BilingualText | null {
  const trimmed = value.trim()
  if (trimmed === '') {
    return broken('title_required')
  }
  if (runes(trimmed) > LIMITS.title) {
    return broken('title_max')
  }
  return TITLE_FORBIDDEN.test(trimmed) ? broken('title_characters') : null
}

/** Фокус задачи, до 2000: пустой законен. */
export function focusRule(value: string): BilingualText | null {
  return lengthRule('focus_max', LIMITS.focus)(value)
}

/** Категория, до 60: пустая законна. */
export function categoryRule(value: string): BilingualText | null {
  return lengthRule('category_max', LIMITS.category)(value)
}

/** Название шага, 1–300: обязательно. */
export function stepTitleRule(value: string): BilingualText | null {
  return requiredLengthRule('step_title_required', 'step_title_max', LIMITS.stepTitle)(value)
}

/** Описание шага, до 10 000: пустое законно. */
export function stepDescriptionRule(value: string): BilingualText | null {
  return lengthRule('step_description_max', LIMITS.stepDescription)(value)
}

/** Текст пункта плана, 1–500: обязателен. */
export function planItemTextRule(value: string): BilingualText | null {
  return requiredLengthRule('plan_item_text_required', 'plan_item_text_max', LIMITS.planItem)(value)
}

/** Текст заметки, 1–5000: обязателен. */
export function noteTextRule(value: string): BilingualText | null {
  return requiredLengthRule('note_text_required', 'note_text_max', LIMITS.note)(value)
}

/** Текст вопроса, 1–500: обязателен. */
export function questionTextRule(value: string): BilingualText | null {
  return requiredLengthRule('question_text_required', 'question_text_max', LIMITS.question)(value)
}

/**
 * Адрес ссылки: только `http`/`https` с непустым host, как `linkURLRule` в Go.
 * Разбор руками нужен потому, что WHATWG-парсер узаканивает пустой host
 * («https:///path» превращается в «https://path/»), а Go его отвергает.
 */
export function linkURLRule(value: string): BilingualText | null {
  const separator = value.toLowerCase().indexOf('://')

  if (separator === -1 || !/^https?$/i.test(value.slice(0, separator))) {
    return broken('link_url')
  }

  const authority = value.slice(separator + 3).split(/[/?#]/, 1)[0]
  if (authority === '') {
    return broken('link_url')
  }

  try {
    if (new URL(value).hostname === '') {
      return broken('link_url')
    }
  }
  catch {
    return broken('link_url')
  }

  return null
}

/** Название ссылки, до 200: пустое законно — домен подставит сервис (#6). */
export function linkTitleRule(value: string): BilingualText | null {
  return lengthRule('link_title_max', LIMITS.linkTitle)(value)
}

/**
 * Скобки и переводы строк в пояснении: алиас ссылки `[[…|пояснение]]`
 * разбирается до первого `]`, а перевод строки рвёт потоковый список
 * YAML, — запись не удержит такое пояснение, связь осталась бы непрочитанной
 * (ADR 0010).
 */
const RELATION_EXPLANATION_FORBIDDEN = /[[\]\r\n]/

/** Пояснение связи, до 200 и без `[`, `]` и переводов строк (ADR 0010, тикет #4): пустое законно. */
export function relationExplanationRule(value: string): BilingualText | null {
  return lengthRule('relation_explanation_max', LIMITS.relationExplanation)(value)
    ?? (RELATION_EXPLANATION_FORBIDDEN.test(value) ? broken('relation_explanation_characters') : null)
}

/** Календарная дата `YYYY-MM-DD`: по четыре цифры года, месяца и дня, день в границах месяца — как `time.Parse(time.DateOnly)` в Go. */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** Дедлайн: пустая строка — «дедлайна нет» и законна, иначе нужна календарная дата. */
export function deadlineRule(value: string): BilingualText | null {
  if (value === '' || isCalendarDate(value)) {
    return null
  }
  return broken('deadline_format')
}

/**
 * Символ тега вне набора Obsidian: справка называет буквы, цифры, `_`, `-`,
 * `/` и «общепринятые Unicode-символы, включая эмодзи» — в правиле это
 * `\p{L}`, `\p{N}`, знаки препинания `\p{P}` (в них `_`, `-`, `/`) и
 * символы `\p{S}`. Жёсткое ограничение справки — только пробелы.
 * Источник: официальная справка Obsidian, help.obsidian.md/tags
 * (obsidianmd/obsidian-help, en/Editing and formatting/Tags.md).
 */
const TAG_FORBIDDEN = /[^\p{L}\p{N}\p{P}\p{S}]/u

/** У тега хотя бы одна буква: справка Obsidian требует «хотя бы один нецифровой символ» (#1984 нельзя), тикет #4 и ADR 0009 строже — букву. */
const TAG_HAS_LETTER = /\p{L}/u

/** Список тегов — правила тега Obsidian (тикет #4, ADR 0009): до 20, каждый непустой, без пробелов, до 40 символов, хотя бы одна буква, без повторов без учёта регистра. */
export function tagProblem(tags: string[]): BilingualText | null {
  if (tags.length > LIMITS.tags) {
    return broken('tags_max')
  }

  const seen = new Set<string>()

  for (const tag of tags) {
    if (isBlank(tag)) {
      return broken('tag_required')
    }

    if (runes(tag) > LIMITS.tag) {
      return broken('tag_max')
    }

    if (TAG_FORBIDDEN.test(tag)) {
      return broken('tag_characters')
    }

    if (!TAG_HAS_LETTER.test(tag)) {
      return broken('tag_letter')
    }

    const key = tag.toLowerCase()
    if (seen.has(key)) {
      return broken('tags_unique')
    }

    seen.add(key)
  }

  return null
}
