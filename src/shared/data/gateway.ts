import type { TaskStorage } from './storage'
import type { IndexedRelation, IndexedRelationHolder } from './task-index'
import type { BrokenTaskItem, Relations, SearchResult, StepAdvanceResult, StepUndoAdvanceResult, TaskFacets, TaskList, TaskListParams, TaskSearchParams, TaskSort, TaskStatusCounts } from './types'
import type { DomainDeps } from '@/domain'
import type { FileProblem, FileRelationEntry, RelationFileKey } from '@/file'
import type { BilingualText, Link, Note, PlanItem, Question, Relation, RelationTask, Step, Task, TaskCreateRequest, TaskLinkCreateRequest, TaskRelation, TaskRelationCreateRequest, TaskRelationUpdateRequest, TaskStatus, TaskStepUpdateRequest, TaskUpdateRequest } from '@/model'
import {
  addFirstStep,
  advanceStep,
  archiveTask,
  completeTask,
  createLink,
  createNote,
  createPlanItem,
  createQuestion,
  createTask as createTaskDomain,
  deleteLink,
  deleteNote,
  deletePlanItem,
  deleteQuestion,
  epicWouldCycle,
  hasRelation,
  relationEndpoints,
  relationExplanation,
  relationIdOf,
  reopenQuestion,
  reopenTask,
  resolveQuestion,
  touchTask,
  unarchiveTask,
  undoAdvanceStep,
  updateNote,
  updatePlanItem,
  updateStep,
  updateTask as updateTaskDomain,
} from '@/domain'
import { isTaskId, parseTaskFile, serializeTaskFile, wikilinkFor, writeRelationKey } from '@/file'
import { ConflictError, NOT_FOUND_TEXTS, NotFoundError, ValidationError } from '@/model'
import { sanitizeFileName, uniqueFileName } from './naming'
import { buildFacets, buildListPage, buildStatusCounts, searchCards, splitSearchWords } from './query'
import { baseName, joinPath, normalizeFolder, parentPath } from './storage'
import { relationEdgeOf, TaskIndex } from './task-index'

/**
 * Шлюз задач (ADR 0009: единственное место, через которое интерфейс ходит
 * к данным) — сигнатуры функций прежнего шлюза поверх `@/file` и `@/domain`.
 * Одна операция — один атомарный `process` файла задачи:
 * прочитать, проверить разбор, применить доменную операцию с инжектированными
 * часами и генератором ULID, записать через сериализатор. Часы и
 * генератор — настоящие, из зависимостей плагина; папка новых задач
 * читается у зависимостей на каждом создании, поэтому смена настройки
 * действует без пересборки шлюза.
 */

/** Ошибка записи в нарушенную задачу: интерфейс ветвится по типу и показывает перечень проблем. */
export class BrokenTaskError extends Error {
  /** Путь файла с нарушенной структурой. */
  readonly path: string
  /** Название — имя файла. */
  readonly title: string
  /** id из свойств; null, когда id не читается. */
  readonly id: string | null
  /** Перечень проблем файла, включая повтор id. */
  readonly problems: FileProblem[]

  constructor(item: BrokenTaskItem) {
    super(`data: task file is broken — ${item.path}`)
    this.name = 'BrokenTaskError'
    this.path = item.path
    this.title = item.title
    this.id = item.id
    this.problems = item.problems
  }
}

/** Зависимости шлюза: хранилище, настоящие часы, генератор ULID и папка новых задач. */
export interface TaskGatewayDeps {
  storage: TaskStorage
  /** Текущий момент — строка ISO 8601 UTC (`formatTimestamp(new Date())`). */
  now: () => string
  /** Новый ULID в верхнем регистре. */
  nextId: () => string
  /** Папка для новых файлов: читается на каждом создании задачи; хвостовые слэши нормализует шлюз. */
  getTasksFolder: () => string
}

/**
 * Подписка на документ задачи. Обратный вызов получает новый документ при
 * каждой перемене его записи в индексе:
 *
 * - запись через шлюз или правка файла руками в режиме markdown — документ;
 * - переименование файла — подписка следует за id: документ с новым
 *   названием (название — имя файла);
 * - файл сломан руками, удалён или его id продублирован другим файлом —
 *   `null`; вид перечитывает `getTask(id)` и ветвится по
 *   `BrokenTaskError`/`NotFoundError`. Если файл вернётся (починка руками,
 *   появление файла с тем же id), вызовы с документом возобновятся.
 *
 * Немедленного вызова при подписке нет — только по факту изменения.
 */
export type TaskSubscriber = (task: Task | null) => void

/**
 * Подписка на перестроение индекса (сводка #14): обратный вызов зовётся
 * без аргументов, когда событие хранилища затронуло файлы задач — создан,
 * изменён, удалён, переименован или испорчен файл с маркером. События
 * посторонних заметок вызова не дают. Немедленного вызова при подписке
 * нет — только по факту изменения.
 */
export type IndexSubscriber = () => void

/** Поверхность шлюза задач: те же имена, параметры и типы, что у прежнего шлюза. */
export interface TaskGateway {
  getTask: (id: string) => Promise<Task>
  createTask: (body: TaskCreateRequest) => Promise<Task>
  updateTask: (id: string, body: TaskUpdateRequest) => Promise<Task>
  listTasks: (params?: TaskListParams) => Promise<TaskList>
  getTaskFacets: (params?: { status?: TaskStatus }) => Promise<TaskFacets>
  getTaskCounts: () => Promise<TaskStatusCounts>
  searchTasks: (params: TaskSearchParams) => Promise<SearchResult>
  createStep: (taskId: string, title: string) => Promise<Step>
  advanceStep: (taskId: string, stepId: string, nextTitle: string) => Promise<StepAdvanceResult>
  undoAdvanceStep: (taskId: string, stepId: string) => Promise<StepUndoAdvanceResult>
  updateStep: (taskId: string, stepId: string, body: TaskStepUpdateRequest) => Promise<Step>
  createNote: (taskId: string, text: string) => Promise<Note>
  updateNote: (taskId: string, noteId: string, text: string) => Promise<Note>
  deleteNote: (taskId: string, noteId: string) => Promise<void>
  createQuestion: (taskId: string, text: string) => Promise<Question>
  resolveQuestion: (taskId: string, questionId: string) => Promise<Question>
  reopenQuestion: (taskId: string, questionId: string) => Promise<Question>
  deleteQuestion: (taskId: string, questionId: string) => Promise<void>
  createLink: (taskId: string, body: TaskLinkCreateRequest) => Promise<Link>
  deleteLink: (taskId: string, linkId: string) => Promise<void>
  /** Новая связь (ADR 0010): две последовательные записи — ключ на хранящей стороне и `updated` у обеих задач. */
  createRelation: (taskId: string, body: TaskRelationCreateRequest) => Promise<TaskRelation>
  /** Все связи задач владельца — рёбра будущего графа (4.2). */
  listRelations: () => Promise<Relations>
  /** Удаляет связь по id из тройки; рёбра на пропавшую задачу удаляются той же операцией. */
  deleteRelation: (relationId: string) => Promise<void>
  /** Правит пояснение связи по id из тройки; пустая строка стирает алиас (ADR 0010, 4.3). */
  updateRelation: (relationId: string, body: TaskRelationUpdateRequest) => Promise<void>
  createPlanItem: (taskId: string, text: string) => Promise<PlanItem>
  updatePlanItem: (taskId: string, itemId: string, text: string) => Promise<PlanItem>
  deletePlanItem: (taskId: string, itemId: string) => Promise<void>
  completeTask: (id: string) => Promise<Task>
  reopenTask: (id: string) => Promise<Task>
  archiveTask: (id: string) => Promise<Task>
  unarchiveTask: (id: string) => Promise<Task>
  subscribe: (taskId: string, callback: TaskSubscriber) => () => void
  /**
   * Путь файла задачи по id (навигатор, сводка #14): чистой — путь
   * индекса, нарушенной — путь из нарушенной записи; null — id неизвестен.
   */
  taskPath: (id: string) => string | null
  /** id задачи по пути файла (граф — выделение узла); null — путь — не задача. */
  taskIdForPath: (path: string) => string | null
  /** Нарушенные файлы индекса — с перечнем проблем, для пометки в сводке. */
  listBrokenTasks: () => BrokenTaskItem[]
  /**
   * Подписка на перестроение индекса: сводка перезагружает список, счётчики
   * и фасеты при изменениях файлов задач в vault. Отписка — снятие вида.
   */
  subscribeAll: (callback: IndexSubscriber) => () => void
  /** Отписка от событий хранилища — настоящий `onunload` плагина. */
  dispose: () => void
}

const NOT_FOUND = NOT_FOUND_TEXTS.task_not_found
const RELATION_NOT_FOUND = NOT_FOUND_TEXTS.relation_not_found

/** Ошибка «не найдено»: сообщение — русский текст прежним вызовам, `text` — двуязычный (ADR 0014). */
function notFound(text: BilingualText): NotFoundError {
  return new NotFoundError(text.ru, text)
}

/** Ключ хранящей стороны по типу связи (ADR 0010): ключ `blocked_by` отвечает `blocks`, `related` — `relates`. */
function relationKeyOf(type: Relation['type']): RelationFileKey {
  return type === 'blocks' ? 'blocked_by' : type === 'relates' ? 'related' : 'epic'
}

/** Минимальная карточка соседа по документу задачи. */
function relationCardOf(doc: Task): RelationTask {
  return { id: doc.id, title: doc.title, status: doc.status, category: doc.category }
}

const TASK_STATUSES: readonly TaskStatus[] = ['active', 'completed', 'archived']
const TASK_SORTS: readonly TaskSort[] = ['updated', 'deadline']

const LIST_DEFAULTS = { status: 'active', sort: 'updated', page: 1, limit: 50 } as const
const SEARCH_DEFAULT_LIMIT = 8
const LIMIT_MAX = 50
const QUERY_MAX_RUNES = 200

/** Правило запроса вне своих границ — не карта полей, а плоская ошибка (как ErrInvalidQuery в Go). */
function invalidQuery(): Error {
  return new Error('tasks: invalid query')
}

/** Документ из результата операции домена: у результата всегда есть документ задачи. */
function docOf(result: Task | { task: Task }): Task {
  return 'task' in result ? result.task : result
}

/** Карта полей ValidationError из проблем файла: место-ключ даёт имя поля, место в разделе — имя раздела. */
function fieldsFromProblems(problems: FileProblem[]): Record<string, BilingualText> {
  const fields: Record<string, BilingualText> = {}
  for (const problem of problems) {
    const field = problem.place.kind === 'key' ? problem.place.key : problem.place.section
    fields[field] ??= problem.text
  }
  return fields
}

export async function createTaskGateway(deps: TaskGatewayDeps): Promise<TaskGateway> {
  const domain: DomainDeps = { now: deps.now, nextId: deps.nextId }
  const index = new TaskIndex(deps.storage)
  const subscribers = new Map<string, Set<TaskSubscriber>>()
  const indexSubscribers = new Set<IndexSubscriber>()

  /** Будит подписчиков затронутых id: документ или null по текущему состоянию индекса. */
  function notify(ids: string[]): void {
    for (const id of ids) {
      const set = subscribers.get(id)
      if (set === undefined) {
        continue
      }
      const doc = index.task(id)
      for (const callback of [...set]) {
        callback(doc)
      }
    }
  }

  /** Будит подписчиков перестроения индекса (сводка). */
  function notifyAll(): void {
    for (const callback of [...indexSubscribers]) {
      callback()
    }
  }

  /** Путь представлен в индексе: чистой задачей или нарушенной записью. */
  function isIndexPath(path: string): boolean {
    return index.idAt(path) !== null || index.brokenAt(path) !== null
  }

  /** Перечитывает путь, будит подписчиков и отвечает затронутые id. Обрыв события (например, ошибка чтения) не рушит рассылку — следующим событием или пересборкой индекс догонит. */
  function resync(path: string): Promise<string[]> {
    return index.sync(path).then((ids) => {
      notify(ids)
      return ids
    })
  }

  /** Событие файла: перечитать и решить, коснулось ли оно файлов задач. */
  function resyncAndNotifyAll(path: string): Promise<void> {
    return resync(path)
      .then(ids => (ids.length > 0 || isIndexPath(path) ? notifyAll() : undefined))
      .catch(() => {})
  }

  /** Документ по свежезаписанному файлу: индекс держит разбор последнего текста; сломанная запись отклоняется, файл не откатывается. */
  function writtenDoc(taskId: string, path: string): Task {
    const broken = index.brokenAt(path)
    if (broken !== null) {
      throw new BrokenTaskError(broken)
    }
    const doc = index.task(taskId)
    if (doc === null) {
      throw notFound(NOT_FOUND)
    }
    return doc
  }

  // Обработчики отдают обещание: хранилище, которое умеет ждать (память в
  // тестах), разрешает операцию после догрузки; живой Obsidian — нет, там
  // догрузка ведёт себя как обычно.
  const offStorage = deps.storage.subscribe({
    created: path => resyncAndNotifyAll(path),
    modified: path => resyncAndNotifyAll(path),
    deleted: (path) => {
      // Проверка до forget: после него путь уже не представлен в индексе.
      const indexed = isIndexPath(path)
      const affected = index.forget(path)
      notify(affected)
      if (indexed || affected.length > 0)
        notifyAll()
    },
    renamed: (path, oldPath) => {
      const indexed = isIndexPath(oldPath)
      const affected = index.forget(oldPath)
      return resync(path)
        .then((ids) => {
          notify([...affected, ...ids])
          if (indexed || affected.length > 0 || ids.length > 0 || isIndexPath(path))
            notifyAll()
        })
        .catch(() => {})
    },
    metadataChanged: path => resyncAndNotifyAll(path),
    // Кэш метаданных перестроил разметку всех файлов: события creation не
    // было, а состав задач мог измениться — сводка перечитывает список.
    metadataResolved: () => index.rebuildAll().then(ids => notify(ids)).then(notifyAll).catch(() => {}),
  })

  // Первый скан: в памяти хранилище готово сразу, в Obsidian кэш метаданных
  // может быть холодным — тогда наполнит событие metadataResolved.
  await index.rebuildAll()

  const siblingsOf = (folder: string, exceptPath?: string): string[] =>
    deps.storage.listMarkdownFiles()
      .filter(path => parentPath(path) === folder && path !== exceptPath)
      .map(baseName)

  const uniquePath = (folder: string, title: string, fallbackName: string, exceptPath?: string): string =>
    joinPath(folder, uniqueFileName(sanitizeFileName(title, fallbackName), new Set(siblingsOf(folder, exceptPath))))

  /**
   * Одна операция — один `process`: разбор свежего текста, сломанный файл
   * закрывает запись ошибкой `BrokenTaskError`, доменная операция,
   * сериализация и обратный разбор записи: домен мог принять то, чего файл
   * не удержит, — тогда запись отклоняется `ValidationError` до записи, файл
   * остаётся как был. После записи индекс перечитывает файл и подписчики
   * получают документ.
   */
  async function mutate<R extends Task | { task: Task }>(taskId: string, operation: (task: Task) => R): Promise<{ value: R, doc: Task }> {
    const broken = index.brokenItem(taskId)
    if (broken !== null) {
      throw new BrokenTaskError(broken)
    }

    const path = index.pathOf(taskId)
    if (path === null) {
      throw notFound(NOT_FOUND)
    }

    let value: R | undefined
    await deps.storage.process(path, (source) => {
      const parsed = parseTaskFile(source, path)
      if (parsed.broken) {
        throw new BrokenTaskError({ path, title: parsed.title, id: parsed.id, problems: parsed.problems })
      }
      const result = operation(parsed.task)
      const written = serializeTaskFile(docOf(result), source)
      // Домен принял то, чего файл не удержит: запись не разбиралась бы
      // обратно. Отклоняем до записи — файл не остаётся нарушенным.
      const reparsed = parseTaskFile(written, path)
      if (reparsed.broken) {
        throw new ValidationError(fieldsFromProblems(reparsed.problems))
      }
      value = result
      return written
    })

    notify(await index.sync(path))

    return { value: value as R, doc: writtenDoc(taskId, path) }
  }

  /**
   * Одна запись связи (ADR 0010): внутри `process` — свежий разбор файла,
   * операция ключа над текущими записями, каноническая переписка тронутого
   * ключа, сдвиг `updated` и обратный разбор. Нарушенный файл отклоняет
   * запись `BrokenTaskError`, файл остаётся как был; после записи индекс
   * перечитывает файл и подписчики обеих сторон получают документы.
   */
  async function rewriteRelationKey(
    path: string,
    key: RelationFileKey,
    operation: (entries: FileRelationEntry[], holderId: string) => FileRelationEntry[],
  ): Promise<void> {
    await deps.storage.process(path, (source) => {
      const parsed = parseTaskFile(source, path)
      if (parsed.broken) {
        throw new BrokenTaskError({ path, title: parsed.title, id: parsed.id, problems: parsed.problems })
      }
      const written = writeRelationKey(source, key, operation(parsed.relations[key], parsed.task.id))
      const reparsed = parseTaskFile(written, path)
      if (reparsed.broken) {
        throw new BrokenTaskError({ path, title: reparsed.title, id: reparsed.id, problems: reparsed.problems })
      }
      // Ключ тронула операция связи — `updated` сдвигается той же записью.
      const serialized = serializeTaskFile(touchTask(reparsed.task, domain), written)
      const final = parseTaskFile(serialized, path)
      if (final.broken) {
        throw new BrokenTaskError({ path, title: final.title, id: final.id, problems: final.problems })
      }
      return serialized
    })

    notify(await index.sync(path))
  }

  /** Сторона записи на конце ссылки: id чистой задачи, иначе сырой linkpath — сосед не разрешается (ADR 0010). */
  function sideOfEntry(entry: FileRelationEntry, holderPath: string): string {
    if (entry.link === null) {
      return entry.text
    }
    const resolved = deps.storage.resolveLink(entry.link.linkpath, holderPath)
    return (resolved === null ? undefined : index.cleanIdAt(resolved)) ?? entry.link.linkpath
  }

  /**
   * Правка держателей одного ребра: каждому файлу-держателю — его ключ и
   * операция над текущими записями (свежий holderId — из разбора файла).
   * Возвращает пути тронутых файлов.
   */
  async function rewriteEdgeHolders(
    holders: readonly IndexedRelationHolder[],
    operation: (entries: FileRelationEntry[], holderId: string, holder: IndexedRelationHolder) => FileRelationEntry[],
  ): Promise<Set<string>> {
    const touched = new Set<string>()
    for (const holder of holders) {
      await rewriteRelationKey(holder.path, holder.key, (entries, holderId) => operation(entries, holderId, holder))
      touched.add(holder.path)
    }
    return touched
  }

  /** Сдвигает `updated` задачам на концах ребра, чьи файлы держатели не трогали (ADR 0010). */
  async function touchEdgeEndpoints(edge: Pick<IndexedRelation, 'from_id' | 'to_id'>, touched: Set<string>): Promise<void> {
    for (const endpointId of [edge.from_id, edge.to_id]) {
      if (!isTaskId(endpointId)) {
        continue
      }
      const path = index.pathOf(endpointId)
      if (path === null || touched.has(path)) {
        continue
      }
      await mutate(endpointId, task => touchTask(task, domain))
      touched.add(path)
    }
  }

  async function requireDoc(taskId: string): Promise<Task> {
    const doc = index.task(taskId)
    if (doc !== null) {
      return doc
    }
    const broken = index.brokenItem(taskId)
    if (broken !== null) {
      throw new BrokenTaskError(broken)
    }
    throw notFound(NOT_FOUND)
  }

  const gateway: TaskGateway = {
    async getTask(id) {
      return requireDoc(id)
    },

    async createTask(body) {
      // Валидация заявки — доменная: ValidationError с картой полей уходит наружу.
      const doc = createTaskDomain(body, domain)

      const folder = normalizeFolder(deps.getTasksFolder())
      const path = uniquePath(folder, doc.title, doc.id)
      await deps.storage.create(path, serializeTaskFile(doc, ''))
      await index.sync(path)

      // Название — имя файла: замена символов и суффикс могут поправить его.
      // Ответ — то, что говорит записанный файл: вышла из записи сломанной —
      // BrokenTaskError, а не документ из памяти.
      return writtenDoc(doc.id, path)
    },

    async updateTask(id, body) {
      // Название живёт в документе операции: у перечитанного файла оно ещё по
      // старому пути. Целевое имя ищем без самого файла — иначе файл «занято
      // сам собой» и получает суффикс.
      const { value } = await mutate(id, task => updateTaskDomain(task, body, domain))

      // Событие rename переставит индекс; здесь переставляем сразу — возврат
      // и подписчики не зависят от очереди событий.
      const path = index.pathOf(id)
      if (path !== null) {
        const wanted = uniquePath(parentPath(path), value.title, value.id, path)
        if (wanted !== path) {
          const affected = index.forget(path)
          await deps.storage.rename(path, wanted)
          notify([...affected, ...await index.sync(wanted)])
        }
      }

      return requireDoc(id)
    },

    async listTasks(params = {}) {
      const query = {
        status: params.status ?? LIST_DEFAULTS.status,
        sort: params.sort ?? LIST_DEFAULTS.sort,
        page: params.page ?? LIST_DEFAULTS.page,
        limit: params.limit ?? LIST_DEFAULTS.limit,
        category: params.category,
        tag: params.tag,
      }
      if (!TASK_STATUSES.includes(query.status) || !TASK_SORTS.includes(query.sort) || query.page < 1 || query.limit < 1 || query.limit > LIMIT_MAX) {
        throw invalidQuery()
      }

      return buildListPage(index.allTasks(), query)
    },

    async getTaskFacets(params = {}) {
      const status = params.status
      if (status !== undefined && !TASK_STATUSES.includes(status)) {
        throw invalidQuery()
      }

      return buildFacets(index.allTasks(), status ?? null)
    },

    async getTaskCounts() {
      return buildStatusCounts(index.allTasks())
    },

    async searchTasks(params) {
      const limit = params.limit ?? SEARCH_DEFAULT_LIMIT
      if (limit < 1 || limit > LIMIT_MAX) {
        throw invalidQuery()
      }
      const runes = [...params.q].length
      const words = splitSearchWords(params.q)
      if (runes < 1 || runes > QUERY_MAX_RUNES || words.length === 0) {
        throw invalidQuery()
      }

      return { items: searchCards(index.allTasks(), words, limit) }
    },

    async createStep(taskId, title) {
      const { value } = await mutate(taskId, task => addFirstStep(task, { title }, domain))
      return value.step
    },

    async advanceStep(taskId, stepId, nextTitle) {
      const { value } = await mutate(taskId, task => advanceStep(task, stepId, { next_title: nextTitle }, domain))
      return { done: value.done, next: value.next }
    },

    async undoAdvanceStep(taskId, stepId) {
      const { value } = await mutate(taskId, task => undoAdvanceStep(task, stepId, domain))
      return { done: value.step }
    },

    async updateStep(taskId, stepId, body) {
      const { value } = await mutate(taskId, task => updateStep(task, stepId, body, domain))
      return value.step
    },

    async createNote(taskId, text) {
      const { value } = await mutate(taskId, task => createNote(task, { text }, domain))
      return value.note
    },

    async updateNote(taskId, noteId, text) {
      const { value } = await mutate(taskId, task => updateNote(task, noteId, { text }, domain))
      return value.note
    },

    async deleteNote(taskId, noteId) {
      await mutate(taskId, task => deleteNote(task, noteId, domain))
    },

    async createQuestion(taskId, text) {
      const { value } = await mutate(taskId, task => createQuestion(task, { text }, domain))
      return value.question
    },

    async resolveQuestion(taskId, questionId) {
      const { value } = await mutate(taskId, task => resolveQuestion(task, questionId, domain))
      return value.question
    },

    async reopenQuestion(taskId, questionId) {
      const { value } = await mutate(taskId, task => reopenQuestion(task, questionId, domain))
      return value.question
    },

    async deleteQuestion(taskId, questionId) {
      await mutate(taskId, task => deleteQuestion(task, questionId, domain))
    },

    async createLink(taskId, body) {
      const { value } = await mutate(taskId, task => createLink(task, body, domain))
      return value.link
    },

    async deleteLink(taskId, linkId) {
      await mutate(taskId, task => deleteLink(task, linkId, domain))
    },

    async createRelation(taskId, body) {
      // Пояснение и правила полей заявки — доменные: ValidationError с картой полей уходит наружу.
      const explanation = relationExplanation(body.explanation ?? '')
      const endpoints = relationEndpoints(taskId, body)

      // Цель должна разрешаться в чистый документ задачи (ADR 0010), иначе — «Задача не найдена».
      const target = index.task(body.target_id)
      if (target === null) {
        throw notFound(NOT_FOUND)
      }

      // Нарушенный файл записи не принимает — ни хранящая сторона, ни вторая задача.
      const holderId = endpoints.type === 'relates' ? endpoints.from_id : endpoints.to_id
      const otherId = holderId === endpoints.from_id ? endpoints.to_id : endpoints.from_id
      for (const id of [taskId, holderId, otherId]) {
        const broken = index.brokenItem(id)
        if (broken !== null) {
          throw new BrokenTaskError(broken)
        }
      }

      // Дубль и цикл эпиков — по рёбрам индекса; обратная запись `related` — тот же дубль.
      const edges = index.relations()
      if (hasRelation(edges, endpoints.from_id, endpoints.to_id, endpoints.type)) {
        throw new ConflictError('relation_exists')
      }
      if (endpoints.type === 'epic' && epicWouldCycle(edges, endpoints.from_id, endpoints.to_id)) {
        throw new ConflictError('epic_cycle')
      }

      const holderPath = index.pathOf(holderId)
      const other = index.task(otherId)
      if (holderPath === null || other === null) {
        throw notFound(NOT_FOUND)
      }

      // Ключ перечисляет другую сторону: её название и есть имя файла;
      // пояснение живёт алиасом ссылки (ADR 0010).
      await rewriteRelationKey(holderPath, relationKeyOf(endpoints.type), entries => [
        ...entries,
        { text: wikilinkFor(other.title, explanation), link: { linkpath: other.title, alias: explanation } },
      ])

      // Вторая последовательная запись: `updated` у другой задачи (ADR 0010).
      await mutate(otherId, task => touchTask(task, domain))

      return {
        id: relationIdOf(endpoints.type, endpoints.from_id, endpoints.to_id),
        from_id: endpoints.from_id,
        to_id: endpoints.to_id,
        type: endpoints.type,
        explanation,
        created_at: null,
        other: relationCardOf(target),
      }
    },

    async listRelations() {
      return {
        items: index.relations().map(({ id, type, from_id, to_id, explanation }): Relation => ({
          id,
          from_id,
          to_id,
          type,
          explanation,
          created_at: null,
        })),
      }
    },

    async deleteRelation(relationId) {
      const edge: IndexedRelation | undefined = index.relations().find(relation => relation.id === relationId)
      if (edge === undefined) {
        throw notFound(RELATION_NOT_FOUND)
      }

      // Ребро, записанное руками в оба файла, склеивается в одно — вычищаем первую совпавшую запись из каждого держателя.
      const touched = await rewriteEdgeHolders(edge.holders, (entries, holderId, holder) => {
        let removed = false
        return entries.filter((entry) => {
          if (removed) {
            return true
          }
          const edgeOfEntry = relationEdgeOf(holderId, sideOfEntry(entry, holder.path), holder.key)
          const matches = relationIdOf(edgeOfEntry.type, edgeOfEntry.from_id, edgeOfEntry.to_id) === edge.id
          removed = matches
          return !matches
        })
      })

      // `updated` у обеих задач (ADR 0010): файлы концов, не тронутые вычисткой ключей.
      await touchEdgeEndpoints(edge, touched)
    },

    async updateRelation(relationId, body) {
      // Нормализация пояснения — доменная: пустое стирает алиас, лимит ловится до записей.
      const explanation = relationExplanation(body.explanation)

      const edge: IndexedRelation | undefined = index.relations().find(relation => relation.id === relationId)
      if (edge === undefined) {
        throw notFound(RELATION_NOT_FOUND)
      }

      // Пояснение вписывается в первую совпавшую запись каждого держателя: ребро,
      // записанное руками в оба файла, остаётся одним (ADR 0010). Запись
      // каноническая из разобранной ссылки — подзаголовок не сохраняется.
      const touched = await rewriteEdgeHolders(edge.holders, (entries, holderId, holder) => {
        let replaced = false
        return entries.map((entry) => {
          if (replaced || entry.link === null) {
            return entry
          }
          const edgeOfEntry = relationEdgeOf(holderId, sideOfEntry(entry, holder.path), holder.key)
          if (relationIdOf(edgeOfEntry.type, edgeOfEntry.from_id, edgeOfEntry.to_id) !== edge.id) {
            return entry
          }
          replaced = true
          const text = wikilinkFor(entry.link.linkpath, explanation)
          return { text, link: { linkpath: entry.link.linkpath, alias: explanation } }
        })
      })

      // Правка связи сдвигает updated обеих задач, как создание и удаление.
      await touchEdgeEndpoints(edge, touched)
    },

    async createPlanItem(taskId, text) {
      const { value } = await mutate(taskId, task => createPlanItem(task, { text }, domain))
      return value.item
    },

    async updatePlanItem(taskId, itemId, text) {
      const { value } = await mutate(taskId, task => updatePlanItem(task, itemId, { text }, domain))
      return value.item
    },

    async deletePlanItem(taskId, itemId) {
      await mutate(taskId, task => deletePlanItem(task, itemId, domain))
    },

    async completeTask(id) {
      const { doc } = await mutate(id, task => completeTask(task, domain))
      return doc
    },

    async reopenTask(id) {
      const { doc } = await mutate(id, task => reopenTask(task, domain))
      return doc
    },

    async archiveTask(id) {
      const { doc } = await mutate(id, task => archiveTask(task, domain))
      return doc
    },

    async unarchiveTask(id) {
      const { doc } = await mutate(id, task => unarchiveTask(task, domain))
      return doc
    },

    subscribe(taskId, callback) {
      // Повторы раздачи отсекаются раньше: sync не будит подписчиков на
      // неизменившемся разборе (sameParsed), а переименование собирает один
      // id дважды — из forget и из чтения нового пути; тот же объект из
      // индекса отсекается здесь, по объекту. Каждый null доходит всегда:
      // «файл сломан» и «файл удалён» вид различает перечитыванием getTask,
      // а не по числу null.
      let last: Task | null | undefined
      const deliver: TaskSubscriber = (doc) => {
        if (doc !== null && doc === last) {
          return
        }
        last = doc
        callback(doc)
      }

      let set = subscribers.get(taskId)
      if (set === undefined) {
        set = new Set()
        subscribers.set(taskId, set)
      }
      set.add(deliver)

      return () => {
        set.delete(deliver)
        if (set.size === 0) {
          subscribers.delete(taskId)
        }
      }
    },

    taskPath(id) {
      return index.pathOf(id) ?? index.brokenItem(id)?.path ?? null
    },

    taskIdForPath(path) {
      return index.idAt(path)
    },

    listBrokenTasks() {
      return index.brokenItems()
    },

    subscribeAll(callback) {
      indexSubscribers.add(callback)

      return () => {
        indexSubscribers.delete(callback)
      }
    },

    dispose() {
      offStorage()
      subscribers.clear()
      indexSubscribers.clear()
    },
  }

  return gateway
}
