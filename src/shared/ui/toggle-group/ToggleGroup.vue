<script setup lang="ts">
import type { ToggleGroupRootEmits, ToggleGroupRootProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { ToggleGroupRoot, useForwardPropsEmits } from 'reka-ui'
import { cn } from '@/shared/lib/utils'

const props = defineProps<ToggleGroupRootProps & {
  class?: HTMLAttributes['class']
}>()

const emits = defineEmits<ToggleGroupRootEmits>()

const delegatedProps = reactiveOmit(props, 'class')
const forwarded = useForwardPropsEmits(delegatedProps, emits)
</script>

<template>
  <!-- Дорожка сортировки сводки стилизует сама SortSwitch: генераторные
       варианты toggle здесь не нужны. -->
  <ToggleGroupRoot
    v-bind="forwarded"
    data-slot="toggle-group"
    :class="cn('flex w-fit items-center', props.class)"
  >
    <slot />
  </ToggleGroupRoot>
</template>
