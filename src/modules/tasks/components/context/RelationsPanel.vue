<script setup lang="ts">
import type { Ref } from 'vue'
import type { RelationNavigator } from '../../composables/relation-form'
import type { Task, TaskCard } from '@/model'
import { PhGraph, PhLinkSimple, PhStack, PhTrash } from '@phosphor-icons/vue'
import { computed, nextTick, ref, watch } from 'vue'
import { resolveText } from '@/model'
import { STATUS_BY_VALUE, STATUS_TABS, statusMetaText } from '@/modules/summary/statuses'
import { arrowNeighbour } from '@/modules/tasks/composables/keyboard'
import { Button } from '@/shared/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip'
import { interfaceLocale } from '../../composables/locale'
import { neighborAfterRemoval } from '../../composables/neighbor'
import { createRelationRemoval } from '../../composables/relation-delete'
import { createRelationExplanation, TEXTS } from '../../composables/relation-explanation'
import { createRelationForm } from '../../composables/relation-form'
import {
  describeRelation,
  directionLabel,
  epicJumpTarget,
  isRelationMissing,
  RELATION_TYPE_LABELS,
  relationDeleteLabel,
  relationNeighbourTitle,
  relationTypeLabel,
  showsDirection,
} from '../../composables/relation-roles'
import { useRelationsDeps } from '../../composables/relations-deps'
import { epicGraphAria, TEXTS as PANEL_TEXTS } from './RelationsPanel.texts'

/**
 * Вкладка «Связи» (дизайн §2.4.3) — порт
 * `core-front/src/modules/tasks/components/context/RelationsPanel.vue`.
 * Форма «Связать с задачей» с выбором цели по статусам, типа и
 * роли-направления и список карточек связей обеих сторон. Направление в
 * документе сырое (`from_id`/`to_id`), роль выводит чистый
 * `relation-roles`; состояние и действия формы — композаблы, тестируемые
 * без DOM. Отказ создания — сообщением под формой; удаление — тостом с
 * отменой; клик по соседу открывает его задачу через навигатор (тикет
 * #11). Список обновляется подпиской шлюза, поэтому компонент только
 * читает пришедший документ. Верхняя строка несёт иконную кнопку «На
 * графе» — локальный граф с центром на этой задаче (ADR 0013), видна и у
 * задачи без связей; на карточке «Входит в эпик» рядом с корзиной иконка
 * перехода к эпику — тот же граф с центром на файле эпика. У связи может
 * быть пояснение (4.3): строка в карточке правится на месте, без него —
 * приглушённое «Добавить пояснение…» на hover карточки; форма создания
 * несёт поле «Зачем эта связь». Встраивание пятой вкладкой — тикет #13.
 */
const props = defineProps<{
  /** Документ задачи: связи читаются из него, текущая задача — цель исключается. */
  task: Task
  /** Цели формы: карточки всех статусов; группировка и отсечение текущей — здесь. */
  targets: TaskCard[]
}>()

/** Шлюз и навигатор из внедрения: вне вида вкладка не существует. */
const { gateway, navigator } = useRelationsDeps()
const nav: RelationNavigator = navigator

/**
 * Порядок групп целей и их подписи — единая таблица статусов сводки
 * (`STATUS_TABS`, §2.2 п. 2): группировка формы и карточки связей не
 * расходятся со сводкой. Подписи — единственное число статуса по
 * глоссарию («В работе», «Завершена», «В архиве»).
 */
const TARGET_GROUPS = STATUS_TABS

const targetElement = ref<HTMLSelectElement | null>(null)
const deleteButtons = ref<Record<string, HTMLButtonElement | null>>({})

// Язык текстов ошибок — язык Obsidian (ADR 0008): запасного «ру» у
// поверхностей нет, язык выбирает интерфейс.
const locale = interfaceLocale()

const form = createRelationForm({ task: taskRef(), gateway, locale })
const removal = createRelationRemoval({ gateway, locale })
const explanation = createRelationExplanation({ task: taskRef(), gateway, locale })

function taskRef(): Ref<Task> {
  return computed(() => props.task)
}

const relations = computed(() => props.task.relations)

const relationViews = computed(() => relations.value.map((relation) => {
  const view = describeRelation(relation, props.task.id, locale)
  const other = relation.other

  return {
    relation,
    view,
    title: relationNeighbourTitle(relation, locale),
    jump: epicJumpTarget(relation, props.task.id),
    missing: isRelationMissing(relation),
    meta: other === null ? '' : [other.category, statusMetaText(other.status, locale)].filter(Boolean).join(' · '),
    dot: other === null ? 'bg-fg-3' : STATUS_BY_VALUE[other.status].dot,
    ariaLabel: relationDeleteLabel(relation, locale),
  }
}))

/** Цели по статусам в порядке групп; текущая задача в них не попадает. */
const targetGroups = computed(() => TARGET_GROUPS
  .map(group => ({
    ...group,
    items: props.targets.filter(candidate => candidate.status === group.value && candidate.id !== props.task.id),
  }))
  .filter(group => group.items.length > 0))

const hasTargets = computed(() => targetGroups.value.length > 0)

/** Порядок типа связи: стрелки радиогруппы двигаются по нему по кругу. */
const KIND_ORDER: Array<keyof typeof RELATION_TYPE_LABELS> = ['epic', 'blocks', 'relates']

/** Ссылки на кнопки типа и роли для roving tabindex (как у StatusTabs). */
const typeButtons = ref<Record<keyof typeof RELATION_TYPE_LABELS, HTMLButtonElement | null>>({ epic: null, blocks: null, relates: null })

const roleButtons = ref<Record<'false' | 'true', HTMLButtonElement | null>>({ false: null, true: null })

/** Ссылка на кнопку типа по её значению. */
function setTypeButtonRef(kind: keyof typeof RELATION_TYPE_LABELS) {
  return (element: unknown) => {
    typeButtons.value[kind] = element as HTMLButtonElement | null
  }
}

/** Ссылка на кнопку роли по её значению. */
function setRoleButtonRef(source: boolean) {
  return (element: unknown) => {
    roleButtons.value[String(source) as 'false' | 'true'] = element as HTMLButtonElement | null
  }
}

/** Стрелки ←/→ выбирают соседний тип и уводят туда фокус (roving tabindex). */
function onTypeKeydown(event: KeyboardEvent): void {
  const next = arrowNeighbour(KIND_ORDER, form.type.value, event.key)
  if (next === null)
    return

  event.preventDefault()
  form.type.value = next
  typeButtons.value[next]?.focus()
}

/** Порядок ролей-направлений: источник — текущая задача, затем сосед. */
const ROLE_ORDER = [false, true] as const

/** Стрелки ←/→ переключают роль-направление и уводят туда фокус (roving tabindex). */
function onRoleKeydown(event: KeyboardEvent): void {
  const next = arrowNeighbour(ROLE_ORDER, form.currentIsSource.value, event.key)
  if (next === null)
    return

  event.preventDefault()
  form.currentIsSource.value = next
  roleButtons.value[String(next) as 'false' | 'true']?.focus()
}

/** Фокус на поле выбора цели. */
function focusTarget(): void {
  targetElement.value?.focus()
}

/** Создаёт связь; документ придёт подпиской шлюза, цель сбрасывается формой. */
async function submit(): Promise<void> {
  const created = await form.submit()
  if (!created)
    return

  await nextTick()
  focusTarget()
}

/** Удаляет связь; фокус уходит на соседнюю корзину или в поле цели. */
async function remove(relation: Task['relations'][number]): Promise<void> {
  const neighbor = neighborAfterRemoval(relations.value, relation.id)

  const removed = await removal.remove(props.task, relation)
  if (!removed)
    return

  await nextTick()

  if (neighbor)
    deleteButtons.value[neighbor.id]?.focus()
  else
    focusTarget()
}

/** Строки пояснений для возврата фокуса после правки. */
const explanationLines = ref<Record<string, HTMLButtonElement | null>>({})

function setExplanationLineRef(relationId: string) {
  return (element: unknown) => {
    explanationLines.value[relationId] = element as HTMLButtonElement | null
  }
}

/** Поле правки пояснения — открыто не больше одного; ссылку ставит функция-ссылка в разметке. */
const explanationInput = ref<HTMLInputElement | null>(null)

/**
 * Открытие правки: каретка в конец прежнего текста (как у названия шага).
 * Поле живёт внутри `v-for`, поэтому строковая `ref` собрала бы массив
 * (Vue 3.5) и `focus` бросил бы — ссылку ставит функция (`setExplanationInputRef`).
 */
watch(explanation.editingId, (id) => {
  if (id === null)
    return

  void nextTick(() => {
    const input = explanationInput.value

    if (!input)
      return

    input.focus()

    const end = input.value.length

    input.setSelectionRange(end, end)
  })
})

/** Функция-ссылка поля правки: элемент при открытии правки, null при закрытии. */
function setExplanationInputRef(element: unknown): void {
  explanationInput.value = element as HTMLInputElement | null
}

/** Сохраняет правку пояснения (`Enter`, уход из поля); после закрытия фокус возвращается на строку пояснения. */
async function commitExplanation(relationId: string): Promise<void> {
  const closed = await explanation.commit()
  if (!closed)
    return

  await nextTick()
  explanationLines.value[relationId]?.focus()
}

/** Отменяет правку пояснения (`Esc`); фокус возвращается на строку пояснения. */
function cancelExplanation(relationId: string): void {
  explanation.cancel()
  void nextTick(() => explanationLines.value[relationId]?.focus())
}
</script>

<template>
  <div
    class="flex min-h-0 flex-1 flex-col"
  >
    <div
      class="min-h-0 flex-1 overflow-y-auto px-4 py-2"
    >
      <div
        class="flex flex-col gap-3"
      >
        <!-- «На графе» (ADR 0013): локальный граф с центром на этой задаче;
             видна всегда при открытой вкладке — у задачи без связей граф
             показывает одиночный узел и связи из тела заметки. -->
        <div
          class="flex items-center justify-end"
        >
          <TooltipProvider
            :delay-duration="300"
          >
            <Tooltip>
              <TooltipTrigger
                as-child
              >
                <button
                  type="button"
                  class="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors duration-150 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring max-md:size-11"
                  :aria-label="resolveText(PANEL_TEXTS.showOnGraph, locale)"
                  data-testid="relations-show-on-graph"
                  @click="nav.openLocalGraph(props.task.id)"
                >
                  <PhGraph
                    :size="16"
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {{ resolveText(PANEL_TEXTS.showOnGraph, locale) }}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>

        <!-- Форма: цель, тип, роль-направление; ошибка — под формой. -->
        <form
          class="flex flex-col gap-2.5 border-b border-border pb-3"
          novalidate
          @submit.prevent="submit"
        >
          <template
            v-if="hasTargets"
          >
            <div>
              <label
                for="relation-target"
                class="mb-1.5 block text-[13px] font-medium text-fg-2"
              >
                {{ resolveText(PANEL_TEXTS.formLabel, locale) }}
              </label>

              <select
                id="relation-target"
                ref="targetElement"
                v-model="form.targetId.value"
                class="min-h-9 w-full rounded-md border border-border-ctrl bg-surface-2 px-2.5 py-1.5 text-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <option
                  value=""
                >
                  {{ resolveText(PANEL_TEXTS.targetPlaceholder, locale) }}
                </option>

                <optgroup
                  v-for="group in targetGroups"
                  :key="group.value"
                  :label="resolveText(group.single, locale)"
                >
                  <option
                    v-for="candidate in group.items"
                    :key="candidate.id"
                    :value="candidate.id"
                  >
                    {{ candidate.title }}
                  </option>
                </optgroup>
              </select>
            </div>

            <div>
              <span
                id="relation-kind-label"
                class="mb-1.5 block text-[13px] font-medium text-fg-2"
              >
                {{ resolveText(PANEL_TEXTS.kindLabel, locale) }}
              </span>

              <div
                class="grid grid-cols-3 gap-1.5"
                role="radiogroup"
                aria-labelledby="relation-kind-label"
                @keydown="onTypeKeydown"
              >
                <button
                  v-for="(label, kind) in RELATION_TYPE_LABELS"
                  :key="kind"
                  :ref="setTypeButtonRef(kind)"
                  type="button"
                  role="radio"
                  class="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[6px] border bg-focus-bg px-2 text-[12.5px] font-medium whitespace-nowrap transition-[color,border-color,background-color] duration-150 max-md:min-h-11"
                  :class="form.type.value === kind ? 'border-border-strong bg-surface-3 text-fg' : 'border-border text-fg-3 hover:border-border-strong hover:text-fg-2'"
                  :aria-checked="form.type.value === kind"
                  :tabindex="form.type.value === kind ? 0 : -1"
                  @click="form.type.value = kind"
                >
                  <PhStack
                    v-if="kind === 'epic'"
                    :size="13"
                  />
                  <PhLinkSimple
                    v-else-if="kind === 'relates'"
                    :size="13"
                  />
                  {{ resolveText(label, locale) }}
                </button>
              </div>
            </div>

            <div
              v-if="showsDirection(form.type.value)"
              class="grid grid-cols-2 gap-1.5"
              role="radiogroup"
              :aria-label="form.type.value === 'epic'
                ? resolveText(PANEL_TEXTS.epicDirectionAria, locale)
                : resolveText(PANEL_TEXTS.dependencyDirectionAria, locale)"
              @keydown="onRoleKeydown"
            >
              <button
                v-for="source in [false, true]"
                :key="String(source)"
                :ref="setRoleButtonRef(source)"
                type="button"
                role="radio"
                class="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-[6px] border px-1.5 text-xs font-medium whitespace-nowrap transition-[color,border-color,background-color] duration-150 max-md:min-h-11"
                :class="form.currentIsSource.value === source ? 'border-primary bg-surface-2 text-fg' : 'border-border bg-focus-bg text-fg-3 hover:border-border-strong hover:text-fg-2'"
                :aria-checked="form.currentIsSource.value === source"
                :tabindex="form.currentIsSource.value === source ? 0 : -1"
                @click="form.currentIsSource.value = source"
              >
                <PhStack
                  v-if="form.type.value === 'epic'"
                  :size="13"
                />
                {{ directionLabel(form.type.value, source, locale) }}
              </button>
            </div>

            <!-- Пояснение связи (4.3): необязательное, лимит держит домен —
                 его текст под полем отдельно от ошибки формы. -->
            <div>
              <label
                for="relation-explanation"
                class="mb-1.5 block text-[13px] font-medium text-fg-2"
              >
                {{ resolveText(TEXTS.explanationField, locale) }}
              </label>

              <input
                id="relation-explanation"
                v-model="form.explanation.value"
                type="text"
                class="min-h-9 w-full rounded-md border border-border-ctrl bg-surface-2 px-2.5 py-1.5 text-sm text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >

              <p
                v-if="form.explanationError.value"
                class="mt-1.5 text-xs leading-[1.5] text-destructive"
                role="alert"
              >
                {{ form.explanationError.value }}
              </p>
            </div>

            <p
              v-if="form.error.value"
              class="text-xs leading-[1.5] text-destructive"
              role="alert"
            >
              {{ form.error.value }}
            </p>

            <div>
              <Button
                type="submit"
                size="sm"
                :disabled="!form.canAdd.value"
              >
                {{ resolveText(PANEL_TEXTS.add, locale) }}
              </Button>
            </div>
          </template>

          <p
            v-else
            class="py-1 text-sm leading-[1.6] text-fg-3"
          >
            {{ resolveText(PANEL_TEXTS.noTargets, locale) }}
          </p>
        </form>

        <!-- Список связей: тип, подпись роли и метка, сосед, удаление. -->
        <p
          v-if="relations.length === 0"
          class="py-2 text-sm leading-[1.6] text-fg-3"
        >
          {{ resolveText(PANEL_TEXTS.empty, locale) }}
        </p>

        <ul
          v-else
          class="flex flex-col gap-2"
        >
          <li
            v-for="row in relationViews"
            :key="row.relation.id"
            class="group flex items-start gap-2 rounded-[6px] border border-border bg-focus-bg py-2.5 pr-2 pl-3"
            :data-relation-id="row.relation.id"
          >
            <div
              class="flex min-w-0 flex-1 flex-col gap-1.5"
            >
              <div
                class="flex flex-wrap items-center gap-1.5"
              >
                <span
                  class="inline-flex items-center gap-1 text-[11.5px] font-medium"
                  :class="row.relation.type === 'epic' ? 'font-semibold text-fg' : row.relation.type === 'blocks' ? 'text-warning' : 'text-fg-3'"
                >
                  <PhStack
                    v-if="row.relation.type === 'epic'"
                    :size="12"
                    class="text-primary"
                  />
                  {{ relationTypeLabel(row.relation.type, locale) }}
                </span>

                <span
                  v-if="row.view.label !== relationTypeLabel(row.relation.type, locale)"
                  class="text-[11.5px] text-fg-3"
                >
                  {{ row.view.label }}
                </span>

                <span
                  v-if="row.view.mark"
                  class="inline-flex items-center rounded-full border px-1.5 py-px text-[10.5px] font-semibold tracking-[0.02em] uppercase"
                  :class="row.view.role === 'epic' ? 'border-border-strong bg-surface-3 text-fg' : 'border-border bg-surface text-fg-2'"
                >
                  {{ row.view.mark }}
                </span>
              </div>

              <button
                v-if="!row.missing"
                type="button"
                class="inline-flex min-w-0 items-center gap-1.5 text-sm leading-[1.4] font-medium text-fg no-underline hover:underline hover:underline-offset-4 max-md:min-h-9"
                @click="nav.openTask(row.relation.other!.id)"
              >
                <span
                  aria-hidden="true"
                  class="size-[7px] shrink-0 rounded-full"
                  :class="row.dot"
                />
                <span
                  class="min-w-0 [overflow-wrap:anywhere]"
                >{{ row.title }}</span>
              </button>
              <span
                v-else
                class="inline-flex min-w-0 items-center gap-1.5 text-sm leading-[1.4] font-medium text-fg-3"
              >
                <span
                  aria-hidden="true"
                  class="size-[7px] shrink-0 rounded-full bg-fg-3"
                />
                <span
                  class="min-w-0 [overflow-wrap:anywhere]"
                >{{ row.title }}</span>
              </span>

              <!-- Пояснение к связи (4.3): строка под соседом и над
                 мета-строкой, у «Задача удалена» тоже; правка на месте —
                 Enter сохраняет, Esc отменяет, уход из поля сохраняет. -->
              <template
                v-if="explanation.editingId.value === row.relation.id"
              >
                <input
                  :ref="setExplanationInputRef"
                  v-model="explanation.draft.value"
                  type="text"
                  :disabled="explanation.pending.value"
                  :aria-label="resolveText(TEXTS.explanationInput, locale)"
                  :data-testid="`relations-explanation-input-${row.relation.id}`"
                  class="w-full border-none bg-transparent p-0 text-[13px] leading-[1.5] text-fg-2 focus:outline-none"
                  @keydown.enter.prevent="commitExplanation(row.relation.id)"
                  @keydown.esc.prevent="cancelExplanation(row.relation.id)"
                  @blur="commitExplanation(row.relation.id)"
                >

                <p
                  v-if="explanation.error.value"
                  class="text-xs leading-[1.5] text-destructive"
                  role="alert"
                >
                  {{ explanation.error.value }}
                </p>
              </template>

              <button
                v-else-if="row.relation.explanation"
                :ref="setExplanationLineRef(row.relation.id)"
                type="button"
                class="text-left text-[13px] leading-[1.5] text-fg-2 [overflow-wrap:anywhere] hover:underline hover:underline-offset-4 max-md:min-h-9"
                :data-testid="`relations-explanation-${row.relation.id}`"
                @click="explanation.start(row.relation)"
              >
                {{ row.relation.explanation }}
              </button>
              <button
                v-else
                :ref="setExplanationLineRef(row.relation.id)"
                type="button"
                class="text-left text-[13px] leading-[1.5] text-fg-3 opacity-0 transition-[color,opacity] duration-150 [overflow-wrap:anywhere] hover:text-fg-2 hover:underline hover:underline-offset-4 group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100"
                :data-testid="`relations-explanation-add-${row.relation.id}`"
                @click="explanation.start(row.relation)"
              >
                {{ resolveText(TEXTS.addExplanation, locale) }}
              </button>

              <span
                v-if="row.meta"
                class="text-xs text-fg-3"
              >{{ row.meta }}</span>
            </div>

            <div
              class="flex shrink-0 items-center"
            >
              <button
                v-if="row.jump !== null"
                type="button"
                class="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-fg-3 opacity-0 transition-[color,opacity] duration-150 hover:bg-surface-2 hover:text-fg group-hover:opacity-100 group-focus-within:opacity-100 max-md:size-11 max-md:opacity-100"
                :aria-label="epicGraphAria(row.title, locale)"
                :data-testid="`relations-epic-graph-${row.relation.id}`"
                @click="nav.openLocalGraph(row.jump)"
              >
                <PhGraph
                  :size="16"
                />
              </button>

              <button
                :ref="(element) => { deleteButtons[row.relation.id] = element as HTMLButtonElement | null }"
                type="button"
                class="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-fg-3 opacity-0 transition-[color,opacity] duration-150 hover:bg-surface-2 hover:text-destructive group-hover:opacity-100 group-focus-within:opacity-100 max-md:size-11 max-md:opacity-100"
                :aria-label="row.ariaLabel"
                @click="remove(row.relation)"
              >
                <PhTrash
                  :size="16"
                />
              </button>
            </div>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
