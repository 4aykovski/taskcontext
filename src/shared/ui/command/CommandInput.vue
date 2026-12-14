<script setup lang="ts">
import type { ListboxFilterProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { ListboxFilter, useForwardProps } from 'reka-ui'
import { computed } from 'vue'
import { cn } from '@/shared/lib/utils'
import { useCommand } from '.'

defineOptions({
  inheritAttrs: false,
})

const props = defineProps<ListboxFilterProps & {
  class?: HTMLAttributes['class']
}>()

const emits = defineEmits<{ 'update:modelValue': [value: string] }>()

const delegatedProps = reactiveOmit(props, 'class')

const forwardedProps = useForwardProps(delegatedProps)

const { filterState } = useCommand()

// Запросом владеет приложение (серверный поиск, дизайн §1.6): при
// переданном `v-model` состояние живёт у родителя и синхронно попадает во
// встроенную фильтрацию; без него — во встроенном состоянии.
const value = computed({
  get: () => props.modelValue ?? filterState.search,
  set: (next: string) => {
    filterState.search = next
    emits('update:modelValue', next)
  },
})
</script>

<template>
  <!-- Голое поле: капсулу с иконкой поиска строит потребитель
       (дизайн §2.3, §1.6 — CommandInput это только «поле ввода»). -->
  <ListboxFilter
    v-bind="{ ...forwardedProps, ...$attrs }"
    v-model="value"
    data-slot="command-input"
    auto-focus
    :class="cn('placeholder:text-muted-foreground flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-hidden disabled:cursor-not-allowed disabled:opacity-50', props.class)"
  />
</template>
