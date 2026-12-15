<script setup lang="ts">
import type { Step, Task } from '@/model'
import type { StepDraftFlow } from '@/modules/tasks/composables/use-step-draft'
import type { StepsView } from '@/modules/tasks/composables/use-step-view'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { useTaskGateway } from '@/modules/tasks/composables/page-host'
import { withCreatedStep, withUpdatedStep } from '@/modules/tasks/composables/step-changes'
import { stepsDoneLabel } from '@/modules/tasks/composables/steps-counter'
import { errorText, hasConflictCode, OPERATION_FAILED_MESSAGE } from '@/modules/tasks/composables/task-errors'
import { createFirstStepText } from '@/modules/tasks/composables/use-first-step-text'
import { createStepDraftText } from '@/modules/tasks/composables/use-step-draft-text'
import { useStepView } from '@/modules/tasks/composables/use-step-view'
import { createViewSwitchSuppression } from '@/modules/tasks/composables/use-view-switch'
import { showToast } from '@/shared/ui/toast'
import ChainView from './ChainView.vue'
import JournalView from './JournalView.vue'
import NextStepInput from './NextStepInput.vue'
import { TEXTS } from './steps-section.texts'
import StepsViewSwitch from './StepsViewSwitch.vue'

const props = defineProps<{
  task: Task
  /** Машина черновика завершения: поток страницы (тикет #24). */
  draft: StepDraftFlow
}>()

const emit = defineEmits<{
  /** Документ после применённого шага: страница заменяет свой. */
  applied: [task: Task]
  /** Перечитать документ задачи: конфликт — документ меняли в другом месте. */
  reload: []
}>()

/**
 * Секция шагов страницы задачи (дизайн §2.4.2): заголовок «Шаги» со
 * счётчиком «N выполнено» и переключателем вида «Журнал / Цепочка».
 * Задача без шагов показывает пустую строку «Назовите первый шаг»;
 * `Enter` создаёт шаг и применяет его к документу. Черновик завершения
 * (#24) живёт в потоке `draft` — машина уровня модуля; секция только
 * связывает события компонентов с машиной и отдаёт фокусы. Правка
 * названия и описания (#26) идёт через шлюз из тех же обработчиков
 * секции. Вид выбирает модульная настройка `use-step-view` (#27):
 * умолчание «Журнал», выбор переживает перезагрузку; смена вида черновик
 * сохраняет — он рисуется в другом виде как есть, анимация входа уходит
 * только настоящей смене, набранный текст первого шага живёт на уровне
 * секции и смену вида переживает. Секция только для чтения у завершённой
 * и архивной задачи: без пустой строки и кружка-кнопки, названия
 * и описания не редактируются; машина черновика неактивной задаче
 * черновик не открывает. Черновик — состояние своей страницы (#13):
 * две вкладки задачи не занимают машину друг друга.
 */
const locale = interfaceLocale()

const gateway = useTaskGateway()

const journalView = ref<InstanceType<typeof JournalView> | null>(null)

const chainView = ref<InstanceType<typeof ChainView> | null>(null)

/** Собственная строка «Назовите первый шаг» вида «Журнал». */
const firstStepInput = ref<InstanceType<typeof NextStepInput> | null>(null)

const pending = ref(false)

/** Состояние черновика страницы: цель (задача + шаг) или null. */
const draftPending = computed(() => props.draft.state.pending.value)

/** Модульная настройка вида: «Журнал» по умолчанию, выбор сохраняется. */
const { view, setView } = useStepView()

/** Смена вида проявляется за 120 мс (`opacity 0→1`, §2.4.3); первая
 * отрисовка секции — без вступительной анимации (§3.4), и вид без
 * реальной смены не мигает — класс приходит только из обработчика смены. */
const switched = ref(false)

/** Клик по переключателю уводит фокус из поля черновика, но смену вида
 * он не отменяет (решения §2 п.15). Флаг глушит и «уход из пустого
 * поля», и `commit` с непустым текстом, пришедшие из этого клика: смена
 * вида черновик сохраняет без запросов и тостов. События раскладываются
 * по задачам браузера (pointerdown, mousedown, focusout, click), поэтому
 * окно — короткий таймер, а не микротаска. */
const viewSwitch = createViewSwitchSuppression()

onBeforeUnmount(() => {
  viewSwitch.dispose()
})

/** Переключает вид: выбор пишется в хранилище, фокус остаётся на
 * переключателе. Клик по активному сегменту вида не меняет — и не
 * мигает: анимация входа уходит только настоящей смене. */
function onViewChange(value: StepsView) {
  if (value === view.value)
    return

  setView(value)

  switched.value = true
}

/** Уход из пустого поля черновика: отмена машины, кроме смены вида. */
function onLeaveEmpty() {
  if (!viewSwitch.suppressed())
    props.draft.discard()
}

/** `Enter` или уход из поля с текстом: `advance`, кроме смены вида —
 * черновик с набранным названием смену вида переживает. */
function onCommit(title: string) {
  if (!viewSwitch.suppressed())
    void props.draft.commit(title)
}

/** Текущий шаг — последний открытый (каноническая форма цепочки). */
const currentStep = computed<Step | null>(() => {
  const last = props.task.steps.at(-1)

  if (!last || last.done)
    return null

  return last
})

/** Выполненные шаги от новых к старым — порядок лога журнала. */
const doneNewestFirst = computed(() => props.task.steps.filter(step => step.done).slice().reverse())

/** Номер текущего шага: выполненные плюс один. */
const stepNumber = computed(() => props.task.steps.filter(step => step.done).length + 1)

/** Сколько шагов завершено в документе задачи: счётчик в заголовке. */
const doneCount = computed(() => props.task.steps_done)

/** Секция только для чтения у завершённой и архивной задачи. */
const readonly = computed(() => props.task.status !== 'active')

/** Есть ли у задачи цепочка: пустая строка показывается только без неё. */
const hasSteps = computed(() => props.task.steps.length > 0)

/** Набранное название первого шага: одно на секцию, оба вида читают его —
 * смена вида «Журнал ↔ Цепочка» перемонтирует поля, но набор не теряется. */
const firstStepText = createFirstStepText()

const { title: firstStepTitle, set: setFirstStepTitle } = firstStepText

/** Id шага в черновике: черновик правит задачу страницы и её текущий шаг. */
const draftingStepId = computed(() => {
  const target = draftPending.value

  if (!target || target.taskId !== props.task.id)
    return null

  if (target.stepId !== currentStep.value?.id)
    return null

  return target.stepId
})

/** Набранное название следующего шага черновика: одно на секцию, оба вида
 * читают его — смена вида поля черновик с набранным текстом не теряет.
 * Конец черновика стирает набор: следующий начинается с пустой строки. */
const draftText = createStepDraftText(draftingStepId)

const { text: draftTitle, set: setDraftTitle } = draftText

// Задача страницы сменилась без перемонтирования секции: набор прошлой
// задачи в новую пустую строку не переезжает.
watch(() => props.task.id, () => {
  firstStepText.reset()
  draftText.reset()
})

/** Активный вид: один, поэтому фокусы и подсказка не разветвляются. */
const activeView = computed(() => (view.value === 'chain' ? chainView.value : journalView.value))

/** Фокус в поле черновика (после клика по кружку) — в активном виде. */
function focusDraftInput() {
  activeView.value?.focusDraftInput()
}

/** Фокус на названии текущего шага: после `advance`, `Esc` и «Отменить»
 * текущий шаг и есть тот, на который зовёт контракт. */
function focusCurrentTitle() {
  activeView.value?.focusCurrentTitle()
}

/** Мигание подсказки в поле черновика (`Enter` в пустом поле). */
function alertHint() {
  activeView.value?.alertHint()
}

/**
 * Фокус в строку первого шага «Назовите первый шаг» (хоткей «Следующий
 * шаг», спека #41): в «Цепочке» строка живёт на том же рефе, что строка
 * черновика, — зовёт готовый фокус вида; в «Журнале» она рисуется в самой
 * секции.
 */
function focusFirstStepInput() {
  if (view.value === 'chain')
    chainView.value?.focusDraftInput()
  else
    firstStepInput.value?.focus()
}

defineExpose({ focusDraftInput, focusCurrentTitle, alertHint, focusFirstStepInput })

/**
 * Создаёт первый шаг: ответ применяется к документу чистой функцией,
 * фокус переходит на название нового текущего шага. Конфликт (открытый
 * шаг уже есть — например, из другой вкладки) сбрасывает черновик,
 * перечитывает документ и объясняет тостом текстами модели; при сетевой
 * ошибке введённый текст остаётся на экране.
 */
async function onCreate(title: string) {
  if (pending.value)
    return

  pending.value = true

  try {
    const step = await gateway.createStep(props.task.id, title)

    emit('applied', withCreatedStep(props.task, step))

    // Шаг записан в документ: пустой строки больше нет, текст не хранится.
    setFirstStepTitle('')

    // Карточка шага рисуется после применения документа — ждём кадр.
    await nextTick()
    focusCurrentTitle()
  }
  catch (cause) {
    if (hasConflictCode(cause, 'open_step_exists')) {
      // Черновик сбрасывается: названный шаг уже записан другим ходом.
      // Текст стирается у обоих видов — хранилище секции одно.
      setFirstStepTitle('')
      emit('reload')
    }

    showToast(errorText(cause, OPERATION_FAILED_MESSAGE, locale))
  }
  finally {
    pending.value = false
  }
}

/**
 * Переименовывает шаг: ответ применяется к документу чистой функцией.
 * Конфликт перечитывает документ молча — StepTitle уже вернул прежний вид
 * и фокус; сеть — тост, поле не теряет текст.
 */
async function onRename(stepId: string, title: string) {
  try {
    const step = await gateway.updateStep(props.task.id, stepId, { title })

    emit('applied', withUpdatedStep(props.task, step))
  }
  catch (cause) {
    if (hasConflictCode(cause, 'step_already_completed'))
      emit('reload')
    else
      showToast(errorText(cause, OPERATION_FAILED_MESSAGE, locale))
  }
}

/** Автосохранение описания: применяет сохранённый шаг к документу. */
function onStepSaved(step: Step) {
  emit('applied', withUpdatedStep(props.task, step))
}

/** Конфликт автосохранения (документ меняли в другом месте): перечитывается молча. */
function onStepConflict() {
  emit('reload')
}
</script>

<template>
  <section
    class="grid gap-3"
    aria-labelledby="steps-heading"
  >
    <!-- Заголовок секции: «Шаги», счётчик «N выполнено» (скрыт при нуле)
         и переключатель вида; фокус после переключения остаётся на нём. -->
    <div
      class="flex items-center justify-between gap-3"
    >
      <div
        class="flex min-w-0 items-baseline gap-2"
      >
        <h2
          id="steps-heading"
          class="text-base leading-[1.4] font-semibold text-foreground"
        >
          {{ resolveText(TEXTS.heading, locale) }}
        </h2>

        <span
          v-if="doneCount > 0"
          class="shrink-0 text-[13px] leading-none tabular-nums text-fg-3"
          data-testid="steps-done-count"
        >
          · {{ stepsDoneLabel(doneCount, locale) }}
        </span>
      </div>

      <!-- Клик по переключателю двигает фокус из поля черновика: события
           ловятся на обычном элементе до смены фокуса (mousedown всегда
           предшествует ему; pointerdown — в браузерах с pointer events),
           чтобы отмена черновика на смену вида не сработала (§2 п.15). -->
      <span
        class="shrink-0"
        @pointerdown.capture="viewSwitch.mark"
        @mousedown.capture="viewSwitch.mark"
      >
        <StepsViewSwitch
          :model-value="view"
          @update:model-value="onViewChange"
        />
      </span>
    </div>

    <!-- Вид «Цепочка»: нить шагов. Смена вида проявляется за 120 мс,
         `prefers-reduced-motion` убирает и её. -->
    <div
      v-if="view === 'chain'"
      :class="switched ? 'animate-in fade-in-0 duration-[120ms] motion-reduce:duration-0' : ''"
    >
      <ChainView
        ref="chainView"
        :current="currentStep"
        :done-newest-first="doneNewestFirst"
        :drafting-step-id="draftingStepId"
        :task-id="props.task.id"
        :readonly="readonly"
        :first-step-title="firstStepTitle"
        :draft-text="draftTitle"
        @create="onCreate"
        @update:first-step-title="setFirstStepTitle"
        @update:draft-text="setDraftTitle"
        @start="props.draft.start"
        @commit="onCommit"
        @leave-empty="onLeaveEmpty"
        @escape="props.draft.escape"
        @alert-hint="props.draft.alertHint"
        @rename="onRename"
        @saved="onStepSaved"
        @conflict="onStepConflict"
      />
    </div>

    <!-- Вид «Журнал» (умолчание): карточка текущего шага и плоский лог. -->
    <div
      v-else
      :class="switched ? 'animate-in fade-in-0 duration-[120ms] motion-reduce:duration-0' : ''"
    >
      <JournalView
        v-if="currentStep"
        ref="journalView"
        :current="currentStep"
        :done-newest-first="doneNewestFirst"
        :step-number="stepNumber"
        :drafting-step-id="draftingStepId"
        :task-id="props.task.id"
        :readonly="readonly"
        :draft-text="draftTitle"
        @start="props.draft.start"
        @commit="onCommit"
        @leave-empty="onLeaveEmpty"
        @escape="props.draft.escape"
        @alert-hint="props.draft.alertHint"
        @update:draft-text="setDraftTitle"
        @rename="onRename"
        @saved="onStepSaved"
        @conflict="onStepConflict"
      />

      <!-- Пустая строка существует только у активной задачи без шагов. -->
      <NextStepInput
        v-else-if="!readonly && !hasSteps"
        ref="firstStepInput"
        :text="firstStepTitle"
        :placeholder="resolveText(TEXTS.firstStepPlaceholder, locale)"
        @create="onCreate"
        @update:text="setFirstStepTitle"
      />
    </div>
  </section>
</template>
