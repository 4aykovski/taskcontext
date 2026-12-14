/**
 * Шлюз над vault и индекс задач (ADR 0001, ADR 0009; контракт C4) —
 * единственное место, через которое интерфейс ходит к данным. Наружу:
 * фабрика шлюза поверх интерфейса хранилища, конверты прежнего API,
 * ошибка нарушенной записи и хранилище в памяти для тестов. Реализация
 * поверх живого Obsidian — `createObsidianTaskStorage` из
 * `./obsidian-storage`; её импортирует только `src/main.ts`, чтобы бандл
 * тестов не тянул `obsidian`.
 */

export { BrokenTaskError, createTaskGateway } from './gateway'
export type { TaskGateway, TaskGatewayDeps, TaskSubscriber } from './gateway'
export { createMemoryTaskStorage, MemoryTaskStorage } from './memory-storage'
export type { MemoryStorageOptions } from './memory-storage'
export type { StorageHandlers, TaskStorage } from './storage'
export { baseName, joinPath, parentPath } from './storage'
export type {
  BrokenTaskItem,
  SearchResult,
  StepAdvanceResult,
  StepUndoAdvanceResult,
  TaskFacet,
  TaskFacets,
  TaskList,
  TaskListParams,
  TaskSearchParams,
  TaskSort,
  TaskStatusCounts,
} from './types'
export { createUlidGenerator, decodeUlidTime } from './ulid'
