<script setup lang="ts">
import type { GraphSwitchPosition } from '../composables/graph-switch'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'
import { SEGMENT_ITEM_CLASS, SEGMENT_TRACK_CLASS } from '@/shared/ui/toggle-group/segment'

const emit = defineEmits<{
  select: [value: GraphSwitchPosition]
}>()

/** Опции: «Сводка» — текущий экран, «Граф» — глобальный граф Obsidian (ADR 0013). */
const options = [
  { value: 'summary', label: 'Сводка' },
  { value: 'graph', label: 'Граф' },
] as const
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
    aria-label="Сводка или граф"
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
