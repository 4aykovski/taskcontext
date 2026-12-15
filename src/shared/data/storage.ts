/**
 * Хранилище под шлюзом: всё, что шлюзу нужно от vault, — в
 * одном небольшом интерфейсе. Две реализации: Obsidian (`Vault`,
 * `MetadataCache`, `FileManager`; своя логика — только `ensureFolder`) и
 * память для тестов, повторяющая семантику Obsidian (нормализованные пути,
 * process = «прочитал — изменил — записал», порядок событий). Шлюз не
 * импортирует `obsidian` — только этот интерфейс.
 */

/**
 * События хранилища: изменения файлов и метаданных + начальная готовность
 * кэша. Обработчик может вернуть обещание — в живом Obsidian события
 * приходят сразу, а асинхронную догрузку обработчик ведёт сам; хранилище
 * в памяти обещания ожидает, поэтому тесты детерминированы без таймеров.
 */
export interface StorageHandlers {
  /** Файл создан (в том числе снаружи плагина). */
  created?: (path: string) => void | Promise<void>
  /** Файл переписан (в том числе руками в режиме markdown). */
  modified?: (path: string) => void | Promise<void>
  /** Файл удалён. */
  deleted?: (path: string) => void | Promise<void>
  /** Файл переименован или перемещён: теперь он по `path`, был по `oldPath`. */
  renamed?: (path: string, oldPath: string) => void | Promise<void>
  /** Кэш метаданных переварил файл: свойства могли измениться. */
  metadataChanged?: (path: string) => void | Promise<void>
  /** Кэш метаданных готов первый раз: шлюз перестраивает индекс целиком. */
  metadataResolved?: () => void | Promise<void>
}

/**
 * Свойства файла из кэша метаданных: кэш либо ещё не разобрал файл
 * (`resolved: false`), либо разобрал — тогда `frontmatter` несёт его
 * свойства или null, когда свойств у файла нет. Различать два повода null
 * нужно для того, чтобы заметки без свойств не читались ради маркера.
 */
export type CachedFrontmatter
  = | { resolved: true, frontmatter: Record<string, unknown> | null }
    | { resolved: false }

/** Хранилище файлов vault, каким его видит шлюз задач. */
export interface TaskStorage {
  /** Текст файла или null, когда файла нет. */
  read: (path: string) => Promise<string | null>

  /**
   * Атомарная запись (Obsidian `Vault.process`): функция получает текущий
   * текст и возвращает новый; исключение в `rewrite` откладывает запись —
   * файл остаётся как был, ошибка доходит до вызывавшего. Файл обязан
   * существовать.
   */
  process: (path: string, rewrite: (source: string) => string) => Promise<string>

  /** Создаёт файл с текстом; существующий путь — ошибка (как `Vault.create`). */
  create: (path: string, source: string) => Promise<void>

  /** Переименовывает или перемещает файл; обновление ссылок — забота хранилища (`FileManager.renameFile`). */
  rename: (path: string, newPath: string) => Promise<void>

  /** Все markdown-файлы vault, пути. */
  listMarkdownFiles: () => string[]

  /** Кэшированные свойства файла (`MetadataCache`) — с признаком, разобрал ли кэш файл. */
  cachedFrontmatter: (path: string) => CachedFrontmatter

  /**
   * Разрешает linkpath (содержимое `[[…]]`) в путь файла —
   * `MetadataCache.getFirstLinkpathDest`: относительно файла с ссылкой,
   * затем от корня vault, затем совпадение по хвосту пути. null — ссылка
   * никуда не ведёт.
   */
  resolveLink: (linkpath: string, sourcePath: string) => string | null

  /** Подписка на события; возвращает отписку. */
  subscribe: (handlers: StorageHandlers) => () => void
}

/** Склеивает папку и имя: корень vault «/» не удваивается. */
export function joinPath(folder: string, name: string): string {
  return folder === '/' ? name : `${folder}/${name}`
}

/** Папка настроек без хвостовых слэшей: `TaskContext/` — `TaskContext`, пустая строка и `/` — корень vault. */
export function normalizeFolder(folder: string): string {
  const trimmed = folder.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

/** Папка пути: всё до последнего слэша; файл без папки лежит в корне. */
export function parentPath(path: string): string {
  const at = path.lastIndexOf('/')
  return at === -1 ? '/' : at === 0 ? '/' : path.slice(0, at)
}

/** Имя файла пути с расширением. */
export function baseName(path: string): string {
  const at = path.lastIndexOf('/')
  return at === -1 ? path : path.slice(at + 1)
}
