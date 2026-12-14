import type { TaskCreateRequest } from '@/model'

/** Значения формы задач (создание и детали) до приведения к контракту API. */
export interface TaskFormValues {
  title: string
  focus: string
  category: string
  tags: string[]
  /** `YYYY-MM-DD` из `input[type=date]` или пустая строка. */
  deadline: string
}

/** Пустая (или из одних пробелов) строка означает «значения нет» — `null`. */
export function blankToNull(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

/**
 * Тело `POST /v1/tasks` из значений формы. Название и цель уходят как
 * введены — намерение клиента, правила полей живёт в модели (@/model); у
 * категории и дедлайна пустой ввод означает «нет значения» и уходит
 * `null` (дизайн §7.1).
 */
export function buildCreateRequest(values: TaskFormValues): TaskCreateRequest {
  return {
    title: values.title,
    focus: values.focus,
    category: blankToNull(values.category),
    tags: values.tags,
    deadline: values.deadline === '' ? null : values.deadline,
  }
}
