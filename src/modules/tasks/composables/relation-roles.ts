import type { Relation, Task, TaskRelation } from '@/model'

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

/** Подписи типов связи в форме. */
export const RELATION_TYPE_LABELS: Record<Relation['type'], string> = {
  epic: 'Эпик',
  blocks: 'Зависимость',
  relates: 'Связана с',
}

/** Тип связи называется одинаково в форме и на карточке. */
export function relationTypeLabel(type: Relation['type']): string {
  return RELATION_TYPE_LABELS[type]
}

/** Выбор роли-направления нужен эпику и зависимости, «связана с» — нет. */
export function showsDirection(type: Relation['type']): boolean {
  return type !== 'relates'
}

/**
 * Подпись кнопки роли-направления в форме: `currentIsSource` — «источник
 * текущая задача». Для «связана с» направления нет, функция не зовётся.
 */
export function directionLabel(type: Relation['type'], currentIsSource: boolean): string {
  if (type === 'epic')
    return currentIsSource ? 'Эта задача — эпик' : 'Выбранная — эпик'
  return currentIsSource ? 'Эта блокирует' : 'Зависит от выбранной'
}

const ROLE_LABELS: Record<RelationRole, string> = {
  epic: 'Эта задача — эпик для',
  subtask: 'Входит в эпик',
  blocks: 'Блокирует',
  depends: 'Зависит от',
  relates: 'Связана с',
}

const ROLE_MARKS: Record<RelationRole, string | null> = {
  epic: 'Эпик',
  subtask: 'Подзадача',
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
export function roleLabel(role: RelationRole): string {
  return ROLE_LABELS[role]
}

/** Отметка эпика: «Эпик» или «Подзадача», у остальных ролей — null. */
export function roleMark(role: RelationRole): string | null {
  return ROLE_MARKS[role]
}

/** Роль, подпись и отметка связи для текущей задачи. */
export function describeRelation(relation: TaskRelation, currentID: string): RelationView {
  const role = currentRole(relation.type, relation.from_id === currentID)

  return { role, label: roleLabel(role), mark: roleMark(role) }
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

/** Название соседа в карточке связи; у пропавшего — «задача удалена». */
export function relationNeighbourTitle(relation: TaskRelation): string {
  return relation.other?.title ?? 'Задача удалена'
}

/** Подпись кнопки удаления связи; у пропавшего соседа — без названия. */
export function relationDeleteLabel(relation: TaskRelation): string {
  return relation.other === null ? 'Удалить связь' : `Удалить связь с «${relation.other.title}»`
}
