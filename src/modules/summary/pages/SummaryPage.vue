<script setup lang="ts">
import type { SummaryRestore } from '../composables/use-summary-view'
import type { TaskCard, TaskStatus } from '@/model'
import { PhArrowClockwise, PhCheckCircle, PhFunnel, PhPlus, PhSquaresFour, PhWarning } from '@phosphor-icons/vue'
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { realTimerClock } from '@/shared/lib/clock'
import Button from '@/shared/ui/button/Button.vue'
import { Skeleton } from '@/shared/ui/skeleton'
import { cardNumber } from '../card-number'
import { BrokenTasks, EmptyState, GraphSwitch, ProfilePopover, SortSwitch, StatusTabs, SummaryFilters, TaskCard as TaskCardView } from '../components'
import NewTaskModal from '../components/new-task/NewTaskModal.vue'
import { createCardTransitions } from '../composables/card-transitions'
import { createGraphSwitch } from '../composables/graph-switch'
import { summaryListParams } from '../composables/list-params'
import { createReturnRestore } from '../composables/return-restore'
import { useProfileCounts } from '../composables/use-profile'
import { useSlowFlag } from '../composables/use-slow-flag'
import { useSummaryFacets } from '../composables/use-summary-facets'
import { useSummaryTasks } from '../composables/use-summary-tasks'
import { useSummaryView } from '../composables/use-summary-view'
import { useSummaryHost } from '../host'
import { shownCount, TEXTS } from './summary-page.texts'

/** Контекст вида: шлюз, навигатор, прокручиваемый контейнер, нарушенные файлы. */
const host = useSummaryHost()

/** Язык Obsidian: смена языка применяется перезапуском (ADR 0008). */
const locale = interfaceLocale()

/** Состояние вида: вкладка статуса, сортировка и фильтры переживают уход. */
const view = useSummaryView()

/**
 * Вкладка статуса от навигатора (`openSummary({ status })`): применяется
 * один раз при открытии — настоящий переход извне, не возврат, поэтому
 * память ухода снимается, как в `openSummaryStatus` веб-версии.
 */
const initialStatus = host.initialStatus.value
if (initialStatus !== null) {
  host.initialStatus.value = null
  if (view.state.value.status !== initialStatus) {
    view.forgetRestore()
    view.setStatus(initialStatus)
  }
}

/** Список: параметры из текущего вида — та же функция, что у хоткея «задача из сводки»; сами перезапускают загрузку при смене вида. */
const { items, total, counts, pending, error, reload } = useSummaryTasks({
  params: () => summaryListParams(view.state.value),
  load: params => host.gateway.listTasks(params),
})

/** Фасеты фильтров: следят за вкладкой статуса сами — кем бы она ни менялась. */
const { facets, reload: reloadFacets } = useSummaryFacets({
  status: computed(() => view.state.value.status),
  load: params => host.gateway.getTaskFacets(params),
})

/** Счётчики профиля: три числа статусов, перечитываются на открытии поповера. */
const profile = useProfileCounts(() => host.gateway.getTaskCounts())

/** Скелет появляется, только когда загрузка идёт дольше 300 мс (§2.2 п. 8). */
const skeletonVisible = useSlowFlag(pending, 300, realTimerClock)

/** Переходы статуса карточек: тосты, «Отменить», `aria-busy` по id. */
const busyIds = ref(new Set<string>())
const transitions = createCardTransitions({
  gateway: host.gateway,
  locale: host.locale,
  busy: (id, busy) => {
    const next = new Set(busyIds.value)
    if (busy)
      next.add(id)
    else
      next.delete(id)
    busyIds.value = next
  },
})

/** Окно новой задачи: его же зовут команда Obsidian и пустое состояние. */
const newTaskOpen = ref(false)
host.setNewTaskOpener(() => {
  newTaskOpen.value = true
})
onUnmounted(() => host.setNewTaskOpener(null))

const title = ref<HTMLHeadingElement | null>(null)

/** Открывает карточку: память ухода — скролл контейнера и id задачи (§2.1). */
function openCard(task: TaskCard): void {
  const viewport = host.viewport()
  view.rememberLeave(viewport?.scrollTop ?? 0, task.id)
  host.navigator.openTask(task.id)
}

/** Возврат на сводку (§2.1): запрос читается до загрузки списка и применяется после ответа. */
const returnRestore = createReturnRestore({
  takeRestore: view.takeRestore,
  rememberLeave: view.rememberLeave,
  apply: restoreToCard,
  focusTitle: () => title.value?.focus(),
})

/** Загружает список и после попытки ставит фокус: на успехе — восстановление возврата, при падении — заголовок. */
function loadList(): void {
  void returnRestore.load(error, () => reload())
}

/** Вкладка сводки снова активна: список перезагружается, возврат применяется; без возврата фокус не трогается. */
function restoreOnReturn(): void {
  void returnRestore.load(error, () => reload(), 'none')
}

/** Смена вкладки перезагружает список; фасеты следят за статусом сами. */
function onStatusChange(status: TaskStatus): void {
  view.setStatus(status)
}

onMounted(() => {
  // Подписка на перестроение индекса: перезагрузка без фокуса и скролла —
  // защита от гонок внутри загрузчиков (счётчики выпусков).
  host.setReloader(() => {
    void reloadFacets()
    void profile.reload()
    void reload()
  })
  // Возврат на сводку: страница перезагружает список и возвращает
  // скролл и фокус ухода — вызов приходит из вида на active-leaf-change.
  host.setReturnRestorer(restoreOnReturn)
  loadList()
})

onUnmounted(() => {
  host.setReloader(null)
  host.setReturnRestorer(null)
})

/** Возвращает скролл и фокус после успешной загрузки: карточка возврата, если видна, иначе заголовок. */
async function restoreToCard(saved: SummaryRestore): Promise<void> {
  await nextTick()
  const viewport = host.viewport()
  if (viewport !== null)
    viewport.scrollTop = saved.scrollY

  const card = saved.taskId && viewport
    ? viewport.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(saved.taskId)}"]`)
    : null
  const rect = card?.getBoundingClientRect()
  const bounds = viewport?.getBoundingClientRect()
  const visible = rect !== undefined && bounds !== undefined
    && rect.top < bounds.bottom && rect.bottom > bounds.top

  // Фокус — на карточке открытой задачи, если она видна, иначе на
  // заголовке; preventScroll не даёт фокусу сдвинуть восстановленный
  // скролл.
  const target = visible ? card : title.value
  target?.focus({ preventScroll: true })
}

/**
 * Переключатель «Сводка | Граф» (§2.2 п. 1, ADR 0013): «Граф» открывает
 * глобальный граф командой Obsidian, вкладка сводки остаётся открытой.
 */
const graphSwitch = createGraphSwitch({ openGlobalGraph: () => host.navigator.openGlobalGraph() })

/** Причина падения для блока ошибки: текст ошибки шлюза, не повтор заголовка. */
const errorText = computed(() => error.value instanceof Error ? error.value.message : String(error.value))

/** «Повторить» перезагружает список и фасеты вместе. */
function onRetry(): void {
  void reloadFacets()
  loadList()
}

/** Задач нет вовсе: все три счётчика нулевые. */
const noTasksAtAll = computed(() => {
  if (!counts.value)
    return items.value.length === 0

  const { active, completed, archived } = counts.value
  return active + completed + archived === 0
})

/** Пустой активный сегмент: завершённые есть — «Все задачи завершены». */
const allDone = computed(() => (counts.value?.completed ?? 0) > 0)

/** Счётчик статуса для строки «Показано N из M». */
const statusCount = computed(() => {
  const value = counts.value
  return value ? value[view.state.value.status] : items.value.length
})

/** Сетка карточек: одна и та же у скелета и у списка (§2.2 п. 6). */
const gridClass = 'grid grid-cols-2 gap-3 min-[520px]:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] min-[768px]:grid-cols-[repeat(auto-fill,minmax(290px,1fr))] min-[768px]:gap-4'
</script>

<template>
  <!-- Панель инструментов (§2.1): порядок в DOM — настольный
       визуальный (§5.2: логичный порядок обхода Tab) — заголовок,
       вкладки, сортировка, профиль; фильтры идут ниже. От 900px всё
       одной строкой; 430–899px — заголовок и сортировка на первой
       строке, вкладки во всю ширину на второй (раскладка только
       классами order); на телефонах ≤429px естественный порядок DOM
       сам даёт три строки. -->
  <header
    class="flex flex-wrap items-center gap-x-3 gap-y-2"
  >
    <!-- Заголовок и кнопки профиля и новой задачи: на ≤429px —
         первая строка, вкладки статуса — вторая, сортировка — третья
         (дизайн §2.2 п. 1). -->
    <div
      class="flex w-full items-center justify-between gap-3 min-[430px]:w-auto min-[430px]:justify-start"
    >
      <!-- Заголовок экрана получает фокус при переходе (дизайн §5.2). -->
      <h1
        ref="title"
        tabindex="-1"
        class="text-xl leading-[1.3] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {{ resolveText(TEXTS.heading, locale) }}
      </h1>
      <div
        class="ml-auto flex items-center gap-2"
      >
        <GraphSwitch
          @select="graphSwitch.select($event)"
        />
        <ProfilePopover
          :app="host.app"
          :counts="profile.counts.value"
          @select-status="onStatusChange($event)"
          @opened="profile.reload()"
        />
      </div>
    </div>

    <StatusTabs
      class="order-1 min-[430px]:order-3 min-[900px]:order-2 max-[900px]:w-full"
      :counts="counts"
      :model-value="view.state.value.status"
      @update:model-value="onStatusChange($event)"
    />

    <SortSwitch
      class="order-2 min-[430px]:ml-auto min-[900px]:order-3"
      :model-value="view.state.value.sort"
      @update:model-value="view.setSort($event)"
    />
  </header>

  <!-- Фильтры по фасетам статуса; без фасетов не показываются. -->
  <SummaryFilters
    :facets="facets"
  />

  <!-- Нарушенные файлы: над сеткой, клик открывает файл как markdown. -->
  <BrokenTasks
    v-if="host.broken.value.length > 0"
    class="mt-4"
    :items="host.broken.value"
    :locale="host.locale"
    @open="host.openBrokenFile($event)"
  />

  <!-- Активные фильтры: доля показанного и сброс (§2.2 п. 1). -->
  <div
    v-if="view.hasFilters.value && !skeletonVisible && !error && items.length > 0"
    class="mt-3 flex items-center gap-2 text-sm text-fg-2"
    data-testid="filtered-count"
  >
    <PhFunnel
      aria-hidden="true"
      class="size-3.5 text-fg-3"
    />
    <span>
      {{ shownCount(total, statusCount, locale) }}
    </span>
    <Button
      variant="ghost"
      size="sm"
      class="h-7 text-fg-2"
      @click="view.resetFilters()"
    >
      {{ resolveText(TEXTS.resetFilters, locale) }}
    </Button>
  </div>

  <!-- Загрузка (≥300 мс): две строки-скелета панели инструментов и восемь
       карточек-скелетов той же сетки. -->
  <section
    v-if="skeletonVisible"
    aria-busy="true"
    :aria-label="resolveText(TEXTS.skeletonAria, locale)"
  >
    <div
      class="mb-4 flex flex-col gap-2"
      aria-hidden="true"
    >
      <Skeleton
        class="h-9 w-70"
      />
      <Skeleton
        class="h-[118px] w-full"
      />
    </div>
    <div
      :class="gridClass"
      aria-hidden="true"
    >
      <Skeleton
        v-for="index in 8"
        :key="index"
        class="h-[150px]"
      />
    </div>
  </section>

  <!-- Ошибка загрузки: причина и «Повторить». -->
  <section
    v-else-if="error"
    role="alert"
    class="mx-auto grid max-w-md justify-items-center gap-2 rounded-[20px] border border-border bg-card px-6 py-8 text-center text-fg-2"
  >
    <PhWarning
      aria-hidden="true"
      class="size-6 text-destructive"
    />
    <h2
      class="text-base font-semibold text-foreground"
    >
      {{ resolveText(TEXTS.loadFailed, locale) }}
    </h2>
    <p
      class="max-w-[48ch] text-sm leading-relaxed"
    >
      {{ errorText }}
    </p>
    <Button
      class="mt-2"
      @click="onRetry()"
    >
      <PhArrowClockwise
        aria-hidden="true"
        class="size-4"
      />
      {{ resolveText(TEXTS.retry, locale) }}
    </Button>
  </section>

  <!-- Фильтр активен и ничего не найдено (§2.2 п. 5). -->
  <EmptyState
    v-else-if="view.hasFilters.value && items.length === 0"
    :icon="PhFunnel"
    :heading="resolveText(TEXTS.filteredEmpty, locale)"
    data-testid="filtered-empty"
  >
    <template
      #action
    >
      <Button
        variant="ghost"
        class="mt-2 text-fg-2"
        @click="view.resetFilters()"
      >
        {{ resolveText(TEXTS.resetFilters, locale) }}
      </Button>
    </template>
  </EmptyState>

  <!-- Пусто: задач нет вовсе — вне зависимости от вкладки. -->
  <EmptyState
    v-else-if="noTasksAtAll"
    :icon="PhSquaresFour"
    :heading="resolveText(TEXTS.noTasks, locale)"
  >
    {{ resolveText(TEXTS.noTasksBody, locale) }}
    <template
      #action
    >
      <Button
        class="mt-2"
        @click="newTaskOpen = true"
      >
        <PhPlus
          aria-hidden="true"
          class="size-4"
        />
        {{ resolveText(TEXTS.newTask, locale) }}
      </Button>
    </template>
    <template
      #hint
    >
      <p
        class="text-xs text-fg-3"
      >
        {{ resolveText(TEXTS.newTaskHint, locale) }}
      </p>
    </template>
  </EmptyState>

  <!-- Пустой сегмент «В работе»: вся работа сделана или задач ещё нет. -->
  <EmptyState
    v-else-if="items.length === 0 && view.state.value.status === 'active'"
    :icon="PhCheckCircle"
    :heading="resolveText(allDone ? TEXTS.allDone : TEXTS.noActive, locale)"
  >
    <template
      #action
    >
      <Button
        v-if="allDone"
        variant="outline"
        class="mt-2"
        @click="onStatusChange('completed')"
      >
        {{ resolveText(TEXTS.toCompleted, locale) }}
      </Button>
      <Button
        v-else
        class="mt-2"
        @click="newTaskOpen = true"
      >
        <PhPlus
          aria-hidden="true"
          class="size-4"
        />
        {{ resolveText(TEXTS.newTask, locale) }}
      </Button>
    </template>
  </EmptyState>

  <!-- Пустые сегменты «Завершённые» и «Архив». -->
  <EmptyState
    v-else-if="items.length === 0"
    :icon="PhSquaresFour"
    :heading="resolveText(view.state.value.status === 'completed' ? TEXTS.noCompleted : TEXTS.emptyArchive, locale)"
  />

  <!-- Сетка задач: ряд по самой высокой карточке, все карточки ряда одной
       высоты (дизайн §2.2 п. 6); на телефонах до 519px ровно две колонки. -->
  <div
    v-else
    class="mt-4"
    :class="gridClass"
  >
    <TaskCardView
      v-for="(task, index) in items"
      :key="task.id"
      :task="task"
      :number="cardNumber(index)"
      :busy="busyIds.has(task.id)"
      @open="openCard(task)"
      @transition="transitions.run($event, task.id)"
    />
  </div>

  <!-- Окно новой задачи: портал — в контейнер вида. -->
  <NewTaskModal
    v-model:open="newTaskOpen"
  />
</template>
