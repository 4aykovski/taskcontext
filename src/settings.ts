/**
 * Настройки TaskContext: читаются из `data.json` в `onload` и сохраняются
 * через `saveData`. Умолчания объединяются с сохранёнными.
 */

/** Настройки плагина. */
export interface TaskContextSettings {
  /** Папка vault, в которой создаются файлы новых задач. */
  tasksFolder: string
}

/** Папка новых задач по умолчанию. */
export const DEFAULT_SETTINGS: TaskContextSettings = { tasksFolder: 'TaskContext/' }

/**
 * Объединяет данные `loadData` с умолчаниями. `data.json` может не
 * существовать (`loadData` отдаёт `null`) или быть испорчен руками —
 * в обоих случаях настройки остаются рабочими.
 */
export function resolveSettings(saved: unknown): TaskContextSettings {
  const savedObject = typeof saved === 'object' && saved !== null ? (saved as Partial<TaskContextSettings>) : {}
  const tasksFolder = typeof savedObject.tasksFolder === 'string'
    ? savedObject.tasksFolder
    : DEFAULT_SETTINGS.tasksFolder

  return { tasksFolder }
}
