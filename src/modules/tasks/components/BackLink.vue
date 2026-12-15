<script setup lang="ts">
import { PhArrowLeft } from '@phosphor-icons/vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { TEXTS } from './back-link.texts'

const emit = defineEmits<{
  /** Переход к сводке: исполнение — у вызывающего экрана. */
  open: []
}>()

/**
 * Ссылка «← К сводке» (дизайн §2.1): левый верхний угол внутренних
 * экранов. Переход ведёт навигатор плагина (`openSummary`), поэтому здесь
 * только кнопка-ссылка: адресов маршрутов у видов больше нет (ADR 0011).
 */
const locale = interfaceLocale()
</script>

<template>
  <button
    type="button"
    class="inline-flex min-h-8 items-center gap-1.5 self-start rounded-lg px-2 text-sm font-medium text-fg-2 transition-colors -ml-2 hover:bg-card hover:text-fg"
    @click="emit('open')"
  >
    <PhArrowLeft
      :size="16"
    />
    <slot>{{ resolveText(TEXTS.label, locale) }}</slot>
  </button>
</template>
