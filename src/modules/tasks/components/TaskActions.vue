<script setup lang="ts">
import type { Component } from 'vue'
import type { Task } from '@/model'
import type { TaskActionEvents } from '@/modules/tasks/composables/task-transitions'
import { PhArchive, PhArrowCounterClockwise, PhCheck, PhPencilSimple } from '@phosphor-icons/vue'
import { useMediaQuery } from '@vueuse/core'
import { computed, ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { mainTransitionEvent } from '@/modules/tasks/composables/task-transitions'
import { cn } from '@/shared/lib/utils'
import { buttonVariants } from '@/shared/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'
import { useTooltipHold } from '@/shared/ui/tooltip/use-tooltip-hold'
import { TEXTS } from './task-actions.texts'

const props = defineProps<{ task: Task, busy?: boolean }>()

const emit = defineEmits<TaskActionEvents>()

/**
 * Строка действий блока фокуса по статусу (дизайн §2.4.1): «Изменить
 * детали» (ghost, карандаш), «Архивировать» (ghost, иконка архива) для
 * активной и завершённой и главное действие смены статуса — «Завершить»
 * (outline, галочка), «Вернуть в работу» (outline) или «Разархивировать»
 * (outline) для архивной. На мобильных второстепенные кнопки — иконные
 * 44×44 с подсказкой и `aria-label`, главное сохраняет текст. Пока
 * переход выполняется (`busy`), действия заблокированы, строка помечена
 * `aria-busy`.
 */
const locale = interfaceLocale()

const editElement = ref<HTMLButtonElement | null>(null)

const mainElement = ref<HTMLButtonElement | null>(null)

/** Фокус на кнопке правки после выхода из формы деталей (§2.4.4). */
function focusEdit() {
  editElement.value?.focus()
}

/** Фокус на главном действии смены статуса после перехода (§5). */
function focusMain() {
  mainElement.value?.focus()
}

defineExpose({ focusEdit, focusMain })

/** Иконная кнопка 44×44 на мобильных — приём правки деталей (#14). */
const iconButtonClass = computed(() => cn(buttonVariants({ variant: 'ghost' }), 'max-md:size-11'))

const mainButtonClass = computed(() => cn(buttonVariants({ variant: 'outline' })))

/** Вид и действие главного перехода по событию (дизайн §2.4.1): подпись двуязычная, строку выбирает `resolveText`. */
const MAIN_ACTION: Record<'complete' | 'reopen' | 'unarchive', { icon: Component, label: typeof TEXTS.complete, run: () => void }> = {
  complete: { icon: PhCheck, label: TEXTS.complete, run: () => emit('complete') },
  reopen: { icon: PhArrowCounterClockwise, label: TEXTS.reopen, run: () => emit('reopen') },
  unarchive: { icon: PhArchive, label: TEXTS.unarchive, run: () => emit('unarchive') },
}

/** Главное действие смены статуса по статусу задачи. */
const mainAction = computed(() => MAIN_ACTION[mainTransitionEvent(props.task.status)])

/** «Архивировать» доступна из любого статуса, кроме архива. */
const showArchive = computed(() => props.task.status !== 'archived')

function runMain() {
  mainAction.value.run()
}

// Подсказки иконных кнопок (§1.6, §2.4.1): видны только там, где
// текстовая подпись скрыта (уже 768px). Reka тач-наведение игнорирует, а
// клик по триггеру закрывает тултип, поэтому на тач-указателях подсказку
// открывает удержание касания; на десктопе в узком окне — наведение и
// фокус (обычное поведение Reka).
const compact = useMediaQuery('not all and (min-width: 48rem)')
const touch = useMediaQuery('(pointer: coarse)')

/** Режим подсказки: `hold` — тач под контролем, `hover` — Reka, `off` — подпись видна. */
const hintMode = computed<'hold' | 'hover' | 'off'>(() => {
  if (!compact.value)
    return 'off'
  return touch.value ? 'hold' : 'hover'
})

const editHint = useTooltipHold()
const archiveHint = useTooltipHold()

/** Клик «Изменить детали»: удержание-подсказка действие не выполняет. */
function onEditClick() {
  if (editHint.consumeClick())
    return
  emit('edit')
}

/** Клик «Архивировать»: удержание-подсказка действие не выполняет. */
function onArchiveClick() {
  if (archiveHint.consumeClick())
    return
  emit('archive')
}
</script>

<template>
  <TooltipProvider
    :delay-duration="300"
  >
    <div
      class="flex items-center gap-2"
      :aria-busy="props.busy || undefined"
    >
      <Tooltip
        :open="hintMode === 'hold' ? editHint.open.value : undefined"
        :disabled="hintMode !== 'hover'"
        @update:open="editHint.close"
      >
        <TooltipTrigger
          as-child
        >
          <button
            ref="editElement"
            type="button"
            :class="iconButtonClass"
            :disabled="props.busy"
            :aria-label="resolveText(TEXTS.edit, locale)"
            @pointerdown="editHint.press"
            @pointerup="editHint.release"
            @pointercancel="editHint.release"
            @pointerleave="editHint.release"
            @click="onEditClick"
          >
            <PhPencilSimple
              :size="16"
              aria-hidden="true"
            />
            <span
              class="max-md:hidden"
            >{{ resolveText(TEXTS.edit, locale) }}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {{ resolveText(TEXTS.edit, locale) }}
        </TooltipContent>
      </Tooltip>

      <Tooltip
        v-if="showArchive"
        :open="hintMode === 'hold' ? archiveHint.open.value : undefined"
        :disabled="hintMode !== 'hover'"
        @update:open="archiveHint.close"
      >
        <TooltipTrigger
          as-child
        >
          <button
            type="button"
            :class="iconButtonClass"
            :disabled="props.busy"
            :aria-label="resolveText(TEXTS.archive, locale)"
            @pointerdown="archiveHint.press"
            @pointerup="archiveHint.release"
            @pointercancel="archiveHint.release"
            @pointerleave="archiveHint.release"
            @click="onArchiveClick"
          >
            <PhArchive
              :size="16"
              aria-hidden="true"
            />
            <span
              class="max-md:hidden"
            >{{ resolveText(TEXTS.archive, locale) }}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {{ resolveText(TEXTS.archive, locale) }}
        </TooltipContent>
      </Tooltip>

      <!-- Главное действие смены статуса всегда с текстовой подписью —
           и на мобильных (дизайн §2.4.1). -->
      <button
        ref="mainElement"
        type="button"
        :class="mainButtonClass"
        :disabled="props.busy"
        @click="runMain()"
      >
        <component
          :is="mainAction.icon"
          :size="16"
          aria-hidden="true"
        />
        {{ resolveText(mainAction.label, locale) }}
      </button>
    </div>
  </TooltipProvider>
</template>
