<script setup lang="ts">
import type { Locale } from '@/model'
import type { BrokenTaskItem } from '@/shared/data'
import { PhWarning } from '@phosphor-icons/vue'
import { resolveText } from '@/model'

/**
 * Блок нарушенных задач (тикет #14): файлы с маркером, которые не читаются
 * по правилам формата — путь, название и перечень проблем. Запись в них
 * через интерфейс отклоняется, поэтому клик открывает файл «Как markdown»
 * править руками; пометка исчезает после починки вместе с перезагрузкой
 * сводки (подписка на перестроение индекса).
 */
defineProps<{
  items: BrokenTaskItem[]
  /** Язык текстов проблем — язык Obsidian. */
  locale: () => Locale
}>()

const emit = defineEmits<{
  /** Открыть файл как markdown в новой вкладке. */
  open: [path: string]
}>()
</script>

<template>
  <section
    aria-label="Нарушенные файлы задач"
    class="mt-4 flex flex-col gap-2 rounded-[20px] border border-border bg-card px-5 py-4 text-sm text-fg-2"
  >
    <h2
      class="flex items-center gap-2 text-[15px] font-semibold text-foreground"
    >
      <PhWarning
        aria-hidden="true"
        class="size-4 shrink-0 text-destructive"
      />
      Нарушенные файлы задач
    </h2>
    <p
      class="max-w-[64ch] text-[13px] leading-relaxed"
    >
      Эти файлы не читаются по правилам формата. Откройте их как markdown и
      исправьте свойства руками — запись через интерфейс в них отклоняется.
    </p>
    <button
      v-for="item in items"
      :key="item.path"
      type="button"
      class="flex flex-col items-start gap-1 rounded-lg px-2 py-2 text-left transition-colors duration-150 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
      @click="emit('open', item.path)"
    >
      <span
        class="font-medium text-fg"
      >{{ item.title }}</span>
      <span
        class="text-xs text-fg-3"
      >{{ item.path }}</span>
      <ul
        class="list-disc pl-5 text-[13px] text-destructive"
      >
        <li
          v-for="(problem, index) in item.problems"
          :key="index"
        >
          {{ resolveText(problem.text, locale()) }}
        </li>
      </ul>
    </button>
  </section>
</template>
