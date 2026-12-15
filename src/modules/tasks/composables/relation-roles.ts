import type { BilingualText, Locale, Relation, Task, TaskRelation } from '@/model'
import { resolveText } from '@/model'

/**
 * Направление и роль связи (дизайн §2.4.3, §7.1) — порт
 * `core-front/src/modules/tasks/composables/relation-roles.ts`. Связь
 * хранит сырое направление `from_id → to_id`; какая сторона — текущая
 * задача, решается здесь, поэтому одна и та же связь читается корректно со
 * страниц обеих задач. Модуль чистый: без Vue и DOM. Файловая модель знает
 * ещё и связь с пропавшим соседом: карточки нет — показ «задача удалена».
 */

/** Роль текущей задачи в связи. */
export type RelationRole = 'epic' | 'subtask' | 'blocks' | 'depends' | 'relates'

/** Что показать в карточке связи: роль, подпись и необязательная отметка. */
export interface RelationView {
  role: RelationRole
  label: string
  mark: string | null
}

/** Подписи типов связи в форме — двуязычные, строку выбирает `resolveText` (ADR 0008). */
export const RELATION_TYPE_LABELS: Record<Relation['type'], BilingualText> = {
  epic: { ru: 'Эпик', en: 'Epic' },
  blocks: { ru: 'Зависимость', en: 'Dependency' },
  relates: { ru: 'Связана с', en: 'Related to' },
}

/** Тип связи называется одинаково в форме и на карточке. */
export function relationTypeLabel(type: Relation['type'], locale: Locale): string {
  return resolveText(RELATION_TYPE_LABELS[type], locale)
}

/** Выбор роли-направления нужен эпику и зависимости, «связана с» — нет. */
export function showsDirection(type: Relation['type']): boolean {
  return type !== 'relates'
}

/** Подписи роли-направления в форме: `currentIsSource` — «источник текущая задача». */
export const DIRECTION_LABELS: Record<'epic' | 'blocks', { source: BilingualText, target: BilingualText }> = {
  epic: {
    source: { ru: 'Эта задача — эпик', en: 'This task is the epic' },
    target: { ru: 'Выбранная — эпик', en: 'The chosen task is the epic' },
  },
  blocks: {
    source: { ru: 'Эта блокирует', en: 'This task blocks' },
    target: { ru: 'Зависит от выбранной', en: 'Depends on the chosen task' },
  },
}

/**
 * Подпись кнопки роли-направления в форме. Для «связана с» направления
 * нет, функция не зовётся.
 */
export function directionLabel(type: Relation['type'], currentIsSource: boolean, locale: Locale): string {
  if (type === 'epic')
    return resolveText(currentIsSource ? DIRECTION_LABELS.epic.source : DIRECTION_LABELS.epic.target, locale)
  return resolveText(currentIsSource ? DIRECTION_LABELS.blocks.source : DIRECTION_LABELS.blocks.target, locale)
}

/** Подписи ролей в карточке связи — экспортированы ради теста-обхода реестров. */
export const ROLE_LABELS: Record<RelationRole, BilingualText> = {
  epic: { ru: 'Эта задача — эпик для', en: 'This task is the epic of' },
  subtask: { ru: 'Входит в эпик', en: 'Belongs to the epic' },
  blocks: { ru: 'Блокирует', en: 'Blocks' },
  depends: { ru: 'Зависит от', en: 'Depends on' },
  relates: { ru: 'Связана с', en: 'Related to' },
}

/** Отметки ролей (null — отметки нет) — экспортированы ради теста-обхода реестров. */
export const ROLE_MARKS: Record<RelationRole, BilingualText | null> = {
  epic: { ru: 'Эпик', en: 'Epic' },
  subtask: { ru: 'Подзадача', en: 'Subtask' },
  blocks: null,
  depends: null,
  relates: null,
}

/**
 * Роль текущей задачи по типу и признаку «текущая — источник». Для
 * `relates` роль одна, направление не важно.
 */
export function currentRole(type: Relation['type'], currentIsSource: boolean): RelationRole {
  if (type === 'relates')
    return 'relates'

  if (type === 'epic')
    return currentIsSource ? 'epic' : 'subtask'

  return currentIsSource ? 'blocks' : 'depends'
}

/** Подпись роли в карточке связи. */
export function roleLabel(role: RelationRole, locale: Locale): string {
  return resolveText(ROLE_LABELS[role], locale)
}

/** Отметка эпика: «Эпик» или «Подзадача», у остальных ролей — null. */
export function roleMark(role: RelationRole, locale: Locale): string | null {
  const mark = ROLE_MARKS[role]
  return mark === null ? null : resolveText(mark, locale)
}

/** Роль, подпись и отметка связи для текущей задачи. */
export function describeRelation(relation: TaskRelation, currentID: string, locale: Locale): RelationView {
  const role = currentRole(relation.type, relation.from_id === currentID)

  return { role, label: roleLabel(role, locale), mark: roleMark(role, locale) }
}

/** Число связей задачи с обеих сторон — счётчик вкладки. */
export function relationCount(task: Pick<Task, 'relations'>): number {
  return task.relations.length
}

/**
 * Задача — эпик, когда у неё есть исходящая связь `epic` (текущая задача —
 * `from_id`). Бейдж «Эпик» в блоке фокуса выводится отсюда.
 */
export function isEpicTask(task: Pick<Task, 'id' | 'relations'>): boolean {
  return task.relations.some(relation => relation.type === 'epic' && relation.from_id === task.id)
}

/**
 * Цель иконки «переход к эпику» (ADR 0013): только ребро с ролью подзадачи
 * («Входит в эпик») и живым соседом — его id для локального графа с центром
 * на эпике. У роли эпика, у «задача удалена» и у остальных типов связи
 * иконки нет — null.
 */
export function epicJumpTarget(relation: TaskRelation, currentId: string): string | null {
  if (currentRole(relation.type, relation.from_id === currentId) !== 'subtask')
    return null

  return relation.other?.id ?? null
}

/**
 * Сосед на другой стороне связи: файл пропал, не задача, нарушен или id
 * продублирован — карточки нет (ADR 0010), показ «задача удалена».
 */
export function isRelationMissing(relation: TaskRelation): boolean {
  return relation.other === null
}

/** Название пропавшего соседа в карточке связи. */
export const MISSING_NEIGHBOUR_TEXTS: BilingualText = { ru: 'Задача удалена', en: 'Task deleted' }

/** Название соседа в карточке связи; у пропавшего — «задача удалена». */
export function relationNeighbourTitle(relation: TaskRelation, locale: Locale): string {
  return relation.other?.title ?? resolveText(MISSING_NEIGHBOUR_TEXTS, locale)
}

/** Подпись кнопки удаления связи; у пропавшего соседа — без названия. */
export function relationDeleteLabel(relation: TaskRelation, locale: Locale): string {
  return relation.other === null
    ? resolveText({ ru: 'Удалить связь', en: 'Delete relation' }, locale)
    : resolveText({ ru: `Удалить связь с «${relation.other.title}»`, en: `Delete relation with “${relation.other.title}”` }, locale)
}
