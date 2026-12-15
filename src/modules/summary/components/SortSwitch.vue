<script setup lang="ts">
import type { TaskSort } from '@/shared/data'
import { PhArrowsDownUp } from '@phosphor-icons/vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SEGMENT_ITEM_CLASS, SEGMENT_TRACK_CLASS } from '@/shared/ui/toggle-group/segment'
import { TEXTS } from './sort-switch.texts'

defineProps<{
  /** Выбранный порядок списка. */
  modelValue: TaskSort
}>()

const emit = defineEmits<{
  'update:modelValue': [value: TaskSort]
}>()

/** Язык Obsidian: смена языка применяется перезапуском (ADR 0008). */
const locale = interfaceLocale()

/** Опции дизайна: «Изменённые» — умолчание, «Дедлайн» — по возрастанию. */
const options = [
  { value: 'updated' as const, label: resolveText(TEXTS.updated, locale) },
  { value: 'deadline' as const, label: resolveText(TEXTS.deadline, locale) },
]
</script>

<template>
  <!-- Утопленный сегментный переключатель (§2.2 п. 3): дорожка
       --focus-bg с рамкой --border, радиус 10px, отступ 3px, иконка 14px
       слева; выбранная опция — поднятая вкладка --surface-3 с рамкой
       --border-strong. Ниже 768px тач-зона 44px при треке 36px —
       псевдоэлементом, чтобы не двигать раскладку. -->
  <ToggleGroup
    type="single"
    :model-value="modelValue"
    :class="SEGMENT_TRACK_CLASS"
    :aria-label="resolveText(TEXTS.sortAria, locale)"
    @update:model-value="value => value && emit('update:modelValue', value as TaskSort)"
  >
    <PhArrowsDownUp
      aria-hidden="true"
      class="mx-1.5 size-3.5 shrink-0 text-fg-3"
    />
    <ToggleGroupItem
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      :data-testid="`sort-${option.value}`"
      :class="SEGMENT_ITEM_CLASS"
    >
      {{ option.label }}
    </ToggleGroupItem>
  </ToggleGroup>
</template>
