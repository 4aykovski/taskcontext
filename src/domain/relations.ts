import type { BilingualText, RelationType, TaskRelationCreateRequest } from '@/model'
import { FIELD_RULE_TEXTS, relationExplanationRule, ValidationError } from '@/model'

/**
 * Связи — перенос `internal/model/relation.go` и `relationDirection`
 * из `KeepContext/core` `internal/service/tasks/relations.go` (ADR 0010).
 * Ребро хранится один раз и опознаётся тройкой «тип, откуда, куда»; правила
 * прежние: без самосвязи и неизвестного типа (карта полей заявки), без дубля
 * (обратная запись `related` — тот же дубль), без цикла эпиков; циклы
 * зависимостей и «связана с» разрешены, несколько эпиков — разрешены.
 */

/** Ребро для правил: тройка «тип, откуда, куда». Документы (`Relation`) подходят структурно. */
export interface RelationEdge {
  type: RelationType
  from_id: string
  to_id: string
}

/** Направление новой связи: кто источник, кто цель — по типу и признаку «текущая — источник». */
export interface RelationEndpoints {
  from_id: string
  to_id: string
  type: RelationType
}

const RELATION_TYPES: readonly RelationType[] = ['epic', 'blocks', 'relates']

/**
 * Направление связи (ADR 0010) и правила полей заявки — как
 * `relationDirection` в Go: для `epic` и `blocks` флаг выбирает источник,
 * `relates` симметрична и источником всегда считается текущая задача.
 * Нарушенные поля собираются все сразу: самосвязь — по полю `target_id`,
 * неизвестный тип — по полю `type`.
 */
export function relationEndpoints(taskId: string, body: TaskRelationCreateRequest): RelationEndpoints {
  const fields: Record<string, BilingualText> = {}

  if (!RELATION_TYPES.includes(body.type)) {
    fields.type = FIELD_RULE_TEXTS.relation_type_unknown
  }
  if (body.target_id === taskId) {
    fields.target_id = FIELD_RULE_TEXTS.relation_self_reference
  }
  if (Object.keys(fields).length > 0) {
    throw new ValidationError(fields)
  }

  // `relates` симметрична — источником всегда текущая задача; у `epic` и
  // `blocks` флаг выбирает источник, умолчание — «выбранная задача».
  if (body.type === 'relates' || body.current_is_source === true) {
    return { from_id: taskId, to_id: body.target_id, type: body.type }
  }
  return { from_id: body.target_id, to_id: taskId, type: body.type }
}

/**
 * Есть ли среди рёбер связь с той же тройкой. Для `relates` обратная пара —
 * та же связь: симметричное ребро читается одинаково с обеих сторон.
 */
export function hasRelation(existing: readonly RelationEdge[], fromId: string, toId: string, relationType: RelationType): boolean {
  return existing.some((edge) => {
    if (edge.type !== relationType)
      return false
    if (edge.from_id === fromId && edge.to_id === toId)
      return true
    return relationType === 'relates' && edge.from_id === toId && edge.to_id === fromId
  })
}

/**
 * Замыкает ли ребро `epic` цикл по всей иерархии эпиков — порт
 * `EpicWouldCycle` в Go: идём от цели (будущей подзадачи) по рёбрам
 * «эпик → подзадача» и ищем источник (будущий эпик). Прямое обратное ребро,
 * цепочка любой длины и самосвязь отвечают «да»; не-эпиковые рёбра игнорируются.
 */
export function epicWouldCycle(existing: readonly RelationEdge[], fromId: string, toId: string): boolean {
  if (fromId === toId)
    return true

  const children = new Map<string, string[]>()
  for (const edge of existing) {
    if (edge.type !== 'epic')
      continue
    children.set(edge.from_id, [...children.get(edge.from_id) ?? [], edge.to_id])
  }

  const visited = new Set([toId])
  const queue = [toId]
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const child of children.get(current) ?? []) {
      if (child === fromId)
        return true
      if (visited.has(child))
        continue
      visited.add(child)
      queue.push(child)
    }
  }
  return false
}

/**
 * Нормализация пояснения связи (ADR 0010): пробелы по краям срезаются,
 * пустое — пояснения нет (null). Длина считается символами, не байтами
 * (`relationExplanationRule`); нарушение — ValidationError по полю
 * `explanation`. Одна точка нормализации для создания и правки связи.
 */
export function relationExplanation(raw: string): string | null {
  const value = raw.trim()
  if (value === '')
    return null

  const problem = relationExplanationRule(value)
  if (problem !== null)
    throw new ValidationError({ explanation: problem })

  return value
}

/**
 * id связи из тройки (ADR 0010: id в файле нет, ребро опознаётся тройкой).
 * Для `relates` пара упорядочивается — обратная запись даёт тот же id;
 * направленные типы хранят направление в id.
 */
export function relationIdOf(type: RelationType, fromId: string, toId: string): string {
  if (type !== 'relates')
    return `${type}:${fromId}:${toId}`
  return fromId <= toId ? `relates:${fromId}:${toId}` : `relates:${toId}:${fromId}`
}
