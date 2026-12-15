import type { App } from 'obsidian'

/**
 * `App.commands` не входит в публичные типы obsidian.d.ts, а плагину нужны
 * команды Obsidian — прежде всего `graph:open` (ADR 0013). Граница доступа
 * одна: без команды перехвата — честное предупреждение в консоли.
 */
interface CommandsApi {
  executeCommandById: (id: string) => void
}

/** Выполняет команду Obsidian по идентификатору; недоступность — не ошибка вида. */
export function executeCommandById(app: App, id: string): void {
  // Внутренности Obsidian, не покрытые типами: форма проверена спайком.
  const commands = (app as unknown as { commands?: CommandsApi }).commands
  if (commands === undefined) {
    console.warn(`[taskcontext] app.commands недоступен — команда «${id}» не выполнена`)
    return
  }

  commands.executeCommandById(id)
}
