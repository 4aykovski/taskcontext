<script setup lang="ts">
import type { StepsView } from '@/modules/tasks/composables/use-step-view'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SEGMENT_ITEM_CLASS, SEGMENT_TRACK_CLASS } from '@/shared/ui/toggle-group/segment'
import { TEXTS } from './steps-view-switch.texts'

defineProps<{
  /** Выбранный вид секции шагов. */
  modelValue: StepsView
}>()

const emit = defineEmits<{
  'update:modelValue': [value: StepsView]
}>()

const locale = interfaceLocale()

/** Опции дизайна: «Журнал» — вид по умолчанию, «Цепочка» — нить шагов. */
const options = [
  { value: 'journal', label: resolveText(TEXTS.journal, locale) },
  { value: 'chain', label: resolveText(TEXTS.chain, locale) },
] as const
</script>

<template>
  <!-- Переключатель вида шагов (дизайн §2.4.2): дорожка и сегменты как у
       сортировки сводки (SortSwitch): утопленный трек --focus-bg с рамкой
       --border, радиус 10px, отступ 3px; выбранная опция — поднятая
       вкладка --surface-3 с рамкой --border-strong. Ниже 768px тач-зона
       44px при треке 36px — псевдоэлементом, чтобы не двигать раскладку.
       Имя для экранных дикторов — «Вид шагов». -->
  <ToggleGroup
    type="single"
    :model-value="modelValue"
    :class="SEGMENT_TRACK_CLASS"
    :aria-label="resolveText(TEXTS.groupAria, locale)"
    data-testid="steps-view-switch"
    @update:model-value="value => value && emit('update:modelValue', value as StepsView)"
  >
    <ToggleGroupItem
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      :data-testid="`steps-view-${option.value}`"
      :class="SEGMENT_ITEM_CLASS"
    >
      {{ option.label }}
    </ToggleGroupItem>
  </ToggleGroup>
</template>
