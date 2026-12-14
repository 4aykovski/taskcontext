<script setup lang="ts">
import { PhX } from '@phosphor-icons/vue'
import { resolveText } from '@/model'
import { interfaceLocale } from '@/modules/tasks/composables/locale'
import { cn } from '@/shared/lib/utils'
import { buttonVariants } from '@/shared/ui/button'
import Button from '@/shared/ui/button/Button.vue'
import { useToast } from './use-toast'

/**
 * Регион тостов приложения (дизайн §3.3): внизу по центру над safe-area
 * (на мобильных — во всю ширину с полями 16px), слой 30. Живёт в DOM
 * постоянно — тост объявляется вежливым live-регионом. Один тост на
 * экране: новый заменяет прежний, 5 секунд (состояние — `use-toast`).
 */
const { toast, runAction, hide } = useToast()

/** Подпись кнопки закрытия на двух языках (ADR 0008): единственный текст в `shared/ui`. */
const TEXTS = { close: { ru: 'Закрыть уведомление', en: 'Dismiss notification' } } as const

// Язык Obsidian: смена языка применяется перезапуском (ADR 0008).
const locale = interfaceLocale()
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[calc(24px+var(--safe-bottom))] max-md:pb-[calc(12px+var(--safe-bottom))]"
    role="status"
    aria-live="polite"
  >
    <!-- Появление 200ms ease-out, уход 140ms ease-in (§3.3); двигаются
         только opacity и transform (§1.5), reduced motion — мгновенно. -->
    <Transition
      enter-active-class="transition-[opacity,transform] duration-200 ease-out motion-reduce:duration-0"
      enter-from-class="opacity-0 translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition-[opacity,transform] duration-[140ms] ease-in motion-reduce:duration-0"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 translate-y-2"
    >
      <div
        v-if="toast"
        class="pointer-events-auto flex w-full max-w-full min-h-12 items-center gap-3 rounded-[16px] border border-border-strong bg-surface-3 py-2 pr-2 pl-4 text-sm shadow-(--shadow-surface) md:w-auto"
      >
        <p
          class="min-w-0 flex-1 md:flex-none"
        >
          {{ toast.message }}
        </p>
        <Button
          v-if="toast.actionLabel"
          variant="ghost"
          size="sm"
          @click="runAction()"
        >
          {{ toast.actionLabel }}
        </Button>
        <button
          type="button"
          :class="cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'max-md:size-11')"
          :aria-label="resolveText(TEXTS.close, locale)"
          @click="hide()"
        >
          <PhX
            :size="16"
            aria-hidden="true"
          />
        </button>
      </div>
    </Transition>
  </div>
</template>
