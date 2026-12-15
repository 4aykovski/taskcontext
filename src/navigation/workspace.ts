import type { App } from 'obsidian'
import { VIEW_TYPE_SUMMARY, VIEW_TYPE_TASK } from '@/views/view-types'

/** Тип активного вида; null — активного листа нет. */
export function activeViewType(app: App): string | null {
  const active = app.workspace.activeLeaf
  return active === null ? null : active.view.getViewType()
}

/** Активен ли вид TaskContext (задача или сводка). */
export function isTaskcontextViewActive(app: App): boolean {
  const type = activeViewType(app)
  return type === VIEW_TYPE_TASK || type === VIEW_TYPE_SUMMARY
}
