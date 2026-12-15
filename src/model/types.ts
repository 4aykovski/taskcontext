/**
 * Типы документа задачи — перенос типов бывшего API (ADR 0014): имена полей
 * snake_case как раньше, чтобы модули интерфейса при переносе не менялись.
 * Ключи файла — по ADR 0009, их маппинг — в тикете #5 (src/file).
 *
 * Времена — строки ISO 8601 UTC, дедлайн — строка `YYYY-MM-DD` или null:
 * документ читается и пишется в файл как текст, время разбирает слой дат.
 */

/** Жизненный цикл: в работе → завершена → в архиве. Архив доступен из любого статуса и не завершает задачу. */
export type TaskStatus = 'active' | 'completed' | 'archived'

/**
 * Тип связи между задачами. `epic` — иерархия «эпик → подзадача»: источник
 * (`from_id`) — эпик; `blocks` — зависимость: источник — блокирующая задача;
 * `relates` — двусторонняя смысловая связь.
 */
export type RelationType = 'epic' | 'blocks' | 'relates'

/** Текущий шаг: вычисляется — последний шаг цепочки, если он не завершён. */
export interface TaskCurrentStep {
  id: string
  title: string
}

/** Шаг цепочки. Выполненные шаги идут подряд с начала, за ними не более одного незавершённого шага; `done` вычисляется из `completed_at`. */
export interface Step {
  id: string
  task_id: string
  title: string
  description: string
  done: boolean
  started_at: string
  completed_at: string | null
}

/** Пункт плана — шаг будущего, в цепочку попадает через `advance`; `position` вычисляется и не хранится. */
export interface PlanItem {
  id: string
  text: string
  position: number
}

/** Заметка о задаче; `updated_at` у новой заметки равен `created_at`. */
export interface Note {
  id: string
  text: string
  created_at: string
  updated_at: string
}

/** Ссылка на внешнюю страницу; пустое название сервис заменяет доменом адреса. */
export interface Link {
  id: string
  url: string
  title: string
  created_at: string
}

/** Открытый вопрос о задаче; `resolved` вычисляется из `resolved_at`. */
export interface Question {
  id: string
  text: string
  created_at: string
  resolved: boolean
  resolved_at: string | null
}

/** Связь между двумя задачами владельца. Направление хранится как есть; для `relates` оно не важно. Файл момента связи не хранит (ADR 0010) — время null. */
export interface Relation {
  id: string
  from_id: string
  to_id: string
  type: RelationType
  /** Пояснение к связи — алиас wikilink (ADR 0010); null — пояснения нет. */
  explanation: string | null
  created_at: string | null
}

/** Минимальная карточка соседней задачи в связи: достаточно, чтобы показать связь и перейти на соседнюю задачу. */
export interface RelationTask {
  id: string
  title: string
  status: TaskStatus
  category: string | null
}

/**
 * Связь в документе задачи: хранимое направление плюс минимальная карточка
 * соседней задачи. Карточка null, когда сосед не разрешается в чистый
 * документ задачи: файл пропал, не задача, нарушена или id продублирован, —
 * связь живёт, показывается как «задача удалена» и удаляется (ADR 0010).
 */
export interface TaskRelation {
  id: string
  from_id: string
  to_id: string
  type: RelationType
  /** Пояснение к связи; связь общая — обе стороны видят одно и то же. */
  explanation: string | null
  created_at: string | null
  other: RelationTask | null
}

/** Карточка задачи для списка (ADR 0014): все поля документа, кроме пяти дочерних списков, с вычисляемыми значениями. */
export interface TaskCard {
  id: string
  title: string
  focus: string
  category: string | null
  tags: string[]
  deadline: string | null
  status: TaskStatus
  created_at: string
  updated_at: string
  completed_at: string | null
  archived_at: string | null
  current_step: TaskCurrentStep | null
  steps_done: number
  open_questions: number
  is_epic: boolean
  relations_count: number
}

/** Документ задачи (ADR 0014): все поля присутствуют всегда, отсутствие значения — null, дочерние списки — массивы. */
export interface Task {
  id: string
  title: string
  focus: string
  category: string | null
  tags: string[]
  deadline: string | null
  status: TaskStatus
  created_at: string
  updated_at: string
  completed_at: string | null
  archived_at: string | null
  current_step: TaskCurrentStep | null
  steps_done: number
  open_questions: number
  steps: Step[]
  plan: PlanItem[]
  notes: Note[]
  links: Link[]
  questions: Question[]
  relations: TaskRelation[]
}

/** Создание задачи: id, статус и времена ставит операция, не клиент. */
export interface TaskCreateRequest {
  title: string
  focus?: string
  category?: string | null
  tags?: string[]
  deadline?: string | null
}

/** Правка деталей: меняются только присутствующие поля; пустая строка очищает `focus`, `category` и `deadline`, пустой массив — `tags`, название не очищается. */
export interface TaskUpdateRequest {
  title?: string
  focus?: string
  category?: string | null
  tags?: string[]
  deadline?: string | null
}

/** Первый шаг: название цепочки во вновь созданной задаче. */
export interface TaskStepCreateRequest {
  title: string
}

/** Завершение шага: название следующего шага — одно действие с завершением текущего. */
export interface StepAdvanceRequest {
  next_title: string
}

/** Правка шага: название принимает только текущий шаг, описание — любой. */
export interface TaskStepUpdateRequest {
  title?: string
  description?: string
}

/** Новый пункт плана. */
export interface TaskPlanItemCreateRequest {
  text: string
}

/** Правка текста пункта плана. */
export interface TaskPlanItemUpdateRequest {
  text: string
}

/** Новая заметка. */
export interface TaskNoteCreateRequest {
  text: string
}

/** Правка текста заметки. */
export interface TaskNoteUpdateRequest {
  text: string
}

/** Новый вопрос о задаче. */
export interface TaskQuestionCreateRequest {
  text: string
}

/** Новая ссылка: название необязательно, пустое сервис заменяет доменом адреса. */
export interface TaskLinkCreateRequest {
  url: string
  title?: string
}

/**
 * Новая связь (ADR 0010): целевая задача, тип и признак «текущая задача —
 * источник». Для `relates` источником всегда считается текущая задача,
 * признак игнорируется; для `epic` и `blocks` он выбирает направление.
 * Отсутствующий `current_is_source` читается как `false` («источник —
 * выбранная задача»). Совпадение `target_id` с текущей задачей — ошибка по
 * полю `target_id`, значение `type` вне трёх известных — по полю `type`.
 */
export interface TaskRelationCreateRequest {
  /** ULID целевой задачи. */
  target_id: string
  /** Тип связи. */
  type: RelationType
  /** `true` — источник текущая задача, `false` — выбранная. */
  current_is_source?: boolean
  /** Пояснение к связи; отсутствие и пустая строка означают «пояснения нет». */
  explanation?: string
}

/**
 * Правка пояснения связи (ADR 0010: хранится алиасом ссылки). Пустая строка
 * законна — стирает пояснение, у ссылки не остаётся алиаса.
 */
export interface TaskRelationUpdateRequest {
  explanation: string
}
