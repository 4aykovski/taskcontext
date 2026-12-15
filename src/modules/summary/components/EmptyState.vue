<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  /** Иконка состояния: 32px цветом --fg-3 (§3.2). */
  icon: Component
  /** Заголовок 16px/600 (§3.2). */
  heading: string
}>()
</script>

<template>
  <!-- Пустое состояние (§3.2): иконка 32px --fg-3, заголовок 16/600,
       текст --fg-2 и действие; по центру колонки. Наполнение — слоты:
       основная — текст, action — кнопка, hint — строка-подсказка. -->
  <div
    class="mx-auto grid max-w-md justify-items-center gap-2 px-6 py-16 text-center text-fg-2"
  >
    <component
      :is="icon"
      aria-hidden="true"
      class="mb-2 size-8 text-fg-3"
    />
    <h2
      class="text-base font-semibold text-foreground"
    >
      {{ heading }}
    </h2>
    <p
      v-if="$slots.default"
      class="max-w-[44ch] text-sm leading-relaxed"
    >
      <slot />
    </p>
    <slot
      name="action"
    />
    <slot
      name="hint"
    />
  </div>
</template>
