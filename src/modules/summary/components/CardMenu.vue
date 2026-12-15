<script setup lang="ts">
import type { TransitionKind } from '../composables/card-transitions'
import { PhDotsThree } from '@phosphor-icons/vue'
import { DropdownMenuRoot as DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuTrigger } from 'reka-ui'
import { ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { usePortalTarget } from '@/views/portal'
import { TEXTS } from './card-menu.texts'

/**
 * Меню «⋯» в шапке карточки (тикет #14): переходы статуса по состоянию —
 * «Завершить» и «Архивировать» (в работе), «Вернуть в работу» и
 * «Архивировать» (завершена), «Разархивировать» (в архиве). Портал — в
 * контейнер вида (`PORTAL_TARGET_KEY`): стили области `.taskcontext`
 * действуют и на содержимое меню.
 */

/** Пункт меню: вид перехода и подпись. */
interface MenuItem { kind: TransitionKind, label: string }

defineProps<{
  items: MenuItem[]
  /** Карточка в полёте перехода: меню закрыто и недоступно. */
  disabled?: boolean
}>()

const emit = defineEmits<{
  select: [kind: TransitionKind]
}>()

/** Портал меню — в контейнер вида: стили области действуют. */
const portalTarget = usePortalTarget()

/** Открытое меню держит триггер подсвеченным; замыкание на выборе — reka-ui. */
const open = ref(false)

/** Язык Obsidian: смена языка применяется перезапуском (ADR 0008). */
const locale = interfaceLocale()
</script>

<template>
  <DropdownMenu
    v-model:open="open"
  >
    <DropdownMenuTrigger
      as-child
      :disabled="disabled"
    >
      <!-- Кнопка не должна открывать карточку: клик гасится до
           карточного обработчика. -->
      <button
        type="button"
        :aria-label="resolveText(TEXTS.menuAria, locale)"
        class="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors duration-150 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
        @click.stop
        @keydown.stop
      >
        <PhDotsThree
          aria-hidden="true"
          class="size-4"
        />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuPortal
      :to="portalTarget"
    >
      <DropdownMenuContent
        align="end"
        :side-offset="4"
        class="z-50 min-w-[180px] overflow-hidden rounded-lg border border-border bg-popover p-1 text-[13px] text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
      >
        <DropdownMenuItem
          v-for="item in items"
          :key="item.kind"
          class="flex cursor-pointer items-center rounded-md px-2 py-1.5 text-fg-2 outline-none transition-colors duration-150 data-[highlighted]:bg-surface-2 data-[highlighted]:text-fg"
          @select="emit('select', item.kind)"
        >
          {{ item.label }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenu>
</template>
