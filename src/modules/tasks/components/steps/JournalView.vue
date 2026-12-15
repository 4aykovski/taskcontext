<script setup lang="ts">
import type { Step } from '@/model'
import { PhCheck } from '@phosphor-icons/vue'
import { computed, ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { createDraftRise, createStepExpansion, createStepViewFocus } from '@/modules/tasks/composables/step-expansion'
import { relativeTimeLabel } from '@/shared/lib/dates'
import { startedAt, stepNumberLine, TEXTS } from './journal-view.texts'
import NextStepInput from './NextStepInput.vue'
import StepChevron from './StepChevron.vue'
import StepCircle from './StepCircle.vue'
import StepDescription from './StepDescription.vue'
import { TEXTS as STEPS_TEXTS } from './steps-section.texts'
import StepTitle from './StepTitle.vue'

const props = defineProps<{
  /** Текущий (открытый) шаг цепочки. */
  current: Step
  /** Выполненные шаги, от новых к старым — порядок лога. */
  doneNewestFirst: Step[]
  /** Номер текущего шага в цепочке: выполненные + один. */
  stepNumber: number
  /** Id шага в черновике завершения: пунктирная карточка наверху. */
  draftingStepId?: string | null
  /** id задачи для шлюза правки шага. */
  taskId: string
  /** Только чтение: завершённая или архивная задача. */
  readonly: boolean
  /** Набранное название следующего шага черновика: одно на секцию. */
  draftText?: string
}>()

const emit = defineEmits<{
  /** Клик по кружку текущего шага: начать черновик завершения. */
  'start': [stepId: string]
  /** Черновик: `Enter` или уход из поля с текстом — завершить шаг. */
  'commit': [title: string]
  /** Черновик: уход из пустого поля кликом или `Tab` — отменить. */
  'leaveEmpty': []
  /** Черновик: `Esc` — отменить без тоста. */
  'escape': []
  /** Черновик: `Enter` в пустом поле — подсказка мигает. */
  'alertHint': []
  /** Набранный текст черновика: секция хранит его для обоих видов. */
  'update:draftText': [title: string]
  /** Новое название текущего шага: секция переименовывает им шаг. */
  'rename': [stepId: string, title: string]
  /** Шаг после успешного автосохранения описания. */
  'saved': [step: Step]
  /** Конфликт — документ меняли в другом месте: секция перечитывает его молча. */
  'conflict': []
}>()

/**
 * Вид «Журнал» (дизайн §2.4.2, вид по умолчанию): карточка текущего шага
 * над плоским логом выполненных. Во время черновика завершения (#24)
 * пунктирная карточка «Шаг завершён — назовите следующий» поднимается
 * наверх с пустой строкой и подсказкой, а завершаемый шаг временно уходит
 * в лог с отметкой «сейчас» (дизайн §2.4.2, §3.4). Подъём играет один раз
 * — при клике по кружку в этом виде: вид, смонтированный с уже открытым
 * черновиком (смена вида «Журнал ↔ Цепочка»), рисует строки как есть —
 * смену вида показывает только обёртка секции. Правка названия
 * и описания (#26) живёт в слотах #23: шеврон справа от названия, описание
 * под ним; в логе описание раскрывается кликом по строке. Заголовок лога
 * «Выполнено N» — #27. У завершённой и архивной задачи вид только для
 * чтения: кружок не кнопка, названия и описания не редактируются.
 */
const locale = interfaceLocale()

const stepTitle = ref<InstanceType<typeof StepTitle> | null>(null)

const draftInput = ref<InstanceType<typeof NextStepInput> | null>(null)

/** Фокусы и подсказка вида: общая связка «Журнала» и «Цепочки». */
const { focusCurrentTitle, focusDraftInput, alertHint } = createStepViewFocus(stepTitle, draftInput)

defineExpose({ focusCurrentTitle, focusDraftInput, alertHint })

/** Черновик идёт: завершаемый шаг показан выполненным в логе. */
const drafting = computed(() => props.draftingStepId === props.current.id)

/**
 * Подъём строк черновика играет один раз — при клике по кружку в этом
 * виде: вид, смонтированный с уже открытым черновиком (смена вида),
 * строки заново не поднимает — смену вида показывает только обёртка
 * секции (§3.4).
 */
const riseArmed = createDraftRise(() => drafting.value)

/** Раскрытия описаний: одна механика для обоих видов (префикс «desc»). */
const expansion = createStepExpansion('desc', () => !props.readonly)

/** Время завершения строки лога: краткая форма, полная — в подсказке. */
function completedLabel(step: Step) {
  return relativeTimeLabel(step.completed_at ?? '', locale)
}

/** «начато …» — полная форма относительного времени (дизайн §6.5). */
const startedLabel = computed(() => relativeTimeLabel(props.current.started_at, locale).full)

/** Строки лога: во время черновика завершаемый шаг идёт первым («сейчас»). */
const logItems = computed<{ step: Step, justDone: boolean }[]>(() => {
  if (drafting.value)
    return [{ step: props.current, justDone: true }, ...props.doneNewestFirst.map(step => ({ step, justDone: false }))]

  return props.doneNewestFirst.map(step => ({ step, justDone: false }))
})
</script>

<template>
  <div
    class="grid gap-4"
  >
    <!-- Пунктирная карточка следующего шага (.journal-next): поднимается
         наверх во время черновика (дизайн §2.4.2, §3.4: появление 160 мс),
         и только раз — при клике по кружку; вид, смонтированный со
         сменой вида, рисует её как есть. -->
    <article
      v-if="drafting"
      class="grid gap-2 rounded-[16px] border border-dashed border-border-ctrl p-4"
      :class="riseArmed ? 'animate-step-draft-rise' : ''"
      data-testid="journal-next"
    >
      <p
        class="text-[13px] leading-none text-fg-2"
      >
        {{ resolveText(TEXTS.draftCard, locale) }}
      </p>

      <NextStepInput
        ref="draftInput"
        drafting
        :intro="riseArmed"
        :text="props.draftText"
        :placeholder="resolveText(STEPS_TEXTS.nextStepPlaceholder, locale)"
        @commit="emit('commit', $event)"
        @leave-empty="emit('leaveEmpty')"
        @escape="emit('escape')"
        @alert-hint="emit('alertHint')"
        @update:text="emit('update:draftText', $event)"
      />
    </article>

    <!-- Карточка текущего шага (.journal-now): --surface, --border-strong,
         --r-md; скрыта во время черновика — шаг ушёл в лог. -->
    <article
      v-else
      class="grid gap-2 rounded-[16px] border border-border-strong bg-card p-4"
    >
      <!-- Мета-строка: номер шага с белой точкой и время старта табличными цифрами. -->
      <div
        class="flex items-center gap-2 text-[13px] leading-none text-fg-2"
      >
        <span
          aria-hidden="true"
          class="size-1 rounded-full bg-primary"
        />
        <span>{{ stepNumberLine(props.stepNumber, locale) }}</span>
        <span
          class="tabular-nums text-fg-3"
          :title="startedLabel"
        >
          {{ startedAt(startedLabel, locale) }}
        </span>
      </div>

      <div
        class="flex items-start gap-3"
      >
        <!-- Кружок завершения: кнопка «Завершить шаг «…»» (дизайн §5.4) —
             только у активной задачи, иначе не кнопка (решения §2 п.1). -->
        <StepCircle
          class="-ml-2 -mt-1"
          :title="props.current.title"
          :readonly="props.readonly"
          @press="emit('start', props.current.id)"
        />

        <div
          class="min-w-0 flex-1"
        >
          <!-- Название 18/600 (17 на мобильной); клик включает правку (#26). -->
          <StepTitle
            ref="stepTitle"
            :title="props.current.title"
            :editable="!props.readonly"
            @commit="emit('rename', props.current.id, $event)"
          />

          <!-- Описание шага: предпросмотр с градиентом или редактор (#26). -->
          <slot
            name="description"
          >
            <StepDescription
              class="mt-1"
              :step="props.current"
              :expanded="expansion.isExpanded(props.current)"
              :editable="!props.readonly"
              :task-id="props.taskId"
              :description-id="expansion.descriptionId(props.current)"
              @toggle="expansion.toggle(props.current.id)"
              @saved="emit('saved', $event)"
              @conflict="emit('conflict')"
            />
          </slot>
        </div>

        <!-- Шеврон описания справа от названия (#26). -->
        <slot
          name="chevron"
        >
          <StepChevron
            class="mt-0.5"
            :expanded="expansion.isExpanded(props.current)"
            :controls="expansion.descriptionId(props.current)"
            :step-title="props.current.title"
            :has-text="props.current.description.length > 0"
            @toggle="expansion.toggle(props.current.id)"
          />
        </slot>
      </div>
    </article>

    <!-- Плоский лог выполненных: от новых к старым, без карточек и линии,
         под заголовком «Выполнено N» (решения §2 п.13 — слово не
         склоняется); завершаемый шаг во время черновика — первым, с
         отметкой «сейчас». -->
    <div
      v-if="logItems.length > 0"
      class="grid gap-2"
    >
      <div
        class="flex items-baseline gap-2 border-b border-border px-0.5 pb-2"
      >
        <span
          class="text-xs leading-none font-medium text-fg-3"
        >
          {{ resolveText(TEXTS.doneHeading, locale) }}
        </span>

        <span
          class="text-xs leading-none tabular-nums text-fg-3"
        >
          {{ logItems.length }}
        </span>
      </div>

      <ol
        class="grid gap-0.5"
      >
        <li
          v-for="item in logItems"
          :key="item.step.id"
          class="grid min-w-0 gap-0.5"
          :class="item.justDone && riseArmed ? 'animate-step-draft-rise' : ''"
        >
          <!-- Строка лога: раскрытие описания кликом по строке (дизайн §2.4.2);
               ниже 768px строка — тач-зона 44px (дизайн §5.3). -->
          <div
            class="flex min-w-0 items-center gap-3 rounded-md px-2 py-2 max-md:min-h-[44px]"
            :class="expansion.isExpandable(item.step) ? 'cursor-pointer' : ''"
            @click="expansion.isExpandable(item.step) && expansion.toggle(item.step.id)"
          >
            <PhCheck
              :size="20"
              aria-hidden="true"
              class="shrink-0"
              :class="item.justDone ? 'text-primary' : 'text-fg-3'"
            />

            <span
              class="min-w-0 flex-1 truncate text-[15px] text-fg-2"
            >
              {{ item.step.title }}
            </span>

            <!-- Отметка времени: «сейчас» у завершаемого шага (дизайн §2.4.2),
               полная форма — в подсказке. -->
            <span
              v-if="item.justDone"
              class="shrink-0 text-[13px] tabular-nums text-fg-3"
            >
              {{ resolveText(TEXTS.justNow, locale) }}
            </span>
            <span
              v-else
              class="shrink-0 text-[13px] tabular-nums text-fg-3"
              :title="completedLabel(item.step).full"
            >
              {{ completedLabel(item.step).short }}
            </span>

            <!-- Шеврон лога: у выполненного шага клавиатурный путь к описанию. -->
            <StepChevron
              :expanded="expansion.isExpanded(item.step)"
              :controls="expansion.descriptionId(item.step)"
              :step-title="item.step.title"
              :has-text="item.step.description.length > 0"
              @click.stop
              @toggle="expansion.toggle(item.step.id)"
            />
          </div>

          <!-- Описание строки лога: предпросмотр с текстом или редактор. -->
          <div
            v-if="item.step.description.length > 0 || expansion.isExpanded(item.step)"
            class="pl-9 pr-2"
          >
            <StepDescription
              :step="item.step"
              :expanded="expansion.isExpanded(item.step)"
              :editable="!props.readonly"
              :task-id="props.taskId"
              :description-id="expansion.descriptionId(item.step)"
              @toggle="expansion.toggle(item.step.id)"
              @saved="emit('saved', $event)"
              @conflict="emit('conflict')"
            />
          </div>
        </li>
      </ol>
    </div>
  </div>
</template>
