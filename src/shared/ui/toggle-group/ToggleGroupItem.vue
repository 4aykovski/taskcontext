<script setup lang="ts">
import type { ToggleGroupItemProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { ToggleGroupItem, useForwardProps } from 'reka-ui'
import { cn } from '@/shared/lib/utils'

const props = defineProps<ToggleGroupItemProps & {
  class?: HTMLAttributes['class']
}>()

const delegatedProps = reactiveOmit(props, 'class')
const forwardedProps = useForwardProps(delegatedProps)
</script>

<template>
  <!-- Сегмент сортировки: вид задаёт SortSwitch, генераторные варианты
       toggle не подключаются. -->
  <ToggleGroupItem
    v-bind="forwardedProps"
    data-slot="toggle-group-item"
    :class="cn(props.class)"
  >
    <slot />
  </ToggleGroupItem>
</template>
