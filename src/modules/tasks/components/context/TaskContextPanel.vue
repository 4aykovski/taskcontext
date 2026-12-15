<script setup lang="ts">
import type { Component } from 'vue'
import type { Task } from '@/model'
import type { TaskTab } from '@/modules/tasks/composables/use-task-tabs'
import { nextTick, ref, watch } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { useTaskGateway } from '@/modules/tasks/composables/page-host'
import { useRelationTargets } from '@/modules/tasks/composables/use-relation-targets'
import { CONTEXT_TABS, contextPanelId, NOTES_TAB_ID, RELATIONS_TAB_ID, taskTabId } from './context-tabs'
import { TEXTS } from './task-context-panel.texts'
import TaskTabs from './TaskTabs.vue'

const props = withDefaults(defineProps<{
  /** Документ задачи: содержимое вкладок читает из него. */
  task: Task
  /** Вкладки контекста в порядке дизайна. */
  tabs: TaskTab[]
  /** Активная вкладка. */
  active: string
  /** Рисовать ли строку вкладок внутри панели (широкая раскладка). */
  showTabs?: boolean
}>(), {
  showTabs: true,
})

const emit = defineEmits<{
  'update:active': [value: string]
  /** Документ после применённой записи контекста: страница заменяет свой. */
  'applied': [task: Task]
}>()

/**
 * Панель контекста страницы задачи (дизайн §2.4, §2.4.3): вкладки и
 * содержимое активной. На широкой раскладке панель липкая, 340px и со
 * своей прокруткой; на узкой вкладки рисует страница (`showTabs=false`),
 * а здесь остаются только панели. Вкладки и их панели — один список
 * `CONTEXT_TABS`: новая вкладка подключается записью, не правкой каркаса.
 */
const locale = interfaceLocale()

/** Шлюз страницы: цели формы связей — карточки всех статусов. */
const gateway = useTaskGateway()

/** Цели вкладки «Связи»: перечитываются на каждое её открытие. */
const { targets, reload: reloadTargets } = useRelationTargets(gateway)

watch(() => props.active, (value) => {
  if (value === RELATIONS_TAB_ID)
    void reloadTargets()
})

/** Что панель отдаёт странице: лента заметок прокручивается при открытии. */
interface NotesPanelHandle {
  scrollToBottom: () => Promise<void>
}

/** Ссылка на ленту заметок: при открытии вкладки прокручиваем вниз. */
const notesPanel = ref<NotesPanelHandle | null>(null)

/** Панель вкладки по id: компонент берётся из единственного списка. */
function panelFor(tabId: string): Component | undefined {
  return CONTEXT_TABS.find(tab => tab.id === tabId)?.component
}

/** Ссылка на компонент вкладки: странице нужна только лента заметок. */
function panelRefFor(tabId: string) {
  return (element: unknown) => {
    if (tabId === NOTES_TAB_ID)
      notesPanel.value = element as NotesPanelHandle | null
  }
}

watch(() => props.active, (value) => {
  if (value !== NOTES_TAB_ID)
    return

  // Вкладка уже смонтирована: список существует, прокрутка — сразу.
  void nextTick(() => notesPanel.value?.scrollToBottom())
})
</script>

<template>
  <!-- Липкость — от ширины вида, а не окна: контейнерный запрос держит
       тот же порог 1024px, что и раскладка страницы (`WIDE_LAYOUT_MIN_WIDTH`). -->
  <section
    class="flex min-h-0 flex-col rounded-[20px] border border-border bg-card @min-[1024px]:sticky @min-[1024px]:top-[80px] @min-[1024px]:max-h-[calc(100vh-104px)]"
    :aria-label="resolveText(TEXTS.aria, locale)"
  >
    <div
      v-if="props.showTabs"
      class="px-4 pt-2 pb-4"
    >
      <TaskTabs
        :tabs="props.tabs"
        :model-value="props.active"
        :controls="contextPanelId"
        :label="resolveText(TEXTS.aria, locale)"
        compact
        @update:model-value="emit('update:active', $event)"
      />
    </div>

    <div
      class="flex min-h-0 flex-1 flex-col"
    >
      <!-- Смена вкладки — `opacity 0→1` за 120 мс (дизайн §2.4.3);
           первая отрисовка без вступления, reduced-motion отключает. -->
      <Transition
        v-for="tab in props.tabs"
        :key="tab.id"
        name="tab-switch"
      >
        <div
          v-show="props.active === tab.id"
          :id="contextPanelId(tab.id)"
          role="tabpanel"
          :aria-labelledby="taskTabId(tab.id)"
          tabindex="0"
          class="flex min-h-0 flex-1 flex-col"
        >
          <component
            :is="panelFor(tab.id)"
            :ref="panelRefFor(tab.id)"
            :task="props.task"
            :targets="tab.id === RELATIONS_TAB_ID ? targets : undefined"
            @applied="emit('applied', $event)"
          />
        </div>
      </Transition>
    </div>
  </section>
</template>
