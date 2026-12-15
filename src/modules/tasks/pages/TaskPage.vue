<script setup lang="ts">
import type { Task } from '@/model'
import type { TransitionKind } from '@/modules/tasks/composables/task-transitions'
import type { TaskTab } from '@/modules/tasks/composables/use-task-tabs'
import { PhWarningCircle } from '@phosphor-icons/vue'
import { computed, inject, nextTick, onScopeDispose, ref, watch } from 'vue'
import { resolveText } from '@/model'
import { BackLink, FocusBlock, StepsSection, TaskContextPanel, TaskDetailsForm, TaskTabs } from '@/modules/tasks/components'
import { CONTEXT_TABS, contextPanelId, QUESTIONS_TAB_ID, RELATIONS_TAB_ID, taskTabId } from '@/modules/tasks/components/context/context-tabs'
import { createFirstDocumentFocus } from '@/modules/tasks/composables/first-document-focus'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { useTaskPageHost } from '@/modules/tasks/composables/page-host'
import { openQuestionCount } from '@/modules/tasks/composables/question-changes'
import { relationCount } from '@/modules/tasks/composables/relation-roles'
import { errorText } from '@/modules/tasks/composables/task-errors'
import { createTaskTransitions } from '@/modules/tasks/composables/task-transitions'
import { createNextStepRunner } from '@/modules/tasks/composables/use-next-step-hotkey'
import { createStepDraft } from '@/modules/tasks/composables/use-step-draft'
import { createTaskTabs, STEPS_TAB_ID } from '@/modules/tasks/composables/use-task-tabs'
import Button from '@/shared/ui/button/Button.vue'
import { WIDE_LAYOUT_KEY } from '@/views/wide-layout'
import { TEXTS } from './task-page.texts'

/**
 * Страница «Задача» (дизайн §2.4): ссылка «К сводке», блок фокуса,
 * секция шагов и правая панель контекста — «План · Заметки · Ссылки ·
 * Вопросы · Связи». От 1024px — два столбца: основная колонка и липкая
 * панель 340px; ниже — один столбец, вкладки «Шаги · контекст» под блоком
 * фокуса, по умолчанию «Шаги». Документом владеет вид: он подписан на
 * шлюз и кладёт документ в контекст страницы, страница только применяет
 * ответы операций поверх подписки. Адрес страницы — путь файла вида.
 */
const host = useTaskPageHost()

const locale = interfaceLocale()

/** Широкая раскладка (≥1024px): вид меряет границу контейнерных запросов и provides её. */
const wide = inject(WIDE_LAYOUT_KEY, ref(false))

/** Документ задачи из подписки вида: содержимое страницы и счётчик вкладок читают его. */
const task = host.task

/** Вкладки контекста: «План» первой — на широкой раскладке она умолчание. */
const tabs = createTaskTabs(wide, CONTEXT_TABS.map(tab => tab.id))

const activeTab = tabs.active

/**
 * Вкладки контекста с производными счётчиками: у «Вопросов» — число
 * открытых, у «Связей» — число связей с обеих сторон; при нуле счётчик
 * скрыт (`count` не задан). Считается по локальному документу, поэтому
 * обновляется после каждой операции без перечитывания.
 */
const contextTabsWithCounts = computed<TaskTab[]>(() => {
  const open = task.value ? openQuestionCount(task.value) : 0
  const relations = task.value ? relationCount(task.value) : 0

  return CONTEXT_TABS.map((tab) => {
    const label = resolveText(tab.label, locale)

    if (tab.id === QUESTIONS_TAB_ID && open > 0)
      return { id: tab.id, label, count: open }

    if (tab.id === RELATIONS_TAB_ID && relations > 0)
      return { id: tab.id, label, count: relations }

    return { id: tab.id, label }
  })
})

/** Вкладки узкой раскладки: шаги плюс контекстные. */
const narrowTabs = computed<TaskTab[]>(() => [{ id: STEPS_TAB_ID, label: resolveText(TEXTS.stepsTab, locale) }, ...contextTabsWithCounts.value])

/** `aria-controls` вкладки узкой раскладки: шаги владеют своей панелью. */
function narrowPanelId(id: string): string {
  return id === STEPS_TAB_ID ? 'task-panel-steps' : contextPanelId(id)
}

const editing = ref(false)
const transitioning = ref(false)
const focusBlock = ref<InstanceType<typeof FocusBlock> | null>(null)
const stepsSection = ref<InstanceType<typeof StepsSection> | null>(null)

const notFound = computed(() => host.notFound.value)
const broken = computed(() => host.broken.value)
const loading = computed(() => host.loading.value)
const loadError = computed(() => host.loadError.value)
const errorTextShown = computed(() => (loadError.value === null ? '' : errorText(loadError.value, TEXTS.loadFailed, locale)))

/**
 * Переходы статуса (§3.3): тост с «Отменить» привязан к задаче, для
 * которой он показан, — поздний ответ и отмена не задевают другую
 * открытую задачу (логика — в `task-transitions`).
 */
const transitions = createTaskTransitions({
  gateway: host.gateway,
  locale: interfaceLocale(),
  task: () => task.value,
  routeId: () => host.taskId.value,
  busy: (busy) => { transitioning.value = busy },
  apply: (updated) => { task.value = updated },
  editing: () => editing.value,
  focusMain: () => focusBlock.value?.focusMain(),
  reload: () => host.reload(),
})

/**
 * Черновик завершения шага (#24): машина уровня модуля; секция шагов
 * отдаёт ей фокусы (поле пустой строки, название нового и возвращённого
 * шага), страница — документ и перечитывание после конфликта.
 */
const draft = createStepDraft({
  gateway: host.gateway,
  locale: interfaceLocale(),
  task: () => task.value,
  routeId: () => host.taskId.value,
  apply: (updated) => { task.value = updated },
  reload: () => host.reload(),
  focusDraftInput: () => stepsSection.value?.focusDraftInput(),
  focusCurrentTitle: () => stepsSection.value?.focusCurrentTitle(),
  alertHint: () => stepsSection.value?.alertHint(),
})

/** Состояние машины черновика страницы: снимок для решения хоткея. */
const draftState = draft.state

/**
 * Хоткей «Следующий шаг» (дизайн §3.5): `Ctrl/⌘+Enter` вне полей ввода
 * ведёт в строку следующего шага тем же входом, что кружок текущего
 * шага. Действие регистрирует вид — команда реестра одна на активную
 * вкладку; уход с вкладки снимает действие вместе с ним.
 */
host.setNextStepRunner(createNextStepRunner({
  state: () => ({
    task: task.value,
    loading: loading.value,
    failed: loadError.value !== null || notFound.value || broken.value !== null,
    editing: editing.value,
    pending: draftState.pending.value,
    committing: draftState.committing.value,
  }),
  start: draft.start,
  focusDraftInput: () => stepsSection.value?.focusDraftInput(),
  focusFirstStepInput: () => stepsSection.value?.focusFirstStepInput(),
  revealSteps,
}))

/**
 * Открытие задачи после создания (навигатор, `focusFirstStep`): вид
 * исполняет разовый запрос при первом приходе документа — фокус сразу в
 * строку первого шага, мимо заголовка (дизайн §2.5). Тот же первый приход
 * без запроса ставит фокус на заголовок; порядок двух фокусов держит
 * бегунок внутри (`first-document-focus`).
 */
host.setFirstStepFocusRunner(createFirstDocumentFocus({
  task,
  editing: () => editing.value,
  focusTitle: () => focusBlock.value?.focusTitle(),
  focusFirstStepInput: () => stepsSection.value?.focusFirstStepInput(),
}))

onScopeDispose(() => {
  host.setNextStepRunner(null)
  host.setFirstStepFocusRunner(null)
  draft.reset()
})

/**
 * Показывает секцию шагов и разрешается, когда она на экране. На узкой
 * раскладке открывает вкладку «Шаги»: панель скрыта через `v-show`, и
 * фокус в скрытую строку ничего не делает. На широкой шаги всегда в
 * основной колонке, а вкладку контекста трогать нельзя — без активной
 * панели она осталась бы пустой.
 */
async function revealSteps(): Promise<void> {
  if (!wide.value)
    tabs.setActive(STEPS_TAB_ID)

  await nextTick()
}

/** Выполняет переход статуса без перезагрузки страницы. */
function runTransition(kind: TransitionKind) {
  void transitions.run(kind)
}

/**
 * Документ пришёл не из машины страницы (подписка вида на шлюз): правка
 * руками в «Как markdown», операция другой вкладки. Черновик завершения
 * снимается молча, если его шаг больше не текущий, иначе остаётся
 * (тикет #13); правка деталей отбрасывается — она принадлежала прежнему
 * документу.
 */
watch(task, (updated) => {
  draft.dropIfNotCurrent(updated)
})

/** Сменилась задача вида: локальные состояния страницы принадлежали прежней. */
watch(() => host.taskId.value, () => {
  editing.value = false
})

/** После сохранения — чтение с сохранённым документом, фокус на триггере. */
async function onSaved(updated: Task) {
  task.value = updated
  editing.value = false

  await nextTick()
  focusBlock.value?.focusEdit()
}

/** Отмена — чтение с прежним документом, фокус на триггере (§2.4.4). */
async function onCancel() {
  editing.value = false

  await nextTick()
  focusBlock.value?.focusEdit()
}

/** Задача исчезла во время правки: страница показывает «не найдено». */
function onNotFound() {
  host.reload()
}
</script>

<template>
  <div
    class="grid gap-4 lg:gap-6"
  >
    <BackLink
      @open="host.navigator.openSummary()"
    />

    <!-- Загрузка: скелет блока фокуса (дизайн §3.1: спискам — скелет). -->
    <div
      v-if="loading"
      class="grid gap-3 rounded-[20px] bg-card p-6 max-md:p-4"
      aria-busy="true"
      aria-live="polite"
    >
      <div
        class="h-4 w-40 rounded-md bg-surface-3 motion-safe:animate-pulse"
      />
      <div
        class="h-7 w-2/3 rounded-md bg-surface-3 motion-safe:animate-pulse"
      />
      <div
        class="h-4 w-full max-w-[65ch] rounded-md bg-surface-3 motion-safe:animate-pulse"
      />
      <div
        class="h-4 w-1/2 rounded-md bg-surface-3 motion-safe:animate-pulse"
      />
      <p
        class="mt-2 text-sm text-muted-foreground"
      >
        {{ resolveText(TEXTS.loading, locale) }}
      </p>
    </div>

    <!-- Структура нарушена: файл не читается по правилам формата.
         Операции не вызываются, текст не пишется; перечень проблем —
         из BrokenTaskError, починка руками оживляет вид через подписку. -->
    <section
      v-else-if="broken"
      class="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center"
    >
      <PhWarningCircle
        :size="32"
        class="text-fg-3"
      />
      <h1
        class="text-base font-semibold"
      >
        {{ resolveText(TEXTS.brokenTitle, locale) }}
      </h1>
      <p
        class="text-sm text-fg-2"
      >
        {{ resolveText(TEXTS.brokenHint, locale) }}
      </p>
      <ul
        class="flex max-w-full flex-col gap-1 text-left text-[13px] leading-[1.5] text-fg-2"
      >
        <li
          v-for="(problem, index) in broken.problems"
          :key="index"
        >
          {{ problem.text[locale] }}
        </li>
      </ul>
      <Button
        variant="outline"
        @click="host.navigator.openMarkdown(host.leaf, host.filePath.value)"
      >
        {{ resolveText(TEXTS.openMarkdown, locale) }}
      </Button>
    </section>

    <!-- Задача не найдена: файл удалён или путь — не задача. -->
    <section
      v-else-if="notFound"
      class="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center"
    >
      <PhWarningCircle
        :size="32"
        class="text-fg-3"
      />
      <h1
        class="text-base font-semibold"
      >
        {{ resolveText(TEXTS.notFoundTitle, locale) }}
      </h1>
      <p
        class="text-sm text-fg-2"
      >
        {{ resolveText(TEXTS.notFoundHint, locale) }}
      </p>
      <Button
        variant="outline"
        @click="host.navigator.openSummary()"
      >
        {{ resolveText(TEXTS.backToSummary, locale) }}
      </Button>
    </section>

    <!-- Ошибка загрузки: причина не ветвится моделью — «Повторить». -->
    <section
      v-else-if="loadError"
      class="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center"
    >
      <div
        class="flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive"
      >
        <PhWarningCircle
          :size="28"
        />
      </div>
      <div
        class="flex flex-col gap-1"
      >
        <h1
          class="text-xl font-semibold"
        >
          {{ resolveText(TEXTS.loadFailedTitle, locale) }}
        </h1>
        <p
          class="text-sm text-muted-foreground"
        >
          {{ errorTextShown }}
        </p>
      </div>
      <Button
        @click="host.reload()"
      >
        {{ resolveText(TEXTS.retry, locale) }}
      </Button>
    </section>

    <!-- Режим чтения и правки деталей одной веткой: шаги и контекст
         скрыты вместе с блоком фокуса, пока открыта форма (#14). -->
    <template
      v-else-if="task"
    >
      <FocusBlock
        v-if="!editing"
        ref="focusBlock"
        :task="task"
        :busy="transitioning"
        @edit="editing = true"
        @complete="runTransition('complete')"
        @reopen="runTransition('reopen')"
        @archive="runTransition('archive')"
        @unarchive="runTransition('unarchive')"
      />

      <TaskDetailsForm
        v-else
        :task="task"
        @saved="onSaved"
        @cancel="onCancel"
        @not-found="onNotFound"
      />

      <!-- Раскладка (дизайн §2.4): от ширины ВИДА 1024px — основная колонка
           и липкая панель 340px; ниже — один столбец, вкладки под фокусом.
           Контейнерный запрос держит тот же порог, что и `wide`, и меряет
           его вид по одной границе — корню страницы из `mount.ts`
           (`WIDE_LAYOUT_MIN_WIDTH`). Шаги и панель — один
           экземпляр на обе раскладки: смена ширины не перемонтирует ленту
           и черновики. -->
      <div
        v-if="!editing"
        class="grid gap-4 @min-[1024px]:grid-cols-[minmax(0,1fr)_340px] @min-[1024px]:items-start @min-[1024px]:gap-6"
      >
        <div
          class="grid min-w-0 gap-4 @min-[1024px]:gap-6"
        >
          <!-- Узкая раскладка: вкладки «Шаги · контекст» под блоком фокуса,
               по умолчанию «Шаги» (`use-task-tabs`). -->
          <TaskTabs
            v-if="!wide"
            :tabs="narrowTabs"
            :model-value="activeTab"
            :controls="narrowPanelId"
            :label="resolveText(TEXTS.sectionsAria, locale)"
            @update:model-value="tabs.setActive"
          />

          <!-- Шаги: всегда в основной колонке на широкой; на узкой —
               панель вкладки «Шаги» (скрыта, когда открыта заметка). -->
          <div
            v-show="wide || activeTab === STEPS_TAB_ID"
            :id="wide ? undefined : 'task-panel-steps'"
            :role="wide ? undefined : 'tabpanel'"
            :aria-labelledby="wide ? undefined : taskTabId(STEPS_TAB_ID)"
            :tabindex="wide ? undefined : 0"
          >
            <StepsSection
              ref="stepsSection"
              :task="task"
              :draft="draft"
              @applied="task = $event"
              @reload="host.reload()"
            />
          </div>
        </div>

        <!-- Панель контекста: на широкой — вторая колонка (липкая, 340px),
             на узкой — панель активной вкладки под вкладками. -->
        <TaskContextPanel
          v-show="wide || activeTab !== STEPS_TAB_ID"
          :task="task"
          :tabs="contextTabsWithCounts"
          :active="activeTab"
          :show-tabs="wide"
          class="min-w-0"
          @update:active="tabs.setActive"
          @applied="task = $event"
        />
      </div>
    </template>
  </div>
</template>
