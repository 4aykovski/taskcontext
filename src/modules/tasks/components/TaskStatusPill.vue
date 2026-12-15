<script setup lang="ts">
import type { Component } from 'vue'
import type { Task } from '@/model'
import { PhArchive, PhCheckCircle, PhCircle } from '@phosphor-icons/vue'
import { computed } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { formatTimestamp } from '@/shared/lib/dates'
import { archivedSince, completedLine, TEXTS } from './task-status-pill.texts'

const props = defineProps<{ task: Task }>()

/**
 * Статусная таблетка блока фокуса (дизайн §2.4.1): «В работе» — белая
 * иконка (акцент дизайна), «Завершена <дата>» — зелёная рамка и фон
 * `--success-bg`, «В архиве с <дата>» — приглушённая. Даты берутся из
 * `completed_at`/`archived_at` и форматируются на клиенте в языке
 * интерфейса (ADR 0008).
 */
const locale = interfaceLocale()

interface PillView {
  icon: Component
  label: string
  pillClass: string
  iconClass: string
}

const view = computed<PillView>(() => {
  if (props.task.status === 'completed') {
    const date = props.task.completed_at ? formatTimestamp(props.task.completed_at, locale) : null
    return {
      icon: PhCheckCircle,
      label: date ? completedLine(date, locale) : resolveText(TEXTS.completed, locale),
      pillClass: 'border-success/30 bg-success-bg text-fg',
      iconClass: 'text-success',
    }
  }

  if (props.task.status === 'archived') {
    const date = props.task.archived_at ? formatTimestamp(props.task.archived_at, locale) : null
    return {
      icon: PhArchive,
      label: date ? archivedSince(date, locale) : resolveText(TEXTS.archived, locale),
      pillClass: 'border-border bg-card text-fg-3',
      iconClass: 'text-fg-3',
    }
  }

  return {
    icon: PhCircle,
    label: resolveText(TEXTS.inProgress, locale),
    pillClass: 'border-border bg-card text-fg-2',
    iconClass: 'text-primary',
  }
})
</script>

<template>
  <p
    class="inline-flex min-h-7 items-center gap-[7px] rounded-full border px-2.5 text-[13px] font-medium"
    :class="view.pillClass"
  >
    <component
      :is="view.icon"
      :size="15"
      :class="view.iconClass"
    />
    {{ view.label }}
  </p>
</template>
