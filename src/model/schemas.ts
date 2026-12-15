import type { BilingualText } from './texts'
import type {
  StepAdvanceRequest,
  TaskCreateRequest,
  TaskLinkCreateRequest,
  TaskNoteCreateRequest,
  TaskNoteUpdateRequest,
  TaskPlanItemCreateRequest,
  TaskPlanItemUpdateRequest,
  TaskQuestionCreateRequest,
  TaskStepCreateRequest,
  TaskStepUpdateRequest,
  TaskUpdateRequest,
} from './types'
import { ValidationError } from './errors'
import {
  categoryRule,
  deadlineRule,
  focusRule,
  linkTitleRule,
  linkURLRule,
  noteTextRule,
  planItemTextRule,
  questionTextRule,
  stepDescriptionRule,
  stepTitleRule,
  tagProblem,
  titleRule,
} from './rules'

/**
 * Схемы проверки заявок — перенос `validateCreate`/`validateUpdate` и правил
 * детей из `KeepContext/core` `internal/service/tasks/validation.go`. Одна
 * проверка собирает карту «поле → текст» по всем нарушенным полям сразу
 * и возвращает `ValidationError` при нарушениях или null у чистой заявки.
 *
 * Правила считают значение как дано. Обрезку по краям, где её делал сервис
 * в Go (название задачи, название шага, тексты заметки, вопроса, пункта
 * плана, адрес и название ссылки), делает слой операций (#6) перед проверкой
 * и записью — #6 и #7 хранят обрезанные значения; `titleRule` уже судит
 * обрезанное название, остальным полям обрезка нужна от вызывающего.
 */

/** Собирает карту «поле → текст» из нарушенных правил одной проверки. */
function collectFields(entries: Array<[field: string, problem: BilingualText | null]>): ValidationError | null {
  const fields: Record<string, BilingualText> = {}

  for (const [field, problem] of entries) {
    if (problem !== null) {
      fields[field] = problem
    }
  }

  return Object.keys(fields).length > 0 ? new ValidationError(fields) : null
}

/** Создание задачи: проверяются все поля, необязательные можно не передавать. */
export function validateTaskCreate(input: TaskCreateRequest): ValidationError | null {
  return collectFields([
    ['title', titleRule(input.title)],
    ['focus', input.focus === undefined ? null : focusRule(input.focus)],
    ['category', input.category ? categoryRule(input.category) : null],
    ['tags', input.tags ? tagProblem(input.tags) : null],
    ['deadline', input.deadline ? deadlineRule(input.deadline) : null],
  ])
}

/** Правка деталей: проверяются только присутствующие поля; очищающие значения (`''`, `null`, `[]`) законны, пустое название — нет. */
export function validateTaskUpdate(patch: TaskUpdateRequest): ValidationError | null {
  return collectFields([
    ['title', patch.title === undefined ? null : titleRule(patch.title)],
    ['focus', patch.focus === undefined ? null : focusRule(patch.focus)],
    ['category', patch.category ? categoryRule(patch.category) : null],
    ['tags', patch.tags === undefined ? null : tagProblem(patch.tags)],
    ['deadline', patch.deadline === undefined || patch.deadline === null ? null : deadlineRule(patch.deadline)],
  ])
}

/** Первый шаг: название 1–300. */
export function validateStepCreate(input: TaskStepCreateRequest): ValidationError | null {
  return collectFields([
    ['title', stepTitleRule(input.title)],
  ])
}

/** Завершение шага: название следующего шага 1–300. */
export function validateStepAdvance(input: StepAdvanceRequest): ValidationError | null {
  return collectFields([
    ['next_title', stepTitleRule(input.next_title)],
  ])
}

/** Правка шага: меняются только присутствующие поля; пустое описание — законная очистка. */
export function validateStepUpdate(patch: TaskStepUpdateRequest): ValidationError | null {
  return collectFields([
    ['title', patch.title === undefined ? null : stepTitleRule(patch.title)],
    ['description', patch.description === undefined ? null : stepDescriptionRule(patch.description)],
  ])
}

/** Новый пункт плана: текст 1–500. */
export function validatePlanItemCreate(input: TaskPlanItemCreateRequest): ValidationError | null {
  return collectFields([
    ['text', planItemTextRule(input.text)],
  ])
}

/** Правка пункта плана: текст 1–500. */
export function validatePlanItemUpdate(input: TaskPlanItemUpdateRequest): ValidationError | null {
  return collectFields([
    ['text', planItemTextRule(input.text)],
  ])
}

/** Новая заметка: текст 1–5000. */
export function validateNoteCreate(input: TaskNoteCreateRequest): ValidationError | null {
  return collectFields([
    ['text', noteTextRule(input.text)],
  ])
}

/** Правка заметки: текст 1–5000. */
export function validateNoteUpdate(input: TaskNoteUpdateRequest): ValidationError | null {
  return collectFields([
    ['text', noteTextRule(input.text)],
  ])
}

/** Новый вопрос: текст 1–500. */
export function validateQuestionCreate(input: TaskQuestionCreateRequest): ValidationError | null {
  return collectFields([
    ['text', questionTextRule(input.text)],
  ])
}

/** Новая ссылка: адрес только http/https с host, название до 200; пустое название законно — домен подставит сервис (#6). */
export function validateLinkCreate(input: TaskLinkCreateRequest): ValidationError | null {
  return collectFields([
    ['url', linkURLRule(input.url)],
    ['title', input.title === undefined ? null : linkTitleRule(input.title)],
  ])
}
