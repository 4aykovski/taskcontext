<script setup lang="ts">
import type { TransitionKind } from '../composables/card-transitions'
import type { TaskCard } from '@/model'
import { PhArchive, PhCalendarBlank, PhCheckCircle, PhFolder, PhNetwork, PhStack } from '@phosphor-icons/vue'
import { computed } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { deadlineLabel, relativeTimeLabel } from '@/shared/lib/dates'
import { Kbd } from '@/shared/ui/kbd'
import { cardMenuItems } from '../composables/card-transitions'
import CardMenu from './CardMenu.vue'
import { archivedLine, completedLine, relationsLabel, TEXTS, updatedLabel } from './task-card.texts'

/** `number` — цифра хоткея на карточках сводки с номером (первые десять); без номера разметки нет. */
const props = defineProps<{
  task: TaskCard
  number?: string | null
  /** Идёт переход статуса: карточка `aria-busy`, меню недоступно. */
  busy?: boolean
}>()

const emit = defineEmits<{
  /** Открыть задачу: вся карточка — один переход (§4). */
  open: []
  /** Пункт меню «⋯»: переход статуса по состоянию. */
  transition: [kind: TransitionKind]
}>()

/** Язык Obsidian: смена языка применяется перезапуском (ADR 0008). */
const locale = interfaceLocale()

/** Дедлайн словами пользователя; нет дедлайна — нет и места в подвале. */
const deadline = computed(() => deadlineLabel(props.task.deadline, locale))

/** Первый тег; остальные живут на странице задачи. */
const firstTag = computed(() => props.task.tags[0] ?? null)

/** Время изменения: компактное на карточке, полное — в подсказке. */
const updated = computed(() => relativeTimeLabel(props.task.updated_at, locale))

/** Строки статуса: «Завершена 10 дек» / «В архиве с 10 дек». */
const completed = computed(() => (props.task.completed_at ? completedLine(props.task.completed_at, locale) : ''))
const archived = computed(() => (props.task.archived_at ? archivedLine(props.task.archived_at, locale) : ''))

/** Подсказка и подпись счётчика связей. */
const relations = computed(() => relationsLabel(props.task.relations_count, locale))

/** Подсказка и подпись времени изменения. */
const updatedTitle = computed(() => updatedLabel(updated.value.full, locale))

/** Пункты меню «⋯» по статусу карточки. */
const menuItems = computed(() => cardMenuItems(props.task.status, locale))

/** Открытие с клавиатуры: карточка — кнопка с role="button". */
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    emit('open')
  }
}
</script>

<template>
  <!-- Карточка варианта A (дизайн §4): вся карточка — один переход к
       задаче. data-task-id возвращает фокус на открытую задачу после
       возврата на сводку (§2.1). Контейнер ширины карточки держит ступени
       типографики §2.2 п. 6, hover поднимает карточку только у мыши
       (медиа hover:hover — вариант hover в Tailwind v4). -->
  <div
    role="button"
    :aria-label="task.title"
    :data-task-id="task.id"
    :aria-busy="props.busy || undefined"
    tabindex="0"
    class="@container flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-border bg-card transition-[transform,border-color,box-shadow] duration-150 ease-out hover:-translate-y-0.5 hover:border-border-strong hover:shadow-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:scale-99"
    @click="emit('open')"
    @keydown="onKeydown"
  >
    <div
      class="flex min-w-0 flex-1 flex-col gap-2 p-3 @min-[194px]:gap-2.5 @min-[194px]:p-4 @min-[256px]:gap-3 @min-[256px]:px-5 @min-[256px]:py-[18px]"
    >
      <!-- Шапка контекста фиксированной высоты: категория слева, справа —
           правая группа с номером хоткея, бейджем эпика и меню «⋯».
           Группа прижата ml-auto, поэтому отсутствие категории не двигает
           её, а отсутствие номера или бейджа не меняет высоту шапки. -->
      <div
        class="flex min-h-[18px] items-center justify-between gap-2 text-xs leading-tight font-medium md:min-h-5"
      >
        <span
          v-if="task.category"
          class="inline-flex min-w-0 flex-[0_1_auto] items-center gap-[5px] overflow-hidden text-fg-2"
        >
          <PhFolder
            aria-hidden="true"
            class="size-[13px] shrink-0 text-fg-3"
          />
          <span
            class="min-w-0 truncate"
          >{{ task.category }}</span>
        </span>
        <span
          class="ml-auto inline-flex shrink-0 items-center gap-1.5"
        >
          <!-- Номер — цифра хоткея Ctrl+цифра (дизайн §4): плашка высотой
               в строку шапки, декоративная и скрытая на телефоне до 480px. -->
          <Kbd
            v-if="number"
            aria-hidden="true"
            class="border border-border-strong bg-surface-2 font-mono text-fg-2 max-md:h-[18px] max-md:min-w-[18px] max-[481px]:hidden"
          >{{ number }}</Kbd>
          <span
            v-if="task.is_epic"
            class="inline-flex h-5 shrink-0 items-center gap-1 rounded-md border border-border-strong bg-surface-3 px-[7px] text-[11px] leading-none font-semibold text-fg max-md:h-[18px] max-md:px-[5px] max-md:text-[10.5px]"
          >
            <PhStack
              aria-hidden="true"
              :size="11"
              class="shrink-0 text-primary"
            />
            <span>{{ resolveText(TEXTS.epic, locale) }}</span>
          </span>
          <CardMenu
            :items="menuItems"
            :disabled="props.busy === true"
            @select="emit('transition', $event)"
          />
        </span>
      </div>

      <!-- Центр: название и строка состояния/шага, плотно сгруппированы. -->
      <div
        class="flex min-w-0 flex-col gap-2"
      >
        <h2
          class="line-clamp-2 text-[15px] leading-[1.32] font-semibold tracking-[-0.01em] [overflow-wrap:anywhere] @min-[194px]:text-[17px] @min-[194px]:leading-[1.3] @min-[256px]:text-[18px]"
        >
          {{ task.title }}
        </h2>

        <p
          v-if="task.status === 'completed'"
          class="flex items-center gap-2 text-[13px] leading-normal text-fg-2 @min-[194px]:text-sm @min-[256px]:text-[15px]"
        >
          <PhCheckCircle
            aria-hidden="true"
            class="size-4 shrink-0 text-success"
          />
          <span>{{ completed }}</span>
        </p>

        <p
          v-else-if="task.status === 'archived'"
          class="flex items-center gap-2 text-[13px] leading-normal text-fg-2 @min-[194px]:text-sm @min-[256px]:text-[15px]"
        >
          <PhArchive
            aria-hidden="true"
            class="size-4 shrink-0 text-fg-3"
          />
          <span>{{ archived }}</span>
        </p>

        <p
          v-else-if="task.current_step"
          class="flex items-start gap-2 text-[13px] leading-normal text-fg-2 @min-[194px]:text-sm @min-[256px]:text-[15px]"
        >
          <span
            aria-hidden="true"
            class="mt-[3px] size-3.5 shrink-0 rounded-full border-[1.5px] border-border-ctrl @min-[256px]:size-[15px]"
          />
          <span
            class="line-clamp-2 @min-[194px]:line-clamp-3"
          >{{ task.current_step.title }}</span>
        </p>

        <p
          v-else
          class="flex items-start gap-2 text-[13px] leading-normal text-fg-3 @min-[194px]:text-sm @min-[256px]:text-[15px]"
        >
          <span
            aria-hidden="true"
            class="mt-[3px] size-3.5 shrink-0 rounded-full border-[1.5px] border-dashed border-border-ctrl @min-[256px]:size-[15px]"
          />
          <span>{{ resolveText(TEXTS.noStep, locale) }}</span>
        </p>
      </div>

      <!-- Подвал из одной строки, прижат к низу: дедлайн и первый тег
           слева (тег прячется на узких карточках и на мобильных), время
           изменения справа; полное время — в подсказке. -->
      <div
        class="mt-auto flex min-w-0 items-center justify-between gap-2 border-t border-border pt-2 text-xs leading-tight text-fg-3 max-md:text-[11.5px] md:min-h-[31px] @min-[256px]:text-[12.5px]"
      >
        <span
          v-if="deadline || firstTag"
          class="flex min-w-0 flex-1 items-center gap-2 overflow-hidden"
        >
          <span
            v-if="deadline"
            class="inline-flex min-w-0 flex-[0_1_auto] items-center gap-1"
            :class="deadline.overdue ? 'text-destructive' : ''"
          >
            <PhCalendarBlank
              aria-hidden="true"
              class="size-[13px] shrink-0"
            />
            <span
              class="min-w-0 truncate"
            >{{ deadline.text }}</span>
          </span>
          <span
            v-if="firstTag"
            class="min-w-0 flex-[0_3_auto] truncate @max-[234px]:hidden max-md:hidden"
          >
            <span
              aria-hidden="true"
              class="mr-px opacity-75"
            >#</span>{{ firstTag }}
          </span>
        </span>
        <span
          class="ml-auto inline-flex shrink-0 items-center gap-2 whitespace-nowrap"
        >
          <span
            v-if="task.relations_count > 0"
            :title="relations"
            :aria-label="relations"
            class="inline-flex items-center gap-1 tabular-nums"
          >
            <PhNetwork
              aria-hidden="true"
              class="size-3 shrink-0"
            />
            <span>{{ task.relations_count }}</span>
          </span>
          <time
            :datetime="task.updated_at"
            :title="updatedTitle"
            :aria-label="updatedTitle"
            class="shrink-0 whitespace-nowrap"
          >{{ updated.short }}</time>
        </span>
      </div>
    </div>
  </div>
</template>
