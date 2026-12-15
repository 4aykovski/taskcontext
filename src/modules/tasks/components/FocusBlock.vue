<script setup lang="ts">
import type { Task } from '@/model'
import type { TaskActionEvents } from '@/modules/tasks/composables/task-transitions'
import { PhCalendarBlank, PhFolder, PhStack } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { isEpicTask } from '@/modules/tasks/composables/relation-roles'
import { formatDate, isOverdue } from '@/shared/lib/dates'
import { TEXTS } from './focus-block.texts'
import TaskActions from './TaskActions.vue'
import TaskStatusPill from './TaskStatusPill.vue'

const props = defineProps<{ task: Task, busy?: boolean }>()

const emit = defineEmits<TaskActionEvents>()

/**
 * Блок «фокус» в режиме чтения (дизайн §2.4.1): самый тёмный элемент
 * экрана, без точек, радиус --r-lg. Строки сверху вниз: мета-строка,
 * название (h1), текст цели, нижняя строка со статусной таблеткой и
 * действиями. Правка деталей — #14, смены статусов — #15/#16.
 */
const locale = interfaceLocale()

const titleElement = ref<HTMLHeadingElement | null>(null)

const actionsElement = ref<InstanceType<typeof TaskActions> | null>(null)

/** Фокус на заголовке после смены экрана (дизайн §5.2). */
function focusTitle() {
  titleElement.value?.focus({ preventScroll: true })
}

/** Фокус на кнопке правки после выхода из формы (§2.4.4). */
function focusEdit() {
  actionsElement.value?.focusEdit()
}

/** Фокус на главном действии смены статуса после перехода (§5). */
function focusMain() {
  actionsElement.value?.focusMain()
}

defineExpose({ focusTitle, focusEdit, focusMain })

/** Дата дедлайна для мета-строки; `null` — дедлайна нет. */
const deadlineLabel = computed(() => (props.task.deadline ? formatDate(props.task.deadline, interfaceLocale()) : null))

/** Просроченность считает клиент по своей тайм-зоне (дизайн §7.3). */
const deadlineOverdue = computed(() => isOverdue(props.task.deadline))

/**
 * Эпик — задача с исходящей связью `epic` в документе (§2.4.1): бейдж
 * выводится из сырых связей, отдельного поля API на странице задачи нет.
 */
const epic = computed(() => isEpicTask(props.task))
</script>

<template>
  <section
    class="grid gap-3 rounded-[20px] bg-focus-bg p-6 max-md:p-4"
    :aria-labelledby="`task-title-${props.task.id}`"
  >
    <!-- Мета-строка: бейдж категории и #теги слева, дедлайн справа. -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 gap-x-4"
    >
      <div
        class="flex min-w-0 flex-wrap gap-1.5"
      >
        <span
          v-if="epic"
          class="inline-flex min-h-6 items-center gap-1.5 whitespace-nowrap rounded-md border border-border-ctrl bg-surface-3 px-2 text-xs font-semibold text-fg"
        >
          <PhStack
            :size="13"
            class="text-primary"
          />
          {{ resolveText(TEXTS.epic, locale) }}
        </span>
        <span
          v-if="props.task.category"
          class="inline-flex min-h-6 items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface-2 px-2 text-xs font-medium text-fg-2"
        >
          <PhFolder
            :size="13"
            class="text-fg-3"
          />
          {{ props.task.category }}
        </span>
        <span
          v-for="tag in props.task.tags"
          :key="tag"
          class="inline-flex min-h-6 items-center gap-0.5 whitespace-nowrap rounded-full border border-border px-2 text-xs font-medium text-fg-2"
        >
          <span
            aria-hidden="true"
            class="font-normal text-fg-3"
          >#</span>{{ tag }}
        </span>
      </div>
      <!-- Дедлайн: дата, у просроченного — метка «просрочено» (скетч §2.4.1);
           цвет --danger только сопровождает текст, не единственный носитель. -->
      <p
        v-if="deadlineLabel"
        class="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium"
        :class="deadlineOverdue ? 'text-destructive' : 'text-fg-2'"
      >
        <PhCalendarBlank
          :size="14"
        />
        <span
          class="tabular-nums"
        >{{ deadlineLabel }}</span>
        <template
          v-if="deadlineOverdue"
        >
          <span
            aria-hidden="true"
          >·</span>
          <span>{{ resolveText(TEXTS.overdue, locale) }}</span>
        </template>
      </p>
    </div>

    <h1
      :id="`task-title-${props.task.id}`"
      ref="titleElement"
      tabindex="-1"
      class="text-balance text-[22px] leading-[1.25] font-semibold wrap-anywhere tracking-[-0.01em] focus:outline-none md:text-[28px] md:leading-[1.2]"
    >
      {{ props.task.title }}
    </h1>

    <p
      v-if="props.task.focus"
      class="max-w-[65ch] text-base leading-[1.6] whitespace-pre-wrap text-fg-2 wrap-anywhere"
    >
      {{ props.task.focus }}
    </p>

    <div
      class="mt-2 flex flex-wrap items-center justify-between gap-3"
    >
      <TaskStatusPill
        :task="props.task"
      />

      <TaskActions
        ref="actionsElement"
        :task="props.task"
        :busy="props.busy"
        @edit="emit('edit')"
        @complete="emit('complete')"
        @reopen="emit('reopen')"
        @archive="emit('archive')"
        @unarchive="emit('unarchive')"
      />
    </div>
  </section>
</template>
