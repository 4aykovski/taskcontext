<script setup lang="ts">
import type { TaskStatus } from '@/model'
import type { TaskStatusCounts } from '@/shared/data'
import { ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { STATUS_TABS } from '../statuses'
import { TEXTS } from './status-tabs.texts'

const props = defineProps<{
  /** Счётчики трёх статусов владельца из ответа списка — без фильтров. */
  counts: TaskStatusCounts | null
  /** Выбранный статус. */
  modelValue: TaskStatus
}>()

const emit = defineEmits<{
  'update:modelValue': [value: TaskStatus]
}>()

/** Язык Obsidian: смена языка применяется перезапуском (ADR 0008). */
const locale = interfaceLocale()

/** Вкладки в порядке дизайна: точка состояния своя у каждой (§2.2 п. 2). */
const tabs = STATUS_TABS

/** Счётчик вкладки; до первого ответа показываем нули. */
function count(value: TaskStatus): number {
  return props.counts?.[value] ?? 0
}

/** Ссылки на кнопки для roving tabindex: стрелки двигают и выбор, и фокус. */
const buttons = ref<Record<TaskStatus, HTMLButtonElement | null>>({ active: null, completed: null, archived: null })

function setButtonRef(value: TaskStatus) {
  return (element: unknown) => {
    buttons.value[value] = element as HTMLButtonElement | null
  }
}

/** Переводит выбор и фокус на соседнюю вкладку (поведение радиогруппы). */
function onKeydown(event: KeyboardEvent, value: TaskStatus): void {
  const index = tabs.findIndex(tab => tab.value === value)
  const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
  if (delta === 0)
    return

  event.preventDefault()
  const next = tabs[(index + delta + tabs.length) % tabs.length]!
  emit('update:modelValue', next.value)
  buttons.value[next.value]?.focus()
}
</script>

<template>
  <!-- Подчёркнутые вкладки без коробки (§2.2 п. 2): радиогруппа со
       стрелками ←/→, у каждой вкладки точка статуса и счётчик-таблетка.
       Подчёркивание — токен акцента (--primary): имя --accent в теме
       занято подложкой hover. Псевдоэлементом after вкладки добирают
       тач-зону до 44px на мобильной (§5.3), как чипы фильтров. -->
  <div
    class="flex items-end gap-1 max-[900px]:w-full"
    :aria-label="resolveText(TEXTS.tabsAria, locale)"
    role="radiogroup"
    @keydown="onKeydown($event, modelValue)"
  >
    <button
      v-for="tab in tabs"
      :key="tab.value"
      :ref="setButtonRef(tab.value)"
      role="radio"
      :aria-checked="modelValue === tab.value"
      :tabindex="modelValue === tab.value ? 0 : -1"
      class="relative flex items-center gap-1 rounded-t-md px-2 pb-2 pt-1.5 text-sm leading-none transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-[7px] max-md:after:content-[''] min-[520px]:gap-1.5 min-[520px]:px-2.5"
      :class="modelValue === tab.value ? 'text-fg' : 'text-fg-3 hover:text-fg-2'"
      :data-testid="`status-tab-${tab.value}`"
      @click="emit('update:modelValue', tab.value)"
    >
      <span
        aria-hidden="true"
        class="size-2 shrink-0 rounded-full"
        :class="tab.dot"
      />
      <span>{{ resolveText(tab.label, locale) }}</span>
      <span
        class="min-w-4 rounded-full bg-surface-2 px-1 py-0.5 text-center text-xs leading-none text-fg-2 min-[520px]:px-1.5"
      >{{ count(tab.value) }}</span>
      <span
        aria-hidden="true"
        class="absolute inset-x-1 bottom-0 h-[2px] rounded-full"
        :class="modelValue === tab.value ? 'bg-primary' : ''"
      />
    </button>
  </div>
</template>
