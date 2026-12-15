<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { trackWindowFocus } from '@/modules/tasks/composables/window-focus'
import { TEXTS } from './next-step-input.texts'

/**
 * Пустая строка шага (дизайн §2.4.2): некнопочный кружок с границей
 * `--border-strong`, поле без рамки шрифтом названия шага и плейсхолдер.
 * `Enter` с названием создаёт шаг (после обрезки пробелов), в пустом поле
 * ничего не делает; `Esc` снимает фокус, строка остаётся. Лимит названия —
 * 300 символов на вводе.
 *
 * Режим черновика завершения (#24): поле «Следующий шаг…» с подсказкой
 * «Ждёт названия следующего шага» (`aria-describedby`). `Enter` и уход из
 * поля с текстом завершают шаг; уход из пустого поля (клик, `Tab`) и `Esc`
 * отменяют черновик — решение об уходе принимает машина (`use-step-draft`),
 * здесь только события. Потеря фокуса окном целиком черновик не трогает
 * (решения §2 п.15): уход отличает `trackWindowFocus` — по флагу `blur`
 * окна и `document.hasFocus()`, а не по `relatedTarget`, который браузер
 * даёт нулём и после клика по некликабельному месту страницы. `Enter` в
 * пустом поле мигает подсказкой (дизайн §3.4).
 */
const props = defineProps<{
  /** Плейсхолдер поля: «Назовите первый шаг» у новой задачи. */
  placeholder: string
  /** Режим черновика завершения: подсказка и события отмены. */
  drafting?: boolean
  /** Без собственного кружка: вид «Цепочка» рисует кружок в колонке нити. */
  bare?: boolean
  /**
   * Внешний текст строки: секция хранит набранное название первого шага
   * для обоих видов — смена вида «Журнал ↔ Цепочка» набор не теряет.
   * Черновик продолжает держать текст в поле.
   */
  text?: string
  /**
   * Появление подсказки играет при входе (клик по кружку); вид,
   * смонтированный с уже открытым черновиком (смена вида), показывает её
   * сразу — после смены вида играет только обёртка (§3.4).
   */
  intro?: boolean
}>()

const emit = defineEmits<{
  /** Название после обрезки пробелов: строка создана быть должна. */
  'create': [title: string]
  /** Черновик: `Enter` или уход из поля с текстом — завершить шаг. */
  'commit': [title: string]
  /** Черновик: уход из пустого поля кликом или `Tab` — отменить с тостом. */
  'leaveEmpty': []
  /** Черновик: `Esc` — отменить без тоста, фокус на названии шага. */
  'escape': []
  /** Черновик: `Enter` в пустом поле — подсказка мигает. */
  'alertHint': []
  /** Набранный текст внешнего хранилища: секция держит его для обоих видов. */
  'update:text': [title: string]
}>()

const locale = interfaceLocale()

const inputElement = ref<HTMLInputElement | null>(null)

const localDraft = ref('')

/** Внешний текст черновика: поле читает хранилище секции и пишет в него. */
const draft = computed({
  get: () => (props.text !== undefined ? props.text : localDraft.value),

  set: (value: string) => {
    if (props.text !== undefined)
      emit('update:text', value)
    else
      localDraft.value = value
  },
})

/** Счётчик миганий подсказки: перезапуск анимации сменой ключа. */
const hintBlinks = ref(0)

/** Подсказка и её связь с полем — только в режиме черновика. */
const hintId = 'next-step-hint'

const describedBy = computed(() => (props.drafting ? hintId : undefined))

/** Потеря фокуса окном целиком: черновик не трогается (решения §2 п.15). */
const windowFocus = trackWindowFocus()

onBeforeUnmount(() => {
  windowFocus.dispose()
})

/** Фокус в поле пустой строки. */
function focus() {
  inputElement.value?.focus()
}

/** Сбрасывает черновик: текст введённого шага стирается. */
function clear() {
  if (props.text !== undefined)
    emit('update:text', '')
  else
    localDraft.value = ''
}

/** Мигание подсказки: запускает машина черновика через цепочку родителей. */
function blink() {
  hintBlinks.value += 1
}

defineExpose({ focus, clear, blink })

/** `Enter`: с непустым названием (после trim) создаёт шаг / завершает;
 * в пустом поле черновика просит машину мигнуть подсказкой, иначе —
 * ничего. */
function onEnter() {
  const title = draft.value.trim()

  if (title !== '') {
    if (props.drafting)
      emit('commit', draft.value)
    else
      emit('create', title)

    return
  }

  if (props.drafting)
    emit('alertHint')
}

/** `Esc` в режиме черновика отменяет завершение, иначе снимает фокус —
 * строка остаётся на месте. */
function onEscape() {
  if (props.drafting) {
    emit('escape')

    return
  }

  inputElement.value?.blur()
}

/** Уход из поля (клик, `Tab`): с текстом — завершить, пустым — отменить
 * с тостом. Окно, потерявшее фокус целиком (другое приложение, панель
 * браузера), черновик не трогает: у такого `focusout` и клик по
 * некликабельному месту даёт `relatedTarget === null`, поэтому уход
 * опознаёт `trackWindowFocus`. */
function onFocusout() {
  if (!props.drafting)
    return

  if (windowFocus.lostWindow())
    return

  if (draft.value.trim() !== '') {
    emit('commit', draft.value)

    return
  }

  emit('leaveEmpty')
}
</script>

<template>
  <div
    class="flex items-start gap-3"
  >
    <!-- Некнопочный кружок строки (дизайн §2.4.2): граница --border-strong.
         В цепочке кружок рисует сам вид — в общей колонке нити. -->
    <span
      v-if="!props.bare"
      aria-hidden="true"
      class="mt-1.5 block size-[22px] shrink-0 rounded-full border border-border-strong"
    />

    <div
      class="min-w-0 flex-1"
    >
      <input
        ref="inputElement"
        v-model="draft"
        type="text"
        :placeholder="props.placeholder"
        :maxlength="300"
        :aria-label="props.placeholder"
        :aria-describedby="describedBy"
        class="w-full border-none bg-transparent p-0 text-[17px] leading-snug font-semibold text-foreground placeholder:text-fg-3 focus:outline-none md:text-[18px]"
        @keydown.enter.prevent="onEnter"
        @keydown.esc.prevent="onEscape"
        @focusout="onFocusout"
      >

      <!-- Подсказка черновика: появление 160 мс, мигание по `Enter` в
           пустом поле (дизайн §3.4). Ключ перезапускает анимацию; появление
           играет один раз — при клике по кружку, вид, смонтированный с
           открытым черновиком, показывает её сразу. -->
      <p
        v-if="props.drafting"
        :id="hintId"
        :key="hintBlinks"
        class="mt-1 text-[13px] leading-none text-fg-2"
        :class="hintBlinks > 0 ? 'animate-step-hint-blink' : (props.intro ? 'animate-step-hint-appear' : '')"
      >
        {{ resolveText(TEXTS.hint, locale) }}
      </p>
    </div>
  </div>
</template>
