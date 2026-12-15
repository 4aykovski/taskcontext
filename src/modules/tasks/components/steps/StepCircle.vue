<script setup lang="ts">
import { computed } from 'vue'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { completeAria } from './step-circle.texts'

const props = defineProps<{
  /** Название шага для `aria-label` (дизайн §5.4: слышно, какой шаг). */
  title: string
  /** Завершён ли шаг: заполненный кружок с прорисованной галочкой. */
  done?: boolean
  /** Размер видимого кружка: 28px в «Журнале», 30px с кольцом в «Цепочке». */
  size?: 'md' | 'lg'
  /** Не кнопка: завершённая или архивная задача, шаг в черновике. */
  readonly?: boolean
  /**
   * Играть переходы заливки и штриха. Отмена черновика и смена текущего
   * шага после хода меняют `done` без анимации (решения §2 п.15).
   */
  animate?: boolean
}>()

const emit = defineEmits<{
  /** Клик по кружку: родитель начинает черновик завершения. */
  press: []
}>()

/**
 * Кружок завершения шага (дизайн §2.4.2, §3.2, §5.4): кнопка «Завершить
 * шаг «…»» — хит-зона 32px на десктопе и 44×44 на мобильной, видимый
 * кружок 28px с белой рамкой (`--primary` — белый акцент дизайна; правило
 * токенов в AGENTS.md). Hover — кольцо акцента, увеличение 1.08 и превью
 * галочки; после завершения кружок заполняется, галочка прорисовывается
 * штрихом (`stroke-dashoffset`) со сдвигом 60 мс. Движутся только
 * `transform`, `opacity` и штрих; `prefers-reduced-motion` отключает
 * перемещение (дизайн §1.5). Только чтение (`readonly`): кружок не кнопка
 * — завершённая или архивная задача (решения §2 п.1) или шаг, показанный
 * выполненным в черновике; вид тот же, нажатия и hover нет.
 *
 * Кружок живёт в постоянной обёртке, а кнопка — наложенный слой: смена
 * `readonly` (черновик завершения) убирает действие, но не пересоздаёт
 * сам кружок, поэтому заливка и штрих галочки доигрывают переходами.
 */
const locale = interfaceLocale()

const label = computed(() => completeAria(props.title, locale))

/** Переходы кружка: заливка входит в них только когда анимация разрешена. */
const CIRCLE_TRANSITION = 'transition-[background-color,transform,box-shadow] duration-[160ms] ease-out group-hover:scale-[1.08] group-hover:shadow-[0_0_0_2px_var(--ring)] motion-reduce:transition-none motion-reduce:group-hover:transform-none'

/** Без анимации заливки hover и фокус кружка остаются плавными. */
const CIRCLE_TRANSITION_STILL = 'transition-[transform,box-shadow] duration-[160ms] ease-out group-hover:scale-[1.08] group-hover:shadow-[0_0_0_2px_var(--ring)] motion-reduce:transition-none motion-reduce:group-hover:transform-none'

const CHECK_FADE = 'transition-opacity duration-150 group-hover:opacity-65 motion-reduce:transition-none'

const CHECK_DRAW = 'transition-[stroke-dashoffset] duration-[180ms] ease-out motion-reduce:transition-none'

/** Анимация включена по умолчанию; черновик гасит её на отмене. */
const animated = computed(() => props.animate !== false)
</script>

<template>
  <span
    class="relative flex size-8 shrink-0 items-center justify-center rounded-full max-md:size-11"
    :class="props.readonly ? '' : 'group'"
  >
    <!-- Действие — наложенный слой: смена `readonly` не пересоздаёт кружок. -->
    <button
      v-if="!props.readonly"
      type="button"
      :aria-label="label"
      class="absolute inset-0 z-10 rounded-full"
      @click="emit('press')"
    />

    <!-- Видимый кружок: 28px в «Журнале», 30px в «Цепочке» (решения §2
         п.11); завершённый — заполненный (один класс фона: утилиты
         `bg-transparent` и `bg-primary` в одном каскаде спорят). -->
    <span
      aria-hidden="true"
      class="flex items-center justify-center rounded-full border-2 border-primary"
      :class="[
        props.size === 'lg' ? 'size-[30px]' : 'size-7',
        props.done ? 'bg-primary' : 'bg-transparent',
        animated ? CIRCLE_TRANSITION : CIRCLE_TRANSITION_STILL,
      ]"
    >
      <!-- Галочка штрихом: превью на hover, прорисовка со сдвигом 60 мс
           после завершения (дизайн §3.4). -->
      <svg
        aria-hidden="true"
        viewBox="0 0 12 12"
        fill="none"
        class="size-3.5 group-hover:opacity-65"
        :class="[props.done ? 'opacity-100' : 'opacity-0', animated ? CHECK_FADE : '']"
      >
        <path
          d="M2.5 6.5 5 9l4.5-5.5"
          stroke="var(--on-accent)"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          pathLength="1"
          :class="animated ? CHECK_DRAW : ''"
          :style="props.done
            ? { strokeDasharray: 1, strokeDashoffset: 0, transitionDelay: '60ms' }
            : { strokeDasharray: 1, strokeDashoffset: 1 }"
        />
      </svg>
    </span>
  </span>
</template>
