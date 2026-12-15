<script setup lang="ts">
import type { TaskTab } from '@/modules/tasks/composables/use-task-tabs'
import { ref } from 'vue'
import { taskTabId } from './context-tabs'

/**
 * Строка вкладок панели контекста (дизайн §2.4.3): `tablist`, подчёркивание
 * у активной, стрелки ←/→ перемещают фокус и выбор по кругу. Набор вкладок —
 * данные: #29–#31 добавляют записи, не трогая разметку. `controls` отдаёт id
 * панели для `aria-controls` — у шагов и контекстных вкладок разные панели.
 */
const props = defineProps<{
  /** Вкладки в порядке дизайна. */
  tabs: TaskTab[]
  /** Выбранная вкладка. */
  modelValue: string
  /** id панели (tabpanel), которой управляет вкладка. */
  controls: (id: string) => string
  /** Имя группы для экранного диктора. */
  label: string
  /** Компактные вкладки правой панели (12.5px) вместо вкладок страницы. */
  compact?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

/** Кнопки для roving tabindex и фокуса после стрелок. */
const buttons = ref<Record<string, HTMLButtonElement | null>>({})

function setButtonRef(id: string) {
  return (element: unknown) => {
    buttons.value[id] = element as HTMLButtonElement | null
  }
}

/** Стрелки ←/→ переводят выбор и фокус на соседнюю вкладку по кругу. */
function onKeydown(event: KeyboardEvent): void {
  const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0

  if (delta === 0)
    return

  const index = props.tabs.findIndex(tab => tab.id === props.modelValue)

  if (index === -1)
    return

  event.preventDefault()

  const next = props.tabs[(index + delta + props.tabs.length) % props.tabs.length]

  if (!next)
    return

  emit('update:modelValue', next.id)
  buttons.value[next.id]?.focus()
}
</script>

<template>
  <!-- Подчёркнутые вкладки без коробки: выбор — цветом и полосой акцента.
       На узком экране лента прокручивается, вкладки не сжимаются
       (`grow shrink-0`), чтобы #29–#31 не ломали строку. -->
  <div
    class="flex items-end gap-1 overflow-x-auto scrollbar-none"
    role="tablist"
    :aria-label="props.label"
    @keydown="onKeydown"
  >
    <button
      v-for="tab in props.tabs"
      :id="taskTabId(tab.id)"
      :key="tab.id"
      :ref="setButtonRef(tab.id)"
      type="button"
      role="tab"
      :aria-selected="props.modelValue === tab.id"
      :aria-controls="props.controls(tab.id)"
      :tabindex="props.modelValue === tab.id ? 0 : -1"
      class="relative inline-flex min-h-10 shrink-0 grow basis-auto items-center justify-center gap-1 whitespace-nowrap font-medium transition-colors duration-150 max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-[2px] max-md:after:content-['']"
      :class="[
        props.compact ? 'px-[5px] text-[12.5px]' : 'px-2.5 text-[13px]',
        props.modelValue === tab.id ? 'text-fg' : 'text-fg-3 hover:text-fg-2',
      ]"
      @click="emit('update:modelValue', tab.id)"
    >
      <span>{{ tab.label }}</span>
      <span
        v-if="tab.count != null"
        class="min-w-4 rounded-full bg-surface-2 px-1.5 py-0.5 text-center text-xs leading-none text-fg-2 tabular-nums"
      >{{ tab.count }}</span>
      <span
        aria-hidden="true"
        class="absolute inset-x-1 bottom-0 h-[2px] rounded-full"
        :class="props.modelValue === tab.id ? 'bg-primary' : ''"
      />
    </button>
  </div>
</template>
