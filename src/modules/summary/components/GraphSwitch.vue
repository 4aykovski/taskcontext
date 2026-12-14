<script setup lang="ts">
import type { GraphSwitchPosition } from '../composables/graph-switch'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SEGMENT_ITEM_CLASS, SEGMENT_TRACK_CLASS } from '@/shared/ui/toggle-group/segment'
import { TEXTS } from './graph-switch.texts'

const emit = defineEmits<{
  select: [value: GraphSwitchPosition]
}>()

/** Язык Obsidian: смена языка применяется перезапуском (ADR 0008). */
const locale = interfaceLocale()

/** Опции: «Сводка» — текущий экран, «Граф» — глобальный граф Obsidian (ADR 0013). */
const options = [
  { value: 'summary' as const, label: resolveText(TEXTS.summary, locale) },
  { value: 'graph' as const, label: resolveText(TEXTS.graph, locale) },
]
</script>

<template>
  <!-- Переключатель «Сводка | Граф» (§2.2 п. 1, ADR 0013): дорожка и
       сегменты как у сортировки сводки (SortSwitch). Выбранная позиция —
       всегда «Сводка»: вкладка остаётся открытой, «Граф» лишь открывает
       глобальный граф; возврат — командой «Открыть сводку» или щелчком по
       вкладке. Повторный клик по «Сводка» reka гасит — сегмент не снимается. -->
  <ToggleGroup
    type="single"
    model-value="summary"
    :class="SEGMENT_TRACK_CLASS"
    :aria-label="resolveText(TEXTS.switchAria, locale)"
    data-testid="graph-switch"
    @update:model-value="value => value && emit('select', value as GraphSwitchPosition)"
  >
    <ToggleGroupItem
      v-for="option in options"
      :key="option.value"
      :value="option.value"
      :data-testid="`graph-switch-${option.value}`"
      :class="SEGMENT_ITEM_CLASS"
    >
      {{ option.label }}
    </ToggleGroupItem>
  </ToggleGroup>
</template>
