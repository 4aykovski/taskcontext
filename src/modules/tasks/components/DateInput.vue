<script setup lang="ts">
import { PhCalendarBlank, PhCaretLeft, PhCaretRight } from '@phosphor-icons/vue'
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import {
  addDays,
  addMonths,
  fullDateLabel,
  isSameDay,
  isToday,
  monthGrid,
  monthTitle,
  parseISODate,
  startOfDay,
  toISODate,
  WEEKDAYS,
} from '@/shared/lib/calendar'
import { formatDate } from '@/shared/lib/dates'
import { TEXTS } from './date-input.texts'
import FormField from './FormField.vue'

const props = defineProps<{
  /** Id поля: цель подписи `<label for>`. */
  id: string
  /** Текст ошибки правила поля под полем. */
  error?: string
}>()

/**
 * Поле «Дедлайн»: дата без времени (`YYYY-MM-DD` или пустая строка).
 * Вместо нативного `input[type=date]` — кнопка-поле с датой в формате
 * интерфейса («10 дек») и календарь в токенах темы: шапка с месяцем,
 * сетка с понедельника, «Сегодня» и «Очистить». Клавиатура: стрелки по
 * дням, `PageUp`/`PageDown` — месяцы, `Home`/`End` — границы недели,
 * `Enter` выбирает, `Esc` закрывает и возвращает фокус в поле.
 */
const locale = interfaceLocale()

/** Дедлайн как дата API; очистка — пустая строка. */
const deadline = defineModel<string>({ required: true })

const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const open = ref(false)

/** День, на котором стоит фокус клавиатуры внутри календаря. */
const focusDate = ref(startOfDay(new Date()))

/** Видимый месяц календаря. */
const view = ref({ year: focusDate.value.getFullYear(), month: focusDate.value.getMonth() })

const selected = computed(() => (deadline.value ? parseISODate(deadline.value) : null))
const days = computed(() => monthGrid(view.value.year, view.value.month))

const title = computed(() => monthTitle(view.value.year, view.value.month, locale))
const display = computed(() => (deadline.value ? formatDate(deadline.value, locale) : ''))

/** Дата для открытия: выбранная или сегодня. */
function initialDate(): Date {
  return selected.value ?? startOfDay(new Date())
}

/** Открыть календарь на месяце выбранной даты и поставить на неё фокус. */
function openCalendar(): void {
  if (open.value)
    return

  const base = initialDate()
  view.value = { year: base.getFullYear(), month: base.getMonth() }
  focusDate.value = base
  open.value = true
  document.addEventListener('pointerdown', onOutside, true)
  void nextTick(() => focusDay(base))
}

/** Закрыть календарь; по умолчанию фокус остаётся там, где был. */
function closeCalendar(returnFocus = false): void {
  if (!open.value)
    return

  open.value = false
  document.removeEventListener('pointerdown', onOutside, true)

  if (returnFocus)
    void nextTick(() => trigger.value?.focus())
}

/** Клик вне поля и календаря закрывает его, не перетягивая фокус. */
function onOutside(event: PointerEvent): void {
  const target = event.target
  if (target instanceof Node && root.value?.contains(target))
    return

  closeCalendar()
}

/** Поставить фокус на кнопку дня (после смены месяца DOM уже обновлён). */
function focusDay(date: Date): void {
  const button = panel.value?.querySelector<HTMLButtonElement>(`[data-date="${toISODate(date)}"]`)
  button?.focus()
}

/** Перенести фокус на день и, если нужно, перелистнуть видимый месяц. */
function moveFocus(date: Date): void {
  if (date.getMonth() !== view.value.month || date.getFullYear() !== view.value.year)
    view.value = { year: date.getFullYear(), month: date.getMonth() }

  focusDate.value = date
  void nextTick(() => focusDay(date))
}

/** Стрелки и `PageUp`/`PageDown`/`Home`/`End` по сетке дней. */
function onGridKeydown(event: KeyboardEvent): void {
  const current = focusDate.value
  let next: Date | null = null

  if (event.key === 'ArrowLeft')
    next = addDays(current, -1)
  else if (event.key === 'ArrowRight')
    next = addDays(current, 1)
  else if (event.key === 'ArrowUp')
    next = addDays(current, -7)
  else if (event.key === 'ArrowDown')
    next = addDays(current, 7)
  else if (event.key === 'PageUp')
    next = addMonths(current, -1)
  else if (event.key === 'PageDown')
    next = addMonths(current, 1)
  else if (event.key === 'Home')
    next = addDays(current, -((current.getDay() + 6) % 7))
  else if (event.key === 'End')
    next = addDays(current, 6 - ((current.getDay() + 6) % 7))

  if (!next)
    return

  event.preventDefault()
  moveFocus(next)
}

/** Перелистнуть месяц стрелками шапки; день фокуса остаётся в пределах месяца. */
function shiftMonth(months: number): void {
  const first = new Date(view.value.year, view.value.month + months, 1)
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const day = Math.min(focusDate.value.getDate(), lastDay)
  const next = new Date(first.getFullYear(), first.getMonth(), day)

  view.value = { year: next.getFullYear(), month: next.getMonth() }
  focusDate.value = next
  void nextTick(() => focusDay(next))
}

/** Выбрать день и закрыть календарь. */
function select(date: Date): void {
  deadline.value = toISODate(date)
  closeCalendar(true)
}

/** Стереть дедлайн. */
function clear(): void {
  deadline.value = ''
  closeCalendar(true)
}

/** Выбрать сегодняшний день. */
function selectToday(): void {
  select(startOfDay(new Date()))
}

onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside, true))
</script>

<template>
  <FormField
    :id="props.id"
    :label="resolveText(TEXTS.label, locale)"
    :error="props.error"
  >
    <template
      #default="{ invalid, describedBy }"
    >
      <div
        ref="root"
        class="relative"
      >
        <!-- Поле-кнопка: показывает дату в формате интерфейса, не машинный. -->
        <button
          :id="props.id"
          ref="trigger"
          type="button"
          class="flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-surface-2 px-3 text-left text-sm text-foreground shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-3 aria-invalid:border-destructive"
          aria-haspopup="dialog"
          :aria-expanded="open ? 'true' : 'false'"
          :aria-invalid="invalid || undefined"
          :aria-describedby="describedBy"
          @click="open ? closeCalendar(true) : openCalendar()"
          @keydown.down.prevent="openCalendar"
        >
          <span
            :class="deadline ? '' : 'text-muted-foreground'"
          >{{ deadline ? display : resolveText(TEXTS.placeholder, locale) }}</span>
          <PhCalendarBlank
            aria-hidden="true"
            class="size-4 shrink-0 text-fg-3"
          />
        </button>

        <!-- Календарь: те же токены, что у панелей и меню приложения. -->
        <div
          v-if="open"
          ref="panel"
          class="absolute top-full right-0 z-40 mt-1 rounded-xl border border-border-strong bg-card p-2 shadow-[var(--shadow-lg)]"
          role="dialog"
          :aria-label="resolveText(TEXTS.dialogAria, locale)"
          @keydown.esc.prevent.stop="closeCalendar(true)"
        >
          <div
            class="flex items-center justify-between gap-1 px-0.5 pb-1"
          >
            <button
              type="button"
              class="flex size-8 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring max-md:size-11"
              :aria-label="resolveText(TEXTS.prevMonth, locale)"
              @click="shiftMonth(-1)"
            >
              <PhCaretLeft
                :size="16"
              />
            </button>
            <span
              class="text-[13px] font-medium text-foreground"
            >{{ title }}</span>
            <button
              type="button"
              class="flex size-8 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring max-md:size-11"
              :aria-label="resolveText(TEXTS.nextMonth, locale)"
              @click="shiftMonth(1)"
            >
              <PhCaretRight
                :size="16"
              />
            </button>
          </div>

          <div
            class="grid grid-cols-7 gap-0.5 px-0.5 pb-1 text-center text-[11px] text-fg-3"
            aria-hidden="true"
          >
            <span
              v-for="weekday in WEEKDAYS[locale]"
              :key="weekday"
            >{{ weekday }}</span>
          </div>

          <div
            class="grid grid-cols-7 gap-0.5"
            role="group"
            :aria-label="resolveText(TEXTS.daysGroupAria, locale)"
            @keydown="onGridKeydown"
          >
            <button
              v-for="day in days"
              :key="toISODate(day)"
              type="button"
              :data-date="toISODate(day)"
              :tabindex="isSameDay(day, focusDate) ? 0 : -1"
              :aria-pressed="selected ? isSameDay(day, selected) : false"
              :aria-current="isToday(day) ? 'date' : undefined"
              :aria-label="fullDateLabel(day, locale)"
              class="flex size-9 items-center justify-center rounded-md text-[13px] transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-ring max-md:size-11"
              :class="[
                day.getMonth() !== view.month ? 'text-fg-3/60' : 'text-fg-2',
                selected && isSameDay(day, selected)
                  ? 'bg-primary font-medium text-primary-foreground hover:bg-primary'
                  : 'hover:bg-surface-3 hover:text-fg',
                isToday(day) && !(selected && isSameDay(day, selected))
                  ? 'ring-1 ring-border-strong'
                  : '',
              ]"
              @click="select(day)"
              @focus="focusDate = startOfDay(day)"
            >
              {{ day.getDate() }}
            </button>
          </div>

          <div
            class="mt-1 flex items-center justify-between border-t border-border px-0.5 pt-1.5"
          >
            <button
              type="button"
              class="min-h-8 rounded-md px-1.5 text-[13px] text-fg-3 transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-ring max-md:min-h-11"
              @click="clear"
            >
              {{ resolveText(TEXTS.clear, locale) }}
            </button>
            <button
              type="button"
              class="min-h-8 rounded-md px-1.5 text-[13px] text-fg-3 transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-ring max-md:min-h-11"
              @click="selectToday"
            >
              {{ resolveText(TEXTS.today, locale) }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </FormField>
</template>
