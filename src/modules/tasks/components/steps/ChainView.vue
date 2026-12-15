<script setup lang="ts">
import type { Step } from '@/model'
import { computed, ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { createDraftRise, createStepExpansion, createStepViewFocus } from '@/modules/tasks/composables/step-expansion'
import NextStepInput from './NextStepInput.vue'
import StepChevron from './StepChevron.vue'
import StepCircle from './StepCircle.vue'
import StepDescription from './StepDescription.vue'
import { TEXTS as STEPS_TEXTS } from './steps-section.texts'
import StepTitle from './StepTitle.vue'

/**
 * Вид «Цепочка» (дизайн §2.4.2): единая вертикальная нить — линия
 * `--border-strong` проходит через каждый пункт целиком, включая
 * описание, и не рвётся между строками. Порядок сверху вниз: пустая
 * строка следующего шага (только в черновике; у задачи без шагов —
 * строка первого шага), текущий шаг — самый крупный элемент цепочки
 * (кружок 30px с белым кольцом 2px, название 18px/600, на мобильной
 * 17px, без подписи), ниже выполненные — свежие вверху. Подложек и
 * выделений нет: ни в покое, ни на hover, ни в фокусе; на hover у
 * названия — пунктирное подчёркивание. Во время черновика завершения
 * (#24) шаг остаётся на своём месте строки и сразу показан выполненным:
 * тот же кружок на глазах заполняется, галочка прорисовывается штрихом
 * (§3.4: 160 мс заливка, 180 мс штрих со сдвигом 60 мс). Пустая строка
 * поднимается один раз — при клике по кружку в этом виде; вид,
 * смонтированный с уже открытым черновиком (смена вида), рисует строки
 * как есть — смену вида показывает только обёртка секции. Набранное
 * название первого шага живёт на уровне секции: смена вида его не теряет.
 * У завершённой и архивной задачи цепочка только для чтения: кружок не
 * кнопка, пустой строки нет. Первая строка названия стоит по центру
 * кружка, шеврон — на той же линии; у длинного названия — у правого края
 * (сетка `minmax(0, max-content)`).
 */
const props = defineProps<{
  /** Текущий (открытый) шаг цепочки; null — у задачи без шагов. */
  current: Step | null
  /** Выполненные шаги, от новых к старым. */
  doneNewestFirst: Step[]
  /** Id шага в черновике завершения: пустая строка первой, шаг показан выполненным. */
  draftingStepId?: string | null
  /** id задачи для шлюза правки шага. */
  taskId: string
  /** Только чтение: завершённая или архивная задача. */
  readonly: boolean
  /** Набранное название первого шага: одно на секцию для обоих видов. */
  firstStepTitle?: string
  /** Набранное название следующего шага черновика: одно на секцию. */
  draftText?: string
}>()

const emit = defineEmits<{
  /** Название первого шага: секция создаёт им первый шаг. */
  'create': [title: string]
  /** Набранный текст первого шага: секция хранит его для обоих видов. */
  'update:firstStepTitle': [title: string]
  /** Набранный текст черновика: секция хранит его для обоих видов. */
  'update:draftText': [title: string]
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
  /** Новое название текущего шага: секция переименовывает им шаг. */
  'rename': [stepId: string, title: string]
  /** Шаг после успешного автосохранения описания. */
  'saved': [step: Step]
  /** Конфликт — документ меняли в другом месте: секция перечитывает его молча. */
  'conflict': []
}>()

const locale = interfaceLocale()

const currentTitle = ref<InstanceType<typeof StepTitle> | null>(null)

const draftInput = ref<InstanceType<typeof NextStepInput> | null>(null)

/** Фокусы и подсказка вида: общая связка «Журнала» и «Цепочки». */
const { focusCurrentTitle, focusDraftInput, alertHint } = createStepViewFocus(currentTitle, draftInput)

defineExpose({ focusCurrentTitle, focusDraftInput, alertHint })

/** Черновик идёт: у активной задачи, на её текущий шаг. */
const drafting = computed(() => {
  return !props.readonly
    && props.draftingStepId != null
    && props.current !== null
    && props.draftingStepId === props.current.id
})

/**
 * Подъём пустой строки играет один раз — при клике по кружку в этом виде:
 * вид, смонтированный с уже открытым черновиком (смена вида), строки
 * заново не поднимает — смену вида показывает только обёртка секции (§3.4).
 */
const riseArmed = createDraftRise(() => drafting.value)

/** Раскрытия описаний: одна механика для обоих видов (префикс «chain»). */
const expansion = createStepExpansion('chain-desc', () => !props.readonly)
</script>

<template>
  <ol
    class="grid gap-1"
    data-testid="chain-list"
  >
    <!-- Пустая строка черновика — всегда первая в цепочке (дизайн §2.4.2):
         появление за 160 мс (§3.4) — один раз, при клике по кружку; вид,
         смонтированный при смене вида, рисует её как есть. Отмена — без
         анимации. -->
    <li
      v-if="drafting"
      class="relative py-1.5"
      :class="riseArmed ? 'animate-step-draft-rise' : ''"
    >
      <span
        aria-hidden="true"
        class="absolute -bottom-1 left-[15.5px] top-[29px] w-px bg-border-strong"
      />

      <div
        class="flex items-start gap-3"
      >
        <div
          class="flex h-8 w-8 shrink-0 justify-center"
        >
          <span
            aria-hidden="true"
            class="mt-px block size-[22px] rounded-full border border-border-strong"
          />
        </div>

        <div
          class="min-w-0 flex-1"
        >
          <NextStepInput
            ref="draftInput"
            bare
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
        </div>
      </div>
    </li>

    <!-- Текущий шаг — фокус цепочки: кружок 30px с белым кольцом (кнопка
         «Завершить шаг «…»»), название 18px/600 первой строкой по центру
         кружка, без подписи. Тач-зона 44px на мобильной — отрицательные
         поля держат кружок в колонке нити. Во время черновика шаг остаётся
         на своём месте и сразу показан выполненным: тот же кружок на глазах
         заполняется, галочка прорисовывается штрихом (§3.4) — кликом он
         уже не кнопка. -->
    <li
      v-if="props.current"
      class="relative py-1.5"
    >
      <span
        v-if="props.doneNewestFirst.length > 0"
        aria-hidden="true"
        class="absolute -bottom-1 left-[15.5px] top-[37px] w-px bg-border-strong"
      />

      <div
        class="flex items-start gap-3"
      >
        <div
          class="flex h-8 w-8 shrink-0 justify-center"
        >
          <!-- Один и тот же элемент меняет вид: кружок остаётся собой,
               получает `done` — заливка и штрих галочки доигрывают
               переходами (§3.4); повторный клик машина не считает. Во
               время черновика кружок не действие: `readonly` убирает
               кнопку, но не пересоздаёт кружок; отмена и смена шага
               гасят переходы (`animate`), чтобы заливка не отыгрывала
               назад. -->
          <StepCircle
            v-if="!props.readonly"
            size="lg"
            class="max-md:-mx-1.5 max-md:-my-1.5"
            :title="props.current.title"
            :done="drafting"
            :readonly="drafting"
            :animate="drafting"
            @press="emit('start', props.current.id)"
          />

          <!-- Завершённая и архивная задача: кружок не кнопка (решения §2 п.1). -->
          <span
            v-else
            aria-hidden="true"
            class="mt-0.5 block size-[30px] rounded-full border-2 border-primary"
          />
        </div>

        <div
          class="min-w-0 flex-1"
        >
          <div
            class="grid grid-cols-[minmax(0,max-content)_auto] items-start gap-x-2"
          >
            <StepTitle
              ref="currentTitle"
              class="col-start-1 row-start-1 pt-1"
              :title="props.current.title"
              :editable="!props.readonly"
              @commit="emit('rename', props.current.id, $event)"
            />

            <StepChevron
              class="col-start-2 row-start-1 mt-1"
              :expanded="expansion.isExpanded(props.current)"
              :controls="expansion.descriptionId(props.current)"
              :step-title="props.current.title"
              :has-text="props.current.description.length > 0"
              @toggle="expansion.toggle(props.current.id)"
            />
          </div>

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
        </div>
      </div>
    </li>

    <!-- Выполненные шаги: свежие вверху, старые внизу. -->
    <li
      v-for="(row, index) in props.doneNewestFirst"
      :key="row.id"
      class="relative py-1.5"
    >
      <span
        aria-hidden="true"
        class="absolute left-[15.5px] top-[-4px] h-[15px] w-px bg-border-strong"
      />

      <span
        v-if="index < props.doneNewestFirst.length - 1"
        aria-hidden="true"
        class="absolute -bottom-1 left-[15.5px] top-[33px] w-px bg-border-strong"
      />

      <div
        class="flex items-start gap-3"
      >
        <div
          class="flex h-8 w-8 shrink-0 justify-center"
        >
          <span
            aria-hidden="true"
            class="flex size-[22px] items-center justify-center rounded-full border-2 border-primary bg-primary"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 12 12"
              fill="none"
              class="size-3"
            >
              <path
                d="M2.5 6.5 5 9l4.5-5.5"
                stroke="var(--on-accent)"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </span>
        </div>

        <div
          class="min-w-0 flex-1"
        >
          <div
            class="grid grid-cols-[minmax(0,max-content)_auto] items-start gap-x-2"
          >
            <!-- Клик по названию сворачивает и раскрывает описание
                 (дизайн §2.4.2); выполненный шаг не редактируется —
                 пунктирного подчёркивания правки нет. -->
            <button
              v-if="expansion.isExpandable(row)"
              type="button"
              class="col-start-1 row-start-1 min-w-0 pt-1 text-left text-base leading-normal font-normal text-fg-2 wrap-anywhere focus-visible:outline-2 focus-visible:outline-ring cursor-pointer"
              :aria-expanded="expansion.isExpanded(row)"
              :aria-controls="expansion.descriptionId(row)"
              @click="expansion.toggle(row.id)"
            >
              {{ row.title }}
            </button>

            <span
              v-else
              class="col-start-1 row-start-1 min-w-0 pt-1 text-base leading-normal text-fg-2 wrap-anywhere"
            >
              {{ row.title }}
            </span>

            <StepChevron
              class="col-start-2 row-start-1 mt-1"
              :expanded="expansion.isExpanded(row)"
              :controls="expansion.descriptionId(row)"
              :step-title="row.title"
              :has-text="row.description.length > 0"
              @toggle="expansion.toggle(row.id)"
            />
          </div>

          <!-- Описание: линия нити проходит и под ним (дизайн §2.4.2). -->
          <div
            v-if="row.description.length > 0 || expansion.isExpanded(row)"
            class="mt-1"
          >
            <StepDescription
              :step="row"
              :expanded="expansion.isExpanded(row)"
              :editable="!props.readonly"
              :task-id="props.taskId"
              :description-id="expansion.descriptionId(row)"
              @toggle="expansion.toggle(row.id)"
              @saved="emit('saved', $event)"
              @conflict="emit('conflict')"
            />
          </div>
        </div>
      </div>
    </li>

    <!-- Первый шаг: у активной задачи без шагов пустая строка — первая
         линия цепочки (решения §2 п.9); у завершённой строки нет. Текст
         хранит секция: смена вида «Журнал ↔ Цепочка» набор не теряет. -->
    <li
      v-if="!drafting && !props.current && !props.readonly"
      class="relative py-1.5"
    >
      <div
        class="flex items-start gap-3"
      >
        <div
          class="flex h-8 w-8 shrink-0 justify-center"
        >
          <span
            aria-hidden="true"
            class="mt-px block size-[22px] rounded-full border border-border-strong"
          />
        </div>

        <div
          class="min-w-0 flex-1"
        >
          <NextStepInput
            ref="draftInput"
            bare
            :text="props.firstStepTitle"
            :placeholder="resolveText(STEPS_TEXTS.firstStepPlaceholder, locale)"
            @create="emit('create', $event)"
            @update:text="emit('update:firstStepTitle', $event)"
          />
        </div>
      </div>
    </li>
  </ol>
</template>
