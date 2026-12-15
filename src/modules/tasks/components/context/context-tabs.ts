import type { Component } from 'vue'
import type { BilingualText } from '@/model'
import { TEXTS } from './context-tabs.texts'
import LinksPanel from './LinksPanel.vue'
import NotesPanel from './NotesPanel.vue'
import PlanPanel from './PlanPanel.vue'
import QuestionsPanel from './QuestionsPanel.vue'
import RelationsPanel from './RelationsPanel.vue'

/** Id вкладок контекста: единственный источник для страницы и панели. */
export const PLAN_TAB_ID = 'plan'
export const NOTES_TAB_ID = 'notes'
export const LINKS_TAB_ID = 'links'
export const QUESTIONS_TAB_ID = 'questions'
export const RELATIONS_TAB_ID = 'relations'

/**
 * Вкладка контекста вместе с её панелью: одна запись подключает и
 * сегмент строки вкладок, и содержимое. Новая вкладка добавляется здесь,
 * без правки разметки каркаса. Подпись двуязычная (ADR 0008): страница
 * задачи резолвит её в `TaskTab` при отрисовке.
 */
export interface ContextTab {
  id: string
  label: BilingualText
  component: Component
}

/** Вкладки контекста в порядке дизайна §2.4. */
export const CONTEXT_TABS: ContextTab[] = [
  { id: PLAN_TAB_ID, label: TEXTS.plan, component: PlanPanel },
  { id: NOTES_TAB_ID, label: TEXTS.notes, component: NotesPanel },
  { id: LINKS_TAB_ID, label: TEXTS.links, component: LinksPanel },
  { id: QUESTIONS_TAB_ID, label: TEXTS.questions, component: QuestionsPanel },
  { id: RELATIONS_TAB_ID, label: TEXTS.relations, component: RelationsPanel },
]

/** id панели вкладки: `aria-controls` сегмента и сам `tabpanel`. */
export function contextPanelId(id: string): string {
  return `task-context-panel-${id}`
}

/** id сегмента вкладки: `aria-labelledby` её панели. */
export function taskTabId(id: string): string {
  return `task-tab-${id}`
}
